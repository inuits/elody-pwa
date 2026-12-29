import ViewModesList from "../library/view-modes/ViewModesList.vue";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import {
  createPaginationStore,
  PaginationStoreKey,
} from "@/components/library/usePaginationStore";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";
import {
  ListItemCoverageTypes,
  type PreviewComponent,
  PreviewTypes,
} from "@/generated-types/queries";

vi.mock("@/helpers", async () => {
  const actualModule = await vi.importActual("@/helpers");
  return {
    ...actualModule,
    setCssVariable: () => {},
    getEntityPageRoute: () => {},
    getMappedSlug: () => {},
    formatTeaserMetadata: () => {},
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

describe("ViewModesList", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetAllMocks();
  });

  describe("PreviewComponent", () => {
    const previewComponentMediaViewer = {
      type: PreviewTypes.MediaViewer,
      title: "panel-labels.preview-mediafiles",
      listItemsCoverage: ListItemCoverageTypes.OneListItem,
    } as PreviewComponent;

    const previewComponentMap = {
      type: PreviewTypes.Map,
      title: "panel-labels.preview-map",
      listItemsCoverage: ListItemCoverageTypes.AllListItems,
    } as PreviewComponent;

    it("enables previewcomponent (media type) with preview enabled for only 1 list items with the given id", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
        },
      });
      await flushPromises();

      wrapper.vm.previewComponent = previewComponentMediaViewer;
      expect(wrapper.vm.previewComponent).toStrictEqual(
        previewComponentMediaViewer,
      );

      wrapper.vm.togglePreviewComponent("entity1");
      expect(wrapper.vm.previewComponentEnabled).toBe(true);
      expect(wrapper.vm.isPreviewComponentEnabledForListItem("entity1")).toBe(
        true,
      );
      expect(wrapper.vm.isPreviewComponentEnabledForListItem("entity2")).toBe(
        false,
      );
    });

    it("enables previewcomponent (map type) with preview enabled for all list items", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
        },
      });
      await flushPromises();

      wrapper.vm.previewComponent = previewComponentMap;
      expect(wrapper.vm.previewComponent).toStrictEqual(previewComponentMap);

      wrapper.vm.togglePreviewComponent("entity1");
      expect(wrapper.vm.previewComponentEnabled).toBe(true);
      expect(wrapper.vm.isPreviewComponentEnabledForListItem("entity1")).toBe(
        true,
      );
      expect(wrapper.vm.isPreviewComponentEnabledForListItem("entity2")).toBe(
        true,
      );
    });

    it("changes current previewForEntity when new entities are fetched and ListItemCoverageTypes is OneListItem", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "test" }],
        },
      });
      await flushPromises();

      wrapper.vm.previewComponent = previewComponentMediaViewer;
      expect(wrapper.vm.previewComponent).toStrictEqual(
        previewComponentMediaViewer,
      );

      wrapper.vm.togglePreviewComponent("entity1");
      expect(wrapper.vm.previewComponentEnabled).toBe(true);
      expect(wrapper.vm.isPreviewComponentEnabledForListItem("entity1")).toBe(
        true,
      );

      const entities = [{ id: "new_entity" }, { id: "another_new_entity" }];
      await wrapper.setProps({
        entities: entities,
      });
      await flushPromises();

      expect(wrapper.vm.previewComponentEnabled).toBe(true);
      expect(wrapper.vm.isPreviewComponentEnabledForListItem("entity1")).toBe(
        false,
      );
      expect(
        wrapper.vm.isPreviewComponentEnabledForListItem("new_entity"),
      ).toBe(true);
      expect(
        wrapper.vm.isPreviewComponentEnabledForListItem("another_new_entity"),
      ).toBe(false);
    });
  });

  describe("multiLine config", () => {
    it("passes multiLine=true to ListItem when config contains multiLine key with value true", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }],
          config: [{ key: "multiLine", value: true }],
        },
      });
      await flushPromises();

      expect(wrapper.vm.multiLine).toBe(true);
    });

    it("passes multiLine=false to ListItem when config is empty", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }],
          config: [],
        },
      });
      await flushPromises();

      expect(wrapper.vm.multiLine).toBe(false);
    });

    it("passes multiLine=false when config does not contain multiLine key", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }],
          config: [{ key: "someOtherKey", value: true }],
        },
      });
      await flushPromises();

      expect(wrapper.vm.multiLine).toBe(false);
    });

    it("returns multiLineColumns from config when provided as number", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }],
          config: [
            { key: "multiLine", value: true },
            { key: "multiLineColumns", value: 3 },
          ],
        },
      });
      await flushPromises();

      expect(wrapper.vm.multiLineColumns).toBe(3);
    });

    it("defaults multiLineColumns to 5 when not in config", async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }],
          config: [{ key: "multiLine", value: true }],
        },
      });
      await flushPromises();

      expect(wrapper.vm.multiLineColumns).toBe(5);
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
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          idsOfNonSelectableEntities: ["entity2"],
        },
      });
      await flushPromises();
      return wrapper;
    };

    it("keeps hidden row labels inside its own scroll", async () => {
      const wrapper = await mountWithEntities();

      expect(wrapper.find('[data-cy="view-modes-list"]').classes()).toEqual(
        expect.arrayContaining(["relative", "overflow-y-auto"]),
      );
    });

    it("ends inside the panel's rounded bottom without a double line", async () => {
      const wrapper = await mountWithEntities();

      expect(wrapper.find('[data-cy="view-modes-list"]').classes()).toEqual(
        expect.arrayContaining([
          "rounded-b-card",
          "[&>:last-child_li]:border-b-0",
        ]),
      );
    });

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

  describe("highlighted entities", () => {
    const mountWithHighlight = async () => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          highlightedEntityIds: ["entity2"],
          highlightLabel: "repetitiveForm.current-on-host",
        },
      });
      await flushPromises();
      return wrapper;
    };

    it("marks only the highlighted entity", async () => {
      const wrapper = await mountWithHighlight();

      expect(wrapper.vm.processedEntities[0].isHighlighted).toBe(false);
      expect(wrapper.vm.processedEntities[1].isHighlighted).toBe(true);
    });

    it("passes the highlight label only to the highlighted list item", async () => {
      const wrapper = await mountWithHighlight();
      const items = wrapper.findAllComponents({ name: "ListItem" });

      expect(items[0].props("highlightLabel")).toBeUndefined();
      expect(items[1].props("highlightLabel")).toBe(
        "repetitiveForm.current-on-host",
      );
    });

    it("includes the highlight state in the memo key", async () => {
      const wrapper = await mountWithHighlight();

      expect(wrapper.vm.processedEntities[1].memoKey).toContain(true);
    });
  });

  describe("new items", () => {
    it("includes the new state in the memo key so the item re-renders when it changes", async () => {
      mockEntityPageConfig.seenTracking.value = {
        display: "highlightNew",
        activityKey: "last_activity_at",
      };
      mockSeenState.isNew.mockImplementation((id: string) => id === "entity1");

      const wrapper = shallowMount(ViewModesList, {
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

  describe("rows while the preview beside them is open", () => {
    const mountWithOpenPreview = async (props: Record<string, unknown> = {}) => {
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity1" }, { id: "entity2" }],
          mode: "list",
          ...props,
        } as any,
      });
      await flushPromises();
      wrapper.vm.previewComponent = {
        type: PreviewTypes.MediaViewer,
        listItemsCoverage: ListItemCoverageTypes.OneListItem,
      } as PreviewComponent;
      wrapper.vm.togglePreviewComponent("entity1");
      await flushPromises();
      return wrapper;
    };
    const rows = (wrapper: any) => wrapper.findAll(".list-item-list");

    it("hands the row controls to the preview", async () => {
      const wrapper = await mountWithOpenPreview();

      expect(
        wrapper.findComponent({ name: "ListItem" }).props("rowsSelectPreview"),
      ).toBe(true);
    });

    it("lets the keyboard reach every row and marks the one on show", async () => {
      const wrapper = await mountWithOpenPreview();

      expect(rows(wrapper)[0].attributes("tabindex")).toBe("0");
      expect(rows(wrapper)[0].attributes("aria-current")).toBe("true");
      expect(rows(wrapper)[1].attributes("aria-current")).toBeUndefined();
    });

    it("shows a row in the preview on Enter, and leaves Space to its checkbox", async () => {
      const wrapper = await mountWithOpenPreview();

      await rows(wrapper)[1].trigger("keydown", { key: "Enter" });
      expect(wrapper.vm.previewForEntity).toBe("entity2");
      await rows(wrapper)[0].trigger("keydown", { key: " " });
      expect(wrapper.vm.previewForEntity).toBe("entity2");
    });

    it("moves the preview with the arrow keys", async () => {
      const wrapper = await mountWithOpenPreview();

      expect(
        rows(wrapper).filter((row) => row.attributes("tabindex") === "0"),
      ).toHaveLength(1);
      await rows(wrapper)[0].trigger("keydown", { key: "ArrowDown" });
      expect(wrapper.vm.previewForEntity).toBe("entity2");
    });

    it("tells the library a preview is open beside the rows", async () => {
      const wrapper = await mountWithOpenPreview();

      expect(wrapper.emitted("previewOpenChange")?.at(-1)).toEqual([true]);
      wrapper.vm.closePreviewComponent();
      await flushPromises();
      expect(wrapper.emitted("previewOpenChange")?.at(-1)).toEqual([false]);
    });

    it("gives the preview the file's position across all pages", async () => {
      const store = createPaginationStore();
      store.updateTotalAmount(22);
      store.goToPage(2);
      const wrapper = shallowMount(ViewModesList, {
        props: {
          entities: [{ id: "entity21" }, { id: "entity22" }],
          mode: "list",
        } as any,
        global: { provide: { [PaginationStoreKey as symbol]: store } },
      });
      await flushPromises();
      wrapper.vm.previewComponent = {
        type: PreviewTypes.MediaViewer,
        listItemsCoverage: ListItemCoverageTypes.OneListItem,
      } as PreviewComponent;
      wrapper.vm.togglePreviewComponent("entity22");
      await flushPromises();

      expect(wrapper.vm.previewPosition).toEqual({ index: 22, total: 22 });
    });

    it("gives the preview all the room when the list is hidden", async () => {
      const { previewListHidden } = await import(
        "@/components/previews/usePreviewListHidden"
      );
      const wrapper = await mountWithOpenPreview();

      previewListHidden.value = true;
      await flushPromises();
      expect(wrapper.find('[data-cy="view-modes-list"]').isVisible()).toBe(
        false,
      );
      expect(wrapper.find(".responsive-grid").exists()).toBe(false);
      previewListHidden.value = false;
    });

    it("keeps the row controls where a row click opens a modal", async () => {
      const wrapper = await mountWithOpenPreview({
        actionOnClick: "openInModal",
      });

      expect(
        wrapper.findComponent({ name: "ListItem" }).props("rowsSelectPreview"),
      ).toBe(false);
      expect(rows(wrapper)[0].attributes("tabindex")).toBeUndefined();
    });
  });

  it("keeps row text plain on hover: the row link gets no underline or link colour", async () => {
    const wrapper = shallowMount(ViewModesList, {
      props: { entities: [{ id: "entity1" }], mode: "list" } as any,
    });
    await flushPromises();

    expect(wrapper.find(".list-item-list").classes()).toEqual(
      expect.arrayContaining(["hover:no-underline", "text-inherit", "hover:text-inherit"]),
    );
  });
});

// found live (guided flow, vlacc): the only row was not selectable, yet the
// header's "Select page" box showed ticked next to "nothing selected"
describe("ViewModesList select-page box", () => {
  it("is not ticked when no row on the page can be selected", async () => {
    const wrapper = shallowMount(ViewModesList, {
      props: {
        entities: [{ id: "entity1" }],
        idsOfNonSelectableEntities: ["entity1"],
      },
    });
    await flushPromises();
    expect(wrapper.vm.pageIsSelected).toBe(false);
  });
});

describe("ViewModesList actions column", () => {
  const mountWithButtons = async (buttons: unknown[]) => {
    const wrapper = shallowMount(ViewModesList, {
      props: {
        entities: buttons.map((rowButtons, idx) => ({
          id: `entity${idx}`,
          teaserMetadata: { buttons: rowButtons },
        })),
        mode: "list",
      } as any,
    });
    await flushPromises();
    return wrapper;
  };

  it("has no actions column when no row has a button", async () => {
    const wrapper = await mountWithButtons([
      undefined,
      { __typename: "Buttons", button: null },
    ]);
    expect(wrapper.vm.hasRowActions).toBe(false);
  });

  it("keeps the actions column when one row has a button", async () => {
    const wrapper = await mountWithButtons([
      undefined,
      { button: { label: "download", icon: "Download" } },
    ]);
    expect(wrapper.vm.hasRowActions).toBe(true);
  });
});

describe("ViewModesList selection", () => {
  it("shows the checkboxes when selection becomes available after the rows", async () => {
    const wrapper = shallowMount(ViewModesList, {
      props: {
        entities: [{ id: "entity1" }, { id: "entity2" }],
        mode: "list",
        enableSelection: false,
      } as any,
    });
    await flushPromises();
    const selectable = () =>
      wrapper
        .findAllComponents({ name: "ListItem" })
        .map((item) => item.props("hasSelection"));
    expect(selectable()).toEqual([false, false]);

    await wrapper.setProps({ enableSelection: true });
    expect(selectable()).toEqual([true, true]);
  });
});
