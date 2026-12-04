import {
  computed,
  inject,
  onBeforeUnmount,
  watch,
  type ComputedRef,
  type Ref,
} from "vue";
import {
  ActionOnClick,
  type Buttons,
  type Entity,
  type Entitytyping,
} from "@/generated-types/queries";
import type { Context } from "@/composables/useBulkOperations";
import { previewListHidden } from "@/components/previews/usePreviewListHidden";
import { isCompact } from "@/composables/useNavMenu";
import {
  PaginationStoreKey,
  type PaginationStore,
} from "@/components/library/usePaginationStore";

export type PreviewRow = {
  id: string;
  type: Entitytyping;
  originalEntity: Entity;
};

type RowWithActions = {
  id: string;
  buttons?: Buttons | null;
  entityTypename?: Entitytyping;
  relation: unknown;
};

export const usePreviewRowSelection = (
  props: {
    actionOnClick?: ActionOnClick;
    listItemRouteName: string;
    bulkOperationsContext: Context | undefined;
  },
  refEntities: Ref<Entity[]>,
  previewComponentEnabled: Ref<boolean>,
  previewForEntity: Ref<string | undefined>,
  entityWrapperHandler: (entity: Entity, routeName: string) => void,
  openEntityInModal: (entityId: string, entityType: Entitytyping) => void,
  onPreviewOpenChange: (open: boolean) => void,
  getRows: () => RowWithActions[],
): {
  rowsSelectPreview: ComputedRef<boolean>;
  listHidden: ComputedRef<boolean>;
  previewPosition: ComputedRef<{ index: number; total: number } | undefined>;
  onRowClick: (row: PreviewRow) => void;
  onRowKey: (event: KeyboardEvent, row: PreviewRow) => void;
  previewRowActions: ComputedRef<
    | {
        contextMenuActions: Buttons["contextMenu"] | undefined;
        entityType?: Entitytyping;
        relation: unknown;
        bulkOperationsContext: Context | undefined;
      }
    | undefined
  >;
} => {
  const rowsSelectPreview = computed<boolean>(
    () =>
      previewComponentEnabled.value &&
      (props.actionOnClick === ActionOnClick.Navigate ||
        props.actionOnClick === ActionOnClick.OpenPreview),
  );

  const listHidden = computed<boolean>(
    () =>
      rowsSelectPreview.value && previewListHidden.value && !isCompact.value,
  );

  const onRowClick = (row: PreviewRow) => {
    if (props.actionOnClick === ActionOnClick.OpenInModal)
      openEntityInModal(row.id, row.type);
    else entityWrapperHandler(row.originalEntity, props.listItemRouteName);
  };
  const onRowKey = (event: KeyboardEvent, row: PreviewRow) => {
    if (!rowsSelectPreview.value) return;
    event.preventDefault();
    onRowClick(row);
  };

  const paginationStore = inject<PaginationStore | undefined>(
    PaginationStoreKey,
    undefined,
  );
  const previewPosition = computed(() => {
    const index = refEntities.value.findIndex(
      (entity) => entity.id === previewForEntity.value,
    );
    if (!paginationStore || index < 0) return;
    return {
      index:
        (paginationStore.currentPage.value - 1) * paginationStore.limit.value +
        index +
        1,
      total: paginationStore.total.value,
    };
  });

  const previewRowActions = computed(() => {
    if (!rowsSelectPreview.value) return;
    const row = getRows().find((row) => row.id === previewForEntity.value);
    if (!row) return;
    return {
      contextMenuActions: row.buttons?.contextMenu ?? undefined,
      entityType: row.entityTypename,
      relation: row.relation,
      bulkOperationsContext: props.bulkOperationsContext,
    };
  });

  watch(rowsSelectPreview, onPreviewOpenChange);
  onBeforeUnmount(() => {
    if (rowsSelectPreview.value) onPreviewOpenChange(false);
  });

  return {
    rowsSelectPreview,
    listHidden,
    previewPosition,
    onRowClick,
    onRowKey,
    previewRowActions,
  };
};
