import type { MetadataWrapperProps } from "@/components/metadata/MetadataWrapper.vue";
import { type FieldContext, useField } from "vee-validate";
import {
  computed,
  inject,
  onMounted,
  ref,
  watch,
  type ComputedRef,
  type Ref,
} from "vue";
import {
  InputFieldTypes,
  type PanelMetaData,
  type PanelRelationMetaData,
  type PanelRelationRootData,
  ValidationFields,
  ValidationRules,
} from "@/generated-types/queries";
import { useConditionalValidation } from "@/composables/useConditionalValidation";
import { useVeeValidate } from "@/components/metadata/useVeeValidate";
import { useFieldValidation } from "@/components/metadata/useFieldValidation";
import { getTranslatedMessage } from "@/helpers";
import { useFormHelper } from "@/composables/useFormHelper";
import { useFieldLock } from "@/composables/useFieldLock";
import { seedRepeatableFieldValue } from "@/composables/useRepeatableFields";
import {
  getMultilingualProvideKey,
  type MultilingualFieldProvide,
} from "@/composables/useMultilingualField";

export type FieldMetadata =
  | PanelMetaData
  | PanelRelationMetaData
  | PanelRelationRootData;

const checkIfFieldIsRequired = (
  fieldMetadata: FieldMetadata,
  formId: string,
  mediafileViewerContext: any,
  conditionalFieldIsRequired: any,
): boolean => {
  const validationRulesToCheckAgainst = [
    ValidationRules.Required,
    ValidationRules.HasRequiredRelation,
    ValidationRules.HasOneOfRequiredRelations,
  ];

  if (!fieldMetadata.inputField || !fieldMetadata.inputField.validation)
    return false;

  const rulesArray: ValidationRules[] =
    (fieldMetadata.inputField.validation?.value as ValidationRules[]) || [];

  if (
    validationRulesToCheckAgainst.some((validationRule) =>
      rulesArray.includes(validationRule),
    )
  ) {
    return true;
  }

  if (fieldMetadata.inputField.validation.required_if)
    return conditionalFieldIsRequired(
      fieldMetadata.inputField.validation.required_if,
      formId,
      mediafileViewerContext,
    );

  return false;
};

export const useMetadataWrapper = (
  props: MetadataWrapperProps,
  emitAddRefetchFunction?: () => void,
): {
  getFieldKey: () => string;
  field: FieldContext;
  fieldKey: ComputedRef<string>;
  isFormatterField: ComputedRef<boolean>;
  fieldKind: ComputedRef<string>;
  fieldType: ComputedRef<InputFieldTypes | undefined>;
  fieldLabel: ComputedRef<string>;
  isFieldValid: ComputedRef<boolean>;
  isFieldRequired: ComputedRef<boolean>;
  fieldValidationRules: ComputedRef<string>;
  fieldIsPermittedToBeSeenByUser: Ref<boolean>;
  fieldIsEditableByUser: Ref<boolean>;
  fieldIsLocked: ComputedRef<boolean>;
  fieldValueProxy: ComputedRef<any>;
  fieldTooltipValue: ComputedRef<any>;
  fieldErrorMessage: ComputedRef<string | undefined>;
  resolvedMetadataValue: ComputedRef<any>;
} => {
  const formHelper = useFormHelper();
  const { forms, editableFields } = formHelper;
  const { conditionalFieldIsRequired } = useConditionalValidation();

  const mediafileViewerContext: any = inject("mediafileViewerContext", "");
  const metadataKey = props.metadata.key || props.metadata.metadataKey || "";
  const multilingual = inject<MultilingualFieldProvide>(
    getMultilingualProvideKey(metadataKey),
    undefined,
  );
  const getFieldKey = (): string => {
    const { getVeeValidateKey } = useVeeValidate();
    return getVeeValidateKey({
      metadata: props.metadata,
      linkedEntityId: props.linkedEntityId,
      relationType: props.relationType,
      isEdit: props.isEdit,
      repeatablePanelConfig: props.repeatablePanelConfig,
    });
  };

  const { isLocked: fieldIsLocked } = useFieldLock(
    () => props.formId,
    () => metadataKey,
  );

  const determineFieldPermissions = async (): Promise<void> => {
    fieldIsEditableByUser.value = !props.metadata.readOnly;
    if (!fieldIsEditableByUser.value)
      removeFieldFromEditableList(props.metadata.key);

    fieldIsPermittedToBeSeenByUser.value = props.metadata.permitted !== false;
  };

  const removeFieldFromEditableList = (fieldKey: string): void => {
    const formEditableFields = editableFields.value[props.formId] ?? [];

    editableFields.value[props.formId] = formEditableFields.filter(
      (field) => field !== fieldKey,
    );
  };

  const { getValidationRules } = useFieldValidation(
    () => props.metadata.inputField?.validation,
  );

  const fieldKey = computed(() => getFieldKey());
  const isFormatterField = computed(() => fieldKey.value.endsWith(".label"));
  const fieldLabel = computed<string>(() =>
    getTranslatedMessage(
      (props.metadata?.label as string) || "metadata.no-label",
    ),
  );
  const isFieldRequired = computed<boolean>(() =>
    checkIfFieldIsRequired(
      props.metadata,
      props.formId,
      mediafileViewerContext,
      conditionalFieldIsRequired,
    ),
  );
  const fieldValidationRules = computed<string>(() =>
    getValidationRules(props.isEdit, isFieldRequired.value),
  );
  const field: FieldContext = useField<MetadataWrapperProps>(
    fieldKey,
    fieldValidationRules,
    { label: fieldLabel },
  );
  const fieldType = computed<InputFieldTypes | undefined>(
    () => props.metadata.inputField?.type as InputFieldTypes,
  );
  const fieldKind = computed<string>(() => props.metadata.__typename as string);
  const fieldTooltipValue = computed<any>(
    () => fieldValueProxy.value?.label || fieldValueProxy.value,
  );
  const isFieldValid = computed<boolean>(() => field.meta.valid);
  const fieldErrorMessage = computed<string | undefined>(
    () => forms.value[props.formId]?.errors?.[fieldKey.value],
  );
  const fieldIsPermittedToBeSeenByUser = ref<boolean>(false);
  const fieldIsEditableByUser = ref<boolean>(false);

  // Inside a repeatable panel, `metadata.value` is the whole repetition item
  // (all sibling fields keyed by their own `.key`), since every field in the
  // group shares one repetitionKey. Drill into this field's own key to get
  // its actual (possibly diff-pill-wrapped) value.
  const resolvedMetadataValue = computed<any>(() =>
    props.repeatablePanelConfig?.isRepeatable
      ? (props.metadata.value as any)?.[metadataKey]
      : props.metadata.value,
  );

  const getNewFieldValue = (newValue: any): any => {
    if (
      fieldKind.value === "PanelRelationMetaData" &&
      field.meta.dirty &&
      props.isEdit &&
      emitAddRefetchFunction
    )
      emitAddRefetchFunction();

    if (
      isFormatterField.value &&
      newValue &&
      typeof newValue === "object" &&
      !Array.isArray(newValue) &&
      "label" in newValue
    )
      return (newValue as { label: unknown }).label;

    return newValue;
  };

  const fieldValueProxy = computed({
    get: () => {
      if (multilingual?.isEnabled?.value) {
        return multilingual.currentValue.value;
      }
      return field.value.value;
    },
    set: (val) => {
      if (multilingual?.isEnabled?.value) {
        multilingual.updateValue(val);
      }
      field.value.value = getNewFieldValue(val);
    },
  });

  const multiSelectTypes = [
    InputFieldTypes.DropdownMultiselectMetadata,
    InputFieldTypes.DropdownMultiselectRelations,
  ];

  onMounted(() => {
    let newValue = props.metadata.value;
    try {
      if (props.metadata.inputField?.autoSelectable && !newValue)
        newValue = props.metadata.inputField.options[0]?.value;
      if (props.repeatablePanelConfig?.isRepeatable)
        newValue = resolvedMetadataValue.value;
    } catch {
      throw Error("Unable to auto select value, no options available");
    }

    if (multiSelectTypes.includes(fieldType.value) && newValue === "") {
      newValue = [];
    }

    if (fieldType.value === InputFieldTypes.Checkbox && newValue === "") {
      newValue = false;
    }

    // Fields bound to relationValues (relation tables and relation dropdowns)
    // hold the form's actual relations, seeded from the entity at form creation.
    // Overwriting them with the panel's display value ("", label strings, ...)
    // would wipe existing relations and later crash the relation helpers.
    const isRelationValuesBound = fieldKey.value.startsWith(
      `${ValidationFields.RelationValues}.`,
    );
    if (!isRelationValuesBound) fieldValueProxy.value = newValue;
    if (props.repeatablePanelConfig?.isRepeatable)
      seedRepeatableFieldValue(field, field.value.value);
    determineFieldPermissions();
  });

  return {
    getFieldKey,
    field,
    fieldKey,
    isFormatterField,
    fieldKind,
    fieldType,
    fieldLabel,
    isFieldValid,
    isFieldRequired,
    fieldValidationRules,
    fieldIsPermittedToBeSeenByUser,
    fieldIsEditableByUser,
    fieldIsLocked,
    fieldValueProxy,
    fieldTooltipValue,
    fieldErrorMessage,
    resolvedMetadataValue,
  };
};
