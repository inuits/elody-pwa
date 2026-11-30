<template>
  <div
    :id="railId"
    data-cy="filter-base"
    role="complementary"
    :aria-label="t('filters.filter')"
    class="relative bg-background-light w-full"
    :class="inPane ? '' : isExpanded ? 'rounded-t' : 'rounded-card'"
    @keydown.enter="applyFilters(true)"
  >
    <!-- the band's Filters button (F1); in place when no band asks for it -->
    <Teleport defer :to="toggleTarget || 'body'" :disabled="!toggleTarget">
      <FiltersToggle
        :active-count="activeFilterCount"
        :expanded="!!expandFilters && !simpleSearchActive"
        :controls="railId"
        :saved-search-title="appliedSavedSearch?.title"
        :saved-search-modified="
          !!appliedSavedSearch &&
          savedSearchIsModified(appliedSavedSearch.value, filters)
        "
        @toggle="() => emit('expandFilters', expandFilters)"
        @clear-saved-search="() => (clearAllActiveFilters = true)"
      />
    </Teleport>
    <!-- in the pane the Filters button heads the column instead -->
    <FiltersHeader
      v-if="!inPane"
      :active-count="activeFilterCount"
      :expanded="!!expandFilters"
      :simple-search-active="simpleSearchActive"
      :saved-search-title="appliedSavedSearch?.title"
      :saved-search-modified="
        !!appliedSavedSearch &&
        savedSearchIsModified(appliedSavedSearch.value, filters)
      "
      @toggle="() => emit('expandFilters', expandFilters)"
      @clear-saved-search="() => (clearAllActiveFilters = true)"
    />

    <div
      v-if="!simpleSearchActive"
      :class="[
        'w-full rounded-b bg-background-light',
        { hidden: !expandFilters },
        {
          'scrollable border-x border-b border-border-panel rounded-b-card':
            expandFilters && !inPane,
        },
      ]"
    >
      <div v-if="expandFilters" class="p-4 sticky top-0 bg-surface z-10">
        <!-- Catalogue FilterActionBar: small "Clear all ×" + full-width
             primary "Apply filter(s)". -->
        <div class="flex gap-1.5 pb-4">
          <BaseButtonNew
            data-cy="filters-clear-button"
            class="!w-auto shrink-0"
            :label="t('filters.clear')"
            :icon="DamsIcons.Cross"
            button-style="secondary"
            button-size="sm"
            @click="() => (clearAllActiveFilters = true)"
          />
          <BaseButtonNew
            data-cy="filters-search-button"
            class="flex-1"
            :label="t('filters.apply')"
            button-style="primary"
            button-size="sm"
            @click="applyFilters(true)"
          />
        </div>
        <ContextMenuActionsShell
          v-if="
            hasSavedSearch &&
            enableSaveSearchFilters &&
            auth.isAuthenticated.value === true
          "
          class="!justify-start !pl-0 pb-4"
          :has-promoted-actions="false"
          :has-overflow-actions="true"
          :trigger-label="t('saved-searches.title')"
        >
          <template #overflow>
            <saved-searches
              :active-filters="filters"
              :has-active-filters="activeFilterCount > 0"
              :entityType="entityType"
              @filterDeleted="() => (clearAllActiveFilters = true)"
              :route="route"
            />
          </template>
        </ContextMenuActionsShell>
        <div>
          <BaseInputAutocomplete
            v-if="addFilterOptions.length > 0"
            v-model="displayedFilterOptions"
            :options="addFilterOptions"
            :placeholder="t('filters.add-filter')"
            autocomplete-style="defaultWithBorder"
          />
        </div>
      </div>

      <div v-if="matchers.length > 0" v-show="expandFilters">
        <FiltersListItem
          v-for="filter in displayedFilters"
          :key="filter.advancedFilter.key || ''"
          :filter="filter"
          :matchers="
            getMatchers(
              filter.advancedFilter.matchersType || filter.advancedFilter.type,
            )
          "
          :getNormalizedActiveFilters="getNormalizedFiltersForApi"
          :clear-all-active-filters="clearAllActiveFilters"
          :refetch-filter-options="fetchEntities"
          @activate-filter="handleActivateFilter"
          @deactivate-filter="
            (key, forceApply = false) => {
              deactivateFilter(key);
              if (forceApply) applyFilters(true);
            }
          "
        />
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { RouteLocationNormalizedLoaded } from "vue-router";
import {
  type Entitytyping,
  type EntitySubelement,
  type AdvancedFilter,
  type AdvancedFilterInput,
  type AdvancedFilters,
  type DropdownOption,
  type Matchers,
  type GetFilterMatcherMappingQuery,
  ContextMenuGeneralActionEnum,
  FilterMatchers,
} from "@/generated-types/queries";
import {
  DamsIcons,
  GetFilterMatcherMappingDocument,
} from "@/generated-types/queries";
import { useStateManagement } from "@/composables/useStateManagement";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import ContextMenuActionsShell from "@/components/ContextMenuActionsShell.vue";
import BaseInputAutocomplete from "@/components/base/BaseInputAutocomplete.vue";
import FiltersListItem from "@/components/filters/FiltersListItem.vue";
import FiltersHeader from "@/components/filters/FiltersHeader.vue";
import FiltersToggle from "@/components/filters/FiltersToggle.vue";
import { savedSearchIsModified } from "@/components/filters/savedSearchIsModified";
import SavedSearches from "@/components/SavedSearches.vue";
import { useEditMode } from "@/composables/useEdit";
import { apolloClient } from "@/main";
import { computed, onMounted, ref, watch, inject, useId, type Ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  type SavedSearchType,
  useSaveSearchHepler,
} from "@/composables/useSaveSearchHepler";
import { auth } from "@/main";
import { useFiltersBaseNew } from "@/composables/useFiltersBaseNew";
import { usableFilters } from "@/composables/filters/useFilterState";
import { useFormHelper } from "@/composables/useFormHelper";
import EventBus from "@/EventBus";
import { useImport } from "@/composables/useImport";
import { DateTime } from "luxon";
import { appliedFilterPaths, trackUsage } from "@/analytics/usageAnalytics";

export type FiltersBaseAPI = {
  initializeAndActivateNewFilter: (
    advancedFilters: AdvancedFilters,
    value: any,
  ) => void;
  removeFilterFromList: (key: string) => void;
  getNormalizedFiltersForApi: () => AdvancedFilterInput[];
  getHiddenFiltersForApi: () => AdvancedFilterInput[];
  getFilterDefinitions: () => AdvancedFilter[];
};

export type StandardMatcherCategory =
  | "text"
  | "date"
  | "number"
  | "selection"
  | "boolean"
  | "geo"
  | "type";

export type FilterMatcherMap = {
  [K in StandardMatcherCategory]?: Matchers[];
} & {
  [key: string]: Matchers[];
};

const props = withDefaults(
  defineProps<{
    expandFilters?: boolean;
    // selector of the band spot the Filters button teleports to
    toggleTarget?: string;
    // rendered inside the results panel's FiltersPane
    inPane?: boolean;
    manipulationQuery: object | undefined;
    parentEntityIdentifiers?: string[];
    route: RouteLocationNormalizedLoaded;
    setAdvancedFilters: () => void;
    enableSaveSearchFilters: boolean;
    entityType: Entitytyping;
    shouldUseStateForRoute: boolean;
    filtersNeedContext?: EntitySubelement[];
    predefinedFilters: AdvancedFilterInput[];
    additionalDefaultFiltersEnabled?: boolean;
    onRegisterApi?: (api: FiltersBaseAPI) => void;
    simpleSearchActive?: boolean;
  }>(),
  {
    parentEntityIdentifiers: () => [],
    enableSaveSearchFilters: true,
    shouldUseStateForRoute: true,
    filtersNeedContext: undefined,
    additionalDefaultFiltersEnabled: false,
    onRegisterApi: undefined,
    expandFilters: false,
    toggleTarget: undefined,
    inPane: false,
    simpleSearchActive: false,
  },
);

const emit = defineEmits<{
  (
    event: "filterMatcherMappingPromise",
    filterMatcherMappingPromise: (entityType: Entitytyping) => Promise<void>,
  ): void;
  (
    event: "advancedFiltersPromise",
    advancedFiltersPromise: (entityType: Entitytyping) => Promise<void>,
  ): void;
  (
    event: "applyFilters",
    advancedFilterInputs: AdvancedFilterInput[],
    stateSaved: boolean,
    force: boolean,
  ): void;
  (event: "expandFilters", expandFilters: boolean): void;
}>();

const railId = useId();
const clearAllActiveFilters = ref<boolean>(false);
const fetchEntities = ref<boolean>(false);
const displayedFilterOptions = ref<DropdownOption[]>([]);
const lastActiveFilter = ref<SavedSearchType | undefined>(undefined);
const matchers = ref<DropdownOption[]>([]);
const filterMatcherMapping = ref<FilterMatcherMap>({
  text: [],
  date: [],
  number: [],
  selection: [],
  boolean: [],
  type: [],
});
const { getStateForRoute, updateStateForRoute } = useStateManagement();
const { loadDocument } = useImport();
const { isSaved } = useEditMode();
const { t } = useI18n();
const {
  setActiveFilter: setActiveSavedFilter,
  getActiveFilter,
  getLastUsedFilterForRoute,
  addNewSavedFilterToLastUsedFiltersForRoute,
  addLastUsedFilterToStateForRoute,
} = useSaveSearchHepler();
const {
  filters,
  rawFilters,
  activeFilterCount,
  displayedFilters,
  initializeFilters,
  initializeNewAdvancedFilters,
  createFilterInput,
  transformFilterInputIntoAdvancedFilters,
  getNormalizedFiltersForApi,
  setVariables,
  activateFilter,
  deactivateFilter,
  removeFilterFromList,
  resetFilters,
  getHiddenFiltersForApi,
} = useFiltersBaseNew();

const isResolveOptionIdsFilter = (key: string | string[]) =>
  filters.value
    .find(
      (filter) =>
        JSON.stringify(filter.advancedFilter.key) === JSON.stringify(key),
    )
    ?.advancedFilter.advancedFilterInputForRetrievingOptions?.some(
      (input) => input.resolveDefaultValueToOptionIds,
    );

const handleActivateFilter = (
  key: string | string[],
  input: any,
  matcher?: DropdownOption,
) => {
  activateFilter(key, input, matcher);
  if (isResolveOptionIdsFilter(key)) applyFilters(true);
};

const config = inject("config") as any;
const parentEntity: any = inject("ParentEntityProvider", undefined);
const filterVariables = inject<Ref<Record<string, unknown> | undefined>>(
  "FilterVariables",
  ref(undefined),
);
const isPreviewElement: boolean = inject("IsPreviewElement", false);
const hasSavedSearch = config.features.savedSearch?.enabled ?? false;

const addFilterOptions = computed(() =>
  filters.value
    .filter((filter) => !filter.advancedFilter.isDisplayedByDefault)
    .filter((filter) => !filter.advancedFilter.hidden)
    .filter((filter) => filter.advancedFilter.label)
    .map((filter) => {
      return {
        label: t(filter.advancedFilter.label || ""),
        value: t(filter.advancedFilter.label || ""),
      };
    }),
);

const selectedSavedFilter = computed(() => {
  return getActiveFilter();
});
// The saved search whose filters are applied, shown as the header chip.
const appliedSavedSearch = computed(() =>
  auth.isAuthenticated.value === true
    ? selectedSavedFilter.value || lastActiveFilter.value
    : undefined,
);

// fetched even when predefined filters are present: those only narrow the
// custom query's own filters, which stay user-editable and need matchers to
// be displayed at all
const filterMatcherMappingPromise = async () => {
  return apolloClient
    .query<GetFilterMatcherMappingQuery>({
      query: GetFilterMatcherMappingDocument,
      fetchPolicy: "no-cache",
    })
    .then((result) => {
      filterMatcherMapping.value = normalizeMatchersForType(
        result.data.FilterMatcherMapping as FilterMatchers[],
      );
      handleFilterMatcherMapping(filterMatcherMapping.value);
    });
};

const normalizeMatchersForType = (
  filterMatchers: FilterMatchers[],
): FilterMatcherMap => {
  return filterMatchers.reduce((acc: FilterMatcherMap, current) => {
    const { key, matchers } = current;
    acc[key] = matchers as Matchers[];
    return acc;
  }, {});
};

const getMatchers = (type: keyof FilterMatcherMap) => {
  return matchers.value.filter((option) =>
    filterMatcherMapping.value[type].includes(option.value),
  );
};

const advancedFiltersPromise = async (entityType: Entitytyping) => {
  if (props.predefinedFilters && props.predefinedFilters.length > 0) {
    // predefined filters narrow a custom query's own (hidden) filters,
    // they do not replace them — fetch those too so both apply
    if (props.manipulationQuery?.filtersDocument) {
      try {
        rawFilters.value = await fetchEntityFilters({
          queryDocument: props.manipulationQuery.filtersDocument,
          entityType,
        });
      } catch (error) {
        console.error("Failed to fetch advanced filters:", error);
      }
    }
    await handlePredefinedAdvancedFilters();
    return;
  }

  const queue = [
    fetchEntityFilters({
      queryDocument: props.manipulationQuery?.filtersDocument,
      entityType,
    }),
    ...(props.additionalDefaultFiltersEnabled
      ? [
          fetchEntityFilters({
            queryDocument: undefined,
            entityType,
          }),
        ]
      : []),
  ];

  try {
    const result = await Promise.all(queue);
    rawFilters.value = Object.assign({}, ...result);

    await handleAdvancedFilters();
  } catch (error) {
    console.error("Failed to fetch advanced filters:", error);
  }
};

const determineFilterQuery = async (queryDocument: string): Promise<any> => {
  if (queryDocument) return queryDocument;
  const queryName = (props.route?.meta?.queries as any)?.getFilters;
  const document = queryName ? await loadDocument(queryName) : undefined;
  return document ?? (await loadDocument("GetAdvancedFilters"));
};

const fetchEntityFilters = async ({
  queryDocument,
  entityType,
}: {
  queryDocument?: any;
  entityType: Entitytyping;
}): Promise<AdvancedFilters> => {
  const variables = buildFilterVariables(entityType);

  const result = await apolloClient.query({
    query: await determineFilterQuery(queryDocument),
    variables,
    fetchPolicy: "no-cache",
    notifyOnNetworkStatusChange: true,
  });

  return result.data?.EntityTypeFilters?.advancedFilters;
};

const buildFilterVariables = (entityType: Entitytyping) => {
  const variables: Record<string, any> = { entityType };

  if (props.filtersNeedContext) {
    variables.context = getContextValues();
  }

  return variables;
};

const handleFilterMatcherMapping = (filterMatcherMapping: FilterMatcherMap) => {
  const matcherSet = new Set<string>();
  Object.values(filterMatcherMapping).forEach((matcherArray) => {
    if (typeof matcherArray !== "string") {
      for (const matcher of matcherArray) {
        matcherSet.add(matcher);
      }
    }
  });

  matchers.value = Array.from(matcherSet).map((matcher) => {
    return {
      icon: DamsIcons.NoIcon,
      label: t(`filters.matcher-labels.${matcher}`),
      value: matcher,
    };
  });
};

const getContextValues = () => {
  const formId = inject("entityFormData")?.id;
  if (!formId) return;

  const formValues = useFormHelper().getForm(id)?.values;
  return props.filtersNeedContext?.map(
    (contextItem) => formValues[contextItem],
  );
};

const handleAdvancedFilters = () => {
  filters.value = [];

  if (!rawFilters.value) return;

  const shouldUseState =
    props.shouldUseStateForRoute &&
    props.route.name !== "SingleEntity" &&
    !isPreviewElement;

  const { filtersToUse, fromState } = getFiltersFromState(shouldUseState);
  if (!filtersToUse) return;

  initializeFilters({
    advancedFilters: filtersToUse,
    fromState,
  });

  if (shouldUseState && !fromState) {
    saveFiltersToState();
  }

  applyFilters();
};

const handlePredefinedAdvancedFilters = async () => {
  const advancedFilters = {
    ...(rawFilters.value ?? {}),
    ...transformFilterInputIntoAdvancedFilters(props.predefinedFilters),
  };

  await initializeFilters({
    advancedFilters,
    fromState: false,
  });

  applyFilters();
  return true;
};

const getFiltersFromState = (shouldUseState: boolean) => {
  if (!shouldUseState) {
    return {
      filtersToUse: rawFilters.value,
      fromState: false,
    };
  }

  const state = getStateForRoute(props.route);
  const cachedFilters = state?.filterListItems;
  if (!cachedFilters?.length || !rawFilters.value) {
    return {
      filtersToUse: rawFilters.value,
      fromState: false,
    };
  }

  const cachedByKey = new Map(
    cachedFilters.map((item) => [
      JSON.stringify(item.advancedFilter?.key),
      item,
    ]),
  );
  const filtersToUse = usableFilters(rawFilters.value)
    .map((filter) => {
      const cached = cachedByKey.get(JSON.stringify(filter.key));
      return cached
        ? { ...cached, advancedFilter: filter }
        : {
            isActive: filter.hidden || filter.defaultValue !== undefined,
            isDisplayed: filter.isDisplayedByDefault ?? false,
            advancedFilter: filter,
            inputFromState: createFilterInput(filter),
            selectedMatcher: undefined,
          };
    });

  return { filtersToUse, fromState: true };
};

const saveFiltersToState = () => {
  updateStateForRoute(props.route, {
    filterListItems: JSON.parse(JSON.stringify(filters.value)),
  });
};

const applyFilters = (saveState = false, force = true) => {
  if (saveState && props.shouldUseStateForRoute) saveFiltersToState();
  // saveState: the user applied them (enter, the apply button), not a restore
  if (saveState) {
    const paths = appliedFilterPaths(getNormalizedFiltersForApi());
    trackUsage("filters_applied", { filters: paths.join(","), count: paths.length });
  }

  emit("applyFilters", getNormalizedFiltersForApi(), saveState, force);

  if (force) {
    fetchEntities.value = true;
    setTimeout(() => (fetchEntities.value = false), 50);
  }
};

const isExpanded = computed<boolean>(
  () => props.expandFilters && !props.simpleSearchActive,
);

const toggleDisplayedFilters = () => {
  filters.value.forEach((filter) => {
    filter.isDisplayed =
      displayedFilterOptions.value
        .map((option) => option.label)
        .includes(t(filter.advancedFilter.label || "")) ||
      !!filter.advancedFilter.isDisplayedByDefault;
  });
};

const initializeAndActivateNewFilter = (
  advancedFilters: AdvancedFilters,
  value: any,
) => {
  initializeNewAdvancedFilters(advancedFilters);
  usableFilters(advancedFilters).forEach((advancedFilter) => {
    activateFilter(advancedFilter.key, value);
  });
  applyFilters(false);
};

onMounted(async () => {
  if (props.onRegisterApi) {
    props.onRegisterApi({
      initializeAndActivateNewFilter: initializeAndActivateNewFilter,
      removeFilterFromList: removeFilterFromList,
      getNormalizedFiltersForApi: getNormalizedFiltersForApi,
      getHiddenFiltersForApi: getHiddenFiltersForApi,
      getFilterDefinitions: () =>
        filters.value.map((filter) => filter.advancedFilter),
    });
  }
  emit("filterMatcherMappingPromise", filterMatcherMappingPromise);
  emit("advancedFiltersPromise", advancedFiltersPromise);
  lastActiveFilter.value = getLastUsedFilterForRoute(props.route);
  updateFilterVariables();
});

const updateFilterVariables = () => {
  setVariables({
    parentIds: props.parentEntityIdentifiers,
    entityType: props.entityType,
    routeEntityType: props.route?.meta?.entityType as string | undefined,
    entity: parentEntity?.value || parentEntity,
    dateToday: DateTime.now().toISO(),
    ...filterVariables.value,
  });
};

if (props.parentEntityIdentifiers.length > 0)
  watch(
    () => isSaved.value,
    () => {
      if (isSaved.value) {
        applyFilters();
      }
    },
  );
watch(displayedFilterOptions, () => toggleDisplayedFilters());
watch(clearAllActiveFilters, () => {
  if (clearAllActiveFilters.value) {
    clearAllFilters({ saveState: true, clearSavedFilter: true });
  }
});

watch(selectedSavedFilter, () => {
  if (!selectedSavedFilter.value) {
    addLastUsedFilterToStateForRoute(props.route, undefined);
    lastActiveFilter.value = undefined;
    return clearAllFilters({ saveState: false, clearSavedFilter: false });
  }

  initializeFilters({
    advancedFilters: selectedSavedFilter.value.value,
    fromState: true,
  });

  addNewSavedFilterToLastUsedFiltersForRoute(
    props.route,
    selectedSavedFilter.value,
  );
  addLastUsedFilterToStateForRoute(props.route, selectedSavedFilter.value);
  lastActiveFilter.value = selectedSavedFilter.value;

  applyFilters(true);
});

watch(
  () => props.entityType,
  () => {
    setActiveSavedFilter(null);
    lastActiveFilter.value = getLastUsedFilterForRoute(props.route);
  },
);

watch(
  () => parentEntity,
  () => {
    updateFilterVariables();
    handleAdvancedFilters();
  },
  { deep: true },
);

const clearAllFilters = async ({
  saveState = false,
  clearSavedFilter = false,
}: {
  saveState: boolean;
  clearSavedFilter?: boolean;
}) => {
  let displayedFilterOption: DropdownOption | undefined = {
    label: "",
    value: "",
  };
  while (displayedFilterOption !== undefined)
    displayedFilterOption = displayedFilterOptions.value.pop();
  toggleDisplayedFilters();

  await resetFilters();

  setTimeout(() => (clearAllActiveFilters.value = false), 50);

  if (clearSavedFilter) {
    setActiveSavedFilter(null);
    lastActiveFilter.value = undefined;
    addLastUsedFilterToStateForRoute(props.route, undefined);
  }

  applyFilters(saveState);
};

EventBus.on(ContextMenuGeneralActionEnum.SetPrimaryMediafile, async () => {
  updateFilterVariables();
  handleAdvancedFilters();
});
EventBus.on(ContextMenuGeneralActionEnum.SetPrimaryThumbnail, async () => {
  updateFilterVariables();
  handleAdvancedFilters();
});
</script>

<style>
.scrollable {
  overflow-y: auto;
  height: 70vh;
}
</style>
