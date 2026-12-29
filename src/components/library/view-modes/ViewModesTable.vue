<template>
  <div
    class="h-full"
    :class="isPreviewElement ? 'preview-container' : 'parent-container'"
  >
    <div
      :key="'table-' + previewComponentEnabled"
      class="h-full"
      :class="
        previewComponentEnabled
          ? ['grid gap-x-2 mr-2', { 'responsive-grid': !listHidden }]
          : ''
      "
    >
      <div
        v-if="showCurrentEntityFlow"
        v-show="!listHidden"
        data-cy="view-modes-table"
        class="group/table relative h-full overflow-y-auto rounded-b-card [&>:last-child_li]:border-b-0"
        :data-scrolled="scrolledSideways || undefined"
        @scroll="
          scrolledSideways = ($event.target as HTMLElement).scrollLeft > 0
        "
        :class="{ 'animate-pulse pointer-events-none': isRefetching }"
        :style="{ '--table-columns': columnsTemplate }"
      >
        <!-- phones keep the header and scroll sideways like a narrow desktop -->
        <div
          v-if="headerColumns.length > 0"
          data-cy="view-modes-table-header"
          class="sticky top-0 z-10 bg-surface flex items-center gap-2 px-2 min-w-min h-(--list-header-height) border-b border-border-subtle text-table font-bold text-text-field-label"
        >
          <div
            v-if="hasLeadingColumn"
            data-cy="view-modes-table-header-leading"
            class="w-10 shrink-0"
          >
            <!-- small screen: the list meta row above already selects the page -->
            <BaseInputCheckbox
              v-if="isSelectable && !isCompact"
              class="text-center"
              size="compact"
              :model-value="pageIsSelected"
              :item="{ id: 'select-page' }"
              :bulk-operations-context="undefined"
              :ignore-bulk-operations="true"
              :aria-label="t('bulk-operations.select-page')"
              @update:model-value="
                (selected: boolean) => emit('togglePageSelection', selected)
              "
            />
          </div>

          <div
            v-if="anyEntityHasThumbnail"
            data-cy="table-header-thumbnail"
            :class="[
              'shrink-0',
              anyEntityHasNativeSizeMedia ? 'w-52' : 'w-10',
            ]"
          />

          <div
            class="flex-1 self-stretch grid grid-cols-(--table-columns) min-w-min bg-inherit"
          >
            <div
              v-for="(col, idx) in headerColumns"
              :key="'header-' + idx"
              :class="tableColumnClass(idx, pinnedCount)"
              :style="tableColumnStyle(idx, pinnedCount)"
            >
              {{ col.label ? t(col.label) : "" }}
            </div>
          </div>

          <div
            v-if="!actionsInPreview || actionsColumnWidth"
            data-cy="view-modes-table-header-actions"
            class="shrink-0"
            :style="{ width: actionsColumnWidth }"
          />
          <div v-if="!actionsInPreview" class="w-8 shrink-0" />
        </div>

        <div
          v-for="{ key, row: entity, groupStart, groupEnd } in tableItems"
          :key="key + '_table'"
          v-memo="[
            entity?.memoKey,
            groupStart?.label,
            groupStart?.count,
            groupEnd?.hasMore,
            groupEnd?.loading,
            rowsSelectPreview,
            entity && rowTabindex(entity.id),
          ]"
        >
          <div
            v-if="groupStart"
            data-cy="view-modes-table-group-header"
            class="flex items-center justify-between gap-2 px-3 py-2 mt-2 bg-accent-highlight text-text-body font-semibold text-sm"
          >
            <span>{{ groupHeaderLabel(groupStart, t) }}</span>
            <span class="font-normal">{{ groupStart.count }}</span>
          </div>
          <component
            v-if="entity"
            :is="entity.componentTag"
            :to="entity.componentPath"
            class="list-item-table block min-w-min text-inherit hover:text-inherit hover:no-underline"
            :ref="(element) => registerRow(entity.id, element)"
            :tabindex="rowTabindex(entity.id)"
            :aria-current="
              rowsSelectPreview && entity.isPreviewOpen ? 'true' : undefined
            "
            @click="onRowClick(entity)"
            @keydown="(event: KeyboardEvent) => onRowKey(event, entity)"
          >
            <TableViewRow
              :item-id="entity.id"
              :item-type="entity.type"
              :bulk-operations-context="bulkOperationsContext"
              :buttons="entity.buttons"
              :actions-column-width="actionsColumnWidth"
              :entityTypename="entity.entityTypename"
              :teaser-metadata="entity.teaserMetadata"
              :intialValues="entity.intialValues"
              :relationValues="entity.relationValues"
              :media="entity.media"
              :media-native-size="entity.mediaNativeSize"
              :thumb-icon="entity.thumbIcon"
              :is-media-type="entity.isMediaType"
              :loading="entitiesLoading"
              :is-disabled="entity.isDisabled"
              :relation="entity.relation"
              :parent-entity-id="parentEntityIdentifiers[0]"
              :relation-type="relationType"
              :has-selection="enableSelection"
              :base-library-mode="baseLibraryMode"
              :has-thumbnail="anyEntityHasThumbnail"
              :pinned-count="pinnedCount"
              :refetch-entities="refetchEntities"
              :preview-component-enabled="previewComponentEnabled"
              :rows-select-preview="rowsSelectPreview"
              :preview-component-current-active="entity.isPreviewActive"
              :preview-open="entity.isPreviewOpen"
              :preview-component-feature-enabled="
                previewComponent !== undefined
              "
              :preview-component-list-items-coverage="
                previewComponent?.listItemsCoverage
              "
              @toggle-preview-component="
                (previewForEntityId) =>
                  togglePreviewComponent(previewForEntityId)
              "
            />
          </component>
          <div v-if="groupEnd?.hasMore" class="flex justify-center py-2">
            <BaseButtonNew
              data-cy="view-modes-table-load-more-in-group"
              :label="t('library.load-more-in-group')"
              button-size="sm"
              :loading="groupEnd.loading"
              @click="emit('loadMoreInGroup', groupEnd.id)"
            />
          </div>
        </div>
        <div v-if="hasMoreGroups" class="flex justify-center py-3">
          <BaseButtonNew
            data-cy="view-modes-table-load-more-groups"
            :label="t('library.load-more')"
            :loading="groupsLoading"
            @click="emit('loadMoreGroups')"
          />
        </div>
      </div>

      <PreviewHost
        v-if="
          previewComponentEnabled &&
          refEntities?.find((entity) => entity.id === previewForEntity)
        "
      >
        <PreviewWrapper
          :preview-component="previewComponent!"
          :entity-type="entityType"
          :entities="refEntities"
          :entities-loading="entitiesLoading"
          :config-per-view-mode="configPerViewMode"
          :entity-id="previewForEntity"
          :parent-ids="parentEntityIdentifiers"
          :cropMediafileCoordinatesKey="cropMediafileCoordinatesKey"
          :relation-type="relationType"
          :parent-entity-type="parentEntityType"
          :refetch-entities="refetchEntities"
          :detail-path="previewDetailPath"
          :row-actions="previewRowActions"
          :position="previewPosition"
          :can-hide-list="rowsSelectPreview"
          @step="stepPreview"
          @close-preview-component="closePreviewComponent"
          @toggle-preview-component="(id) => togglePreviewComponent(id)"
        />
      </PreviewHost>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { Context } from "@/composables/useBulkOperations";
import {
  ActionOnClick,
  BaseLibraryModes,
  type Entity,
  Entitytyping,
  MediaTypeEntities,
  type Metadata,
  ModalStyle,
  RelationActions,
  TypeModals,
} from "@/generated-types/queries";
import TableViewRow from "@/components/library/view-modes/TableViewRow.vue";
import BaseInputCheckbox from "@/components/base/BaseInputCheckbox.vue";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import PreviewWrapper from "@/components/previews/PreviewWrapper.vue";
import PreviewHost from "@/components/previews/PreviewHost.vue";
import { useListItemHelper } from "@/composables/useListItemHelper";
import useThumbnailHelper from "@/composables/useThumbnailHelper";
import { formatTeaserMetadata, getMappedSlug } from "@/helpers";
import { computed, inject, ref, watch } from "vue";
import { useFormHelper } from "@/composables/useFormHelper";
import { useI18n } from "vue-i18n";
import { usePreviewComponent } from "@/components/library/view-modes/composables/usePreviewComponent";
import { useEntityListHelpers } from "@/components/library/view-modes/composables/useEntityListHelpers";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import { useSeenState } from "@/composables/useSeenItems";
import { useBaseModal } from "@/composables/useBaseModal";
import {
  tableColumnClass,
  tableColumnStyle,
  tableColumnsTemplate,
  tablePinnedCount,
} from "@/components/library/view-modes/tableColumns";
import { isCompact } from "@/composables/useNavMenu";
import {
  rowButtonsBesidePreview,
  usePreviewRowSelection,
} from "@/components/library/view-modes/composables/usePreviewRowSelection";
import {
  buildTableItems,
  groupHeaderLabel,
  type EntityGroup,
} from "@/components/library/view-modes/composables/useGroupedEntities";

const props = withDefaults(
  defineProps<{
    entities: Entity[];
    entitiesLoading: boolean;
    bulkOperationsContext: Context | undefined;
    listItemRouteName: string;
    actionOnClick?: ActionOnClick;
    parentEntityIdentifiers?: string[];
    parentEntityType?: Entitytyping;
    idsOfNonSelectableEntities?: string[];
    relationType?: string;
    enableSelection: boolean;
    baseLibraryMode?: BaseLibraryModes;
    allowedActionsOnRelations?: RelationActions[];
    entityType: Entitytyping;
    configPerViewMode: object;
    showCurrentEntityFlow?: boolean;
    refetchEntities?: () => Promise<void>;
    cropMediafileCoordinatesKey?: string;
    openPreviewByDefault?: boolean;
    groups?: EntityGroup[];
    hasMoreGroups?: boolean;
    groupsLoading?: boolean;
    pageIsSelected?: boolean;
  }>(),
  {
    actionOnClick: ActionOnClick.Navigate,
    parentEntityIdentifiers: () => [],
    idsOfNonSelectableEntities: () => [],
    enableSelection: true,
    baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    allowedActionsOnRelations: () => [],
    showCurrentEntityFlow: true,
    refetchEntities: undefined,
    cropMediafileCoordinatesKey: "",
    openPreviewByDefault: undefined,
    groups: undefined,
    hasMoreGroups: false,
    groupsLoading: false,
  },
);

const emit = defineEmits<{
  (event: "loadMoreInGroup", groupId: string): void;
  (event: "loadMoreGroups"): void;
  (event: "togglePageSelection", selected: boolean): void;
  (event: "previewOpenChange", open: boolean): void;
}>();

const { t } = useI18n();
const { getMediaFilenameFromEntity, mediaHasNativeSize } = useListItemHelper();
const { getThumbnail } = useThumbnailHelper();
const { findRelation } = useFormHelper();
const { openModal } = useBaseModal();

const refEntities = ref<Entity[]>(props.entities);
const scrolledSideways = ref(false);

const {
  previewComponent,
  previewComponentEnabled,
  previewForEntity,
  togglePreviewComponent,
  openPreviewComponent,
  closePreviewComponent,
  togglePreviewForListItem,
  isPreviewComponentEnabledForListItem,
  isPreviewOpenForListItem,
} = usePreviewComponent(props, refEntities);

const {
  containerNameForPreview,
  getLinkSettings,
  isEntityDisabled,
  entityWrapperHandler,
  getButtons,
  isPreviewElement,
} = useEntityListHelpers(
  props,
  refEntities,
  previewComponentEnabled,
  openPreviewComponent,
  togglePreviewForListItem,
);

const previewDetailPath = computed(() => {
  const entity = refEntities.value.find(
    (entity) => entity.id === previewForEntity.value,
  );
  if (
    !entity ||
    (props.actionOnClick !== ActionOnClick.Navigate &&
      props.actionOnClick !== ActionOnClick.OpenPreview)
  )
    return;
  return getLinkSettings(entity, props.listItemRouteName, true).path;
});

const {
  rowsSelectPreview,
  listHidden,
  previewPosition,
  stepPreview,
  registerRow,
  rowTabindex,
  onRowClick,
  onRowKey,
  previewRowActions,
} = usePreviewRowSelection(
  props,
  refEntities,
  previewComponentEnabled,
  previewForEntity,
  entityWrapperHandler,
  (entityId, entityType) => openEntityInModal(entityId, entityType),
  (open) => emit("previewOpenChange", open),
  () => processedEntities.value,
);
const actionsInPreview = computed(
  () => rowsSelectPreview.value && !isCompact.value,
);

const { seenTracking } = useEntityPageConfig();
const { isSeen: isEntitySeen, isNew: isEntityNew } = useSeenState(seenTracking);
const isSelectable = computed<boolean>(
  () =>
    props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary &&
    props.enableSelection,
);
const hasLeadingColumn = computed<boolean>(
  () => isSelectable.value || seenTracking.value?.display === "highlightNew",
);

const isRefetching = computed(
  () => props.entitiesLoading && refEntities.value.length > 0,
);

// Whether any entity has a thumbnail — drives both header spacer and TableRow thumbnail cell
const anyEntityHasThumbnail = computed(() =>
  processedEntities.value.some((e) => e.media || e.isMediaType),
);

const anyEntityHasNativeSizeMedia = computed(() =>
  processedEntities.value.some((e) => e.mediaNativeSize),
);

// Header column definitions from first entity's metadata
const headerColumns = computed(() => {
  const first = refEntities.value[0];
  if (!first?.teaserMetadata) return [];

  const metadata = formatTeaserMetadata(
    first.teaserMetadata,
    first.intialValues,
    false,
  );
  if (!Array.isArray(metadata)) return [];

  const visibleMetadata = (metadata as Metadata[]).filter(
    (m) => m.label && !m.showOnlyInEditMode,
  );

  const targetMetadata = previewComponentEnabled.value
    ? visibleMetadata.slice(0, 1)
    : visibleMetadata;

  return targetMetadata.map(({ key, label, value }) => ({
    key,
    label,
    hasFormatter: !!(value as any)?.formatter,
  }));
});

const config: any = inject("config");
// A client can turn sticky columns off (appConfig features.hasStickyTableColumns).
const pinnedCount = computed(() =>
  config?.features?.hasStickyTableColumns === false
    ? 0
    : tablePinnedCount(headerColumns.value),
);
const columnsTemplate = computed(() =>
  tableColumnsTemplate(
    headerColumns.value,
    tablePinnedCount(headerColumns.value),
  ),
);

const actionsColumnWidth = computed(() => {
  const rowButtons = refEntities.value.map((entity) =>
    actionsInPreview.value
      ? rowButtonsBesidePreview(getButtons(entity))
      : getButtons(entity),
  );
  if (actionsInPreview.value && !rowButtons.some(Boolean)) return undefined;
  const widestRowInRem = Math.max(
    2,
    ...rowButtons.map((buttons) =>
      Object.entries(buttons ?? {})
        .filter(([key, value]) => key !== "__typename" && value)
        .reduce((rem, [key]) => rem + (key === "contextMenu" ? 6 : 2), 0),
    ),
  );
  return `${widestRowInRem}rem`;
});

const processedEntities = computed(() => {
  const previewEnabled = previewComponentEnabled.value;
  const parentId = props.parentEntityIdentifiers[0];
  const rType = props.relationType;

  return refEntities.value.map((entity) => {
    const linkSettings = getLinkSettings(entity, props.listItemRouteName);

    const relation = findRelation(entity.id, rType as string, parentId);
    const isPreviewActive = isPreviewComponentEnabledForListItem(entity.id);
    const isPreviewOpen = isPreviewOpenForListItem(entity.id);
    const isDisabled = isEntityDisabled(entity);
    const isSeen = isEntitySeen(entity.id);
    const isNew = isEntityNew(entity.id, entity.intialValues);
    const formattedMetadata = formatTeaserMetadata(
      entity.teaserMetadata,
      entity.intialValues,
      previewEnabled,
    );
    const mediaFilename = getMediaFilenameFromEntity(entity);
    const thumbnail = getThumbnail(entity);
    const buttons = getButtons(entity);

    const memoKey = [
      entity.intialValues,
      entity.teaserMetadata,
      entity.relationValues,
      relation,
      isPreviewActive,
      isPreviewOpen,
      isDisabled,
      isSeen,
      isNew,
      previewEnabled,
      props.entitiesLoading,
      props.enableSelection,
      actionsColumnWidth.value,
    ];

    return {
      originalEntity: entity,
      id: entity.id,
      type: entity.type,
      componentTag: linkSettings.tag,
      componentPath: linkSettings.path,
      buttons,
      entityTypename: getMappedSlug(entity),
      teaserMetadata: formattedMetadata,
      intialValues: entity.intialValues,
      relationValues: entity.relationValues,
      media: mediaFilename,
      mediaNativeSize: mediaHasNativeSize(entity),
      thumbIcon: thumbnail,
      isMediaType: Object.values(MediaTypeEntities).includes(
        entity.type?.toLowerCase(),
      ),
      isMarkable:
        props.allowedActionsOnRelations.includes(
          RelationActions.RemoveRelation,
        ) && props.parentEntityIdentifiers.length > 0,
      isDisabled,
      isNew,
      relation,
      isPreviewActive,
      isPreviewOpen,
      memoKey,
    };
  });
});

const tableItems = computed(() =>
  buildTableItems(processedEntities.value, props.groups),
);

const openEntityInModal = (entityId: string, entityType: Entitytyping) => {
  openModal(
    TypeModals.EntityDetailModal,
    ModalStyle.CenterWide,
    undefined,
    undefined,
    false,
    undefined,
    { entityId, entityType },
  );
};

watch(
  () => props.entities,
  (newValue) => {
    refEntities.value = newValue;
  },
);
</script>

<style scoped>
.parent-container {
  container-type: inline-size;
  container-name: parent;
}

.preview-container {
  container-type: inline-size;
  container-name: preview;
  container-name: v-bind(containerNameForPreview);
}

@container parent (min-width: 500px) {
  .responsive-grid {
    grid-template-columns: 40% 60%;
  }
}
@container parent (min-width: 630px) {
  .responsive-grid {
    grid-template-columns: 35% 65%;
  }
}
@container parent (min-width: 830px) {
  .responsive-grid {
    grid-template-columns: 30% 70%;
  }
}
@container parent (min-width: 1024px) {
  .responsive-grid {
    grid-template-columns: 25% 75%;
  }
}

/* A split nested in a preview: same tiers, against its own container */
@container preview (min-width: 500px) {
  .responsive-grid {
    grid-template-columns: 40% 60%;
  }
}
@container preview (min-width: 630px) {
  .responsive-grid {
    grid-template-columns: 35% 65%;
  }
}
@container preview (min-width: 830px) {
  .responsive-grid {
    grid-template-columns: 30% 70%;
  }
}
@container preview (min-width: 1024px) {
  .responsive-grid {
    grid-template-columns: 25% 75%;
  }
}

@container preview-without-current-entity-flow (min-width: 10px) {
  .responsive-grid {
    grid-template-columns: 100%;
  }
}

.list-item-table {
  content-visibility: auto;
  contain-intrinsic-size: 46px;
}
</style>
