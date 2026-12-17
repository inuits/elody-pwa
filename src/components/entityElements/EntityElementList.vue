<template>
  <div :class="[{ 'px-2': headerStyle === 'none' }]">
    <metadata-title v-if="headerStyle === 'none'" :metadata="{ label }" />
    <entity-element-wrapper
      data-test="entity-element-wrapper"
      :class="[
        {
          'mb-(--gutter-panels)':
            baseLibraryMode !== BaseLibraryModes.BasicBaseLibrary &&
            !isPreviewElement,
        },
        { 'ml-2': baseLibraryMode === BaseLibraryModes.BasicBaseLibrary },
      ]"
      :entity-id="entityId"
      :label="label"
      :isCollapsed="isCollapsed"
      :collapsed-count="collapsedCount"
      :base-library-mode="baseLibraryMode"
      :preview-label="previewLabel"
      :header-style="headerStyle"
      @toggle-element-collapse="
        (entityId, elementLabel) =>
          emit('toggleElementCollapse', entityId, elementLabel)
      "
    >
      <template v-slot:content>
        <div v-if="!requiresCustomQuery || queryLoaded">
          <BaseLibrary
            v-if="type === MediaFileElementTypes.Media"
            class="flex-1"
            :bulk-operations-context="
              BulkOperationsContextEnum.EntityElementMedia
            "
            :search-input-type-on-drawer="SearchInputType.AdvancedInputType"
            :predefined-entities="predefinedEntities"
            :enable-preview="true"
            :enable-advanced-filters="enableAdvancedFilters"
            :enable-bulk-operations="true"
            :action-on-click="actionOnClick"
            :parent-entity-identifiers="parentEntityIdentifiers"
            :parent-entity-type="entityType"
            :filter-type="Entitytyping.Mediafile"
            list-item-route-name="SingleEntity"
            :entity-type="Entitytyping.Mediafile"
            :relation-type="relationType"
            :use-other-query="newQuery"
            :base-library-mode="baseLibraryMode"
            :disable-library-bar="disableLibraryBar"
            :has-sticky-bars="false"
            :entity-list-elements="entityListElements"
            :allowed-actions-on-relations="allowedActionsOnRelations"
            :custom-bulk-operations="customBulkOperations"
            :custom-query-entity-picker-list="customQueryEntityPickerList"
            :custom-query-entity-picker-list-filters="
              customQueryEntityPickerListFilters
            "
            :id="id"
            :library-data-key="libraryDataKey"
            :cropMediafileCoordinatesKey="cropMediafileCoordinatesKey"
            :open-preview-by-default="openPreviewByDefault"
            :custom-pagination-limit-options="customPaginationLimitOptions"
          />
          <BaseLibrary
            class="flex-1"
            v-else
            :bulk-operations-context="
              createCustomContext(
                BulkOperationsContextEnum.EntityElementList +
                  relationType +
                  (customQueryFilters || label),
              )
            "
            :search-input-type-on-drawer="SearchInputType.AdvancedInputType"
            :enable-advanced-filters="enableAdvancedFilters"
            :enable-bulk-operations="true"
            :action-on-click="actionOnClick"
            :entity-type="types[0]"
            :parent-entity-identifiers="identifiers"
            :parent-entity-type="entityType"
            :filter-type="types[0]"
            list-item-route-name="SingleEntity"
            :relation-type="relationType"
            :has-sticky-bars="false"
            :use-other-query="newQuery"
            :base-library-mode="baseLibraryMode"
            :disable-library-bar="disableLibraryBar"
            :entity-list-elements="entityListElements"
            :allowed-actions-on-relations="allowedActionsOnRelations"
            :custom-bulk-operations="customBulkOperations"
            :custom-query-entity-picker-list="customQueryEntityPickerList"
            :custom-query-entity-picker-list-filters="
              customQueryEntityPickerListFilters
            "
            :fetch-deep-relations="fetchDeepRelations"
            :filters-need-context="filtersNeedContext"
            :id="id"
            :library-data-key="libraryDataKey"
            :actions-on-result="actionsOnResult"
            :add-entities-to-forms="addEntitiesToForms"
            :local-sort-key="localSortKey"
            :open-preview-by-default="openPreviewByDefault"
            :custom-pagination-limit-options="customPaginationLimitOptions"
          />
        </div>
      </template>
    </entity-element-wrapper>
  </div>
</template>

<script lang="ts" setup>
import type {
  ActionsOnResult,
  RelationActions,
  EntitySubelement,
} from "@/generated-types/queries";
import {
  ActionOnClick,
  SearchInputType,
  EntityListViewMode,
  type Entity,
  Entitytyping,
  MediaFileElementTypes,
  type EntityListElement,
  BaseLibraryModes,
  type FetchDeepRelations,
} from "@/generated-types/queries";
import {
  BulkOperationsContextEnum,
  useBulkOperations,
} from "@/composables/useBulkOperations";
import BaseLibrary from "@/components/library/BaseLibrary.vue";
import EntityElementWrapper from "@/components/base/EntityElementWrapper.vue";
import {
  watch,
  ref,
  onBeforeMount,
  onUnmounted,
  computed,
  provide,
  inject,
  unref,
} from "vue";
import { getLibraryDataValue } from "@/components/library/useBaseLibrary";
import { fetchDeferredLibraryCount } from "@/components/windowPanel/fetchDeferredLibraryCount";
import { useImport } from "@/composables/useImport";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import { useQueryVariablesFactory } from "@/composables/useQueryVariablesFactory";
import useUpload from "@/composables/upload/useUpload";
import { UploadStatus } from "@/composables/upload/types";
import MetadataTitle from "@/components/metadata/MetadataTitle.vue";

const config: any = inject("config");
const { createCustomContext } = useBulkOperations();
const { loadDocument } = useImport();
const { mediafileSelectionState } = useEntityMediafileSelector();
const { uploadStatus } = useUpload(config);
const {
  setIdentifiers,
  setQueryRelationType,
  setSearchInputType,
  setEntityType,
} = useQueryVariablesFactory();

const props = withDefaults(
  defineProps<{
    isCollapsed: boolean;
    enableAdvancedFilters: boolean;
    types: string[];
    label: string;
    type?: MediaFileElementTypes;
    customQuery: string;
    customQueryRelationType: string;
    customBulkOperations?: string | undefined;
    customQueryFilters: string;
    customQueryEntityPickerList?: string;
    customQueryEntityPickerListFilters?: string;
    searchInputType: string;
    entityList: Entity[];
    identifiers: string[];
    relationType: string;
    viewMode?: EntityListViewMode;
    actionOnClick?: ActionOnClick;
    baseLibraryMode?: BaseLibraryModes;
    disableLibraryBar?: boolean;
    entityId: string;
    entityListElements?: EntityListElement[];
    allowedActionsOnRelations?: RelationActions[];
    fetchDeepRelations?: FetchDeepRelations;
    entityType: Entitytyping;
    filtersNeedContext?: EntitySubelement[];
    id: string;
    previewLabel?: string;
    cropMediafileCoordinatesKey?: string;
    openPreviewByDefault?: boolean;
    actionsOnResult?: ActionsOnResult;
    addEntitiesToForms?: boolean;
    localSortKey?: string;
    customPaginationLimitOptions?: string;
    showCountWhenCollapsed?: boolean;
    headerStyle?: "normal" | "none";
  }>(),
  {
    enableAdvancedFilters: false,
    types: () => [],
    customBulkOperations: undefined,
    viewMode: EntityListViewMode.Library,
    baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    disableLibraryBar: false,
    entityListElements: undefined,
    allowedActionsOnRelations: () => [],
    filtersNeedContext: undefined,
    previewLabel: undefined,
    openPreviewByDefault: undefined,
    addEntitiesToForms: false,
    localSortKey: undefined,
    customPaginationLimitOptions: undefined,
    showCountWhenCollapsed: false,
    headerStyle: "normal",
  },
);

const emit = defineEmits<{
  (
    event: "toggleElementCollapse",
    entityId: string,
    elementLabel: string,
  ): void;
}>();

provide("mediafileViewerContext", props.customQueryFilters);
const isPreviewElement: boolean = inject("IsPreviewElement", false);

const libraryDataKey = computed(
  () => props.customQueryFilters || props.customQuery,
);

const collapsedCount = ref<number>();
watch(
  () =>
    getLibraryDataValue({ dataKey: "count", queryName: libraryDataKey.value }),
  (count) => {
    if (count !== undefined) collapsedCount.value = count;
  },
  { immediate: true },
);
let releaseDeferredCount: (() => void) | undefined;
let unmounted = false;
if (props.isCollapsed && props.showCountWhenCollapsed)
  fetchDeferredLibraryCount({
    list: {
      customQueryFilters: props.customQueryFilters,
      entityTypes: props.types,
    },
    libraryDataKey: libraryDataKey.value,
    identifiers: props.identifiers,
    parentEntity: unref(inject("ParentEntityProvider", undefined)),
  }).then((release) => {
    if (unmounted) release?.();
    else releaseDeferredCount = release;
  });
onUnmounted(() => {
  unmounted = true;
  releaseDeferredCount?.();
});

const requiresCustomQuery = computed(() => props.customQuery != undefined);
const queryLoaded = ref<boolean>(false);
const newQuery = ref<object>(undefined);
const refetchParentEntity = inject<(() => Promise<unknown> | void) | undefined>(
  "RefetchParentEntity",
  undefined,
);

onBeforeMount(async () => {
  if (requiresCustomQuery.value) await useCustomQuery();
});

watch(
  () => uploadStatus.value,
  async () => {
    if (!requiresCustomQuery.value) return;
    if (uploadStatus.value === UploadStatus.Uploading)
      queryLoaded.value = false;
    else if (
      uploadStatus.value === UploadStatus.Finished ||
      uploadStatus.value === UploadStatus.Paused
    ) {
      await refetchParentEntity?.();
      await useCustomQuery();
    }
  },
);

const useCustomQuery = async () => {
  const queryDocument = await loadDocument(props.customQuery);
  const filtersDocument = await loadDocument(props.customQueryFilters);
  setEntityType(props.types[0]);
  setQueryRelationType(props.customQueryRelationType);
  setIdentifiers(props.identifiers[0]);
  setSearchInputType(props.searchInputType);

  newQuery.value = {
    name: props.customQuery,
    document: queryDocument,
    filtersDocument: filtersDocument,
  };
  queryLoaded.value = true;
};

const predefinedEntities = computed(() => {
  const selectedFile =
    mediafileSelectionState[props.customQueryFilters]?.selectedMediafile;

  if (
    selectedFile &&
    (props.entityId === selectedFile.id || props.entityId === selectedFile.uuid)
  ) {
    return [selectedFile];
  }

  return undefined;
});

const parentEntityIdentifiers = computed(() => {
  const selectedFile =
    mediafileSelectionState[props.customQueryFilters]?.selectedMediafile;

  if (
    selectedFile &&
    (props.entityId === selectedFile.id || props.entityId === selectedFile.uuid)
  ) {
    return undefined;
  }

  return props.identifiers;
});
</script>
