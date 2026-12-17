<template>
  <!-- preview-panel.md: the shared panel shell; one header with the title
       (a link to the detail page) and the close cross. -->
  <section
    role="complementary"
    :aria-labelledby="titleId"
    class="bg-surface"
    :class="shellClasses"
    @keydown.esc.stop="close"
  >
    <header
      ref="header"
      data-cy="preview-header"
      tabindex="-1"
      class="sticky top-0 z-content-raised flex items-center gap-2 p-(--panel-header-pad) bg-surface-panel-header outline-none"
    >
      <!-- full-screen on a small screen: back, where the thumb expects it -->
      <BaseButtonNew
        v-if="isCompact"
        data-cy="close-preview-component"
        class="!w-auto shrink-0"
        button-style="ghost"
        :icon="DamsIcons.AngleLeft"
        :aria-label="t('preview-component.close')"
        @click="close"
      />
      <span
        v-if="showsPager"
        data-cy="preview-pager"
        role="group"
        :aria-label="t('entity-navigation.position-label')"
        class="inline-flex items-center gap-0.5 shrink-0 rounded-pill bg-surface-muted p-(--stepper-pad)"
      >
        <BaseTooltip
          position="bottom-start"
          :tooltip-offset="4"
          :show-delay="0"
          :enable-auto-placement="false"
        >
          <template #activator="{ on, describedBy }">
            <BaseButtonNew
              v-on="on"
              :aria-describedby="describedBy"
              data-cy="preview-previous"
              class="!size-(--stepper-button-size) !p-0 !rounded-pill disabled:!bg-transparent"
              button-style="ghost"
              :icon="DamsIcons.AngleLeft"
              :aria-label="t('entity-navigation.open-previous')"
              :disabled="position!.index <= 1"
              @click="emit('step', -1)"
            />
          </template>
          <span>{{ t("entity-navigation.open-previous") }}</span>
        </BaseTooltip>
        <span
          data-cy="preview-position"
          class="px-1.5 text-label font-bold text-text-muted whitespace-nowrap tabular-nums"
          >{{ position!.index }} / {{ position!.total }}</span
        >
        <BaseTooltip
          position="bottom-start"
          :tooltip-offset="4"
          :show-delay="0"
          :enable-auto-placement="false"
        >
          <template #activator="{ on, describedBy }">
            <BaseButtonNew
              v-on="on"
              :aria-describedby="describedBy"
              data-cy="preview-next"
              class="!size-(--stepper-button-size) !p-0 !rounded-pill disabled:!bg-transparent"
              button-style="ghost"
              :icon="DamsIcons.AngleRight"
              :aria-label="t('entity-navigation.open-next')"
              :disabled="position!.index >= position!.total"
              @click="emit('step', 1)"
            />
          </template>
          <span>{{ t("entity-navigation.open-next") }}</span>
        </BaseTooltip>
      </span>
      <h3
        :id="titleId"
        data-cy="preview-title"
        aria-live="polite"
        class="flex-1 min-w-0 truncate text-(length:--text-panel-title) font-bold text-text-panel-header"
      >
        <BaseTooltip
          v-if="detailPath"
          position="bottom-start"
          :tooltip-offset="4"
          :show-delay="0"
          :enable-auto-placement="false"
        >
          <template #activator="{ on, describedBy }">
            <RouterLink
              v-on="on"
              :aria-describedby="describedBy"
              data-cy="preview-open-detail"
              :to="detailPath"
              class="inline-flex max-w-full items-center gap-1 align-middle hover:underline"
            >
              <span class="truncate">{{ title }}</span>
              <unicon
                aria-hidden="true"
                class="shrink-0 text-text-muted"
                name="arrow-up-right"
                height="16"
              />
            </RouterLink>
          </template>
          <span>{{ t("preview-component.open-detail-page") }}</span>
        </BaseTooltip>
        <template v-else>{{ title }}</template>
      </h3>
      <BaseContextMenuActions
        v-if="rowActions?.contextMenuActions"
        class="shrink-0"
        :context-menu-actions="rowActions?.contextMenuActions"
        :entity-id="entityId!"
        :entity-type="rowActions?.entityType"
        :parent-entity-id="getEntityUuid()"
        :relation="rowActions?.relation"
        :bulk-operations-context="rowActions?.bulkOperationsContext"
        :refetch-entities="refetchEntities"
        :context-label="title"
      />
      <BaseTooltip
        v-if="hasInfo"
        position="bottom-end"
        :tooltip-offset="4"
        :show-delay="0"
        :enable-auto-placement="false"
      >
        <template #activator="{ on, describedBy }">
          <BaseButtonNew
            v-on="on"
            :aria-describedby="describedBy"
            data-cy="preview-toggle-info"
            class="!w-auto shrink-0"
            :class="{ '!bg-accent-wash !text-accent-dark': !previewInfoHidden }"
            button-style="ghost"
            button-size="sm"
            :icon="DamsIcons.InfoCircle"
            :aria-label="t('preview-component.info')"
            :aria-pressed="!previewInfoHidden"
            @click="previewInfoHidden = !previewInfoHidden"
          />
        </template>
        <span>{{ t("preview-component.info") }}</span>
      </BaseTooltip>
      <BaseTooltip
        v-if="canHideList && !isCompact"
        position="bottom-end"
        :tooltip-offset="4"
        :show-delay="0"
        :enable-auto-placement="false"
      >
        <template #activator="{ on, describedBy }">
          <BaseButtonNew
            v-on="on"
            :aria-describedby="describedBy"
            data-cy="preview-toggle-list"
            class="!w-auto shrink-0"
            button-style="ghost"
            button-size="sm"
            :icon="
              previewListHidden
                ? DamsIcons.AngleDoubleRight
                : DamsIcons.AngleDoubleLeft
            "
            :aria-label="listToggleLabel"
            @click="previewListHidden = !previewListHidden"
          />
        </template>
        <span>{{ listToggleLabel }}</span>
      </BaseTooltip>
      <BaseTooltip
        v-if="!isCompact"
        position="bottom-end"
        :tooltip-offset="4"
        :show-delay="0"
        :enable-auto-placement="false"
      >
        <template #activator="{ on, describedBy }">
          <BaseButtonNew
            v-on="on"
            :aria-describedby="describedBy"
            data-cy="close-preview-component"
            class="!w-auto shrink-0"
            button-style="ghost"
            button-size="sm"
            :icon="DamsIcons.Cross"
            :aria-label="t('preview-component.close')"
            @click="close"
          />
        </template>
        <span>{{ t("preview-component.close") }}</span>
      </BaseTooltip>
    </header>
    <div
      v-if="previewLoading"
      data-cy="preview-loading"
      class="flex justify-center items-center py-8"
    >
      <spinner-loader theme="accent" :dimensions="10" />
    </div>
    <div class="@container/preview">
    <div
      data-cy="preview-content"
      :class="{
        '@4xl/preview:grid @4xl/preview:grid-cols-[minmax(0,1fr)_var(--preview-info-width)]':
          infoBeside,
      }"
    >
    <div
      class="primary-preview min-w-0"
      :class="{
        'px-4 pt-3':
          primaryPreviewElement &&
          previewComponent.type === PreviewTypes.ColumnList,
      }"
    >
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
        compact
      />
      <ViewModesMap
        v-else-if="previewComponent.type === PreviewTypes.Map"
        :map-type="
          getBasicMapProperties(configPerViewMode[ViewModes.ViewModesMap])
            .mapType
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
        :header-pager="showsPager"
        :tall="viewerTall"
        @toggle-preview-component="
          (id: string) => emit('togglePreviewComponent', id)
        "
      />
    </div>
    <!-- ui_kits/clients: a hairline under the viewer, then the label/value
       rows inside the same panel. -->
    <div
      v-if="!infoHidden"
      data-cy="preview-body"
      class="px-4 pt-2 mb-3.5"
      :class="{
        'mt-2 border-t border-border-subtle': hasViewerAbove,
        '@4xl/preview:mt-0 @4xl/preview:mb-0 @4xl/preview:pb-3.5 @4xl/preview:border-t-0 @4xl/preview:border-l @4xl/preview:h-(--preview-viewer-height-tall) @4xl/preview:overflow-y-auto':
          infoBeside,
        'grid grid-cols-[2fr_3fr] gap-x-4 items-start max-h-[calc(100vh-29rem)] overflow-y-auto':
          previewComponent.changesPreview,
      }"
    >
      <div
        class="metadata-preview min-w-0"
        v-if="
          metadataPreviewElement &&
          previewComponent.type !== PreviewTypes.History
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
          compact
          @mutated-entity-updated="refetchEntities?.()"
        />
      </div>
      <div
        class="changes-preview min-w-0 self-stretch border-l border-border-subtle pl-4"
        v-if="previewComponent.changesPreview && previewedEntity"
      >
        <ChangesPreview
          :key="entityId"
          :changes-preview="previewComponent.changesPreview"
          :entity="previewedEntity"
        />
      </div>
    </div>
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
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from "vue";
import {
  type ColumnList,
  type ContextMenuActions,
  DamsIcons,
  type Entity,
  type Entitytyping,
  GetPermissionMappingEntityDetailDocument,
  ListItemCoverageTypes,
  Permission,
  type PreviewComponent,
  PreviewTypes,
  ViewModes,
} from "@/generated-types/queries";
const ViewModesMap = defineAsyncComponent(
  () => import("@/components/library/view-modes/ViewModesMap.vue"),
);
import MediaViewerPreview from "@/components/previews/MediaViewerPreview.vue";
import { useI18n } from "vue-i18n";
import type { RouteLocationRaw } from "vue-router";
import { computed, nextTick, onMounted, provide, ref, useId, watch } from "vue";
import { useImport } from "@/composables/useImport";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import EntityColumn from "@/components/EntityColumn.vue";
import { getTitleOrNameFromEntity } from "@/helpers";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import BaseContextMenuActions from "@/components/BaseContextMenuActions.vue";
import useEntitySingle from "@/composables/useEntitySingle";
import type { Context } from "@/composables/useBulkOperations";
import SpinnerLoader from "@/components/SpinnerLoader.vue";
import { getBasicMapProperties } from "@/utils/mapProperties";
import { apolloClient } from "@/main";
import HistoryDiffPreview from "./HistoryDiffPreview.vue";
import { isCompact } from "@/composables/useNavMenu";
import ChangesPreview from "./ChangesPreview.vue";
import { previewInfoHidden, previewListHidden } from "./usePreviewListHidden";
import BaseTooltip from "@/components/base/BaseTooltip.vue";
import { useEditMode } from "@/composables/useEdit";

const { t } = useI18n();
const { loadDocument } = useImport();
const { addMediafileSelectionStateContext } = useEntityMediafileSelector();
const { getEntityUuid } = useEntitySingle();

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
    // Set when the list navigates to its entities; shows "Open detail page".
    detailPath?: RouteLocationRaw;
    position?: { index: number; total: number };
    canHideList?: boolean;
    rowActions?: {
      contextMenuActions?: ContextMenuActions;
      entityType?: Entitytyping;
      relation?: object | string;
      bulkOperationsContext: Context | undefined;
    };
  }>(),
  {},
);
const emit = defineEmits<{
  (event: "closePreviewComponent"): void;
  (event: "togglePreviewComponent", entityId: string): void;
  (event: "step", direction: 1 | -1): void;
}>();

const showsPager = computed(() => (props.position?.total ?? 0) > 1);
const listToggleLabel = computed(() =>
  t(
    previewListHidden.value
      ? "preview-component.show-list"
      : "preview-component.hide-list",
  ),
);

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
provide("RefetchPreviewEntities", props.refetchEntities);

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

// ponytail: opt-in per panel, but the permission is per entity, so other input
// fields in the same preview edit too; gate in MetadataWrapper if a client mixes them.
const hasInputField = (node: unknown): boolean =>
  !!node &&
  typeof node === "object" &&
  ((node as { __typename?: string }).__typename === "PanelMetaData"
    ? !!(node as { inputField?: unknown }).inputField
    : Object.values(node).some(hasInputField));
const hasEditablePanel = (node: unknown): boolean =>
  !!node &&
  typeof node === "object" &&
  ((node as { __typename?: string }).__typename === "WindowElementPanel"
    ? (node as { isEditable?: boolean }).isEditable === true &&
      hasInputField(node)
    : Object.values(node).some(hasEditablePanel));
const applyEditPermissions = async () => {
  const entityId = props.entityId;
  if (!entityId || !hasEditablePanel(metadataPreviewElement.value)) return;
  const result = await apolloClient.query({
    query: GetPermissionMappingEntityDetailDocument,
    variables: {
      id: entityId,
      entityType: previewedEntity.value?.type ?? props.entityType,
    },
    fetchPolicy: "no-cache",
  });
  const has = (permission: Permission) =>
    !!result.data?.PermissionMappingEntityDetail?.find(
      (mapping) => mapping.permission === permission,
    )?.hasPermission;
  useEditMode(entityId).setPermittedEditMode({
    canUpdate: has(Permission.Canupdate),
    canDelete: has(Permission.Candelete),
  });
};
watch(() => [props.entityId, metadataPreviewElement.value], applyEditPermissions);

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

const title = computed<string>(() =>
  props.previewComponent.title
    ? t(props.previewComponent.title)
    : getTitleFromEntity.value,
);
const hasViewerAbove = computed<boolean>(
  () =>
    props.previewComponent.type === PreviewTypes.MediaViewer ||
    props.previewComponent.type === PreviewTypes.Map ||
    (props.previewComponent.type === PreviewTypes.ColumnList &&
      !!primaryPreviewElement.value),
);
const primaryPreviewEntityList = computed(
  () => primaryPreviewElement.value?.column?.elements?.entityListElement,
);
const hasInfo = computed<boolean>(
  () =>
    hasViewerAbove.value &&
    !!metadataPreviewElement.value &&
    props.previewComponent.type !== PreviewTypes.History,
);
const infoHidden = computed(() => hasInfo.value && previewInfoHidden.value);
const infoBeside = computed(
  () =>
    hasInfo.value &&
    !previewInfoHidden.value &&
    props.previewComponent.type === PreviewTypes.MediaViewer &&
    !props.previewComponent.changesPreview &&
    !isCompact.value,
);
const viewerTall = computed(
  () =>
    !isCompact.value &&
    ((props.canHideList && previewListHidden.value) || infoHidden.value),
);
const titleId = useId();
const shellClasses = computed(() => {
  const styles = {
    fullScreen: "min-h-full",
    panel: "border border-border-panel rounded-card overflow-hidden",
  };
  return isCompact.value ? styles.fullScreen : styles.panel;
});
const header = ref<HTMLElement>();

// Focus moves to the header on open and back to the row's eye on close.
// Opening re-renders the list, so the eye is looked up again by entity id;
// the original opener is the fallback.
let opener: HTMLElement | null = null;
const close = async () => {
  const entityId = props.entityId;
  emit("closePreviewComponent");
  await nextTick();
  const eye = [
    ...document.querySelectorAll<HTMLElement>("[data-preview-for]"),
  ].find(
    (element) =>
      element.dataset.previewFor === entityId &&
      // the other view mode stays mounted behind v-show
      !element.closest('[style*="display: none"]'),
  );
  (eye ?? opener)?.focus();
};

onMounted(async () => {
  opener = document.activeElement as HTMLElement | null;
  // Opened from a control (the eye): move focus. Opened by default on page
  // load: nothing had focus, so leave it alone. Full-screen it never opens
  // by default, and covers the page, so it always takes focus.
  if (isCompact.value || (opener && opener !== document.body))
    header.value?.focus({ preventScroll: true });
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
