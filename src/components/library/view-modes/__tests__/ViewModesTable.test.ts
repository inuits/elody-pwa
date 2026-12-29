import { describe, it, expect, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ViewModesTable from "../ViewModesTable.vue";
import {
  ActionOnClick,
  type Entity,
  ListItemCoverageTypes,
  PreviewTypes,
} from "@/generated-types/queries";
import {
  createPaginationStore,
  PaginationStoreKey,
} from "@/components/library/usePaginationStore";
import { isCompact } from "@/composables/useNavMenu";

vi.mock("@/composables/useNavMenu", async (importOriginal) => {
  const { ref } = await import("vue");
  return {
    ...(await importOriginal<typeof import("@/composables/useNavMenu")>()),
    isCompact: ref(false),
  };
});

const entityWrapperHandler = vi.hoisted(() => vi.fn());
const getButtons = vi.hoisted(() =>
  vi.fn((): any => ({ contextMenu: { delete: { label: "delete" } } })),
);

const appConfig = vi.hoisted(() => ({
  features: {} as Record<string, unknown>,
}));
vi.mock("vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue")>();
  return {
    ...actual,
    inject: (key: string, ...rest: unknown[]) =>
      key === "config"
        ? appConfig
        : (actual.inject as (...args: unknown[]) => unknown)(key, ...rest),
  };
});
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ openModal: vi.fn(), changeCloseConfirmation: vi.fn() }),
}));

vi.mock("@/composables/useEntityPageConfig", async () => {
  const { ref } = await import("vue");
  return { useEntityPageConfig: () => ({ seenTracking: ref(undefined) }) };
});

vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({ findRelation: () => "no-relation-found" }),
}));

vi.mock(
  "@/components/library/view-modes/composables/useEntityListHelpers",
  () => ({
    useEntityListHelpers: () => ({
      getLinkSettings: (entity: { id: string }) => ({
        tag: "div",
        path: `/user/${entity.id}`,
      }),
      isEntityDisabled: () => false,
      entityWrapperHandler,
      getButtons,
    }),
  }),
);

vi.mock("@/helpers", () => ({
  formatTeaserMetadata: (teaserMetadata: any, intialValues: any) =>
    Object.keys(teaserMetadata ?? {})
      .filter((key) => key !== "__typename")
      .map((key) => ({
        ...teaserMetadata[key],
        key,
        value: intialValues?.[key],
      })),
  getMappedSlug: (entity: any) => entity.type,
}));

const makeEntity = (id: string): Entity =>
  ({
    id,
    uuid: id,
    type: "user",
    teaserMetadata: { first_name: { label: "First name", key: "first_name" } },
    intialValues: { id, first_name: id },
    relationValues: {},
  }) as unknown as Entity;

const checkboxStub = {
  name: "BaseInputCheckbox",
  props: ["modelValue", "ariaLabel"],
  emits: ["update:modelValue"],
  template: "<input type='checkbox' data-cy='select-page-stub' />",
};

const mountTable = (
  props: Record<string, unknown> = {},
  provide: Record<string | symbol, unknown> = {},
) =>
  mount(ViewModesTable, {
    props: {
      entities: [makeEntity("u1"), makeEntity("u2")],
      entitiesLoading: false,
      bulkOperationsContext: undefined,
      listItemRouteName: "SingleEntity",
      entityType: "user",
      configPerViewMode: {},
      ...props,
    } as any,
    global: {
      provide,
      stubs: {
        TableViewRow: true,
        PreviewWrapper: true,
        PreviewHost: { template: "<div><slot /></div>" },
        BaseButtonNew: true,
        BaseInputCheckbox: checkboxStub,
      },
    },
  });

const selectPage = (wrapper: ReturnType<typeof mountTable>) =>
  wrapper
    .find('[data-cy="view-modes-table-header-leading"]')
    .findComponent({ name: "BaseInputCheckbox" });

describe("ViewModesTable header", () => {
  it("selects the page from the leading column", async () => {
    const wrapper = mountTable({ pageIsSelected: true });
    expect(selectPage(wrapper).exists()).toBe(true);
    expect(selectPage(wrapper).props("modelValue")).toBe(true);
    expect(selectPage(wrapper).props("ariaLabel")).toBe(
      "bulk-operations.select-page",
    );
    selectPage(wrapper).vm.$emit("update:modelValue", false);
    expect(wrapper.emitted("togglePageSelection")).toEqual([[false]]);
  });

  // A phone gets the same table, scrolling sideways; the list meta row
  // above it already selects the page.
  it("keeps its header on a phone, without a second select-page box", () => {
    isCompact.value = true;
    try {
      const wrapper = mountTable({ pageIsSelected: true });
      expect(
        wrapper.find('[data-cy="view-modes-table-header"]').exists(),
      ).toBe(true);
      expect(
        wrapper.find('[data-cy="view-modes-table-header-leading"]').exists(),
      ).toBe(true);
      expect(selectPage(wrapper).exists()).toBe(false);
    } finally {
      isCompact.value = false;
    }
  });

  it("has no select-page box when selection is off", () => {
    const wrapper = mountTable({ enableSelection: false });
    expect(
      wrapper.findComponent({ name: "BaseInputCheckbox" }).exists(),
    ).toBe(false);
  });
});

describe("ViewModesTable pinned columns", () => {
  const work = (id: string): Entity =>
    ({
      id,
      uuid: id,
      type: "work",
      teaserMetadata: {
        type: { label: "Type", key: "type" },
        title: { label: "Title", key: "title" },
        author: { label: "Author", key: "author" },
      },
      intialValues: {
        id,
        type: { formatter: "pill" },
        title: "Slaap, baby, slaap",
        author: "Schittekatte",
      },
      relationValues: {},
    }) as unknown as Entity;

  it("marks itself scrolled only while scrolled sideways", async () => {
    const wrapper = mountTable({ entities: [work("w1")] });
    const table = wrapper.find('[data-cy="view-modes-table"]');
    expect(table.classes()).toContain("group/table");
    expect(table.attributes("data-scrolled")).toBeUndefined();

    (table.element as HTMLElement).scrollLeft = 40;
    await table.trigger("scroll");
    expect(table.attributes("data-scrolled")).toBeDefined();

    (table.element as HTMLElement).scrollLeft = 0;
    await table.trigger("scroll");
    expect(table.attributes("data-scrolled")).toBeUndefined();
  });

  it("reads its header at the rows' text size", () => {
    const wrapper = mountTable({ entities: [work("w1")] });
    expect(
      wrapper.find('[data-cy="view-modes-table-header"]').classes(),
    ).toContain("text-table");
  });

  it("pins the leading badges and the title, in the header and the rows", () => {
    const wrapper = mountTable({ entities: [work("w1"), work("w2")] });
    const header = wrapper.findAll(
      '[data-cy="view-modes-table-header"] .col-primary, [data-cy="view-modes-table-header"] .col-secondary',
    );
    expect(header.map((column) => column.classes("col-pinned"))).toEqual([
      true,
      true,
      false,
    ]);
    expect(
      wrapper.findComponent({ name: "TableViewRow" }).props("pinnedCount"),
    ).toBe(2);
  });

  it("keeps hidden row labels inside its own scroll", () => {
    const wrapper = mountTable({ entities: [work("w1")] });
    expect(wrapper.find('[data-cy="view-modes-table"]').classes()).toEqual(
      expect.arrayContaining(["relative", "overflow-y-auto"]),
    );
  });

  it("ends inside the panel's rounded bottom without a double line", () => {
    const wrapper = mountTable({ entities: [work("w1")] });
    expect(wrapper.find('[data-cy="view-modes-table"]').classes()).toEqual(
      expect.arrayContaining([
        "rounded-b-card",
        "[&>:last-child_li]:border-b-0",
      ]),
    );
  });

  // Header and rows share one grid template, so their columns line up
  // without measuring; a narrow table keeps the minimums and scrolls.
  it("gives the header and rows one column template", () => {
    const wrapper = mountTable({ entities: [work("w1")] });
    expect(
      wrapper.find('[data-cy="view-modes-table"]').attributes("style"),
    ).toContain(
      "--table-columns: var(--table-col-badge) minmax(var(--table-col-title), 1fr) minmax(var(--table-col), 1fr)",
    );
  });

  // A pill column after the title (podiumnet's organisations) can hold
  // several pills, so it shares the width like any other column.
  it("only gives the leading badges a fixed width", () => {
    const contact = {
      ...work("c1"),
      teaserMetadata: {
        email: { label: "E-mail", key: "email" },
        organisation: { label: "Organisation", key: "organisation" },
      },
      intialValues: {
        id: "c1",
        email: "jos@joosens.be",
        organisation: { formatter: "pill" },
      },
    } as unknown as Entity;
    const wrapper = mountTable({ entities: [contact] });
    expect(
      wrapper.find('[data-cy="view-modes-table"]').attributes("style"),
    ).toContain(
      "--table-columns: minmax(var(--table-col-title), 1fr) minmax(var(--table-col), 1fr)",
    );
  });

  it("pins nothing when the client turns sticky columns off", () => {
    appConfig.features = { hasStickyTableColumns: false };
    const wrapper = mountTable({ entities: [work("w1")] });
    appConfig.features = {};
    expect(
      wrapper.findAll('[data-cy="view-modes-table-header"] .col-pinned'),
    ).toHaveLength(0);
    expect(
      wrapper.findComponent({ name: "TableViewRow" }).props("pinnedCount"),
    ).toBe(0);
    expect(
      wrapper.find('[data-cy="view-modes-table"]').attributes("style"),
    ).toContain("--table-columns: var(--table-col-badge) minmax(");
  });
});

describe("ViewModesTable rows while the preview beside them is open", () => {
  const mountWithOpenPreview = async (
    props: Record<string, unknown> = {},
    provide: Record<string | symbol, unknown> = {},
  ) => {
    const wrapper = mountTable(props, provide);
    await flushPromises();
    const vm = wrapper.vm as any;
    vm.previewComponent = {
      type: PreviewTypes.MediaViewer,
      listItemsCoverage: ListItemCoverageTypes.OneListItem,
    };
    vm.togglePreviewComponent("u1");
    await flushPromises();
    return wrapper;
  };
  const rows = (wrapper: ReturnType<typeof mountTable>) =>
    wrapper.findAll(".list-item-table");

  it("hands the row controls to the preview", async () => {
    const wrapper = await mountWithOpenPreview();

    expect(
      wrapper.findComponent({ name: "TableViewRow" }).props("rowsSelectPreview"),
    ).toBe(true);
    expect(
      wrapper.find('[data-cy="view-modes-table-header-actions"]').exists(),
    ).toBe(false);
  });

  it("keeps a header column for the buttons the rows keep, like download", async () => {
    getButtons.mockReturnValue({
      download: { label: "download" },
      contextMenu: { delete: { label: "delete" } },
    });
    const wrapper = await mountWithOpenPreview();
    getButtons.mockReturnValue({
      contextMenu: { delete: { label: "delete" } },
    });

    const header = wrapper.find('[data-cy="view-modes-table-header-actions"]');
    expect(header.exists()).toBe(true);
    expect(header.attributes("style")).toContain("width: 2rem");
  });

  it("lets the keyboard reach every row and marks the one on show", async () => {
    const wrapper = await mountWithOpenPreview();

    expect(rows(wrapper)[0].attributes("tabindex")).toBe("0");
    expect(rows(wrapper)[0].attributes("aria-current")).toBe("true");
    expect(rows(wrapper)[1].attributes("aria-current")).toBeUndefined();
  });

  it("opens a row on Enter, and leaves Space to the row's checkbox", async () => {
    const wrapper = await mountWithOpenPreview();
    entityWrapperHandler.mockClear();

    await rows(wrapper)[1].trigger("keydown", { key: "Enter" });
    await rows(wrapper)[0].trigger("keydown", { key: " " });

    expect(entityWrapperHandler.mock.calls.map(([entity]) => entity.id)).toEqual([
      "u2",
    ]);
  });

  it("makes the rows one tab stop, on the open row", async () => {
    const wrapper = await mountWithOpenPreview();

    expect(rows(wrapper).map((row) => row.attributes("tabindex"))).toEqual([
      "0",
      "-1",
    ]);
  });

  it("tells the library a preview is open beside the rows", async () => {
    const wrapper = await mountWithOpenPreview();

    expect(wrapper.emitted("previewOpenChange")?.at(-1)).toEqual([true]);
    (wrapper.vm as any).closePreviewComponent();
    await flushPromises();
    expect(wrapper.emitted("previewOpenChange")?.at(-1)).toEqual([false]);
  });

  it("gives the preview the row's actions and its position", async () => {
    const store = createPaginationStore();
    store.updateTotalAmount(2);
    const wrapper = await mountWithOpenPreview(
      {},
      { [PaginationStoreKey as symbol]: store },
    );
    const preview = wrapper.findComponent({ name: "PreviewWrapper" });

    expect(preview.props("position")).toEqual({ index: 1, total: 2 });
    expect(preview.props("rowActions")).toEqual(
      expect.objectContaining({
        contextMenuActions: { delete: { label: "delete" } },
        entityType: "user",
      }),
    );
  });

  it.each([
    [ActionOnClick.Navigate, "/user/u1"],
    [ActionOnClick.OpenPreview, "/user/u1"],
    [ActionOnClick.OpenInModal, undefined],
  ])("links the preview title to the detail page when rows %s", async (actionOnClick, path) => {
    const wrapper = await mountWithOpenPreview({ actionOnClick });
    expect(
      wrapper.findComponent({ name: "PreviewWrapper" }).props("detailPath"),
    ).toBe(path);
  });

  it("gives the preview all the room when the list is hidden", async () => {
    const { previewListHidden } = await import(
      "@/components/previews/usePreviewListHidden"
    );
    const wrapper = await mountWithOpenPreview();
    expect(
      wrapper.findComponent({ name: "PreviewWrapper" }).props("canHideList"),
    ).toBe(true);

    previewListHidden.value = true;
    await flushPromises();
    expect(wrapper.find('[data-cy="view-modes-table"]').isVisible()).toBe(
      false,
    );
    expect(wrapper.find(".responsive-grid").exists()).toBe(false);
    previewListHidden.value = false;
  });

  it("keeps the row controls where a row click opens a modal", async () => {
    const wrapper = await mountWithOpenPreview({ actionOnClick: "openInModal" });

    expect(
      wrapper.findComponent({ name: "TableViewRow" }).props("rowsSelectPreview"),
    ).toBe(false);
    expect(rows(wrapper)[0].attributes("tabindex")).toBeUndefined();
  });
});

describe("ViewModesTable selection", () => {
  it("shows the checkboxes when selection becomes available after the rows", async () => {
    const wrapper = mountTable({ enableSelection: false });
    await flushPromises();
    const selectable = () =>
      wrapper
        .findAllComponents({ name: "TableViewRow" })
        .map((row) => row.props("hasSelection"));
    expect(selectable()).toEqual([false, false]);

    await wrapper.setProps({ enableSelection: true });
    expect(selectable()).toEqual([true, true]);
  });
});
