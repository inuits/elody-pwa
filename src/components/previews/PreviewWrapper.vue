<template>
  <div
    class="flex items-center justify-between"
    :class="[
      { 'my-2': showHeaderCloseButton && !previewComponent.changesPreview },
      {
        'bg-accent-normal rounded-t-lg mb-2': showChangesHeader,
      },
    ]"
  >
    <base-tooltip
      v-if="showHeaderCloseButton"
      position="top-right"
      :tooltip-offset="8"
      @click="emit('closePreviewComponent')"
    >
      <template #activator="{ on }">
        <div
          class="flex items-center"
          data-cy="close-preview-component"
          v-on="on"
        >
          <unicon
            class="cursor-pointer mr-4 ml-2 flex justify-center items-center"
            :name="Unicons.Cross.name"
            height="24"
          />
        </div>
      </template>
      <template #default>
        <span class="text-sm text-text-placeholder">
          <div>
            {{ t("preview-component.close") }}
          </div>
        </span>
      </template>
    </base-tooltip>
    <h1
      data-cy="entity-element-window-title"
      class="subtitle text-text-body p-2 truncate max-w-[90%]"
      v-if="previewComponent.title"
    >
      {{ t(previewComponent.title) }}
    </h1>
    <h1
      data-cy="entity-element-window-title"
      class="subtitle text-text-body p-2 truncate max-w-[90%]"
      v-if="previewComponent.type === PreviewTypes.MediaViewer"
    >
      {{ getTitleFromEntity }}
    </h1>
    <h1
      data-cy="entity-element-window-title"
      class="subtitle p-2 truncate max-w-[90%]"
      v-if="showChangesHeader"
    >
      {{ getTitleFromEntity }}
    </h1>
    <div><!-- Only here to center the title :) --></div>
  </div>
  <div
    v-if="previewLoading"
    data-cy="preview-loading"
    class="flex justify-center items-center py-8"
  >
    <spinner-loader theme="accent" :dimensions="10" />
  </div>
  <div class="primary-preview">
    <entity-column
      :key="entityId"
      v-if="
        primaryPreviewElement &&
        previewComponent.type === PreviewTypes.ColumnList
      "
      :entity="getEntitiesOrEntity()"
      :column-list="primaryPreviewElement"
      :identifiers="[entityId]"
      :entity-type="entityType"
      :preview-label="getTitleFromEntity"
      @close-preview-component="emit('closePreviewComponent')"
    />
    <ViewModesMap
      v-else-if="previewComponent.type === PreviewTypes.Map"
      :map-type="
        getBasicMapProperties(configPerViewMode[ViewModes.ViewModesMap]).mapType
      "
      :config="configPerViewMode[ViewModes.ViewModesMap]"
      :entities="getEntitiesOrEntity()"
      :is-enabled-in-preview="true"
    />
    <MediaViewerPreview
      v-else-if="previewComponent.type === PreviewTypes.MediaViewer"
      :current-mediafile="getEntitiesOrEntity()"
      :mediafiles="entities"
      :mediafiles-loading="entitiesLoading"
      :entity-id="entityId"
      :cropMediafileCoordinatesKey="cropMediafileCoordinatesKey"
      :parent-entity-id="parentIds?.[0]"
      :parent-entity-type="parentEntityType"
      :relation-type="relationType"
      :refetch-entities="refetchEntities"
      @toggle-preview-component="
        (id: string) => emit('togglePreviewComponent', id)
      "
    />
  </div>
  <div
    :class="[
      {
        'grid grid-cols-[2fr_3fr] gap-x-4 items-start max-h-[calc(100vh-29rem)] overflow-y-auto':
          previewComponent.changesPreview,
      },
    ]"
  >
    <div
      class="metadata-preview min-w-0"
      v-if="
        metadataPreviewElement && previewComponent.type !== PreviewTypes.History
      "
    >
      <entity-column
        :key="entityId"
        :entity="getEntitiesOrEntity()"
        :column-list="metadataPreviewElement"
        :identifiers="[entityId]"
        :entity-type="entityType"
        :preview-label="
          previewComponent.changesPreview ? undefined : getTitleFromEntity
        "
        @close-preview-component="emit('closePreviewComponent')"
      />
    </div>
    <div
      class="changes-preview min-w-0"
      v-if="previewComponent.changesPreview && previewedEntity"
    >
      <ChangesPreview
        :key="entityId"
        :changes-preview="previewComponent.changesPreview"
        :entity="previewedEntity"
      />
    </div>
  </div>
  <div
    class="metadata-preview"
    v-if="
      metadataPreviewElement && previewComponent.type === PreviewTypes.History
    "
  >
    <HistoryDiffPreview
      :key="entityId"
      :entity="getEntitiesOrEntity()"
      :column-list="metadataPreviewElement"
      :entity-id="entityId"
      :entities="entities"
      :entity-type="entityType"
      :parent-entity-id="parentIds[0]"
      @close-preview-component="emit('closePreviewComponent')"
    />
  </div>
</template>

<script setup lang="ts">
import {
  type ColumnList,
  type Entity,
  type Entitytyping,
  ListItemCoverageTypes,
  type PreviewComponent,
  PreviewTypes,
  ViewModes,
} from "@/generated-types/queries";
import ViewModesMap from "@/components/library/view-modes/ViewModesMap.vue";
import MediaViewerPreview from "@/components/previews/MediaViewerPreview.vue";
import { useI18n } from "vue-i18n";
import { computed, onMounted, provide, ref, watch } from "vue";
import { useImport } from "@/composables/useImport";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import EntityColumn from "@/components/EntityColumn.vue";
import { getTitleOrNameFromEntity } from "@/helpers";
import { Unicons } from "@/types";
import BaseTooltip from "@/components/base/BaseTooltip.vue";
import SpinnerLoader from "@/components/SpinnerLoader.vue";
import { useMaps } from "@/composables/useMaps";
import { apolloClient } from "@/main";
import HistoryDiffPreview from "./HistoryDiffPreview.vue";
import ChangesPreview from "./ChangesPreview.vue";

const { t } = useI18n();
const { loadDocument } = useImport();
const { addMediafileSelectionStateContext } = useEntityMediafileSelector();
const { getBasicMapProperties } = useMaps();

const props = withDefaults(
  defineProps<{
    previewComponent: PreviewComponent;
    entityType: Entitytyping;
    entities: Entity[];
    entitiesLoading: boolean;
    configPerViewMode: object;
    entityId: string | undefined;
    parentIds: string[];
    cropMediafileCoordinatesKey: string;
    relationType?: string;
    parentEntityType?: Entitytyping;
    refetchEntities?: () => Promise<void>;
  }>(),
  {},
);
const emit = defineEmits<{
  (event: "closePreviewComponent"): void;
  (event: "togglePreviewComponent", entityId: string): void;
}>();

provide("IsPreviewElement", true);
provide("OwnsRouteState", false);
provide(
  "showCurrentPreviewFlow",
  props.previewComponent.showCurrentPreviewFlow,
);
const previewedEntity = computed<Entity | undefined>(() =>
  props.entities.find((entity) => entity.id === props.entityId),
);
provide("ParentEntityProvider", previewedEntity);

const primaryPreviewElement = ref<ColumnList | undefined>(undefined);
const metadataPreviewElement = ref<ColumnList | undefined>(undefined);
const previewLoading = ref<boolean>(false);

const fetchPreviewQuery = async () => {
  const queryName = props.previewComponent.previewQuery!;
  const document = await loadDocument(queryName);
  if (!document) {
    console.error(
      `PreviewWrapper: could not load preview query document "${queryName}". ` +
        `Make sure previewQuery references an existing query name (not a fragment).`,
    );
    return;
  }
  const result = await apolloClient.query({ query: document });
  primaryPreviewElement.value = result.data.PreviewElement;
};

const fetchMetadataPreviewQuery = async () => {
  const queryName = props.previewComponent.metadataPreviewQuery!;
  const document = await loadDocument(queryName);
  if (!document) {
    console.error(
      `PreviewWrapper: could not load metadata preview query document "${queryName}". ` +
        `Make sure metadataPreviewQuery references an existing query name (not a fragment).`,
    );
    return;
  }
  const result = await apolloClient.query({ query: document });
  metadataPreviewElement.value = result.data.PreviewElement;
};

const getEntitiesOrEntity = (): Entity[] | Entity => {
  if (
    props.previewComponent.listItemsCoverage ===
    ListItemCoverageTypes.AllListItems
  )
    return props.entities;
  if (
    props.previewComponent.listItemsCoverage ===
    ListItemCoverageTypes.OneListItem
  ) {
    const entity = props.entities.find(
      (entity) => entity.id === props.entityId,
    );
    if (entity) return entity;
    else return [];
  }
};

const getTitleFromEntity = computed(() => {
  const entity = getEntitiesOrEntity();
  if (Array.isArray(entity)) return getTitleOrNameFromEntity(entity[0]);
  else return getTitleOrNameFromEntity(entity);
});

// A primary ColumnList preview renders its own close button deeper down
// (inside the entity list's EntityElementWrapper). Every other case —
// MediaViewer, Map, History, and metadata-only previews — relies on this
// header button instead.
const isPrimaryColumnListPreview = computed<boolean>(
  () =>
    props.previewComponent.type === PreviewTypes.ColumnList &&
    !!primaryPreviewElement.value,
);

const primaryPreviewEntityList = computed(
  () => primaryPreviewElement.value?.column?.elements?.entityListElement,
);

const showHeaderCloseButton = computed<boolean>(
  () => !isPrimaryColumnListPreview.value || !primaryPreviewEntityList.value,
);

const showChangesHeader = computed<boolean>(
  () =>
    !!props.previewComponent.changesPreview &&
    !isPrimaryColumnListPreview.value,
);

onMounted(async () => {
  const hasPreviewQuery =
    props.previewComponent.previewQuery ||
    props.previewComponent.metadataPreviewQuery;
  if (!hasPreviewQuery) return;

  previewLoading.value = true;
  try {
    if (props.previewComponent.previewQuery) await fetchPreviewQuery();
    if (props.previewComponent.metadataPreviewQuery)
      await fetchMetadataPreviewQuery();
  } finally {
    previewLoading.value = false;
  }
});

watch(
  () => primaryPreviewElement.value,
  () => {
    if (primaryPreviewEntityList.value) {
      addMediafileSelectionStateContext(
        primaryPreviewEntityList.value.customQueryFilters,
      );
    }
  },
  { immediate: true },
);
</script>

<style scoped></style>
