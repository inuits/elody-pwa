<template>
  <div :class="'w-full flex flex-col'">
    <div
      v-for="(element, index) in elements"
      :key="index"
      :class="[
        {
          'mb-(--gutter-panels)':
            index + 1 != elements.length &&
            element.__typename !== 'EntityListElement',
        },
        {
          'flex-1': !element.isCollapsed,
        },
      ]"
    >
      <!-- what is started inside says which element it was (usage events) -->
      <UsageSurface :name="aliasOf(element)">
        <entity-element-list
          v-if="
            element.__typename === 'EntityListElement' &&
            isElementVisible(element)
          "
          :label="element.label as string"
          :type="element.type"
          :isCollapsed="element.isCollapsed"
          :enable-advanced-filters="element.enableAdvancedFilters"
          :action-on-click="element.actionOnClick"
          :types="element.entityTypes as string[]"
          :custom-query="element.customQuery"
          :custom-query-relation-type="element.customQueryRelationType"
          :custom-query-filters="element.customQueryFilters"
          :custom-bulk-operations="element.customBulkOperations"
          :custom-query-entity-picker-list="element.customQueryEntityPickerList"
          :custom-query-entity-picker-list-filters="
            element.customQueryEntityPickerListFilters
          "
          :search-input-type="element.searchInputType"
          :entity-list="(element.entityList as Entity[]) ?? []"
          :identifiers="identifiers"
          :relationType="element.relationType"
          :entity-id="id"
          :entity-list-elements="
            getObjectsBasedOnTypename(element, 'EntityListElement')
          "
          :base-library-mode="element.baseLibraryMode"
          :disable-library-bar="element.disableLibraryBar"
          :allowed-actions-on-relations="element.allowedActionsOnRelations"
          :fetch-deep-relations="element.fetchDeepRelations"
          :entity-type="entityType"
          :id="id"
          :preview-label="previewLabel"
          :cropMediafileCoordinatesKey="element.cropMediafileCoordinatesKey"
          :open-preview-by-default="element.openPreviewByDefault ?? undefined"
          :actions-on-result="element.actionsOnResult"
          :add-entities-to-forms="element.addEntitiesToForms"
          :local-sort-key="element.localSortKey ?? undefined"
          :custom-pagination-limit-options="
            element.customPaginationLimitOptions ?? undefined
          "
          :show-count-when-collapsed="element.showCountWhenCollapsed ?? false"
          @toggle-element-collapse="
            (entityId, elementLabel) =>
              emit('toggleElementCollapse', entityId, elementLabel)
          "
        />
        <entity-element-media
          v-if="element.__typename === 'MediaFileElement'"
          :element="element"
          :identifiers="identifiers"
          :relationType="element.relationType"
          :entity-id="id"
          @toggle-element-collapse="
            (entityId, elementLabel) =>
              emit('toggleElementCollapse', entityId, elementLabel)
          "
        />
        <entity-element-single-media
          v-if="element.__typename === 'SingleMediaFileElement'"
          :element="element"
          @toggle-element-collapse="
            (entityId, elementLabel) =>
              emit('toggleElementCollapse', entityId, elementLabel)
          "
        />
        <entity-element-window
          v-if="element.__typename === 'WindowElement'"
          :element="element"
          :form-id="formId"
          :identifiers="identifiers"
          :preview-label="previewLabel"
          :entity-metadata="entityMetadata"
          :entity-relations="entityRelations"
          @resize-column="(toggled) => emit('resizeColumn', toggled)"
        />
        <entity-element-graph
          v-if="element.__typename === 'GraphElement' && !isEdit"
          :element="element"
          @toggle-element-collapse="
            (entityId, elementLabel) =>
              emit('toggleElementCollapse', entityId, elementLabel)
          "
        />
        <entity-element-manifest-viewer
          v-if="element.__typename === 'ManifestViewerElement'"
          :element="element"
        />
        <entity-element-markdown-viewer
          v-if="element.__typename === 'MarkdownViewerElement'"
          :element="element"
        />
        <entity-element-map-viewer
          v-if="element.__typename === 'MapElement'"
          :element="element"
          :entity-id="id"
        />
        <entity-element-w-y-s-i-w-y-g
          v-if="element.__typename === 'WysiwygElement'"
          :form-id="formId"
          :element="element"
        />
        <EntityElementHierarchyListViewer
          v-if="element.__typename === 'HierarchyListElement'"
          :element="element"
          :entity-id="id"
        />
        <entity-element-comments
          v-if="element.__typename === 'CommentsElement'"
          :element="element"
          :id="id"
        />
      </UsageSurface>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from "vue";
const EntityElementGraph = defineAsyncComponent(() => import("@/components/entityElements/EntityElementGraph.vue"));
import EntityElementList from "@/components/entityElements/EntityElementList.vue";
import EntityElementManifestViewer from "@/components/entityElements/EntityElementManifestViewer.vue";
import EntityElementMedia from "@/components/entityElements/EntityElementMedia.vue";
import EntityElementSingleMedia from "@/components/entityElements/EntityElementSingleMedia.vue";
import EntityElementWindow from "@/components/entityElements/EntityElementWindow.vue";
const EntityElementWYSIWYG = defineAsyncComponent(() => import("@/components/entityElements/WYSIWYG/EntityElementWYSIWYG.vue"));
const EntityElementMapViewer = defineAsyncComponent(() => import("@/components/entityElements/EntityElementMapViewer.vue"));
import EntityElementHierarchyListViewer from "@/components/entityElements/EntityElementHierarchyListViewer.vue";
import EntityElementComments from "@/components/entityElements/comments/EntityElementComments.vue";

import { computed, watch } from "vue";
import { useEditMode } from "@/composables/useEdit";
import { useRoute } from "vue-router";

import type {
  DisplayCondition,
  Entity,
  EntityListElement,
  Entitytyping,
  EntityViewElements,
  GraphElement,
  ManifestViewerElement,
  MapElement,
  MarkdownViewerElement,
  MediaFileElement,
  SingleMediaFileElement,
  WindowElement,
  HierarchyListElement,
  WysiwygElement,
  CommentsElement,
} from "@/generated-types/queries";
import EntityElementMarkdownViewer from "@/components/entityElements/EntityElementMarkdownViewer.vue";
import { getObjectsBasedOnTypename } from "@/helpers";
import { useStateManagement } from "@/composables/useStateManagement";
import { UsageSurface } from "@/analytics/usageSurface";

export type Elements =
  | EntityListElement
  | GraphElement
  | ManifestViewerElement
  | MarkdownViewerElement
  | MediaFileElement
  | SingleMediaFileElement
  | WindowElement
  | MapElement
  | WysiwygElement
  | HierarchyListElement
  | CommentsElement;

const props = withDefaults(
  defineProps<{
    elements: EntityViewElements;
    identifiers: string[];
    id: string;
    entityType: Entitytyping;
    previewLabel?: string;
    entityMetadata?: Record<string, any>;
    entityRelations?: Record<string, any>;
  }>(),
  {
    previewLabel: undefined,
    entityMetadata: undefined,
  },
);
const emit = defineEmits<{
  (event: "resizeColumn", toggled: boolean): void;
  (
    event: "toggleElementCollapse",
    entityId: string,
    elementLabel: string,
  ): void;
}>();

const formId = computed(() => props.id);
const { isEdit } = useEditMode();
const { getStateForRoute, updateStateForRoute } = useStateManagement();
const route = useRoute();

const elements = computed<Elements[]>(() => {
  const returnArray: Elements[] = [];
  const graphArray: Elements[] = [];
  Object.values(props.elements).forEach((value) => {
    if (value != null && typeof value !== "string") {
      const collapsedState = getCollapsedStateForElement(value);
      if (collapsedState !== undefined) value.isCollapsed = collapsedState;
      if (value.__typename === "GraphElement") {
        value.isCollapsed = true;
        graphArray.push(value);
      } else returnArray.push(value);
    }
  });
  graphArray.forEach((graph) => returnArray.push(graph));
  return returnArray;
});

// the element's alias in the UI declaration (completenessOverview)
const aliasOf = (element: Elements): string | undefined =>
  Object.keys(props.elements).find(
    (alias) => (props.elements as Record<string, unknown>)[alias] === element,
  );

const isElementVisible = (element: Elements): boolean => {
  if (element.__typename !== "EntityListElement") return true;
  const condition = (element as EntityListElement).displayCondition as
    | DisplayCondition
    | undefined;
  if (!condition?.key) return true;
  if (condition.value)
    return (
      String(props.entityMetadata?.[condition.key]) === String(condition.value)
    );
  return props.entityRelations?.[condition.key] !== undefined;
};

const getCollapsedStateForElement = (element: object): boolean => {
  if (!element.entityTypes) return;
  const state = getStateForRoute(route);
  return state?.UIPanelStateCollapsed?.filter(
    (panelState) => panelState.key === element.entityTypes[0],
  )[0]?.value;
};

watch(
  () => isEdit.value,
  () => {
    if (isEdit.value) {
      const state: [{ key: string; value: boolean }] = [];
      elements.value.forEach((element) => {
        if (element.entityTypes === undefined) return;
        state.push({ key: element.entityTypes[0], value: element.isCollapsed });
      });
      if (state.length > 0)
        updateStateForRoute(route, {
          UIPanelStateCollapsed: state,
        });
    }
  },
);
</script>
