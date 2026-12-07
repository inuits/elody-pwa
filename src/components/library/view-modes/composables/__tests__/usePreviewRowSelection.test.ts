import { describe, it, expect, vi, beforeEach } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import {
  rowButtonsBesidePreview,
  usePreviewRowSelection,
} from "../usePreviewRowSelection";
import {
  createPaginationStore,
  PaginationStoreKey,
} from "@/components/library/usePaginationStore";
import { ActionOnClick, type Entity } from "@/generated-types/queries";

vi.mock("@/composables/useNavMenu", async () => {
  const { ref } = await import("vue");
  return { isCompact: ref(false) };
});

const page = (...ids: string[]) => ids.map((id) => ({ id }) as Entity);

const setup = (entities: Entity[], openId: string, total = 4) => {
  const refEntities = ref(entities);
  const previewForEntity = ref<string | undefined>(openId);
  const open = vi.fn((entity: Entity) => {
    previewForEntity.value = entity.id;
  });
  const store = createPaginationStore();
  store.setLimit(2);
  store.updateTotalAmount(total);
  let selection!: ReturnType<typeof usePreviewRowSelection>;
  mount(
    defineComponent({
      setup() {
        selection = usePreviewRowSelection(
          {
            actionOnClick: ActionOnClick.OpenPreview,
            listItemRouteName: "SingleEntity",
            bulkOperationsContext: undefined,
          },
          refEntities,
          ref(true),
          previewForEntity,
          open,
          vi.fn(),
          vi.fn(),
          () => [],
        );
        return () => h("div");
      },
    }),
    { global: { provide: { [PaginationStoreKey as symbol]: store } } },
  );
  return { selection, open, store, refEntities };
};

describe("usePreviewRowSelection - stepping through the previews", () => {
  beforeEach(() => vi.clearAllMocks());

  it("opens the next or previous row on the same page", () => {
    const { selection, open } = setup(page("a", "b"), "a");
    selection.stepPreview(1);
    expect(open).toHaveBeenLastCalledWith({ id: "b" }, "SingleEntity");
    selection.stepPreview(-1);
    expect(open).toHaveBeenLastCalledWith({ id: "a" }, "SingleEntity");
  });

  it("turns the page and opens its first row after the last one", async () => {
    const { selection, open, store, refEntities } = setup(page("a", "b"), "b");
    selection.stepPreview(1);
    expect(store.currentPage.value).toBe(2);
    expect(open).not.toHaveBeenCalled();
    refEntities.value = page("c", "d");
    await nextTick();
    expect(open).toHaveBeenLastCalledWith({ id: "c" }, "SingleEntity");
  });

  it("turns back a page and opens its last row before the first one", async () => {
    const { selection, open, store, refEntities } = setup(page("c", "d"), "c");
    store.setPage(2);
    selection.stepPreview(-1);
    expect(store.currentPage.value).toBe(1);
    refEntities.value = page("a", "b");
    await nextTick();
    expect(open).toHaveBeenLastCalledWith({ id: "b" }, "SingleEntity");
  });

  it("does nothing past the very first or last row", () => {
    const { selection, open, store } = setup(page("a", "b"), "a");
    selection.stepPreview(-1);
    expect(open).not.toHaveBeenCalled();
    expect(store.currentPage.value).toBe(1);
  });
});

describe("usePreviewRowSelection - keyboard on the rows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = "";
  });

  const rowElement = (id: string) => {
    const element = document.createElement("a");
    element.dataset.id = id;
    element.tabIndex = 0;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    element.appendChild(checkbox);
    document.body.appendChild(element);
    return element;
  };
  const register = (
    selection: ReturnType<typeof usePreviewRowSelection>,
    ids: string[],
  ) => Object.fromEntries(ids.map((id) => {
    const element = rowElement(id);
    selection.registerRow(id, element);
    return [id, element];
  }));
  const key = (target: HTMLElement, name: string) => {
    const event = new KeyboardEvent("keydown", { key: name, cancelable: true });
    Object.defineProperty(event, "target", { value: target });
    Object.defineProperty(event, "currentTarget", { value: target });
    return event;
  };
  const row = (id: string) => ({ id, type: "asset", originalEntity: { id } }) as any;

  it("makes the rows one tab stop: the open row, else the first", () => {
    const open = setup(page("a", "b"), "b").selection;
    expect(open.rowTabindex("a")).toBe(-1);
    expect(open.rowTabindex("b")).toBe(0);
    const none = setup(page("a", "b"), "x").selection;
    expect(none.rowTabindex("a")).toBe(0);
    expect(none.rowTabindex("b")).toBe(-1);
  });

  it("takes the row checkboxes out of the tab order", () => {
    const { selection } = setup(page("a", "b"), "a");
    const rows = register(selection, ["a", "b"]);
    expect(rows.a.querySelector("input")!.tabIndex).toBe(-1);
  });

  it("opens and focuses the next or previous row with the arrow keys", async () => {
    const { selection, open } = setup(page("a", "b"), "a");
    const rows = register(selection, ["a", "b"]);
    const down = key(rows.a, "ArrowDown");
    selection.onRowKey(down, row("a"));
    expect(down.defaultPrevented).toBe(true);
    expect(open).toHaveBeenLastCalledWith({ id: "b" }, "SingleEntity");
    await nextTick();
    expect(document.activeElement).toBe(rows.b);
    selection.onRowKey(key(rows.b, "ArrowUp"), row("b"));
    await nextTick();
    expect(document.activeElement).toBe(rows.a);
  });

  it("focuses the opened row after the arrow turns the page", async () => {
    const { selection, refEntities } = setup(page("a", "b"), "b");
    const rows = register(selection, ["a", "b"]);
    selection.onRowKey(key(rows.b, "ArrowDown"), row("b"));
    refEntities.value = page("c", "d");
    const next = register(selection, ["c", "d"]);
    await nextTick();
    await nextTick();
    expect(document.activeElement).toBe(next.c);
  });

  it("toggles the row's checkbox with Space and opens with Enter", () => {
    const { selection, open } = setup(page("a", "b"), "a");
    const rows = register(selection, ["a", "b"]);
    const checkbox = rows.b.querySelector("input")!;
    const click = vi.spyOn(checkbox, "click");
    const space = key(rows.b, " ");
    selection.onRowKey(space, row("b"));
    expect(click).toHaveBeenCalled();
    expect(space.defaultPrevented).toBe(true);
    expect(open).not.toHaveBeenCalled();
    selection.onRowKey(key(rows.b, "Enter"), row("b"));
    expect(open).toHaveBeenCalledWith({ id: "b" }, "SingleEntity");
  });

  it("leaves keys pressed inside a row's own controls alone", () => {
    const { selection, open } = setup(page("a", "b"), "a");
    const rows = register(selection, ["a", "b"]);
    const event = new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true });
    Object.defineProperty(event, "target", { value: rows.a.querySelector("input") });
    Object.defineProperty(event, "currentTarget", { value: rows.a });
    selection.onRowKey(event, row("a"));
    expect(open).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe("rowButtonsBesidePreview", () => {
  it("keeps the row's own buttons and drops the menu that moves to the header", () => {
    const download = { label: "download" };
    expect(
      rowButtonsBesidePreview({
        __typename: "Buttons",
        download,
        contextMenu: { delete: { label: "delete" } },
      } as any),
    ).toEqual({ download });
  });

  it("returns nothing when only the menu is left", () => {
    expect(
      rowButtonsBesidePreview({ contextMenu: { delete: {} } } as any),
    ).toBeUndefined();
    expect(rowButtonsBesidePreview(undefined)).toBeUndefined();
  });
});
