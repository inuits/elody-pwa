import ViewModesTable from "../library/view-modes/ViewModesTable.vue";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";

vi.mock("@/helpers", async () => {
  const actualModule = await vi.importActual("@/helpers");
  return {
    ...actualModule,
    setCssVariable: () => {},
    getEntityPageRoute: () => {},
    getMappedSlug: () => {},
    formatTeaserMetadata: (metadata: unknown) =>
      Array.isArray(metadata) ? metadata : undefined,
    updateEntityMediafileOnlyForMediafiles: () => {},
  };
});

const mockEntityPageConfig = vi.hoisted(() => ({
  actions: [],
  hasEditMetadataButton: undefined,
  deleteButton: undefined,
  seenTracking: { value: undefined as SeenTracking | undefined },
}));

vi.mock("@/composables/useEntityPageConfig", () => ({
  useEntityPageConfig: () => mockEntityPageConfig,
}));

const mockSeenItems = vi.hoisted(() => ({
  markAsSeen: vi.fn(),
  markManyAsSeen: vi.fn(),
  unmarkManyAsSeen: vi.fn(),
}));

const mockSeenState = vi.hoisted(() => ({
  tracking: undefined as unknown,
  isSeen: vi.fn<(id: string) => boolean>(() => false),
  isNew: vi.fn<(id: string, values?: Record<string, unknown>) => boolean>(
    () => false,
  ),
}));

vi.mock("@/composables/useSeenItems", () => ({
  useSeenItems: () => mockSeenItems,
  useSeenState: (tracking: unknown) => {
    mockSeenState.tracking = tracking;
    return mockSeenState;
  },
}));

vi.mock("@/main", () => ({
  apolloClient: {
    query: vi.fn().mockResolvedValue({
      data: {},
    }),
  },
}));

const tableContainer = (wrapper: ReturnType<typeof shallowMount>) =>
  wrapper.find('[data-cy="view-modes-table"]');

describe("ViewModesTable", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetAllMocks();
  });

  describe("refetch loading state", () => {
    it("shows the loading indicator while refetching with existing entities", async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          entitiesLoading: true,
        } as any,
      });
      await flushPromises();

      expect(tableContainer(wrapper).classes()).toContain("animate-pulse");
    });

    it("does not show the loading indicator when not loading", async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          entitiesLoading: false,
        } as any,
      });
      await flushPromises();

      expect(tableContainer(wrapper).classes()).not.toContain("animate-pulse");
    });

    it("does not show the loading indicator on initial load with no entities", async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: {
          entities: [],
          entitiesLoading: true,
        } as any,
      });
      await flushPromises();

      expect(tableContainer(wrapper).classes()).not.toContain("animate-pulse");
    });
  });

  describe("seen items", () => {
    beforeEach(() => {
      mockEntityPageConfig.seenTracking.value = { display: "dimSeen" };
      mockSeenState.isSeen.mockImplementation(
        (id: string) => id === "entity1",
      );
    });

    const mountWithEntities = async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          idsOfNonSelectableEntities: ["entity2"],
        },
      });
      await flushPromises();
      return wrapper;
    };

    it("does not disable a seen entity, so it stays selectable", async () => {
      const wrapper = await mountWithEntities();

      const seenEntity = wrapper.vm.processedEntities[0];
      expect(seenEntity.id).toBe("entity1");
      expect(seenEntity.isDisabled).toBe(false);
    });

    it("keeps disabling entities that are not selectable", async () => {
      const wrapper = await mountWithEntities();

      const nonSelectableEntity = wrapper.vm.processedEntities[1];
      expect(nonSelectableEntity.id).toBe("entity2");
      expect(nonSelectableEntity.isDisabled).toBe(true);
    });

    it("includes the seen state in the memo key so the item re-renders when it changes", async () => {
      const wrapper = await mountWithEntities();

      expect(wrapper.vm.processedEntities[0].memoKey).toContain(true);
      expect(wrapper.vm.processedEntities[1].memoKey).toContain(false);
    });
  });

  describe("new items", () => {
    it("includes the new state in the memo key so the item re-renders when it changes", async () => {
      mockEntityPageConfig.seenTracking.value = {
        display: "highlightNew",
        activityKey: "last_activity_at",
      };
      mockSeenState.isNew.mockImplementation((id: string) => id === "entity1");

      const wrapper = shallowMount(ViewModesTable, {
        props: {
          entities: [
            { id: "entity1", intialValues: { last_activity_at: "2026-10-09" } },
            { id: "entity2", intialValues: { last_activity_at: "2026-10-01" } },
          ],
        } as any,
      });
      await flushPromises();

      expect(wrapper.vm.processedEntities[0].isNew).toBe(true);
      expect(wrapper.vm.processedEntities[1].isNew).toBe(false);
      expect(wrapper.vm.processedEntities[0].memoKey).toContain(true);
    });
  });

  describe("row loading state", () => {
    // A refetch returning deep-equal results keeps the same entity objects, so
    // nothing else in the memo key changes and the rows would never be patched.
    it("stops pulsing the rows when a refetch over identical entities finishes", async () => {
      const entities = [{ id: "entity1" }, { id: "entity2" }];
      const wrapper = shallowMount(ViewModesTable, {
        props: { entities, entitiesLoading: true } as any,
      });
      await flushPromises();

      const rowIsLoading = () =>
        wrapper.findComponent({ name: "TableViewRow" }).props("loading");
      expect(rowIsLoading()).toBe(true);

      await wrapper.setProps({ entities, entitiesLoading: false } as any);
      await flushPromises();

      expect(rowIsLoading()).toBe(false);
    });
  });

  describe("native size media", () => {
    const thumbnail = (nativeSize?: boolean) => ({
      teaserMetadata: {
        thumbnail: { __typename: "PanelThumbnail", key: "icon_filename", nativeSize },
      },
      intialValues: { icon_filename: "logo.png" },
    });

    it("keeps the small thumbnail column by default", async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: { entities: [{ id: "e1", ...thumbnail() }] } as any,
      });
      await flushPromises();

      expect(wrapper.vm.processedEntities[0].mediaNativeSize).toBe(false);
      expect(wrapper.vm.anyEntityHasNativeSizeMedia).toBe(false);
    });

    it("widens the thumbnail column when the thumbnail asks for its own size", async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: { entities: [{ id: "e1", ...thumbnail(true) }] } as any,
      });
      await flushPromises();

      expect(wrapper.vm.processedEntities[0].mediaNativeSize).toBe(true);
      expect(wrapper.vm.anyEntityHasNativeSizeMedia).toBe(true);
      expect(
        wrapper.findComponent({ name: "TableViewRow" }).props("mediaNativeSize"),
      ).toBe(true);
    });
  });

  describe("result labels", () => {
    const mountWithResultLabel = async () => {
      const wrapper = shallowMount(ViewModesTable, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          resultLabels: [{ id: "entity2", label: "found-elsewhere" }],
        } as any,
      });
      await flushPromises();
      return wrapper;
    };

    it("shows a label only on the result it belongs to", async () => {
      const wrapper = await mountWithResultLabel();
      const rows = wrapper.findAllComponents({ name: "TableViewRow" });

      expect(rows[0].props("resultLabel")).toBeUndefined();
      expect(rows[1].props("resultLabel")).toBe("found-elsewhere");
      expect(rows[0].props("hasResultLabels")).toBe(true);
    });

    describe("column widths", () => {
      const columnWidths = async (resultLabels: object[]) => {
        const measureText = (text: string) => ({ width: text.length * 10 });
        const getContext = vi
          .spyOn(HTMLCanvasElement.prototype, "getContext")
          .mockReturnValue({ measureText } as any);
        const teaserMetadata = [{ key: "title", label: "Original title" }];
        const wrapper = shallowMount(ViewModesTable, {
          props: {
            entities: [{ id: "entity1", teaserMetadata }],
            resultLabels,
          } as any,
        });
        await flushPromises();
        getContext.mockRestore();
        const header = wrapper.find("[data-cy='table-header-column']");
        const rowWidths = wrapper
          .findComponent({ name: "TableViewRow" })
          .props("colMinWidths");
        return [(header.element as HTMLElement).style.minWidth, ...rowWidths];
      };

      it("gives header and rows the same minimum width", async () => {
        expect(await columnWidths([])).toEqual(["140px", "140px"]);
      });

      it("only needs room for the longest word next to a label column", async () => {
        const labels = [{ id: "entity1", label: "found-elsewhere" }];

        expect(await columnWidths(labels)).toEqual(["80px", "80px"]);
      });
    });

    it("rerenders every row when the label column disappears", async () => {
      const wrapper = await mountWithResultLabel();
      const before = wrapper.vm.processedEntities.map((e: any) => e.memoKey);
      await wrapper.setProps({ resultLabels: [] });
      const rows = wrapper.findAllComponents({ name: "TableViewRow" });

      expect(wrapper.vm.processedEntities[0].memoKey).not.toEqual(before[0]);
      expect(wrapper.vm.processedEntities[1].memoKey).not.toEqual(before[1]);
      expect(rows[0].props("hasResultLabels")).toBe(false);
    });
  });
});
