<template>
  <entity-form
    v-if="intialValues != 'no-values' && relationValues != 'no-values'"
    :key="entity.id"
    :intial-values="intialValues"
    :relation-values="relationValues"
    :uuid="entity.uuid"
    :id="entity.id"
    :type="entityType"
    :delete-query-options="entity.deleteQueryOptions"
    :locale="locale"
    :fields="panelsFields"
    @mutated-entity-updated="(mutatedEntity: BaseEntity) => emit('mutatedEntityUpdated', mutatedEntity)"
  >
    <div
      :class="[
        // ui_kits DetailScreen: page padding, panel gutter between columns
        {
          'w-full flex max-md:flex-col gap-(--gutter-panels) p-(--page-pad) overflow-y-auto':
            !isPreviewElement,
        },
        { 'pb-20': useEditHelper.isEdit && !isPreviewElement },
      ]"
    >
      <div
        v-for="(column, index) in currentColumnConfig[entity.id]"
        :key="index"
        :class="[
          'h-full min-w-0 max-md:w-full max-md:h-auto',
          convertSizeToTailwind(column.size),
        ]"
      >
        <entity-element
          :elements="column.elements"
          :identifiers="identifiers"
          :id="entity.id"
          :entity-type="entityType"
          :preview-label="previewLabel"
          :entity-metadata="intialValues"
          :entity-relations="relationValues"
          @toggle-element-collapse="(entityId, elementLabel) => toggleElementCollapse(entityId, elementLabel, undefined, isPreviewElement)"
          @resize-column="resizeColumn"
        >
        </entity-element>
      </div>
    </div>
  </entity-form>
</template>

<script lang="ts" setup>
import {
  computed,
  inject,
  reactive,
  isReactive,
  watch,
  provide,
  ref,
  onMounted,
} from "vue";
import {
  type Entity,
  type ColumnList,
  type Column,
  type Entitytyping,
  type IntialValues,
  type BaseEntity,
  type PanelMetaData,
  type WindowElementPanel,
  type WysiwygElement,
  ColumnSizes
} from "@/generated-types/queries";
import EntityElement from "./entityElements/EntityElement.vue";
import {
  convertSizeToTailwind,
  determineDefaultIntialValues,
  findPanelMetadata,
  findWysiwygElement,
} from "@/helpers";
import {
  useColumnResizeHelper,
  useEntityElementCollapseHelper
} from "@/composables/useResizeHelper";
import { useEditMode } from "@/composables/useEdit";
import EntityForm from "@/components/EntityForm.vue";
import { onBeforeRouteUpdate } from "vue-router";
import { isQueryOnlyRouteUpdate } from "@/routeUpdates";
import { useI18n } from "vue-i18n";

const props = withDefaults(
  defineProps<{
    entity: BaseEntity;
    columnList: ColumnList;
    identifiers: string[];
    entityType: Entitytyping;
    previewLabel?: string;
    compact?: boolean;
  }>(),
  {
    previewLabel: undefined,
    compact: false,
  },
);

// preview-panel.md: a preview's metadata renders as compact label/value rows.
provide("CompactPreview", props.compact);

const emit = defineEmits<{
  (event: "mutatedEntityUpdated", mutatedEntity: Entity): void
}>();
const isPreviewElement: boolean = inject("IsPreviewElement", false);

const {
  setInitialColumns,
  currentColumnConfig,
  setColumnSizes,
  resetToDefaultSizes
} = useColumnResizeHelper();
const {
  toggleElementCollapse
} = useEntityElementCollapseHelper(currentColumnConfig);
const useEditHelper = useEditMode(props.entity.id);
const { locale } = useI18n();

const intialValues = ref<IntialValues | "no-values">("no-values");
const relationValues = ref<{ [key: string]: object } | "no-values">(
  "no-values",
);

const columns = computed<Column[]>(() => {
  const returnArray: Column[] = [];

  Object.values(props.columnList).forEach((value) => {
    if (typeof value !== "string") {
      if (isReactive(value)) {
        returnArray.push(value);
      } else {
        const clonedValue = JSON.parse(JSON.stringify(value));
        returnArray.push(reactive(clonedValue));
      }
    }
  });

  return returnArray;
});

const panelsFields = computed<Record<string, PanelMetaData | WysiwygElement>>(() => {
  const fieldArray = getFieldsFromViewData(columns.value);
  const metadataMap: Record<string, PanelMetaData | WysiwygElement> = {};

  fieldArray.forEach((field) => {
    if (field.key || field.metadataKey) {
      metadataMap[field.key || field.metadataKey] = field;
    }
  });

  return metadataMap;
});

const getFieldsFromViewData = (viewData: any[]): (PanelMetaData | WysiwygElement)[] => {
  return viewData.flatMap((column) => {
    const windowElementPanels = getWindowElementPanels(column.elements || {});

    return [
      ...windowElementPanels.flatMap((panel) => findPanelMetadata(panel)),
      ...windowElementPanels.flatMap((panel) => findWysiwygElement(panel)),
      ...findPanelMetadata(column) || [],
      ...findWysiwygElement(column) || [],
    ];
  });
};

const getWindowElementPanels = (
  elements: Record<string, any>,
): WindowElementPanel[] => {
  const panels: WindowElementPanel[] = [];

  Object.values(elements).forEach((value) => {
    if (
      typeof value === "object" &&
      value?.__typename === "WindowElementPanel"
    ) {
      panels.push(value);
    }
  });

  return panels;
};

const resizeColumn = (toggled: boolean) => {
  if (toggled) {
    setColumnSizes(props.entity.id, [ColumnSizes.Fifty, ColumnSizes.Fifty]);
  } else {
    resetToDefaultSizes(props.entity.id);
  }
};

const assignIntialAndRelationValues = () => {
  intialValues.value = determineDefaultIntialValues(
    props.entity.intialValues,
    props.entity.entityView,
  );
  relationValues.value = props.entity.relationValues;
};

watch(
  () => columns.value,
  () => {
    if (columns.value) setInitialColumns(props.entity.id, columns.value);
  },
  { immediate: true },
);

onBeforeRouteUpdate(async (to, from) => {
  if (isQueryOnlyRouteUpdate(to, from)) return;
  intialValues.value = "no-values";
  relationValues.value = "no-values";
});

onMounted(() => {
  assignIntialAndRelationValues();
});

watch(
  () => props.entity,
  () => {
    assignIntialAndRelationValues();
  }
)
</script>
