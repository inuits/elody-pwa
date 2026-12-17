import TableViewRow from "../library/view-modes/TableViewRow.vue";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { shallowMount } from "@vue/test-utils";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";
import { isCompact } from "@/composables/useNavMenu";
import { rowSheetKey } from "@/components/context-menu-actions/rowSheet";

vi.mock("@/composables/useNavMenu", async () => {
  const { ref } = await import("vue");
  return { isCompact: ref(false) };
});

const mockSeenState = vi.hoisted(() => ({
  tracking: undefined as unknown,
  isSeen: vi.fn<(id: string) => boolean>(() => false),
  isNew: vi.fn<(id: string, values?: Record<string, unknown>) => boolean>(
    () => false,
  ),
}));

vi.mock("@/composables/useSeenItems", () => ({
  useSeenState: (tracking: unknown) => {
    mockSeenState.tracking = tracking;
    return mockSeenState;
  },
}));

const mockEntityPageConfig = vi.hoisted(() => ({
  seenTracking: { value: undefined as SeenTracking | undefined },
}));

vi.mock("@/composables/useEntityPageConfig", () => ({
  useEntityPageConfig: () => mockEntityPageConfig,
}));

vi.mock("@/main", () => ({
  auth: { isAuthenticated: { value: true } },
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

const props = {
  itemId: "item",
  intialValues: { last_activity_at: "2026-10-09T10:00:00Z" } as any,
  relation: "no-relation-found" as const,
  bulkOperationsContext: undefined,
  hasSelection: false,
  hasThumbnail: false,
  previewComponentEnabled: false,
  previewComponentCurrentActive: false,
  previewComponentFeatureEnabled: false,
};

const row = (wrapper: ReturnType<typeof shallowMount>) =>
  wrapper.find("[data-cy='table-row']");

describe("TableViewRow", () => {
  beforeEach(() => {
    mockSeenState.isSeen.mockReset().mockReturnValue(false);
    mockSeenState.isNew.mockReset().mockReturnValue(false);
  });

  it("uses the seen tracking of the current route", () => {
    shallowMount(TableViewRow, { props });

    expect(mockSeenState.tracking).toBe(mockEntityPageConfig.seenTracking);
  });

  it("shows a seen row's title in secondary ink without greying the row", () => {
    mockSeenState.isSeen.mockReturnValue(true);

    const wrapper = shallowMount(TableViewRow, {
      props: {
        ...props,
        teaserMetadata: [
          { key: "title", value: "Seen" },
          { key: "type", value: "Book" },
        ] as any,
      },
    });
    const columns = wrapper.findAll(".col-primary, .col-secondary");

    expect(columns[0].classes()).toContain("text-text-secondary");
    expect(columns[1].classes()).not.toContain("text-text-secondary");
    expect(row(wrapper).classes()).not.toContain("grayscale");
    expect(mockSeenState.isSeen).toHaveBeenCalledWith("item");
  });

  // A narrow table scrolls sideways; its leading columns stay put.
  it("pins the columns the table asks for, after the badges before them", () => {
    const wrapper = shallowMount(TableViewRow, {
      props: {
        ...props,
        pinnedCount: 2,
        teaserMetadata: [
          { key: "type", value: { formatter: "pill" } },
          { key: "title", value: "Slaap, baby, slaap" },
          { key: "author", value: "Schittekatte" },
        ] as any,
      },
    });
    const columns = wrapper.findAll(".col-primary, .col-secondary");

    expect(wrapper.find("[data-cy='table-row-break']").exists()).toBe(false);
    expect(columns.map((column) => column.classes("col-pinned"))).toEqual([
      true,
      true,
      false,
    ]);
    // every pinned column before the title is a badge of a fixed width
    expect(columns[1].attributes("style")).toContain(
      "left: calc(1 * var(--table-col-badge))",
    );
    // the hairline after the last pinned column, only while the table scrolls sideways
    expect(
      columns.map((column) =>
        column.classes("group-data-[scrolled]/table:border-r"),
      ),
    ).toEqual([
      false,
      true,
      false,
    ]);
    expect(columns[2].attributes("style") ?? "").not.toContain("left");
  });

  it("keeps every column off a phone, in step with the header", () => {
    expect(row(shallowMount(TableViewRow, { props })).classes()).not.toContain(
      "table-row-compact",
    );
  });

  it("highlights a row with new activity", () => {
    mockEntityPageConfig.seenTracking.value = {
      display: "highlightNew",
      activityKey: "last_activity_at",
    } as SeenTracking;
    mockSeenState.isNew.mockReturnValue(true);

    const wrapper = shallowMount(TableViewRow, { props });

    expect(row(wrapper).classes()).toContain("font-semibold");
    expect(row(wrapper).classes()).not.toContain("grayscale");
    expect(wrapper.find("[data-cy='new-indicator']").exists()).toBe(true);
    expect(mockSeenState.isNew).toHaveBeenCalledWith("item", {
      last_activity_at: "2026-10-09T10:00:00Z",
    });
  });

  it("does not highlight a row without new activity", () => {
    const wrapper = shallowMount(TableViewRow, { props });

    expect(row(wrapper).classes()).not.toContain("font-semibold");
    expect(wrapper.find("[data-cy='new-indicator']").exists()).toBe(false);
  });

  it("centers the new indicator in the selection column without a checkbox", () => {
    mockEntityPageConfig.seenTracking.value = {
      display: "highlightNew",
      activityKey: "last_activity_at",
    } as SeenTracking;
    mockSeenState.isNew.mockReturnValue(true);

    const wrapper = shallowMount(TableViewRow, { props });

    expect(wrapper.find("[data-cy='new-indicator']").classes()).toContain(
      "left-1/2",
    );
  });

  it("keeps the new indicator left of the checkbox when rows are selectable", () => {
    mockSeenState.isNew.mockReturnValue(true);

    const wrapper = shallowMount(TableViewRow, {
      props: { ...props, hasSelection: true },
    });

    expect(wrapper.find("[data-cy='new-indicator']").classes()).toContain(
      "-left-1",
    );
    expect(wrapper.find("[data-cy='new-indicator']").classes()).not.toContain(
      "left-1/2",
    );
  });

  it("toggles the preview from a real eye button", () => {
    const wrapper = shallowMount(TableViewRow, {
      props: {
        ...props,
        baseLibraryMode: "normalBaseLibrary" as any,
        previewComponentFeatureEnabled: true,
      },
    });

    expect(wrapper.find("[data-cy='table-row-preview']").exists()).toBe(true);
    wrapper.findComponent({ name: "PreviewToggle" }).vm.$emit("toggle");

    expect(wrapper.emitted("togglePreviewComponent")?.[0]).toEqual(["item"]);
  });

  it("hands its actions and eye to the preview header while it is open", () => {
    const wrapper = shallowMount(TableViewRow, {
      props: {
        ...props,
        baseLibraryMode: "normalBaseLibrary" as any,
        previewComponentFeatureEnabled: true,
        buttons: { contextMenu: { delete: { label: "delete" } } } as any,
        rowsSelectPreview: true,
      },
    });

    expect(wrapper.find("[data-cy='table-row-actions']").exists()).toBe(false);
    expect(wrapper.find("[data-cy='table-row-preview']").exists()).toBe(false);
  });

  it("keeps its own buttons, like download, beside the open preview", () => {
    const wrapper = shallowMount(TableViewRow, {
      props: {
        ...props,
        baseLibraryMode: "normalBaseLibrary" as any,
        previewComponentFeatureEnabled: true,
        buttons: {
          download: { label: "download" },
          contextMenu: { delete: { label: "delete" } },
        } as any,
        rowsSelectPreview: true,
      },
    });

    expect(wrapper.find("[data-cy='table-row-actions']").exists()).toBe(true);
    expect(
      wrapper.findComponent({ name: "EntityButtons" }).props("buttons"),
    ).toEqual({ download: { label: "download" } });
    expect(wrapper.find("[data-cy='table-row-preview']").exists()).toBe(false);
  });

  describe("on a small screen", () => {
    const mountRow = (extraProps: Record<string, unknown> = {}) =>
      shallowMount(TableViewRow, {
        props: {
          ...props,
          baseLibraryMode: "normalBaseLibrary" as any,
          previewComponentFeatureEnabled: true,
          media: "sheep.jpg",
          buttons: { contextMenu: { delete: { label: "delete" } } } as any,
          ...extraProps,
        },
      });

    beforeEach(() => {
      isCompact.value = true;
    });
    afterEach(() => {
      isCompact.value = false;
    });

    // Phones get the same table as a narrow desktop: header, one row per
    // line, scrolling sideways with badges and title pinned.
    it("stays a table row: one line, every column on the shared grid", () => {
      const wrapper = mountRow({
        pinnedCount: 2,
        teaserMetadata: [
          { key: "type", value: { formatter: "pill" } },
          { key: "title", value: "Slaap, baby, slaap" },
          { key: "author", value: "Schittekatte" },
        ] as any,
      });

      expect(row(wrapper).classes()).not.toContain("table-row-compact");
      expect(wrapper.find("[data-cy='table-row-break']").exists()).toBe(false);
      expect(wrapper.findAll(".table-cells > *")).toHaveLength(3);
    });

    it("drops the eye: Preview leads the ⋮ sheet", () => {
      expect(mountRow().findComponent({ name: "PreviewToggle" }).exists())
        .toBe(false);
    });

    // the header keeps its eye column, so the row keeps the slot to line up
    it("keeps the eye column empty, lined up under the header", () => {
      expect(mountRow().find("[data-cy='table-row-preview']").exists()).toBe(
        true,
      );
    });

    it("sizes its actions like the header's actions column", () => {
      const actions = mountRow({ actionsColumnWidth: "8rem" }).find(
        "[data-cy='table-row-actions']",
      );
      expect(actions.attributes("style")).toContain("width: 8rem");
      expect(actions.classes()).toContain("justify-center");
    });

    it("keeps the eye on a row without a ⋮", () => {
      expect(
        mountRow({ buttons: undefined })
          .findComponent({ name: "PreviewToggle" })
          .exists(),
      ).toBe(true);
    });

    it("keeps its ⋮ while a preview is open: the sheet is the only way in", () => {
      expect(
        mountRow({ rowsSelectPreview: true })
          .find("[data-cy='table-row-actions']")
          .exists(),
      ).toBe(true);
    });

    it("hands its sheet the file and its preview", () => {
      const wrapper = mountRow();
      const sheet = (wrapper.vm.$ as any).provides[rowSheetKey].value;

      expect(sheet.id).toBe("item");
      expect(sheet.thumbnailUrl).toBe(
        "/api/iiif/3/sheep.jpg/square/^100,/0/default.jpg",
      );
      sheet.preview();
      expect(wrapper.emitted("togglePreviewComponent")?.[0]).toEqual(["item"]);
    });

    it("offers no preview where the list has none", () => {
      const sheet = (
        mountRow({ previewComponentFeatureEnabled: false }).vm.$ as any
      ).provides[rowSheetKey].value;

      expect(sheet.preview).toBeUndefined();
    });
  });

  it("is a flat row with a faint hairline instead of a card border", () => {
    const classes = row(shallowMount(TableViewRow, { props })).classes();
    expect(classes).toEqual(
      expect.arrayContaining([
        "border-b",
        "border-border-faint",
        "p-(--list-row-pad)",
        "text-table",
      ]),
    );
    expect(classes).not.toContain("rounded");
    expect(classes).not.toContain("mt-1");
  });

  it("uses the compact checkbox in its dense rows", () => {
    const wrapper = shallowMount(TableViewRow, {
      props: {
        ...props,
        baseLibraryMode: "normalBaseLibrary" as any,
        hasSelection: true,
      },
    });
    expect(
      wrapper.findComponent({ name: "BaseInputCheckbox" }).props("size"),
    ).toBe("compact");
  });

  describe("row states", () => {
    const rowProps = {
      ...props,
      baseLibraryMode: "normalBaseLibrary" as any,
      hasSelection: true,
      previewComponentFeatureEnabled: true,
      previewComponentListItemsCoverage: "OneListItem" as any,
    };

    it("fills on hover", () => {
      const wrapper = shallowMount(TableViewRow, { props: rowProps });
      expect(row(wrapper).classes()).toContain("hover:bg-surface-row-hover");
    });

    it("washes a selected row with an accent row shadow", async () => {
      const wrapper = shallowMount(TableViewRow, { props: rowProps });

      await wrapper
        .findComponent({ name: "BaseInputCheckbox" })
        .vm.$emit("update:modelValue", true);

      expect(row(wrapper).classes()).toEqual(
        expect.arrayContaining(["bg-accent-wash", "shadow-accent-row"]),
      );
    });

    it("reserves the marker's width on every row, so opening one doesn't shift it", () => {
      const closed = row(shallowMount(TableViewRow, { props: rowProps })).classes();
      expect(closed).toEqual(
        expect.arrayContaining([
          "border-l-(length:--list-row-preview-border)",
          "border-l-transparent",
        ]),
      );
      expect(closed).not.toContain("border-l-accent");
    });

    it("marks the previewed row with an accent left border and no wash", () => {
      const wrapper = shallowMount(TableViewRow, {
        props: { ...rowProps, previewComponentCurrentActive: true },
      });

      expect(row(wrapper).classes()).toEqual(
        expect.arrayContaining([
          "border-l-(length:--list-row-preview-border)",
          "border-l-accent",
        ]),
      );
      expect(row(wrapper).classes()).not.toContain("bg-accent-wash");
      expect(row(wrapper).classes()).not.toContain("border-neutral-800");
    });

    it("presses the eye only while the row's preview is open", () => {
      const lastPreviewed = shallowMount(TableViewRow, {
        props: { ...rowProps, previewComponentCurrentActive: true },
      });
      const open = shallowMount(TableViewRow, {
        props: {
          ...rowProps,
          previewComponentCurrentActive: true,
          previewOpen: true,
        },
      });

      expect(
        lastPreviewed.findComponent({ name: "PreviewToggle" }).props("active"),
      ).toBe(false);
      expect(
        open.findComponent({ name: "PreviewToggle" }).props("active"),
      ).toBe(true);
    });
  });

  describe("leading column (checkbox / new dot)", () => {
    const leading = (wrapper: ReturnType<typeof shallowMount>) =>
      wrapper.find("[data-cy='table-row-leading']");

    beforeEach(() => {
      mockEntityPageConfig.seenTracking.value = undefined;
    });

    it("is left out when the row can't be selected or marked new, so the row starts at its content", () => {
      expect(leading(shallowMount(TableViewRow, { props })).exists()).toBe(false);
    });

    it("is there when the row can be selected", () => {
      const wrapper = shallowMount(TableViewRow, {
        props: { ...props, hasSelection: true },
      });
      expect(leading(wrapper).exists()).toBe(true);
    });

    it("is there when seen tracking highlights new rows", () => {
      mockEntityPageConfig.seenTracking.value = {
        display: "highlightNew",
        activityKey: "last_activity_at",
      } as SeenTracking;
      expect(leading(shallowMount(TableViewRow, { props })).exists()).toBe(true);
    });
  });

  describe("media size", () => {
    const mediaProps = { ...props, hasThumbnail: true, media: "abc-logo.jpg" };
    const imageOf = (wrapper: ReturnType<typeof shallowMount>) =>
      wrapper.findComponent({ name: "ImageViewer" });

    it("shows a small square thumbnail by default", () => {
      const wrapper = shallowMount(TableViewRow, { props: mediaProps });

      expect(imageOf(wrapper).props()).toMatchObject({
        url: "/api/iiif/3/abc-logo.jpg/square/^100,/0/default.jpg",
        heightClass: "h-10",
        widthClass: "w-10",
      });
      expect(imageOf(wrapper).classes()).toContain("object-cover");
      expect(
        wrapper.find("[data-cy='table-row-thumbnail']").classes(),
      ).toEqual(expect.arrayContaining(["w-10", "h-10"]));
    });

    it("shows the image in its own size when asked", () => {
      const wrapper = shallowMount(TableViewRow, {
        props: { ...mediaProps, mediaNativeSize: true },
      });

      expect(imageOf(wrapper).props()).toMatchObject({
        url: "/api/iiif/3/abc-logo.jpg/full/max/0/default.png",
        heightClass: "h-auto max-h-24",
        widthClass: "w-auto max-w-52",
      });
      expect(imageOf(wrapper).classes()).not.toContain("object-cover");
      const cell = wrapper.find("[data-cy='table-row-thumbnail']").classes();
      expect(cell).not.toContain("w-10");
      expect(cell).toEqual(expect.arrayContaining(["w-52", "justify-start"]));
    });
  });
});
