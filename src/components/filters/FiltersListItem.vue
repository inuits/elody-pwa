<template>
  <div v-show="!filter.advancedFilter.hidden">
    <FiltersListItemHeader
      :is-active="filter.isActive"
      :label="filterLabel"
      :tooltip="filter.advancedFilter.tooltip"
      :tooltip-text="tooltipText"
      :open="isOpen"
      @toggle="toggleOpen"
    />

    <FiltersListItemPanel
      v-show="isOpen"
      :matchers="filterMatchers"
      :selected-matcher="selectedMatcher"
      :default-label="matcherDefaultLabel"
      :stacked="!!matcherComponentRef?.rendersList"
      :active="filter.isActive"
      @update:selected-matcher="updateSelectedMatcher"
      @reset="resetFilter"
    >
      <component
        v-if="selectedMatcher"
        ref="matcherComponentRef"
        :is="matcherComponent"
        :filter="filter"
        :last-typed-value="lastTypedValue"
        :is-open="isOpen"
        :getNormalizedActiveFilters="getNormalizedActiveFilters"
        :refetchFilterOptions="refetchFilterOptions || clearAllActiveFilters"
        @new-input-value="updateLastTypedValue"
        @filter-options="updateFilterOptions"
        @updateValue="updateFilterValue"
      />
    </FiltersListItemPanel>
  </div>
</template>

<script lang="ts" setup>
import type { FilterListItem } from "@/composables/useStateManagement";
import type { DropdownOption } from "@/generated-types/queries";
import { AdvancedFilterTypes, Matchers } from "@/generated-types/queries";
import {
  useBulkOperations,
  BulkOperationsContextEnum,
} from "@/composables/useBulkOperations";
import { computed, markRaw, onBeforeMount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { dequal as isEqual } from "dequal";
import FiltersListItemPanel from "@/components/filters/FiltersListItemPanel.vue";
import FiltersListItemHeader from "@/components/filters/FiltersListItemHeader.vue";

interface Props {
  filter: FilterListItem;
  matchers: DropdownOption[];
  clearAllActiveFilters: boolean;
  getNormalizedActiveFilters: () => any;
  refetchFilterOptions: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (
    e: "activateFilter",
    key: string | string[],
    input: any,
    matcher?: DropdownOption,
  ): void;
  (e: "deactivateFilter", key: string, forceApply?: boolean): void;
}>();

const { t } = useI18n();
const { dequeueItemForBulkProcessing } = useBulkOperations();
const isOpen = ref(props.filter.isActive);
const matcherComponent = ref();
const selectedMatcher = ref<string>();
const filterOptions = ref<string[]>([]);
const lastTypedValue = ref<string>("");
const matcherComponentRef = ref();

const filterLabel = computed(() => t(props.filter.advancedFilter.label || ""));
const tooltipText = computed(() =>
  t(`tooltip.advancedFilterTypes.${props.filter.advancedFilter.type}`),
);
const filterMatchers = computed(() => {
  const { allowedMatchers, matcherLabels } = props.filter.advancedFilter;

  const base = allowedMatchers
    ? props.matchers.filter((matcher: DropdownOption) =>
        allowedMatchers.includes(matcher.value),
      )
    : props.matchers;

  if (!matcherLabels?.length) return base;

  return base.map((matcher: DropdownOption) => {
    const override = matcherLabels.find((o) => o.matcher === matcher.value);
    return override ? { ...matcher, label: t(override.label) } : matcher;
  });
});
const matcherDefaultLabel = computed(() =>
  t("filters.matcher-labels.select-filter-type"),
);
// A saved filter can hold a matcher the filter no longer allows, e.g. "has no
// value" on a field that became required.
const defaultMatcher = computed(() => {
  const savedMatcher = props.filter.selectedMatcher;
  const allowedMatchers = props.filter.advancedFilter.allowedMatchers;
  const isStillAllowed =
    !allowedMatchers || allowedMatchers.includes(savedMatcher);
  return savedMatcher && isStillAllowed ? savedMatcher : getDefaultMatcher();
});

const isNeutralMatcher = computed(() =>
  [Matchers.AnyMatcher, Matchers.NoneMatcher].includes(selectedMatcher.value),
);

const loadMatcher = async () => {
  if (!selectedMatcher.value) return;

  try {
    const matcher = selectedMatcher.value;

    const module = await import(`@/components/filters/matchers/${matcher}.vue`);
    matcherComponent.value = markRaw(module.default);
  } catch (e) {
    console.error(`Matcher '${selectedMatcher.value}' could not be loaded`, e);
  }
};

const getDefaultMatcher = (): string | undefined => {
  const defaultMatchers: { [type: string]: string } = {
    [AdvancedFilterTypes.Selection]: Matchers.ExactAutoCompleteMatcher,
    [AdvancedFilterTypes.Text]: Matchers.ContainsMatcher,
    [AdvancedFilterTypes.Boolean]: Matchers.ExactInputMatcher,
    [AdvancedFilterTypes.Date]: Matchers.ExactInputMatcher,
    [AdvancedFilterTypes.Number]: Matchers.ExactInputMatcher,
  };

  if (props.filter.advancedFilter.defaultMatcher) {
    return props.filter.advancedFilter.defaultMatcher;
  }

  const matcherName = defaultMatchers[props.filter.advancedFilter.type];
  return props.matchers.find((m) => m.value === matcherName)?.value;
};

const updateSelectedMatcher = (matcher: string) => {
  selectedMatcher.value = matcher;
};

const resetFilter = () => {
  lastTypedValue.value = "";
  emit("deactivateFilter", props.filter.advancedFilter.key, true);

  if (matcherComponentRef.value) {
    matcherComponentRef.value.reset();
  }

  const defaultMatcherValue = getDefaultMatcher();

  const shouldUpdateToDefault =
    defaultMatcherValue && defaultMatcherValue !== selectedMatcher.value;

  if (isNeutralMatcher.value || shouldUpdateToDefault) {
    selectedMatcher.value = defaultMatcherValue;
    return;
  }
};

const updateLastTypedValue = (value: string) => {
  lastTypedValue.value = value;
};

const updateFilterOptions = (options: string[]) => {
  filterOptions.value = options;
  options.forEach((option) =>
    dequeueItemForBulkProcessing(
      BulkOperationsContextEnum.FilterOptions,
      option,
    ),
  );
};

const toggleOpen = () => {
  isOpen.value = !isOpen.value;
};

watch(selectedMatcher, async (newVal, oldVal) => {
  if (oldVal !== undefined) {
    emit("deactivateFilter", props.filter.advancedFilter.key);
  }

  if (newVal) {
    await loadMatcher();
  }
});

watch(
  () => props.filter.isActive,
  (isActive) => {
    if (isActive) isOpen.value = true;
  },
)

// Only a single text value fits the text-input matchers; the wildcard of
// "has (no) value" is not something the user typed.
const rememberValueForNextMatcher = (value: unknown) => {
  if (isNeutralMatcher.value) return;
  const text = Array.isArray(value)
    ? value.length === 1
      ? value[0]
      : ""
    : value;
  if (typeof text === "string") updateLastTypedValue(text);
};

const updateFilterValue = (value: unknown) => {
  rememberValueForNextMatcher(value);
  if (isEqual(value, props.filter.inputFromState?.value)) return;

  const isEmpty =
    value === "" ||
    value === null ||
    value === undefined ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" &&
      value !== null &&
      Object.keys(value).length === 0);

  if (isEmpty) {
    emit("deactivateFilter", props.filter.advancedFilter.key);
  } else {
    emit(
      "activateFilter",
      props.filter.advancedFilter.key,
      value,
      selectedMatcher.value,
    );
  }
};

watch(
  () => props.clearAllActiveFilters,
  (shouldClear) => {
    if (shouldClear) {
      isOpen.value = false;
      resetFilter();
    }
  },
);

onBeforeMount(() => {
  if (defaultMatcher.value && !selectedMatcher.value) {
    selectedMatcher.value = defaultMatcher.value;
    loadMatcher();
  }
});
</script>
