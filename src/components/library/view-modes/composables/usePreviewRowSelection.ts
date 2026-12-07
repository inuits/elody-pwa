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

export const rowButtonsBesidePreview = (
  buttons: Buttons | null | undefined,
): Buttons | undefined => {
  const kept = Object.entries(buttons ?? {}).filter(
    ([key, value]) => key !== "__typename" && key !== "contextMenu" && value,
  );
  return kept.length ? (Object.fromEntries(kept) as Buttons) : undefined;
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
  stepPreview: (direction: 1 | -1, fromId?: string) => void;
  registerRow: (id: string, element: unknown) => void;
  rowTabindex: (id: string) => 0 | -1 | undefined;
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

  let openOnPageLoad: "first" | "last" | undefined;
  const openRow = (entity: Entity | undefined) => {
    if (entity) entityWrapperHandler(entity, props.listItemRouteName);
  };
  watch(refEntities, (entities) => {
    if (!openOnPageLoad) return;
    openRow(openOnPageLoad === "first" ? entities[0] : entities.at(-1));
    openOnPageLoad = undefined;
  });
  const stepPreview = (
    direction: 1 | -1,
    fromId: string | undefined = previewForEntity.value,
  ) => {
    const index = refEntities.value.findIndex((entity) => entity.id === fromId);
    if (index < 0) return;
    const neighbour = refEntities.value[index + direction];
    if (neighbour) return openRow(neighbour);
    if (!paginationStore) return;
    const page = paginationStore.currentPage.value;
    if (direction === 1) paginationStore.next();
    else paginationStore.previous();
    if (paginationStore.currentPage.value !== page)
      openOnPageLoad = direction === 1 ? "first" : "last";
  };

  const rowElements = new Map<string, HTMLElement>();
  const registerRow = (id: string, element: unknown) => {
    const node =
      element instanceof HTMLElement
        ? element
        : (element as { $el?: unknown } | null)?.$el;
    if (!(node instanceof HTMLElement)) return;
    rowElements.set(id, node);
    node
      .querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
      .forEach((input) => {
        if (rowsSelectPreview.value) input.tabIndex = -1;
        else input.removeAttribute("tabindex");
      });
  };

  const rowTabindex = (id: string): 0 | -1 | undefined => {
    if (!rowsSelectPreview.value) return undefined;
    const open = refEntities.value.some(
      (entity) => entity.id === previewForEntity.value,
    );
    const current = open ? previewForEntity.value : refEntities.value[0]?.id;
    return id === current ? 0 : -1;
  };

  let focusOnOpen = false;
  watch(
    previewForEntity,
    (id) => {
      if (!focusOnOpen || !id) return;
      focusOnOpen = false;
      rowElements.get(id)?.focus();
    },
    { flush: "post" },
  );

  const onRowKey = (event: KeyboardEvent, row: PreviewRow) => {
    if (!rowsSelectPreview.value || event.target !== event.currentTarget)
      return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusOnOpen = true;
      stepPreview(event.key === "ArrowDown" ? 1 : -1, row.id);
    } else if (event.key === "Enter") {
      event.preventDefault();
      onRowClick(row);
    } else if (event.key === " ") {
      event.preventDefault();
      rowElements
        .get(row.id)
        ?.querySelector<HTMLInputElement>('input[type="checkbox"]')
        ?.click();
    }
  };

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
    stepPreview,
    registerRow,
    rowTabindex,
    onRowClick,
    onRowKey,
    previewRowActions,
  };
};
