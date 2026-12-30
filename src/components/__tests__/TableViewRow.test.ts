import TableViewRow from "../library/view-modes/TableViewRow.vue";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { shallowMount } from "@vue/test-utils";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";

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

  it("greys out a seen row", () => {
    mockSeenState.isSeen.mockReturnValue(true);

    const wrapper = shallowMount(TableViewRow, { props });

    expect(row(wrapper).classes()).toContain("grayscale");
    expect(wrapper.find("[data-cy='new-indicator']").exists()).toBe(false);
    expect(mockSeenState.isSeen).toHaveBeenCalledWith("item");
  });

  it("highlights a row with new activity", () => {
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

  describe("result label", () => {
    const column = "[data-cy='table-row-result-label']";

    it("shows the label of the result", () => {
      const wrapper = shallowMount(TableViewRow, {
        props: {
          ...props,
          hasResultLabels: true,
          resultLabel: "Found elsewhere",
        },
      });

      expect(wrapper.find(column).text()).toBe("Found elsewhere");
      expect(row(wrapper).classes()).toContain("!border-accent-accent");
    });

    it("keeps the column empty when only other rows have a label", () => {
      const wrapper = shallowMount(TableViewRow, {
        props: { ...props, hasResultLabels: true },
      });

      expect(wrapper.find(column).exists()).toBe(true);
      expect(wrapper.find(column).text()).toBe("");
      expect(row(wrapper).classes()).not.toContain("!border-accent-accent");
    });

    it("has no column when no row has a label", () => {
      const wrapper = shallowMount(TableViewRow, { props });

      expect(wrapper.find(column).exists()).toBe(false);
    });
  });
});
