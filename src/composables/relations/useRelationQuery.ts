import { computed, inject, type Ref, ref } from "vue";
import type { ApolloClient } from "@apollo/client/core";
import { omitDeep } from "@apollo/client/utilities";
import { DefaultApolloClient } from "@vue/apollo-composable";
import { useI18n } from "vue-i18n";
import {
  type AdvancedFilterInput,
  AdvancedFilterTypes,
  type BaseEntity,
  DamsIcons,
  type DropdownOption,
  EditStatus,
  type Entitytyping,
  SearchInputType,
} from "@/generated-types/queries";
import { useBaseLibrary } from "@/components/library/useBaseLibrary";
import { useFormHelper } from "@/composables/useFormHelper";
import {
  getOptionLabelParts,
  resolveTranslationLabel,
} from "@/composables/optionLabelParts";
import type { TranslationEntry } from "@/composables/useMultilingualField";
import {
  extractValueFromObject,
  getEntityTitle,
  stripHighlightTags,
} from "@/helpers";
import type { RelationConfig } from "./toRelationConfig";

const DEFAULT_LIMIT = 20;

type Relation = { key: string; editStatus?: string };

export type RelationQueryScope = {
  formId?: string;
  linksOf?: Ref<BaseEntity | undefined>;
  prefetchedLinks?: () => Promise<BaseEntity[] | null | undefined>;
};

const isTypeKey = (key: unknown): boolean =>
  (Array.isArray(key) ? key : [key]).some(
    (entry) => typeof entry === "string" && entry.split("|").pop() === "type",
  );

const isTypeFilter = (filter: AdvancedFilterInput): boolean =>
  filter.type === AdvancedFilterTypes.Type ||
  (filter.type === AdvancedFilterTypes.Selection && isTypeKey(filter.key));

export const resolveFormVariable = (
  relations: unknown,
  variable: string,
  returnIdAtIndex: number = 0,
): string | string[] => {
  if (!Array.isArray(relations)) return variable;
  const current: Relation[] = relations.filter(
    (relation) => relation?.editStatus !== EditStatus.Deleted,
  );
  if (current.length === 0) return variable;

  const added = current.find(
    (relation) => relation.editStatus === EditStatus.New,
  );
  if (added) return added.key;
  if (returnIdAtIndex === -1) return current.map((relation) => relation.key);
  return current[returnIdAtIndex]?.key ?? variable;
};

export const useRelationQuery = (
  config: RelationConfig,
  { formId, linksOf, prefetchedLinks }: RelationQueryScope = {},
) => {
  const { locale } = useI18n();
  const { getForm } = useFormHelper();
  const {
    entities,
    totalEntityCount,
    getEntities,
    setAdvancedFilters,
    setEntityType,
    setIsSearchLibrary,
    setLimit,
    setsearchInputType,
    setSortKey,
    setSortOrder,
  } = useBaseLibrary(inject(DefaultApolloClient) as ApolloClient<any>);

  const loading = ref<boolean>(false);
  let inFlight:
    | { controller: AbortController; done: Promise<void> }
    | undefined;
  let pendingPrefetch = linksOf ? prefetchedLinks : undefined;

  const typeFilter = {
    type: AdvancedFilterTypes.Type,
    value: config.entityType,
    match_exact: true,
  } as AdvancedFilterInput;

  const linkedKeys = (): string[] => {
    const relations = linksOf?.value?.relationValues?.[config.relationType];
    return Array.isArray(relations)
      ? relations.map((relation: Relation) => relation.key)
      : [];
  };

  const linksFilter = (): AdvancedFilterInput => {
    if (config.relationFilter) {
      const filter = { ...omitDeep(config.relationFilter, "__typename") };
      if (typeof filter.value === "string" && filter.value.startsWith("$"))
        filter.value =
          extractValueFromObject(linksOf?.value, filter.value.slice(1)) ?? [];
      return filter;
    }
    if (config.fromRelationType)
      return {
        type: AdvancedFilterTypes.Selection,
        key: [`elody:1|relations.${config.fromRelationType}.key`],
        value: [formId],
        match_exact: true,
      };
    return {
      type: AdvancedFilterTypes.Selection,
      key: "identifiers",
      value: linkedKeys(),
      match_exact: true,
    };
  };

  const filterValue = (filter: any, searchValue?: string) => {
    if (formId && filter.value?.includes?.("$")) {
      const relationType = filter.value.replace("$", "");
      return resolveFormVariable(
        getForm(formId)?.values.relationValues?.[relationType],
        filter.value,
        filter.returnIdAtIndex ?? 0,
      );
    }
    return searchValue && filter.value === "*" ? searchValue : filter.value;
  };

  const toFilterInputs = (
    filters: AdvancedFilterInput[],
    searchValue?: string,
  ): AdvancedFilterInput[] =>
    filters.map((filter: any) => {
      const input: any = {
        type: filter.type,
        key: filter.key,
        value: filterValue(filter, searchValue),
        match_exact: filter.match_exact,
        item_types: filter.item_types || [],
      };
      if (filter.operator) input.operator = filter.operator;
      if (filter.lookup) {
        const { from, local_field, foreign_field, as } = filter.lookup;
        input.lookup = { from, local_field, foreign_field, as };
      }
      return input;
    });

  const applyOrder = () => {
    if (!config.orderByKey) return;
    setSortOrder(true);
    setSortKey(config.orderByKey);
  };

  const run = (): Promise<void> => {
    inFlight?.controller.abort();
    const controller = new AbortController();
    loading.value = true;
    const done = getEntities(undefined, controller.signal)
      .catch((error: any) => {
        if (error?.name !== "AbortError")
          console.error("Request failed:", error);
      })
      .then(() => {
        if (inFlight?.controller !== controller) return;
        inFlight = undefined;
        loading.value = false;
      });
    inFlight = { controller, done };
    return done;
  };

  const takePrefetchedLinks = async (): Promise<boolean> => {
    if (!pendingPrefetch) return false;
    const prefetch = pendingPrefetch;
    loading.value = true;
    const links = await prefetch().catch(() => null);
    pendingPrefetch = undefined;
    if (!links) return false;
    entities.value = links as typeof entities.value;
    loading.value = false;
    return true;
  };

  const load = async (): Promise<void> => {
    if (await takePrefetchedLinks()) return;
    if (inFlight) return inFlight.done;

    const filters = linksOf
      ? [
          ...toFilterInputs(config.linksFilters).filter(isTypeFilter),
          linksFilter(),
        ]
      : config.optionsFilters.length > 0
        ? toFilterInputs(config.optionsFilters)
        : [typeFilter];
    const filteredType = filters.find(
      ({ type }) => type === AdvancedFilterTypes.Type,
    )?.value;

    setIsSearchLibrary(false);
    setAdvancedFilters(filters);
    setsearchInputType(SearchInputType.AdvancedInputType);
    setEntityType((filteredType || config.entityType) as Entitytyping);
    if (linksOf) setLimit(Math.max(DEFAULT_LIMIT, linkedKeys().length));
    applyOrder();
    return run();
  };

  const search = async (searchValue: string = ""): Promise<void> => {
    let filters: AdvancedFilterInput[];
    if (config.optionsFilters.length > 0)
      filters = toFilterInputs(config.optionsFilters, searchValue);
    else if (
      !config.searchFilter ||
      Object.values(config.searchFilter).includes(null)
    )
      return;
    else
      filters = searchValue
        ? [typeFilter, { ...config.searchFilter, value: searchValue }]
        : [typeFilter];

    setAdvancedFilters(filters);
    applyOrder();
    return run();
  };

  const options = computed<DropdownOption[]>(() =>
    entities.value.map((entity) => {
      const { label, secondaryLabel } = getOptionLabelParts(
        entity.intialValues,
        config.labelKeys,
        locale.value,
      );
      return {
        icon: DamsIcons.NoIcon,
        label: stripHighlightTags(
          label ??
            resolveTranslationLabel(
              getEntityTitle(entity) as unknown as string | TranslationEntry[],
              locale.value,
            ),
        ),
        secondaryLabel: stripHighlightTags(secondaryLabel),
        value: entity.id,
      };
    }),
  );

  return { load, search, options, count: totalEntityCount, loading };
};

export type RelationQuery = ReturnType<typeof useRelationQuery>;
export type RelationQueries = {
  options: RelationQuery;
  links: RelationQuery;
  lookup: RelationQuery;
};
