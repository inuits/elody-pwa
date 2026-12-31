<template>
  <base-input-autocomplete
    v-show="
      selectedDropdownOptions.length > 0 ||
      isEditing ||
      mode === 'create' ||
      isLoading
    "
    :autocomplete-style="autocompleteStyle"
    :options="!disabled ? optionsQuery.options.value : selectedDropdownOptions"
    :relationType="relationType"
    :tags-are-links="!!linkEntityType"
    :select-type="selectType"
    :model-value="selectedDropdownOptions"
    :disabled="disabled"
    :labelled-by="labelledBy"
    :loading="isLoading"
    @search-change="debouncedGetAutocompleteOptions"
    @update:model-value="
      (value: DropdownOption[] | DropdownOption | undefined) => {
        if (value && !Array.isArray(value)) value = [value];
        handleSelect(value);
      }
    "
    :search-filter="
      (option: unknown) => {
        return option;
      }
    "
    :create-option-config="{
      canCreateOption,
      createPromptTranslationKey: 'actions.labels.create-entity-from-dropdown',
    }"
    :displayInputForTag="metadataOnRelationConfig?.enabled"
    :initial-tag-input-values="tagInputValues"
    @update:tag-input-values="
      (values: Map<string | number, string>) => (tagInputValues = values)
    "
    @add-option="handleCreatingFromTag"
    @handle-tag-click="handleTagClick"
  />
  <p
    v-show="
      selectedDropdownOptions.length === 0 &&
      !isEditing &&
      mode !== 'create' &&
      !isLoading
    "
    class="opacity-[var(--opacity-empty)]"
  >
    {{ emptyValueLabel }}
  </p>
</template>

<script lang="ts" setup>
import type {
  AdvancedFilterInput,
  DropdownOption,
  MetadataOnRelationFieldConfig,
} from "@/generated-types/queries";
import { EditStatus } from "@/generated-types/queries";
import type { InBulkProcessableItem } from "@/composables/useBulkOperations";
import BaseInputAutocomplete from "@/components/base/BaseInputAutocomplete.vue";
import {
  extractTagInputValuesFromRelations,
  mapDropdownOptionsToBulkProcessableItem,
} from "./mapDropdownOptionsToBulkProcessableItem";
import debounce from "lodash.debounce";
import { dequal as isEqual } from "dequal";
import useEntitySingle from "@/composables/useEntitySingle";
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  ref,
  unref,
  watch,
} from "vue";
import {
  getEntityIdFromRoute,
  getRouterLinkForEntityDetailPage,
} from "@/helpers";
import { formattersSettings } from "@/main";
import { useEditMode } from "@/composables/useEdit";
import { useScopedEntityNavigation } from "@/composables/useScopedEntityNavigation";
import { useAutoSelect } from "@/composables/relations/useAutoSelect";
import { useDependsOn } from "@/composables/relations/useDependsOn";
import { useOptionCreation } from "@/composables/relations/useOptionCreation";
import { useRelationLinks } from "@/composables/relations/useRelationLinks";
import type { RelationQueries } from "@/composables/relations/useRelationQuery";
import { useEmptyValueLabel } from "@/composables/useEmptyValueLabel";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    modelValue: string[] | string | undefined;
    metadataKeyToGetOptionsFor?: string | "no-key";
    selectType?: "multi" | "single";
    advancedFilterInputForRetrievingOptions?: [AdvancedFilterInput];
    relationFilter: AdvancedFilterInput;
    relationType: string;
    fromRelationType: string;
    dependsOn?: string;
    mode: "edit" | "create";
    formId: string;
    autoSelectable: boolean;
    disabled: boolean;
    labelledBy?: string;
    canCreateOption?: boolean;
    metadataKeyToCreateEntityFromOption?: string;
    metadataToCreateEntityFromOption?: unknown[] | null;
    isReadOnly?: boolean;
    isMetadataField?: boolean;
    metadataOnRelationConfig?: MetadataOnRelationFieldConfig | null;
    readOnlyValueAsPlainText?: boolean;
    // Rendered by an inline editor: editable outside the page-wide edit mode.
    editing?: boolean;
  }>(),
  {
    selectType: "multi",
    metadataKeyToGetOptionsFor: "no-key",
    mode: "edit",
    autoSelectable: false,
    disabled: false,
    canCreateOption: false,
    isMetadataField: false,
  },
);

const {
  options: optionsQuery,
  links: linksQuery,
  lookup: lookupQuery,
} = inject<RelationQueries>("RelationQueries")!;
const entityId = getEntityIdFromRoute();
const { navigate } = useScopedEntityNavigation();
const emptyValueLabel = useEmptyValueLabel();
const selectedDropdownOptions = ref<DropdownOption[]>([]);
const tagInputValues = ref<Map<string | number, string>>(new Map());
const { isEdit } = useEditMode(useEntitySingle().getEntityUuid());
const isEditing = computed<boolean>(() => !!props.editing || !!unref(isEdit));
const relationLinks = useRelationLinks(
  () => props.formId,
  () => props.relationType,
);
const optionEntityType = (): string | undefined =>
  props.metadataKeyToGetOptionsFor === "no-key"
    ? undefined
    : props.metadataKeyToGetOptionsFor;
const { isCreating, confirmCreation, createOption } = useOptionCreation(() => ({
  entityType: optionEntityType(),
  labelKey: props.metadataKeyToCreateEntityFromOption,
  extraMetadata: props.metadataToCreateEntityFromOption,
}));
const { loadSelection, resolveSelection } = useAutoSelect(
  optionsQuery,
  lookupQuery,
  optionEntityType,
);
useDependsOn(
  () => props.formId,
  () => (props.disabled ? undefined : props.dependsOn),
  {
    reload: () => optionsQuery.search(""),
    clear: () => clearAllRelations(),
  },
);

const autocompleteStyle = computed(() => {
  if (props.disabled && props.readOnlyValueAsPlainText)
    return "readOnlyAsPlainText";
  if (props.disabled) return "readOnly";
  return "defaultWithBorder";
});

const debouncedGetAutocompleteOptions = debounce((value: string) => {
  optionsQuery.search(value);
}, 250);

const debouncedUpdateRelationsWithMetadata = debounce(() => {
  if (selectedDropdownOptions.value.length > 0) {
    handleSelect(selectedDropdownOptions.value);
  }
}, 250);

let isUnmounted = false;
onBeforeUnmount(() => {
  isUnmounted = true;
  debouncedGetAutocompleteOptions.cancel();
  debouncedUpdateRelationsWithMetadata.cancel();
});

const isLoading = computed(
  () =>
    optionsQuery.loading.value || linksQuery.loading.value || isCreating.value,
);

onMounted(async () => {
  if (props.advancedFilterInputForRetrievingOptions && props.isReadOnly) {
    if (props.isMetadataField) preSelectMetadata();
    else {
      await initAutocompleteOption();
    }
  } else {
    const preSelectValue = props.modelValue;
    await initAutocompleteOption();
    if (props.advancedFilterInputForRetrievingOptions)
      if (props.isMetadataField) preSelectMetadata(preSelectValue);
  }
});

const hasLinks = (): boolean => relationLinks.links().length > 0;

const hasUnloadedRelations = (): boolean =>
  !!props.fromRelationType &&
  selectedDropdownOptions.value.length === 0 &&
  hasLinks();

const initAutocompleteOption = async () => {
  if (props.isReadOnly) {
    if (
      (props.formId || entityId) &&
      (props.relationType || props.fromRelationType) &&
      props.mode !== "create"
    ) {
      await linksQuery.load();
    }
  } else if (props.autoSelectable && (props.mode === "create" || !hasLinks())) {
    const loaded = await loadSelection(() =>
      props.mode === "create" ? props.modelValue : undefined,
    );
    const options = props.selectType === "single" ? loaded.slice(0, 1) : loaded;
    if (props.mode === "edit" && hasLinks()) return;
    const picked = selectedDropdownOptions.value;
    if (props.selectType === "single" && picked.length > 0) return;
    if (options.length > 0) {
      handleSelect([
        ...options,
        ...picked.filter(
          ({ value }) => !options.some((option) => option.value === value),
        ),
      ]);
      populateTagInputValuesFromForm();
      const resolved = await resolveSelection(options, selectionWithMetadata);
      if (!formHoldsSelection()) return;
      handleSelect(resolved);
    }
    populateTagInputValuesFromForm();
    return;
  } else if (props.mode === "create") {
    await optionsQuery.load();
  }

  if (!props.isReadOnly && (props.relationFilter || hasUnloadedRelations())) {
    if (
      (props.formId || entityId) &&
      (props.relationType || props.fromRelationType) &&
      props.mode !== "create"
    ) {
      await linksQuery.load();
    }
  }

  if (
    !props.isReadOnly &&
    props.mode === "edit" &&
    optionsQuery.options.value.length === 0
  ) {
    await optionsQuery.load();
  }

  if (
    props.mode !== "create" &&
    props.isReadOnly &&
    !props.modelValue &&
    linksQuery.options.value.length
  ) {
    populateSelectedOptions(linksQuery.options.value);
  }
  populateTagInputValuesFromForm();
};

const toBulkProcessableItems = (
  dropdownOptions: DropdownOption[],
): InBulkProcessableItem[] =>
  mapDropdownOptionsToBulkProcessableItem(
    dropdownOptions,
    props.metadataOnRelationConfig,
    tagInputValues.value,
  );

const selectionWithMetadata = () => {
  const items = toBulkProcessableItems(selectedDropdownOptions.value);
  return selectedDropdownOptions.value.map((option, index) => ({
    ...option,
    metadata: items[index].metadata,
  }));
};

const formHoldsSelection = (): boolean => {
  const linked = relationLinks
    .links()
    .filter(({ editStatus }) => editStatus !== EditStatus.Deleted)
    .map(({ key }) => key);
  const selected = selectedDropdownOptions.value.map(({ value }) => value);
  return isEqual(new Set(linked), new Set(selected));
};

const populateTagInputValuesFromForm = () => {
  if (!props.metadataOnRelationConfig?.enabled || !props.formId) return;
  const map = extractTagInputValuesFromRelations(
    relationLinks.links(),
    props.metadataOnRelationConfig.key,
  );
  if (map.size > 0) {
    tagInputValues.value = map;
  }
};

const populateSelectedOptions = (options: DropdownOption[]) => {
  if (options.length === 0 && selectedDropdownOptions.value.length === 0)
    return;
  selectedDropdownOptions.value = options;
};

const showLinkedOptions = (links: DropdownOption[]) => {
  if (props.isReadOnly) return populateSelectedOptions(links);
  const statusOf = ({ value }: DropdownOption) =>
    relationLinks.links().find(({ key }) => key === value)?.editStatus;
  populateSelectedOptions([
    ...links.filter((link) => statusOf(link) !== EditStatus.Deleted),
    ...selectedDropdownOptions.value.filter(
      (option) =>
        statusOf(option) === EditStatus.New &&
        !links.some(({ value }) => value === option.value),
    ),
  ]);
};

const restoreTagInputValues = (options: DropdownOption[]) => {
  if (!props.metadataOnRelationConfig?.enabled) return;
  const stored = extractTagInputValuesFromRelations(
    relationLinks
      .links()
      .filter(
        ({ key, editStatus }) =>
          editStatus === EditStatus.Deleted &&
          !tagInputValues.value.has(key) &&
          options.some(({ value }) => value === key),
      ),
    props.metadataOnRelationConfig.key,
  );
  if (stored.size > 0)
    tagInputValues.value = new Map([...tagInputValues.value, ...stored]);
};

const handleSelect = (
  options: DropdownOption[] | undefined,
  isPreSelect = false,
  removableIds: string[] | undefined = props.selectType === "single"
    ? undefined
    : selectedDropdownOptions.value.map(({ value }) => value),
) => {
  if (options === undefined || isUnmounted) return;
  restoreTagInputValues(options);
  const bulkProcessableItems: InBulkProcessableItem[] = toBulkProcessableItems([
    ...options,
  ]);

  if (props.mode === "create") {
    relationLinks.setNew(bulkProcessableItems);
  }

  if (props.mode === "edit" && !isPreSelect) {
    relationLinks.replace(bulkProcessableItems, removableIds);
  }

  selectedDropdownOptions.value = [...options];
};

const clearAllRelations = () => {
  handleSelect(
    [],
    false,
    relationLinks.links().map(({ key }) => key),
  );
};

// Entities picked in the entity picker ("Blader…") join the chosen ones, with
// their labels, as if picked from the list. A single select takes the first.
const addPicked = (options: DropdownOption[]) => {
  if (options.length === 0) return;
  if (props.selectType === "single") return handleSelect(options.slice(0, 1));
  const chosen = selectedDropdownOptions.value ?? [];
  handleSelect([
    ...chosen,
    ...options.filter(
      (option) => !chosen.some((entry) => entry.value === option.value),
    ),
  ]);
};

const handleCreatingFromTag = async (option: DropdownOption) => {
  if (!props.canCreateOption || !(await confirmCreation(option.label))) return;
  addPicked([
    props.metadataKeyToCreateEntityFromOption
      ? await createOption(option.label)
      : option,
  ]);
};
// the entity picker's create escape runs the same create flow
const createFromLabel = (label: string) =>
  handleCreatingFromTag({ label, value: label });
defineExpose({ addPicked, createFromLabel });

const preSelectMetadata = (
  preSelectValue: DropdownOption | DropdownOption[] | undefined,
) => {
  let selection: DropdownOption[] = [];
  if (preSelectValue) {
    if (Array.isArray(preSelectValue)) selection = preSelectValue;
    else selection = [preSelectValue];
  } else {
    if (Array.isArray(props.modelValue))
      selection = props.modelValue.map((value) => {
        return { label: value, value };
      });
    else if (props.modelValue)
      selection = [{ label: props.modelValue, value: props.modelValue }];
    else selection = [];
  }
  handleSelect(selection, true);
};

// The entity type whose link setting names this relation type, if any.
const linkEntityType = computed<string | undefined>(
  () =>
    Object.entries(formattersSettings?.link || {}).find(
      ([, value]) => (value as any).relationType === props.relationType,
    )?.[0],
);

const handleTagClick = (tag: DropdownOption) => {
  if (isEditing.value || !linkEntityType.value) return;
  navigate(
    getRouterLinkForEntityDetailPage(
      String(tag.value),
      { type: linkEntityType.value },
      "SingleEntity",
    ),
  );
};

watch(
  () => linksQuery.options.value,
  (links) => showLinkedOptions(links),
  { immediate: true },
);

watch(
  tagInputValues,
  () => {
    if (props.metadataOnRelationConfig?.enabled) {
      debouncedUpdateRelationsWithMetadata();
    }
  },
  { deep: true },
);
</script>
