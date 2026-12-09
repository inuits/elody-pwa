import type {
  Entity,
  Entitytyping,
  AdvancedFilterInput,
  BaseEntity,
  DropdownOption,
} from "@/generated-types/queries";
import {
  AdvancedFilterTypes,
  DamsIcons,
  SearchInputType,
} from "@/generated-types/queries";
import { computed, ref } from "vue";
import { useBaseLibrary } from "@/components/library/useBaseLibrary";
import type { ApolloClient } from "@apollo/client/core";
import {
  getEntityTitle,
  extractValueFromObject,
  isAbortError,
} from "@/helpers";
import { useFiltersBaseNew } from "@/composables/useFiltersBaseNew";
import type { TranslationEntry } from "@/composables/useMultilingualField";
import { apolloClient } from "@/main";
import { useImport } from "@/composables/useImport";
import { useI18n } from "vue-i18n";
import { getOptionLabelParts } from "@/composables/optionLabelParts";

type FilterOptionsMappingType = {
  label?: string;
  value?: string;
};

type LimitOptions = {
  optionsLimit?: number;
  facetsLimit?: number;
}

type InitOptions = {
  entityType: string | Entitytyping;
  filterOptionsMapping?: FilterOptionsMappingType;
  selectedOptions?: string[];
  parentEntity?: Entity;
  limitConfig?: LimitOptions;
  optionLabelKeys?: string[];
};

export const useFilterOptions = () => {
  const { loadDocument } = useImport();
  const { t, locale } = useI18n();
  const optionsLibrary = useBaseLibrary(apolloClient as ApolloClient<any>);
  const facetsLibrary = useBaseLibrary(apolloClient as ApolloClient<any>);

  const optionsFiltersManager = useFiltersBaseNew();
  const facetsFiltersManager = useFiltersBaseNew();

  const dropdownOptions = ref<DropdownOption[]>([]);
  const isLoading = ref<boolean>(false);
  const filterOptionsMapping = ref<FilterOptionsMappingType | undefined>(
    undefined,
  );
  const query = ref<any>();
  const entityType = ref<string | Entitytyping>("");
  const facetCounts = ref<Map<string, number>>(new Map());
  const hasFacets = ref<boolean>(false);
  const selectedOptions = ref<string[] | undefined>([]);
  const limitConfig = ref<LimitOptions | undefined>(undefined);
  const optionLabelKeys = ref<string[] | undefined>(undefined);

  const currentRequestId = ref(0);

  const init = async ({
    entityType: entityTypeToSet,
    filterOptionsMapping: filterOptionsMappingValue,
    selectedOptions: filterSelectedOptions,
    parentEntity,
    limitConfig: limitConfigValue,
    optionLabelKeys: optionLabelKeysValue,
  }: InitOptions) => {
    query.value = await loadDocument("GetFilterOptions");
    entityType.value = entityTypeToSet;
    optionsFiltersManager.setVariables({
      entityType: entityTypeToSet,
      entity: parentEntity,
    });
    facetsFiltersManager.setVariables({ entityType: entityTypeToSet });
    filterOptionsMapping.value = filterOptionsMappingValue;
    selectedOptions.value = filterSelectedOptions;
    limitConfig.value = limitConfigValue;
    optionLabelKeys.value = optionLabelKeysValue;
  };

  const getBaseOptions = async () => {
    const entityTypeToSet = optionsFiltersManager
      .getNormalizedFiltersForApi()
      .find((filter) => filter.type === AdvancedFilterTypes.Type)?.value;

    optionsLibrary.setAdvancedFilters(
      optionsFiltersManager.getNormalizedFiltersForApi(),
    );
    optionsLibrary.setsearchInputType(SearchInputType.AdvancedInputType);
    optionsLibrary.setEntityType(
      entityTypeToSet || (entityType.value as Entitytyping),
    );

    await optionsLibrary.getEntities(undefined);
    return optionsLibrary.entities.value || [];
  };

  const parseFacetsToCountMap = (rawFacets: any[]): Map<string, number> => {
    const countMap = new Map<string, number>();
    if (!Array.isArray(rawFacets)) return countMap;

    for (const facetGroup of rawFacets) {
      const facetEntries = Object.values(facetGroup)[0];
      if (Array.isArray(facetEntries)) {
        for (const entry of facetEntries) {
          if (entry._id && typeof entry.count === "number") {
            countMap.set(entry._id, entry.count);
          }
        }
      }
    }
    return countMap;
  };

  const optionIdsWithFacetResults = (
    counts: Map<string, number>,
  ): string[] | undefined => {
    if (filterOptionsMapping.value?.value) return undefined;
    const idsWithResults = [...counts]
      .filter(([, count]) => count > 0)
      .map(([id]) => id);
    return [...new Set([...idsWithResults, ...(selectedOptions.value ?? [])])];
  };

  const loadOptionsAndFacets = async (
    facetRequestFilters?: AdvancedFilterInput[],
    optionsOrderByKey?: string,
  ) => {
    const requestId = ++currentRequestId.value;
    isLoading.value = true;

    const fetchOptionsTask = async (
      onlyIds?: string[],
    ): Promise<BaseEntity[]> => {
      const filters = optionsFiltersManager.getNormalizedFiltersForApi();
      const entityTypeToSet = filters.find(
        (filter) => filter.type === AdvancedFilterTypes.Type,
      )?.value;

      await optionsLibrary.setAdvancedFilters(
        onlyIds
          ? [
              ...filters,
              {
                type: AdvancedFilterTypes.Selection,
                key: "id",
                value: onlyIds,
                match_exact: true,
              },
            ]
          : filters,
      );
      await optionsLibrary.setEntityType(
        entityTypeToSet || (entityType.value as Entitytyping),
      );
      const optionsLimit = onlyIds?.length ?? limitConfig.value?.optionsLimit;
      if (optionsLimit !== undefined) {
        await optionsLibrary.setLimit(optionsLimit);
      }
      optionsLibrary.setsearchInputType(SearchInputType.AdvancedInputType);
      if (optionsOrderByKey) {
        optionsLibrary.setSortOrder(true);
        optionsLibrary.setSortKey(optionsOrderByKey);
      }

      await optionsLibrary.getEntities(undefined);

      return optionsLibrary.entities.value || [];
    };

    const fetchFacetsTask = async (): Promise<any[]> => {
      if (!facetRequestFilters) return [];
      hasFacets.value = true;

      await facetsFiltersManager.initializeFilters({
        advancedFilters:
          facetsFiltersManager.transformFilterInputIntoAdvancedFilters(
            facetRequestFilters,
          ),
        fromState: false,
      });

      const entityTypeToSet = facetsFiltersManager
        .getNormalizedFiltersForApi({ ignoreFacets: false })
        .find((filter) => filter.type === AdvancedFilterTypes.Type)?.value;

      await facetsLibrary.setEntityType(entityTypeToSet);
      facetsLibrary.setsearchInputType(SearchInputType.AdvancedInputType);
      if (limitConfig.value?.facetsLimit !== undefined) {
        await facetsLibrary.setLimit(limitConfig.value.facetsLimit);
      }
      await facetsLibrary.setAdvancedFilters(
        facetsFiltersManager.getNormalizedFiltersForApi({
          ignoreFacets: false,
        }),
      );

      await facetsLibrary.getEntities(undefined);

      return facetsLibrary.facets.value;
    };

    try {
      const counts = parseFacetsToCountMap(await fetchFacetsTask());
      const onlyIds = facetRequestFilters
        ? optionIdsWithFacetResults(counts)
        : undefined;
      const fetchedEntities =
        onlyIds?.length === 0 ? [] : await fetchOptionsTask(onlyIds);

      if (requestId === currentRequestId.value) {
        optionsLibrary.entities.value = fetchedEntities;
        facetCounts.value = counts;
        isLoading.value = false;
      }
    } catch (error: any) {
      const isAborted = isAbortError(error);

      if (!isAborted && requestId === currentRequestId.value) {
        console.error("Failed to load options and facets:", error);
      }

      if (!isAborted) {
        isLoading.value = false;
      }
    }
  };

  const setFilters = async (newFilters: AdvancedFilterInput[]) => {
    await optionsFiltersManager.initializeFilters({
      advancedFilters:
        optionsFiltersManager.transformFilterInputIntoAdvancedFilters(
          newFilters,
        ),
      fromState: false,
    });
  };

  const getOptions = async () => {
    const result = await apolloClient.query({
      query: query.value,
      variables: {
        input: optionsFiltersManager
          .getNormalizedFiltersForApi()
          .map((filter) => ({
            ...filter,
            provide_value_options_for_key:
              filter.type !== AdvancedFilterTypes.Type,
          })),
        limit: 11,
        entityType: entityType.value,
      },
      fetchPolicy: "no-cache",
      notifyOnNetworkStatusChange: true,
    });
    return result.data.FilterOptions;
  };

  const isTranslationEntry = (
    item: unknown,
  ): item is { key?: string; value: string; lang: string } =>
    !!item && typeof item === "object" && "lang" in item && "value" in item;

  const isTranslationArray = (value: unknown): value is TranslationEntry[] =>
    Array.isArray(value) && value.some(isTranslationEntry);

  const resolveTranslatableValue = (value: unknown): unknown => {
    if (isTranslationEntry(value)) return value.value;

    if (isTranslationArray(value)) {
      const entries = value.filter(isTranslationEntry);
      const match = entries.find((entry) => entry.lang === locale.value);
      return (match ?? entries[0])?.value;
    }

    return value;
  };

  const translateOptionLabel = (label: string): string => {
    const translationKey = filterOptionsMapping.value?.translationKey;
    if (!translationKey || !label) return label;
    const key = translationKey.replace("$value", label);
    const translated = t(key);
    return translated !== key ? translated : label;
  };

  const getOptionFromEntity = (
    entity: BaseEntity,
    counts: Map<string, number>,
  ): DropdownOption => {
    const { label: labelPath = "", value: valuePath = "" } =
      filterOptionsMapping.value || {};

    const labelValue = resolveTranslatableValue(
      extractValueFromObject(entity, labelPath),
    ) as string | undefined;
    const valueValue = resolveTranslatableValue(
      extractValueFromObject(entity, valuePath),
    ) as string | undefined;

    const { label: configuredLabel, secondaryLabel } = getOptionLabelParts(
      entity.intialValues,
      optionLabelKeys.value,
      locale.value,
    );

    const baseOption: DropdownOption = {
      icon: DamsIcons.NoIcon,
      label:
        configuredLabel ||
        translateOptionLabel(getReadableProp(labelValue)) ||
        String(resolveTranslatableValue(getEntityTitle(entity)) ?? ""),
      value: getReadableProp(valueValue) || entity.id,
      ...(secondaryLabel && { secondaryLabel }),
    };

    if (hasFacets.value) {
      const count = counts.get(baseOption.value);
      baseOption.label = `${baseOption.label} (${count ?? 0})`;
    }

    return baseOption;
  };

  const flattenOptionValues = (value: unknown): unknown[] => {
    if (isTranslationEntry(value) || isTranslationArray(value)) {
      return [resolveTranslatableValue(value)];
    }

    if (Array.isArray(value)) {
      return value.flatMap(flattenOptionValues);
    }

    return [value];
  };

  const getOptionsFromArrayValue = (
    entity: BaseEntity,
    path: string,
    counts: Map<string, number>,
  ): DropdownOption[] => {
    const arrayValue = extractValueFromObject(entity, path);
    if (!Array.isArray(arrayValue)) {
      return [getOptionFromEntity(entity, counts)];
    }

    return flattenOptionValues(arrayValue)
      .map((item) => getReadableProp(item as any))
      .filter((label) => !!label)
      .map((label) => {
        const baseOption = {
          icon: DamsIcons.NoIcon,
          label: translateOptionLabel(label),
          value: label,
        };

        if (hasFacets.value) {
          const count = counts.get(baseOption.value);
          baseOption.label = `${baseOption.label} (${count ?? 0})`;
        }
        return baseOption;
      });
  };

  const updateSelectedOptions = (options: string[]) => {
    selectedOptions.value = options;
  };

  const setPredefinedOptions = (predefinedOptions: DropdownOption[]) => {
    dropdownOptions.value = predefinedOptions.map((option) => ({
      ...option,
      label: t(option.label),
    }));
  };

  const getReadableProp = (
    labelProp?: string | { label: string; formatter: string },
  ) => {
    if (!labelProp) return "";
    return typeof labelProp === "string" ? labelProp : labelProp.label;
  };

  const getOptionsForEntity = (entity: BaseEntity): DropdownOption[] => {
    const { label: labelPath = "", value: valuePath = "" } =
      filterOptionsMapping.value || {};

    const counts = facetCounts.value;

    if (labelPath === valuePath && labelPath) {
      const rawValue = extractValueFromObject(entity, labelPath);
      // A translation array is a single multilingual value, not a list of
      // distinct options — resolve it to one option for the active locale.
      if (isTranslationArray(rawValue)) {
        return [getOptionFromEntity(entity, counts)];
      }
      return getOptionsFromArrayValue(entity, labelPath, counts);
    }

    return [getOptionFromEntity(entity, counts)];
  };

  const options = computed<DropdownOption[]>(() => {
    const seen = new Set<string>();
    const opts =
      dropdownOptions.value?.length > 0
        ? dropdownOptions.value
        : optionsLibrary.entities.value
            ?.flatMap(getOptionsForEntity)
            .filter((opt) => {
              if (seen.has(opt.value)) return false;
              seen.add(opt.value);
              return true;
            }) || [];

    if (hasFacets.value) {
      return opts.filter((option) => {
        if (selectedOptions.value?.includes(option.value)) return true;

        const count = facetCounts.value.get(option.value);
        return typeof count === "number" && count > 0;
      });
    }

    return opts;
  });

  const loading = computed<boolean>(() => {
    return (
      isLoading.value ||
      optionsLibrary.entitiesLoading.value ||
      facetsLibrary.entitiesLoading.value
    );
  });

  return {
    init,
    setFilters,
    getOptions,
    getBaseOptions,
    loadOptionsAndFacets,
    updateSelectedOptions,
    setPredefinedOptions,
    entities: optionsLibrary.entities,
    entitiesLoading: optionsLibrary.entitiesLoading,
    options,
    dropdownOptions,
    loading,
  };
};
