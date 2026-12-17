import ViewModesTable from "../library/view-modes/ViewModesTable.vue";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";
import { isCompact } from "@/composables/useNavMenu";

const mockFormatTeaserMetadata = vi.hoisted(() => vi.fn());

vi.mock("@/helpers", async () => {
  const actualModule = await vi.importActual("@/helpers");
  return {
    ...actualModule,
    setCssVariable: () => {},
    getEntityPageRoute: () => {},
    getMappedSlug: () => {},
    formatTeaserMetadata: mockFormatTeaserMetadata,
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

  it("keeps row text plain on hover: the row link gets no underline or link colour", async () => {
    const wrapper = shallowMount(ViewModesTable, {
      props: { entities: [{ id: "entity1" }], mode: "list" } as any,
    });
    await flushPromises();

    expect(wrapper.find(".list-item-table").classes()).toEqual(
      expect.arrayContaining(["hover:no-underline", "text-inherit", "hover:text-inherit"]),
    );
  });

  it("styles the column-header row like the list-mode header (row text size, field-label colour)", async () => {
    mockFormatTeaserMetadata.mockReturnValue([
      { key: "title", label: "metadata.labels.production", value: "Silent Garden 1" },
      { key: "status", label: "metadata.labels.status", value: "published" },
    ]);
    const wrapper = shallowMount(ViewModesTable, {
      props: {
        entities: [{ id: "entity1", teaserMetadata: [] }],
        mode: "list",
      } as any,
    });
    await flushPromises();

    const header = wrapper.find('[data-cy="view-modes-table-header"]');
    expect(header.exists()).toBe(true);
    expect(header.classes()).toEqual(
      expect.arrayContaining([
        "h-(--list-header-height)",
        "text-table",
        "font-bold",
        "text-text-field-label",
      ]),
    );
    expect(header.classes()).not.toContain("text-sm");
    expect(header.classes()).not.toContain("font-semibold");
  });

  it("leaves the leading header spacer out when rows have no checkbox or new dot", async () => {
    mockEntityPageConfig.seenTracking.value = undefined;
    mockFormatTeaserMetadata.mockReturnValue([
      { key: "title", label: "metadata.labels.title", value: "x" },
    ]);
    const mountTable = (enableSelection: boolean) =>
      shallowMount(ViewModesTable, {
        props: {
          entities: [{ id: "entity1", teaserMetadata: [] }],
          mode: "list",
          enableSelection,
        } as any,
      });

    const without = mountTable(false);
    await flushPromises();
    expect(without.find('[data-cy="view-modes-table-header-leading"]').exists()).toBe(false);

    const withSelection = mountTable(true);
    await flushPromises();
    expect(withSelection.find('[data-cy="view-modes-table-header-leading"]').exists()).toBe(true);
  });

  // phones scroll the table sideways like a narrow desktop: the header stays
  it("keeps the column-header row on a small screen", async () => {
    mockFormatTeaserMetadata.mockReturnValue([
      { key: "title", label: "metadata.labels.production", value: "x" },
    ]);
    isCompact.value = true;
    const wrapper = shallowMount(ViewModesTable, {
      props: { entities: [{ id: "entity1", teaserMetadata: [] }], mode: "list" } as any,
    });
    await flushPromises();
    isCompact.value = false;

    expect(wrapper.find('[data-cy="view-modes-table-header"]').exists()).toBe(true);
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
});
