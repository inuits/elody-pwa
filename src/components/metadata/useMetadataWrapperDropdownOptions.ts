import {
  computed,
  type ComputedRef,
  inject,
  provide,
  ref,
  type Ref,
  type ShallowRef,
  toRef,
} from "vue";
import { type MetadataWrapperProps } from "./MetadataWrapper.vue";
import type { BaseEntity } from "@/generated-types/queries";
import { useMetadataWrapper } from "./useMetadataWrapper";
import {
  type RelationConfig,
  toRelationConfig,
} from "@/composables/relations/toRelationConfig";
import {
  type RelationQueries,
  useRelationQuery,
} from "@/composables/relations/useRelationQuery";
import { useModalActions } from "@/composables/useModalActions";
import { type EntitySelectedOptions } from "@/entityLayoutCache";

export const useMetadataWrapperDropdownOptions = (
  props: MetadataWrapperProps,
  parentEntity: Ref<BaseEntity>,
): {
  initializeDropdownStates: () => void;
  metadataKeyToGetOptions: ComputedRef<string | undefined>;
  relationConfig: ComputedRef<RelationConfig>;
  optionsFormId: ComputedRef<string>;
} => {
  const { fieldKey, fieldKind } = useMetadataWrapper(props);
  const entitySelectedOptions = inject<
    ShallowRef<EntitySelectedOptions | undefined> | undefined
  >("EntitySelectedOptions", undefined);

  const selectedOptionsFromEntityQuery = async () => {
    const labels = entitySelectedOptions?.value;
    const parent = parentEntity?.value;
    const relation = props.metadata.inputField?.relationType;
    if (!labels || !parent || !relation) return null;
    if (![parent.id, parent.uuid].includes(labels.entityId)) return null;
    return ((await labels.byRelation).get(relation) ?? null) as
      | BaseEntity[]
      | null;
  };

  const fallbackEntityType = computed<string>(() =>
    ["PanelrelationMetaData", "PanelRelationRootData"].includes(fieldKind.value)
      ? fieldKey.value
      : props.metadata.key,
  );
  const relationConfig = computed<RelationConfig>(() =>
    toRelationConfig(props.metadata.inputField ?? {}, fallbackEntityType.value),
  );
  const metadataKeyToGetOptions = computed(
    () => relationConfig.value.entityType,
  );

  const fieldId = computed<string>(() => props.linkedEntityId || props.formId);
  const optionsFormId = computed<string>(() => {
    if (!props.metadata.inputField?.resolveOptionsFilterOnModalParent)
      return fieldId.value;
    return useModalActions().getParentId() || fieldId.value;
  });

  const initializeDropdownStates = (): void => {
    const config = relationConfig.value;
    if (!fieldId.value || !config.relationType || !config.searchFilter)
      throw Error(
        "Unable to initialize dropdown states, id, relationType or advancedFilterInputForSearchingOptions undefined",
      );

    const isListItem = props.listItemEntity !== undefined;
    provide<RelationQueries>("RelationQueries", {
      options: useRelationQuery(config, { formId: optionsFormId.value }),
      lookup: useRelationQuery(config, { formId: optionsFormId.value }),
      links: useRelationQuery(config, {
        formId: optionsFormId.value,
        linksOf: isListItem
          ? toRef(() => props.listItemEntity as BaseEntity)
          : (parentEntity ?? ref(undefined)),
        prefetchedLinks:
          isListItem || props.linkedEntityId
            ? undefined
            : selectedOptionsFromEntityQuery,
      }),
    });
  };

  return {
    initializeDropdownStates,
    metadataKeyToGetOptions,
    relationConfig,
    optionsFormId,
  };
};
