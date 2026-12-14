<template>
  <div
    data-cy="metadata-wrapper"
    v-if="
      (!metadata.showOnlyInEditMode ||
        (metadata.showOnlyInEditMode && isEdit)) &&
      fieldIsPermittedToBeSeenByUser &&
      fieldIsConditionallyVisible
    "
    :key="fieldLabel"
    :class="[
      {
        relative: fieldType === InputFieldTypes.InputFieldWithSubFields,
      },
      // A row of the preview's label/value grid (WindowPanelContent).
      compact
        ? 'grid grid-cols-subgrid col-span-2 items-baseline text-table text-text-secondary'
        : undefined,
    ]"
  >
    <div
      data-cy="field-label-row"
      class="flex items-center gap-2"
      :class="{ 'mb-(--field-label-gap)': !compact && metadata.label }"
    >
      <metadata-title
        :class="{
          'pb-2': fieldType === InputFieldTypes.InputFieldWithSubFields,
        }"
        :metadata="metadata"
        :is-field-required="isFieldRequired && (isEdit || canEditInPlace)"
        :is-one-of-required="isOneOfRequired && (isEdit || canEditInPlace)"
        :is-locked="fieldIsLocked"
        :label-id="labelId"
      />
      <MultilingualLocaleSelector
        v-if="!isEditingInPlace"
        :field-key="metadata.key"
      />
      <!-- While editing, the language is fixed: the edit scope is the field
           in this language. -->
      <span
        v-else-if="editingLocaleLabel"
        data-cy="field-editing-locale"
        class="rounded-chip bg-chip-neutral-bg text-chip-neutral-text text-chip font-bold p-(--chip-padding)"
        >{{ editingLocaleLabel }}</span
      >
      <BaseVirtualKeyboard
        v-if="(isEdit || isEditingInPlace) && virtualKeyboardLayouts"
        :input="
          isEditingInPlace ? String(latestDraft ?? '') : keyboardInput
        "
        :layouts="virtualKeyboardLayouts"
        :keyboard-class="safeKeyboardClass"
        @on-change="
          isEditingInPlace
            ? inlineEditorRef?.setDraft($event)
            : handleKeyboardChange($event)
        "
        @is-open="handleKeyboardOpenState"
      />
    </div>
    <div
      v-if="
        isEdit &&
        metadata.inputField &&
        !metadata.nonEditableField &&
        fieldIsEditableByUser &&
        !fieldIsLocked
      "
      class="flex items-center gap-2"
    >
      <entity-element-metadata-edit
        data-cy="metadata-input"
        class="grow min-w-0"
        :fieldKey="fieldKey"
        v-model:value="fieldValueProxy"
        :field="metadata.inputField"
        :hidden-field="metadata.hiddenField"
        :formId="formId"
        :formFlow="formFlow"
        :unit="metadata.unit"
        :link-text="metadata.linkText"
        :isMetadataOnRelation="fieldKind === 'PanelRelationData'"
        :isRootdataOnRelation="fieldKind === 'PanelRelationRootData'"
        :error="fieldErrorMessage"
        :relation-filter="metadata.inputField.relationFilter"
        :show-errors="
          showErrors ||
          (field.meta.dirty &&
            !isFieldValid &&
            metadata.inputField?.validation?.fastValidationMessage)
        "
        :field-is-valid="isFieldValid"
        :is-field-required="isFieldRequired"
        :repeatable-panel-config="repeatablePanelConfig"
        :disabled="metadata.disabled"
        :default-value="metadata.defaultValue"
        :labelled-by="metadata.label ? labelId : undefined"
        @click.stop.prevent
        @update:value="(value) => (fieldValueProxy = value)"
      />
      <div
        v-if="copyFromParentButton"
        data-testid="copy-from-parent-action"
        class="shrink-0 w-fit"
      >
        <base-button-new
          data-cy="copy-from-parent"
          :label="t(copyFromParentButton.label)"
          button-style="commit"
          button-size="sm"
          force-show-label
          @click="copyFromParentButton.copy()"
        />
      </div>
      <slot name="fieldAction" />
    </div>
    <InlineFieldEditor
      v-if="isEditingInPlace"
      ref="inlineEditorRef"
      :type="fieldType ?? ''"
      :model-value="valueBeforeEditing"
      :label="t(metadata.label ?? '')"
      :options="(metadata.inputField?.options as any) ?? []"
      :required="isFieldRequired"
      :saving="inlineSaving"
      :error-message="inlineError"
      :mask="metadata.inputField?.validation?.mask"
      :mask-tokens="metadata.inputField?.validation?.maskTokens"
      :adds-url-scheme="
        hasValidationRule(metadata.inputField?.validation, ValidationRules.Url)
      "
      :dirty="savesAsRelations ? relationDirty : undefined"
      @save="saveInline"
      @cancel="cancelInline"
      @dirty-change="inlineDirty = $event"
      @draft-change="latestDraft = $event"
    >
      <!-- Relations: the edit-mode autocomplete or table writes the rows into
           the form's relationValues; the editor saves only the difference. -->
      <template v-if="savesAsRelations" #input>
        <TableInputField
          v-if="isRelationTable"
          :model-value="fieldValueProxy"
          :is-flow-relation-values="true"
          :sub-fields="(metadata.inputField as any)?.subFields ?? []"
          :form-id="formId"
          :parent-field-key="fieldKey"
          :relation-type="metadata.inputField.relationType"
          :disabled="inlineSaving"
        />
        <ViewModesAutocompleteRelations
          v-else
          ref="relationAutocomplete"
          :editing="true"
          mode="edit"
          :model-value="fieldValueProxy"
          :form-id="formId"
          :metadata-key-to-get-options-for="metadataKeyToGetOptions"
          :select-type="
            fieldType === InputFieldTypes.DropdownSingleselectRelations
              ? 'single'
              : 'multi'
          "
          :relation-type="metadata.inputField.relationType"
          :from-relation-type="metadata.inputField.fromRelationType"
          :advanced-filter-input-for-retrieving-options="
            metadata.inputField.advancedFilterInputForRetrievingOptions
          "
          :advanced-filter-input-for-retrieving-related-options="
            metadata.inputField.advancedFilterInputForRetrievingRelatedOptions
          "
          :advanced-filter-input-for-retrieving-all-options="
            metadata.inputField.advancedFilterInputForRetrievingAllOptions
          "
          :advanced-filter-input-for-searching-options="
            metadata.inputField.advancedFilterInputForSearchingOptions
          "
          :is-metadata-field="metadata.inputField.isMetadataField"
          :relation-filter="metadata.inputField.relationFilter"
          :auto-selectable="metadata.inputField.autoSelectable"
          :disabled="inlineSaving"
          :can-create-option="metadata.inputField.canCreateEntityFromOption"
          :metadata-key-to-create-entity-from-option="
            metadata.inputField.metadataKeyToCreateEntityFromOption
          "
          :depends-on="metadata.inputField.dependsOn"
          :metadata-on-relation-config="
            metadata.inputField.metadataOnRelationFieldConfig
          "
        />
        <template v-if="!isRelationTable && pickerEntityType">
          <button
            type="button"
            data-cy="relation-browse"
            class="mt-1 text-hint text-text-link hover:underline"
            :disabled="inlineSaving"
            @click="openModal(TypeModals.RelationPicker, ModalStyle.Center)"
          >
            {{ browseLabel }}
          </button>
          <RelationPickerModal
            :accepted-type="pickerEntityType"
            :options-config="fetchAllOptionsConfig"
            :single="
              fieldType === InputFieldTypes.DropdownSingleselectRelations
            "
            :can-create="!!metadata.inputField.canCreateEntityFromOption"
            @picked="(options) => relationAutocomplete?.addPicked(options)"
            @create="(label) => relationAutocomplete?.createFromLabel(label)"
          />
        </template>
      </template>
    </InlineFieldEditor>
    <p data-cy="inline-save-status" role="status" class="sr-only">
      {{ savedAnnouncement }}
    </p>
    <p
      v-if="isToggle && inlineError"
      :id="toggleErrorId"
      data-cy="field-toggle-error"
      role="alert"
      class="text-hint text-danger"
    >
      {{ inlineError }}
    </p>
    <div
      v-if="
        !(
          isEdit &&
          metadata.inputField &&
          !metadata.nonEditableField &&
          fieldIsEditableByUser &&
          !fieldIsLocked
        ) && !isEditingInPlace
      "
      data-testid="locked-field-view-container"
      class="relative flex gap-2 has-[:dir(rtl)]:[direction:rtl]"
      :class="[
        {
          'locked-field p-1 bg-background-normal/70 rounded-md': fieldIsLocked,
        },
      ]"
    >
      <locked-field-indicator
        v-if="fieldIsLocked"
        :is-locked="fieldIsLocked"
        position="middle-right"
        :tooltip="(metadata as any).lockedTooltip"
      />
      <ListItemEditableValue
        :edit-form-query="editFormQuery"
        :metadata="metadata as Metadata"
        :entity-id="linkedEntityId || formId"
        :refetch-entities="refetchPreviewEntities"
      >
        <base-tooltip
          class="w-full basis-[fit-content]"
          position="right-end"
          :tooltip-offset="8"
        >
          <template #activator="{ on, describedBy }">
            <div
              ref="fieldValueRef"
              data-cy="field-value"
              v-on="showTooltip ? on : {}"
              :aria-describedby="showTooltip ? describedBy : undefined"
              class="flex column gap-2 items-center"
              :class="[
                { 'min-h-(--field-value-min-height)': !compact },
                canEditInPlace
                  ? 'cursor-pointer rounded-input px-(--field-value-pad-x) -mx-(--field-value-pad-x) py-(--field-value-pad-y) -my-(--field-value-pad-y) hover:bg-surface-editable-hover'
                  : undefined,
              ]"
              v-bind="editableValueAttrs"
              @click.capture="startEditing"
              @keydown.enter="onActivateKey"
              @keydown.space="onActivateKey"
            >
              <MetadataMaskedValue
                v-if="isMaskedField"
                :metadata-key="metadata.key"
                :value="fieldValueProxy"
                :reveal-query="metadata.revealQuery"
                :entity-id="linkedEntityId || formId"
                :copy-to-clipboard="metadata.copyToClipboard ?? false"
              />
              <MetadataTruncatedText
                v-else
                data-cy="field-value-text"
                :class="{
                  'border-b border-dashed border-border-dashed': underlineValue,
                }"
                @overflow-status="handleOverflowStatus"
                :disabled="!linkedEntityId && !metadata.lineClamp"
                :line-clamp="metadata.lineClamp || 1"
              >
                <MetadataFormatter
                  v-if="resolvedMetadataValue?.formatter"
                  v-bind="resolvedMetadataValue"
                  :translation-key="pillTranslationKey"
                  :value-options="metadata.inputField?.options"
                  :unit="metadata.unit"
                  :entity="{ type: entityType }"
                />
                <TableInputField
                  v-else-if="
                    fieldType === InputFieldTypes.InputFieldWithSubFields
                  "
                  v-model:model-value="fieldValueProxy"
                  :is-flow-relation-values="
                    !metadata.inputField?.isMetadataField &&
                    metadata.inputField?.relationType !== undefined
                  "
                  :sub-fields="(metadata.inputField as any)?.subFields ?? []"
                  :form-id="formId"
                  :parent-field-key="fieldKey"
                  :relation-type="metadata.inputField?.relationType"
                  :disabled="true"
                />
                <ViewModesAutocompleteRelations
                  v-else-if="autoCompleteType === 'relationAutocomplete'"
                  v-model="fieldValueProxy"
                  :is-read-only="true"
                  :field-name="fieldLabel"
                  :formId="linkedEntityId || formId"
                  :metadata-key-to-get-options-for="metadataKeyToGetOptions"
                  :advanced-filter-input-for-retrieving-options="
                    metadata.inputField.advancedFilterInputForRetrievingOptions
                  "
                  :advanced-filter-input-for-retrieving-related-options="
                    filtersForRetrievingRelatedOptions
                  "
                  :advanced-filter-input-for-retrieving-all-options="
                    filtersForRetrievingOptions
                  "
                  :advanced-filter-input-for-searching-options="
                    metadata.inputField.advancedFilterInputForSearchingOptions
                  "
                  :relation-filter="metadata.inputField.relationFilter"
                  :is-metadata-field="metadata.inputField?.isMetadataField"
                  :relation-type="metadata.inputField?.relationType"
                  :from-relation-type="metadata.inputField?.fromRelationType"
                  :metadataOnRelationConfig="
                    metadata.inputField?.metadataOnRelationFieldConfig
                  "
                  :disabled="true"
                  :readOnlyValueAsPlainText="
                    metadata.inputField?.readOnlyValueAsPlainText
                  "
                  @click.stop.prevent
                />
                <ViewModesAutocompleteMetadata
                  v-else-if="
                    autoCompleteType === 'metadataAutocomplete' &&
                    (metadata.unit !== Unit.Image ||
                      imageLoadError ||
                      !fieldValueProxy)
                  "
                  v-model:model-value="fieldValueProxy"
                  :metadata-dropdown-options="metadata.inputField.options"
                  :formId="formId"
                  :select-type="
                    metadata.inputField.type ===
                    InputFieldTypes.DropdownSingleselectMetadata
                      ? 'single'
                      : 'multi'
                  "
                  :disabled="true"
                  mode="view"
                  @click.stop.prevent
                />
                <img
                  v-else-if="
                    metadata.unit === Unit.Image &&
                    fieldValueProxy &&
                    !imageLoadError
                  "
                  :src="`/${fieldValueProxy}`"
                  class="max-h-12 py-2"
                  alt=""
                  data-testid="unit-image"
                  @error="imageLoadError = true"
                />
                <ImageViewer
                  v-else-if="metadata.unit === Unit.IiifImage && fieldValueProxy"
                  class="py-2"
                  :url="mediafileImageUrl(fieldValueProxy)"
                  :media-is-link="stringIsUrl(fieldValueProxy)"
                  height-class="h-auto"
                  width-class="w-auto max-w-none"
                />
                <MetadataYesNo
                  v-else-if="fieldType === InputFieldTypes.Checkbox"
                  :value="fieldValueProxy"
                  :checkbox="isToggle"
                />
                <span
                  v-else-if="
                    fieldType === InputFieldTypes.Color && fieldValueProxy
                  "
                  data-cy="metadata-color-value"
                  class="flex items-center gap-2 text-value"
                >
                  <span
                    data-cy="metadata-color-swatch"
                    class="w-4 h-4 shrink-0 rounded-chip border border-border-default"
                    :style="{ backgroundColor: fieldValueProxy }"
                  />
                  {{ fieldValueProxy }}
                </span>
                <entity-element-metadata
                  v-else
                  :class="{ 'pr-6': fieldIsLocked }"
                  :label="fieldLabel"
                  v-model:value="fieldValueProxy"
                  :link-text="metadata.linkText"
                  :link-icon="metadata.linkIcon"
                  :unit="metadata.unit"
                  :base-library-mode="baseLibraryMode"
                  :custom-value="metadata.customValue"
                  :translation-key="pillTranslationKey"
                  :breakWords="breakWords"
                />
              </MetadataTruncatedText>
              <Transition
                leave-active-class="transition-opacity duration-(--transition-duration-ui) ease-(--ease-ui)"
                leave-to-class="opacity-0"
                mode="out-in"
              >
                <span
                  v-if="canEditInPlace && savedCheck.visible.value"
                  data-cy="field-saved-check"
                  aria-hidden="true"
                  class="ml-auto flex shrink-0 text-success"
                >
                  <unicon :name="Unicons.Check.name" height="12" />
                </span>
                <span
                  v-else-if="canEditInPlace && !isToggle"
                  data-cy="field-edit-pencil"
                  aria-hidden="true"
                  class="ml-auto flex shrink-0 text-text-subtle"
                >
                  <unicon :name="Unicons.EditAlt.name" height="12" />
                </span>
              </Transition>
              <BaseCopyToClipboard
                data-inline-edit-ignore
                v-if="metadata.copyToClipboard && !isMaskedField"
                :value="fieldValueProxy"
                @click.stop.prevent
              />
            </div>
          </template>
          <template #default>
            <entity-element-metadata
              data-cy="field-value-tooltip"
              class="!text-inherit"
              :label="fieldLabel"
              v-model:value="fieldTooltipValue"
              :link-text="metadata.linkText"
              :link-icon="metadata.linkIcon"
              :unit="metadata.unit"
              :base-library-mode="baseLibraryMode"
              :break-words="breakWords"
            />
          </template>
        </base-tooltip>
      </ListItemEditableValue>
      <MetadataValueTooltip
        class="grow-0 shrink-0 basis-0 items-center"
        v-if="metadata.valueTooltip?.type && metadata.value"
        :value-tooltip="metadata.valueTooltip"
        :entity="metadata.value?.entity"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import EntityElementMetadataEdit from "@/components/metadata/EntityElementMetadataEdit.vue";
import EntityElementMetadata from "@/components/metadata/EntityElementMetadata.vue";
import MetadataFormatter from "@/components/metadata/MetadataFormatter.vue";
import MetadataTruncatedText from "./MetadataTruncatedText.vue";
import MetadataYesNo from "@/components/metadata/MetadataYesNo.vue";
import MetadataValueTooltip from "./MetadataValueTooltip.vue";
import BaseTooltip from "@/components/base/BaseTooltip.vue";
import MetadataMaskedValue from "@/components/metadata/MetadataMaskedValue.vue";
import ImageViewer from "@/components/base/ImageViewer.vue";
import { mediafileImageUrl, stringIsUrl } from "@/helpers";
import { resolveValueTranslationKey } from "@/components/metadata/useValueTranslationKey";
import {
  BaseLibraryModes,
  Collection,
  type Metadata,
  type PanelMetaData,
  InputFieldTypes,
  Unit,
  type PanelRelationMetaData,
  type PanelRelationRootData,
  type Entitytyping,
  type BaseEntity,
  EditStatus,
  ValidationFields,
  ValidationRules,
  ModalStyle,
  TypeModals,
  type DropdownOption,
} from "@/generated-types/queries";
import { useBaseModal } from "@/composables/useBaseModal";
import RelationPickerModal from "@/components/metadata/RelationPickerModal.vue";
import {
  ref,
  onBeforeMount,
  computed,
  inject,
  provide,
  watch,
  useId,
} from "vue";
import ViewModesAutocompleteRelations from "@/components/library/view-modes/ViewModesAutocompleteRelations.vue";
import ViewModesAutocompleteMetadata from "@/components/library/view-modes/ViewModesAutocompleteMetadata.vue";
import TableInputField from "@/components/tableInputFields/TableInputField.vue";
import BaseCopyToClipboard from "@/components/base/BaseCopyToClipboard.vue";
import MetadataTitle from "@/components/metadata/MetadataTitle.vue";
import LockedFieldIndicator from "@/components/metadata/LockedFieldIndicator.vue";
import MultilingualLocaleSelector from "@/components/metadata/MultilingualLocaleSelector.vue";
import { useMetadataWrapper } from "@/components/metadata/useMetadataWrapper";
import { useConditionalValidation } from "@/composables/useConditionalValidation";
import BaseVirtualKeyboard from "@/components/base/BaseVirtualKeyboard.vue";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import { copyFromParentContextKey } from "@/composables/useCopyFromParent";
import { useMetadataVirtualKeyboard } from "@/composables/useMetadataVirtualKeyboard";
import { useMetadataWrapperDropdownOptions } from "./useMetadataWrapperDropdownOptions";
import { useVeeValidate } from "./useVeeValidate";
import type { PanelRepetitionProps } from "@/composables/useRepeatableFields";
import { Unicons } from "@/types";
import { useI18n } from "vue-i18n";
import {
  canUpdateEntity,
  focusUnlessMoved,
  isInnerControlClick,
  singleFlight,
  useInPlaceScope,
} from "@/composables/useInPlaceScope";
import {
  getMultilingualProvideKey,
  type MultilingualFieldProvide,
} from "@/composables/useMultilingualField";
import {
  useParentSavedFlash,
  useSavedFlash,
} from "@/composables/useSavedFlash";
import { useEditMode } from "@/composables/useEdit";
import { canEditFieldInPlace } from "@/components/metadata/fieldEditability";
import InlineFieldEditor from "@/components/metadata/InlineFieldEditor.vue";
import ListItemEditableValue from "@/components/ListItemEditableValue.vue";
import {
  asListIfNeeded,
  buildMetadataInput,
  buildRelationsInput,
  saveScope,
  toMetadataValue,
  validateRelations,
  validateScope,
  type RelationValue,
} from "@/composables/useScopedSave";
import { useFormHelper } from "@/composables/useFormHelper";
import {
  hasValidationRule,
  useFieldValidation,
} from "@/components/metadata/useFieldValidation";

export type MetadataWrapperProps = {
  isEdit: boolean;
  formId: string;
  metadata: PanelMetaData | PanelRelationMetaData | PanelRelationRootData;
  linkedEntityId?: string;
  relationType?: string;
  baseLibraryMode?: BaseLibraryModes;
  formFlow?: "edit" | "create";
  showErrors?: boolean;
  entityType?: Entitytyping;
  listItemEntity?: BaseEntity;
  breakWords?: boolean;
  repeatablePanelConfig?: PanelRepetitionProps;
  isUsedInModal?: boolean;
};

const props = withDefaults(defineProps<MetadataWrapperProps>(), {
  baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
  formFlow: "edit",
  showErrors: false,
  breakWords: false,
  isUsedInModal: false,
});

const emit = defineEmits<{
  (event: "addRefetchFunctionToEditState"): void;
  (event: "update:metadata", mutatedField: PanelMetaData): void;
}>();

const { t, te } = useI18n();
const { openModal } = useBaseModal();
const labelId = `field-label-${useId()}`;

const parentEntity: BaseEntity = inject("ParentEntityProvider", undefined);
const compact: boolean = inject("CompactPreview", false);
const mediafileViewerContext = inject<string>("mediafileViewerContext", "");
const { fieldIsVisibleByCondition } = useConditionalValidation();

const fieldIsConditionallyVisible = computed(() =>
  fieldIsVisibleByCondition(
    (props.metadata.inputField as any)?.visibleIf,
    props.formId,
    mediafileViewerContext,
  ),
);

const {
  field,
  fieldIsPermittedToBeSeenByUser,
  fieldIsEditableByUser,
  fieldIsLocked,
  fieldLabel,
  fieldKey,
  isFormatterField,
  fieldKind,
  fieldType,
  fieldValueProxy,
  isFieldValid,
  isFieldRequired,
  fieldTooltipValue,
  fieldErrorMessage,
  resolvedMetadataValue,
} = useMetadataWrapper(props, () => emit("addRefetchFunctionToEditState"));

const isMaskedField = computed(
  () => (props.metadata as PanelMetaData).masked === true,
);

const copyFromParent = inject(copyFromParentContextKey, undefined);

const copyFromParentButton = computed(() => {
  if (!props.isEdit) return undefined;
  return copyFromParent?.buttonFor(props.metadata as PanelMetaData);
});
const {
  initializeDropdownStates,
  metadataKeyToGetOptions,
  filtersForRetrievingOptions,
  filtersForRetrievingRelatedOptions,
  fetchAllOptionsConfig,
} = useMetadataWrapperDropdownOptions(props, parentEntity);
const { isValidationRulePresentOnField } = useVeeValidate();

const virtualKeyboardConfigLayouts = computed(
  () =>
    (props.metadata.inputField as any)?.virtualKeyboardConfig?.layouts ?? null,
);

const {
  keyboardSearchQuery,
  isKeyboardOpen,
  virtualKeyboardLayouts,
  keyboardInput,
  handleKeyboardChange,
  handleKeyboardOpenState,
} = useMetadataVirtualKeyboard(
  fieldType,
  fieldValueProxy,
  virtualKeyboardConfigLayouts,
);

provide("virtualKeyboardContext", {
  searchQuery: keyboardSearchQuery,
  isOpen: isKeyboardOpen,
});

// simple-keyboard uses the class as a CSS selector, so any character that is
// not a valid CSS identifier (colons, dots, slashes, spaces, …) must be replaced.
const safeKeyboardClass = computed(
  () => `virtual-keyboard-${fieldKey.value.replace(/[^a-zA-Z0-9-]/g, "_")}`,
);

const autoCompleteType = computed<
  "metadataAutocomplete" | "relationAutocomplete" | undefined
>(() => {
  const relationAutocompleteTypes = [
    InputFieldTypes.DropdownMultiselectRelations,
    InputFieldTypes.DropdownSingleselectRelations,
  ];
  const metadataAutocompleteTypes = [
    InputFieldTypes.DropdownMultiselectMetadata,
    InputFieldTypes.DropdownSingleselectMetadata,
  ];

  if (!fieldType.value) return undefined;
  if (relationAutocompleteTypes.includes(fieldType.value as InputFieldTypes))
    return "relationAutocomplete";
  if (metadataAutocompleteTypes.includes(fieldType.value as InputFieldTypes))
    return "metadataAutocomplete";
  return undefined;
});

const pillTranslationKey = computed<string | undefined>(() =>
  resolveValueTranslationKey(props.metadata),
);

const showTooltip = ref<boolean>(false);
const imageLoadError = ref<boolean>(false);

const handleOverflowStatus = (status: boolean) => {
  showTooltip.value = status;
};

const isOneOfRequired = computed(
  () =>
    isOneOfRequiredMetadataField.value || isOneOfRequiredRelationField.value,
);

const isOneOfRequiredMetadataField = computed(() => {
  return isValidationRulePresentOnField({
    metadata: props.metadata,
    rule: ValidationRules.HasOneOfRequiredMetadata,
  });
});

const isOneOfRequiredRelationField = computed(() => {
  return isValidationRulePresentOnField({
    metadata: props.metadata,
    rule: ValidationRules.HasOneOfRequiredRelations,
  });
});

onBeforeMount(() => {
  if (autoCompleteType.value === "relationAutocomplete") {
    initializeDropdownStates();
  }
});

watch(
  () => fieldValueProxy,
  () => {
    imageLoadError.value = false;
    const value = isFormatterField.value
      ? { ...(props.metadata.value as object), label: fieldValueProxy.value }
      : fieldValueProxy.value;
    emit("update:metadata", {
      ...props.metadata,
      value,
    } as PanelMetaData);
  },
  { deep: true },
);

// Per-field editing: an editable value is a button that opens its own edit
// scope (docs/design-system/patterns/per-field-editing.md).
// A field in a repeatable row saves its row in the panel's whole list.
const repeatableRow = computed(() =>
  props.repeatablePanelConfig?.isRepeatable
    ? props.repeatablePanelConfig
    : undefined,
);
const editScopeId = computed(
  () =>
    `${props.formId}:${props.metadata.key}` +
    (repeatableRow.value ? `[${repeatableRow.value.index}]` : ""),
);
const inPlaceScope = useInPlaceScope(() => editScopeId.value);
const entityEditState = useEditMode(props.formId);
const entityCanUpdate = computed<boolean>(() =>
  canUpdateEntity(entityEditState),
);
// Relations edit in place when the field saves as the entity's own relations
// (not as metadata, not on a linked entity, not inherited).
const isRelationField = computed<boolean>(
  () => autoCompleteType.value === "relationAutocomplete",
);
// A table of relations, each row with its metadata (e.g. authors with their
// function), saves like a relation dropdown.
const isRelationTable = computed<boolean>(
  () =>
    fieldType.value === InputFieldTypes.InputFieldWithSubFields &&
    !!props.metadata.inputField?.relationType &&
    !props.metadata.inputField?.isMetadataField,
);
const savesAsRelations = computed<boolean>(
  () => isRelationField.value || isRelationTable.value,
);
const relationTypeOfField = computed<string | undefined>(
  () => props.metadata.inputField?.relationType || undefined,
);
const relationEditable = computed<boolean>(
  () =>
    savesAsRelations.value &&
    !!relationTypeOfField.value &&
    !props.metadata.inputField?.isMetadataField &&
    !props.linkedEntityId &&
    !(props.metadata as PanelMetaData).hiddenField?.inherited,
);
const canEditInPlace = computed<boolean>(() =>
  canEditFieldInPlace({
    inputFieldType: props.metadata.inputField?.type,
    nonEditableField: props.metadata.nonEditableField ?? false,
    editableByUser: fieldIsEditableByUser.value,
    locked: fieldIsLocked.value,
    masked: isMaskedField.value,
    entityCanUpdate: entityCanUpdate.value,
    pageInEditMode: props.isEdit,
    // A repeatable row saves its whole list, which has no language.
    multilingual:
      (props.metadata as PanelMetaData).isMultilingual === true &&
      !!repeatableRow.value,
    onRelation: ["PanelRelationMetaData", "PanelRelationRootData"].includes(
      fieldKind.value,
    ),
    relationEditable: relationEditable.value,
  }),
);
const editFormQuery = computed<string | undefined>(() =>
  !props.isEdit &&
  !canEditInPlace.value &&
  !(props.metadata as PanelMetaData).readOnly
    ? (props.metadata as PanelMetaData).editFormQuery || undefined
    : undefined,
);
// From PreviewWrapper: the list the previewed entity comes from.
const refetchPreviewEntities = inject<(() => Promise<void>) | undefined>(
  "RefetchPreviewEntities",
  undefined,
);
const editFieldLabel = computed<string>(() =>
  inPlaceScope.messages.editField(),
);
const isToggle = computed<boolean>(
  () => canEditInPlace.value && fieldType.value === InputFieldTypes.Checkbox,
);
const toggleErrorId = `field-toggle-error-${useId()}`;
const editableValueAttrs = computed(() =>
  isToggle.value
    ? {
        role: "checkbox",
        tabindex: 0,
        "aria-checked": String(!!fieldValueProxy.value),
        "aria-label": props.metadata.label
          ? t(props.metadata.label)
          : undefined,
        "aria-describedby": inlineError.value ? toggleErrorId : undefined,
      }
    : canEditInPlace.value
      ? {
          role: "button",
          tabindex: 0,
          // no label: let the visible value name the button instead of ", edit"
          "aria-label": props.metadata.label
            ? `${t(props.metadata.label)}, ${editFieldLabel.value}`
            : undefined,
        }
      : {},
);
const isEditingInPlace = ref<boolean>(false);
const inlineDirty = ref<boolean>(false);
const inlineSaving = ref<boolean>(false);
const inlineError = ref<string | undefined>(undefined);
const savedAnnouncement = ref<string>("");
// MultilingualWrapper's field: when enabled, the value shown and saved is the
// one in its selected language.
const multilingualField = inject<MultilingualFieldProvide | undefined>(
  getMultilingualProvideKey(props.metadata.key),
  undefined,
);
const editingLocale = (): string | undefined =>
  multilingualField?.isEnabled.value
    ? multilingualField.selectedLocale.value
    : undefined;
const editingLocaleLabel = computed<string | undefined>(() => {
  const locale = editingLocale();
  if (!locale) return undefined;
  return (
    multilingualField!.localeOptions.value.find(
      (option) => option.value === locale,
    )?.label ?? locale
  );
});
// "Blader…": the entity picker for a relation, when the field names the
// entity type to pick (the search's own fallback, the field key, may not be one).
const relationAutocomplete = ref<{
  addPicked: (options: DropdownOption[]) => void;
} | null>(null);
const pickerEntityType = computed<string | undefined>(
  () =>
    props.metadata.inputField?.entityType ||
    (props.metadata.inputField?.advancedFilterInputForSearchingOptions
      ?.item_types?.[0] as string | undefined) ||
    undefined,
);
const browseLabel = computed<string>(() =>
  te("inline-edit.browse") ? t("inline-edit.browse") : "Browse…",
);
const savedCheck = useSavedFlash();
const flashPanel = useParentSavedFlash();
const valueBeforeEditing = ref<unknown>(undefined);
const latestDraft = ref<unknown>(undefined);
const inlineEditorRef = ref<{ setDraft: (value: unknown) => void } | null>(
  null,
);
const fieldValueRef = ref<HTMLElement | null>(null);
// From EntityForm; onSaved hands a saved entity back to the page, as the
// whole-form save did, so everything rendered from the entity is current.
const entityFormData = inject<
  | {
      id?: string;
      collection?: Collection;
      onSaved?: (savedEntity: unknown) => void;
    }
  | undefined
>("entityFormData", undefined);

const focusFieldValue = () => focusUnlessMoved(() => fieldValueRef.value);
const closeEditor = () => {
  isEditingInPlace.value = false;
  inlineDirty.value = false;
  inlineError.value = undefined;
  inPlaceScope.release();
};
// --- Relations -------------------------------------------------------------
const { getForm } = useFormHelper();
const { getValidationRules } = useFieldValidation(
  () => props.metadata.inputField?.validation,
);
const relationsPath = computed(
  () => `${ValidationFields.RelationValues}.${relationTypeOfField.value}`,
);
const formRelations = (): unknown[] => {
  const relations = getForm(props.formId)?.values?.relationValues?.[
    relationTypeOfField.value ?? ""
  ];
  return Array.isArray(relations) ? relations : [];
};
const relationsBeforeEditing = ref<unknown[]>([]);
const metadataOnRelationKey = computed<string | undefined>(() => {
  const config = props.metadata.inputField?.metadataOnRelationFieldConfig;
  return config?.enabled ? config.key : undefined;
});
// The relations as they would be stored: removed ones dropped, and the
// metadata-on-relation value present (empty when unset) on relations that
// already existed, so clearing it counts as a change.
const toScopeRelations = (
  relations: unknown[],
  existingKeys: Set<string>,
): RelationValue[] =>
  relations
    // A table row with no entity chosen yet is not a relation.
    .filter(
      (relation: any) =>
        relation?.key && relation.editStatus !== EditStatus.Deleted,
    )
    .map((relation: any) => {
      const metadata = (relation.metadata ?? [])
        .filter(Boolean)
        .map((entry: any) => ({ key: entry.key, value: entry.value }));
      const key = metadataOnRelationKey.value;
      if (
        key &&
        existingKeys.has(relation.key) &&
        !metadata.some((entry: any) => entry.key === key)
      )
        metadata.push({ key, value: "" });
      return {
        key: relation.key,
        type: relation.type ?? relationTypeOfField.value,
        ...(relation.value !== undefined ? { value: relation.value } : {}),
        metadata,
      } as RelationValue;
    });
const relationScopeInput = computed(() => {
  const existingKeys = new Set(
    relationsBeforeEditing.value.map((relation: any) => relation?.key),
  );
  return buildRelationsInput(
    toScopeRelations(relationsBeforeEditing.value, existingKeys),
    toScopeRelations(formRelations(), existingKeys),
  );
});
const relationDirty = computed<boolean>(
  () =>
    isEditingInPlace.value &&
    savesAsRelations.value &&
    relationScopeInput.value.relations.length > 0,
);
const restoreRelations = (relations: unknown[]) =>
  getForm(props.formId)?.resetField(relationsPath.value, {
    value: JSON.parse(JSON.stringify(relations)),
  });
// The table's cells validate as their own fields (a row needs its entity,
// a required function...).
const tableCellPaths = (): string[] => {
  const subFields: any[] = (props.metadata.inputField as any)?.subFields ?? [];
  const metadataKeys = subFields
    .filter((subField) => subField.inputField?.isMetadataField === true)
    .map((subField) => subField.key);
  return formRelations().flatMap((_, row) =>
    subFields
      .filter((subField) => !subField.hidden)
      .map((subField) =>
        subField.inputField?.isMetadataField
          ? `${relationsPath.value}[${row}].metadata[${metadataKeys.indexOf(subField.key)}].value`
          : `${relationsPath.value}[${row}].key`,
      ),
  );
};
const saveRelationsInline = async () => {
  const form = getForm(props.formId);
  if (isRelationTable.value && form) {
    const cells = await validateScope(
      (path) => form.validateField(path as any),
      tableCellPaths(),
    );
    if (!cells.valid) {
      inlineError.value = Object.values(cells.errors)[0]?.[0];
      return;
    }
  }
  const { valid, errors } = await validateRelations({
    relations: formRelations() as any[],
    rules: getValidationRules(true, isFieldRequired.value),
    label: fieldLabel.value,
    formValues: form?.values ?? {},
  });
  if (!valid) {
    inlineError.value = errors[0];
    return;
  }
  inlineSaving.value = true;
  inlineError.value = undefined;
  try {
    const formInput = relationScopeInput.value;
    const saved = await saveScope({
      entityId: entityFormData?.id || props.formId,
      collection: entityFormData?.collection ?? Collection.Entities,
      formInput,
    });
    const stored = (saved as any)?.relationValues?.[
      relationTypeOfField.value ?? ""
    ];
    restoreRelations(
      Array.isArray(stored)
        ? stored
        : toScopeRelations(formRelations(), new Set()),
    );
    if (saved) entityFormData?.onSaved?.(saved);
    savedAnnouncement.value = inPlaceScope.messages.saved();
    savedCheck.flash();
    flashPanel();
    closeEditor();
    focusFieldValue();
  } catch {
    inlineError.value = inPlaceScope.messages.saveFailed();
  } finally {
    inlineSaving.value = false;
  }
};

// A click on a chip that links to its entity navigates there. A chip without
// a link (none configured, or shown as plain text) and a chip's value box (a
// page number) are part of the value, so those clicks open the editor instead.
const isRelationChipClick = (event?: Event): boolean => {
  if (event?.type !== "click" || !isRelationField.value) return false;
  const target = event.target as HTMLElement | null;
  const chip = target?.closest?.(".multiselect-tag");
  if (!chip) return false;
  if (
    !chip.hasAttribute("data-tag-link") ||
    target?.closest?.("[data-tag-input]")
  ) {
    event.stopPropagation();
    return false;
  }
  return true;
};

const startEditing = async (event?: Event) => {
  if (!canEditInPlace.value || isEditingInPlace.value) return;
  // A link or the copy button inside the value keeps its own click.
  if (
    event?.type === "click" &&
    isInnerControlClick(event, fieldValueRef.value)
  )
    return;
  if (isRelationChipClick(event)) return;
  if (isToggle.value) return toggleValue();
  const opened = await inPlaceScope.open({
    isDirty: () =>
      savesAsRelations.value ? relationDirty.value : inlineDirty.value,
    close: closeEditor,
    save: async () => {
      await saveInline(latestDraft.value);
      return !isEditingInPlace.value;
    },
  });
  if (!opened) return;
  if (savesAsRelations.value)
    relationsBeforeEditing.value = JSON.parse(JSON.stringify(formRelations()));
  valueBeforeEditing.value = fieldValueProxy.value;
  latestDraft.value = fieldValueProxy.value;
  savedAnnouncement.value = "";
  isEditingInPlace.value = true;
};
const toggleValue = singleFlight(async () => {
  const before = fieldValueProxy.value;
  const opened = await inPlaceScope.open({
    isDirty: () => false,
    close: inPlaceScope.release,
  });
  if (!opened) return;
  savedAnnouncement.value = "";
  await saveInline(!before);
  if (!inlineError.value) return;
  fieldValueProxy.value = before;
  inPlaceScope.release();
});
const cancelInline = () => {
  if (savesAsRelations.value) restoreRelations(relationsBeforeEditing.value);
  else fieldValueProxy.value = valueBeforeEditing.value;
  closeEditor();
  focusFieldValue();
};
const saveInline = singleFlight(async (value: unknown) => {
  if (savesAsRelations.value) return saveRelationsInline();
  fieldValueProxy.value = value;
  const { valid, errors } = await validateScope(async () => {
    const result = await field.validate();
    return { valid: result.valid, errors: result.errors };
  }, [fieldKey.value]);
  if (!valid) {
    // The field's own message says what is expected, like the edit form.
    const message =
      props.metadata.inputField?.validation?.fastValidationMessage;
    inlineError.value = message ? t(message) : Object.values(errors)[0]?.[0];
    return;
  }
  inlineSaving.value = true;
  inlineError.value = undefined;
  const savedValue = asListIfNeeded(
    toMetadataValue(value),
    !!(props.metadata.inputField as any)?.valueAsList,
  );
  const row = repeatableRow.value;
  const rows = row?.repeatableFieldsHelper.rowsForSave(
    row.index,
    props.metadata.key,
    savedValue,
  );
  try {
    const savedEntity = await saveScope({
      entityId: props.linkedEntityId || entityFormData?.id || props.formId,
      collection: entityFormData?.collection ?? Collection.Entities,
      formInput: row
        ? buildMetadataInput(row.repeatableFieldsHelper.fieldKey, rows)
        : buildMetadataInput(props.metadata.key, savedValue, editingLocale()),
    });
    if (editingLocale()) multilingualField!.updateValue(String(value ?? ""));
    field.resetField({ value: fieldValueProxy.value });
    // After resetField: a saved new row may move up, and its field's path with it.
    if (row && rows) row.repeatableFieldsHelper.markSaved(rows, row.index);
    if (savedEntity && !props.linkedEntityId)
      entityFormData?.onSaved?.(savedEntity);
    savedAnnouncement.value = inPlaceScope.messages.saved();
    savedCheck.flash();
    flashPanel();
    closeEditor();
    focusFieldValue();
  } catch {
    inlineError.value = inPlaceScope.messages.saveFailed();
  } finally {
    inlineSaving.value = false;
  }
});
// Enter and Space open the editor only when the value itself has focus, so
// a focused link inside it (or a value that can't be edited) keeps its keys.
const onActivateKey = (event: KeyboardEvent) => {
  if (!canEditInPlace.value || event.target !== event.currentTarget) return;
  event.preventDefault();
  startEditing();
};

const isEmptyValue = (value: unknown): boolean =>
  value == null || value === "" || (Array.isArray(value) && value.length === 0);

// The dashed underline marks editable text; chip values (dropdowns, pills)
// carry their own shape instead. An empty value shows "Geen waarde" bare (E12).
const underlineValue = computed<boolean>(
  () =>
    canEditInPlace.value &&
    !isToggle.value &&
    !isEmptyValue(fieldValueProxy.value) &&
    !autoCompleteType.value &&
    !isRelationTable.value &&
    !resolvedMetadataValue.value?.formatter,
);
</script>

<style scoped>
@layer utilities {
  .locked-field :deep(.multiselect),
  .locked-field :deep(.multiselect-wrapper) {
    background: var(--color-background-normal) !important;
    border-width: 0 !important;
  }

  .locked-field :deep(.multiselect-search) {
    background: var(--color-background-normal) !important;
  }
}
</style>
