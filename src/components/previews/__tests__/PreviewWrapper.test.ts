import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import PreviewWrapper from "../PreviewWrapper.vue";
import {
  GetPermissionMappingEntityDetailDocument,
  ListItemCoverageTypes,
  Permission,
  PreviewTypes,
} from "@/generated-types/queries";
import { useEditMode } from "@/composables/useEdit";
import { canUpdateEntity } from "@/composables/useInPlaceScope";
import { apolloClient } from "@/main";
import { isCompact } from "@/composables/useNavMenu";
import { previewInfoHidden, previewListHidden } from "../usePreviewListHidden";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("@/main", () => ({
  apolloClient: { query: vi.fn().mockResolvedValue({ data: {} }) },
  router: { push: vi.fn() },
}));

// A PreviewElement shaped so the primaryPreviewElement watcher doesn't throw.
const PRIMARY_PREVIEW_ELEMENT = {
  column: { elements: { entityListElement: { customQueryFilters: "" } } },
};
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: vi.fn().mockResolvedValue({}) }),
}));
vi.mock("@/composables/useEntityMediafileSelector", () => ({
  useEntityMediafileSelector: () => ({
    addMediafileSelectionStateContext: vi.fn(),
  }),
}));
vi.mock("@/composables/useMaps", () => ({
  useMaps: () => ({ getBasicMapProperties: () => ({ mapType: "osm" }) }),
}));
vi.mock("@/composables/useNavMenu", async () => {
  const { ref } = await import("vue");
  return { isCompact: ref(false) };
});
vi.mock("@/helpers", () => ({
  getTitleOrNameFromEntity: () => "Some title",
}));

const CLOSE_SELECTOR = '[data-cy="close-preview-component"]';
const LOADING_SELECTOR = '[data-cy="preview-loading"]';

const BaseTooltipStub = {
  template:
    '<div class="base-tooltip-stub"><slot name="activator" :on="{}" /><slot /></div>',
};

const stubs = {
  BaseTooltip: BaseTooltipStub,
  "base-tooltip": BaseTooltipStub,
  EntityColumn: {
    name: "EntityColumn",
    template: '<div class="entity-column-stub" />',
  },
  ViewModesMap: { template: '<div class="map-stub" />' },
  MediaViewerPreview: {
    name: "MediaViewerPreview",
    props: ["tall"],
    template: '<div class="media-stub" />',
  },
  HistoryDiffPreview: { template: '<div class="history-stub" />' },
  unicon: { name: "unicon", template: "<i />", props: ["name", "height"] },
  BaseButtonNew: {
    template:
      '<button class="base-button-new-stub" :aria-label="ariaLabel" :disabled="disabled">{{ label }}</button>',
    props: ["label", "buttonSize", "buttonStyle", "ariaLabel", "disabled", "icon"],
  },
  SpinnerLoader: { template: '<div class="spinner-stub" />' },
  RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' },
  BaseContextMenuActions: {
    name: "BaseContextMenuActions",
    props: [
      "contextMenuActions",
      "entityId",
      "entityType",
      "parentEntityId",
      "relation",
      "bulkOperationsContext",
      "refetchEntities",
      "contextLabel",
    ],
    template: '<div class="actions-stub"><slot name="leading" /></div>',
  },
  BaseContextMenuItem: {
    props: ["label", "icon"],
    emits: ["clicked"],
    template: "<a @click=\"$emit('clicked')\">{{ label }}</a>",
  },
};

const getWrapper = (
  previewComponent: Record<string, unknown>,
  extraProps: Record<string, unknown> = {},
) =>
  mount(PreviewWrapper, {
    props: {
      previewComponent: {
        listItemsCoverage: ListItemCoverageTypes.OneListItem,
        ...previewComponent,
      },
      entityType: "asset",
      entities: [{ id: "e1" }],
      entitiesLoading: false,
      configPerViewMode: {},
      entityId: "e1",
      parentIds: [],
      cropMediafileCoordinatesKey: "",
      ...extraProps,
    },
    global: { stubs },
  });

const mountAttached = (previewComponent: Record<string, unknown>) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  return mount(PreviewWrapper, {
    attachTo: host,
    props: {
      previewComponent: {
        listItemsCoverage: ListItemCoverageTypes.OneListItem,
        ...previewComponent,
      },
      entityType: "asset",
      entities: [{ id: "e1" }],
      entitiesLoading: false,
      configPerViewMode: {},
      entityId: "e1",
      parentIds: [],
      cropMediafileCoordinatesKey: "",
    },
    global: { stubs },
  });
};

describe("PreviewWrapper panel shell header", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is a complementary region named by the entity title", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();
    const region = wrapper.find('[role="complementary"]');
    const title = wrapper.find(`#${region.attributes("aria-labelledby")}`);

    expect(title.text()).toBe("Some title");
  });

  it("uses the configured title over the entity title", async () => {
    const wrapper = getWrapper({
      type: PreviewTypes.Map,
      title: "preview.map-title",
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="preview-title"]').text()).toBe(
      "preview.map-title",
    );
  });

  it("has one close button, also for a primary ColumnList preview", async () => {
    vi.mocked(apolloClient.query).mockResolvedValueOnce({
      data: { PreviewElement: PRIMARY_PREVIEW_ELEMENT },
    });
    const wrapper = getWrapper({
      type: PreviewTypes.ColumnList,
      previewQuery: "GetPreviewInArea",
    });
    await flushPromises();

    expect(wrapper.findAll(CLOSE_SELECTOR)).toHaveLength(1);
  });

  it("renders the header close button for a primary ColumnList preview without an entity list", async () => {
    vi.mocked(apolloClient.query).mockResolvedValueOnce({
      data: {
        PreviewElement: { column: { elements: { windowElement: {} } } },
      },
    });
    const wrapper = getWrapper({
      type: PreviewTypes.ColumnList,
      previewQuery: "GetIconPreview",
    });
    await flushPromises();
    expect(wrapper.find(CLOSE_SELECTOR).exists()).toBe(true);
  });

  it("names the close button", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    expect(wrapper.find(CLOSE_SELECTOR).attributes("aria-label")).toBe(
      "preview-component.close",
    );
  });

  it("emits closePreviewComponent when the close button is clicked", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    await wrapper.find(CLOSE_SELECTOR).trigger("click");

    expect(wrapper.emitted("closePreviewComponent")).toBeTruthy();
  });

  it("links the title to the detail page instead of a separate button", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.ColumnList },
      { detailPath: "/inscriptions/e1" },
    );
    await flushPromises();
    const title = wrapper.find('[data-cy="preview-title"]');
    const link = title.find('[data-cy="preview-open-detail"]');

    expect(link.element.tagName).toBe("A");
    expect(link.attributes("href")).toBe("/inscriptions/e1");
    expect(link.text()).toBe("Some title");
    const icon = link.findComponent({ name: "unicon" });
    expect(icon.props("name")).toBe("arrow-up-right");
    expect(icon.attributes("aria-hidden")).toBe("true");
    expect(title.text()).toContain("preview-component.open-detail-page");
    expect(wrapper.findAll("button").map((b) => b.text())).not.toContain(
      "preview-component.open-detail-page",
    );
  });

  describe("with the previewed row's actions", () => {
    const rowActions = {
      contextMenuActions: { deleteRelation: { label: "delete" } },
      entityType: "mediafile",
      relation: { key: "rel-1" },
      bulkOperationsContext: undefined,
    };
    const mountWithActions = (extraProps: Record<string, unknown> = {}) =>
      getWrapper(
        { type: PreviewTypes.MediaViewer },
        { detailPath: "/mediafiles/e1", rowActions, ...extraProps },
      );

    it("shows them in an Actions menu for the previewed file", async () => {
      const wrapper = mountWithActions();
      await flushPromises();
      const menu = wrapper.findComponent({ name: "BaseContextMenuActions" });

      expect(menu.props()).toMatchObject({
        entityId: "e1",
        contextMenuActions: rowActions.contextMenuActions,
        entityType: "mediafile",
        relation: rowActions.relation,
        contextLabel: "Some title",
      });
    });

    it("keeps the title link to the detail page beside that menu", async () => {
      const wrapper = mountWithActions();
      await flushPromises();

      expect(
        wrapper.find('[data-cy="preview-open-detail"]').attributes("href"),
      ).toBe("/mediafiles/e1");
    });

    it("keeps the title link when the row has no actions", async () => {
      const wrapper = getWrapper(
        { type: PreviewTypes.ColumnList },
        {
          detailPath: "/assets/e1",
          rowActions: { ...rowActions, contextMenuActions: undefined },
        },
      );
      await flushPromises();

      expect(
        wrapper.findComponent({ name: "BaseContextMenuActions" }).exists(),
      ).toBe(false);
      expect(wrapper.find('[data-cy="preview-open-detail"]').exists()).toBe(
        true,
      );
    });
  });

  describe("the list beside it", () => {
    afterEach(() => {
      previewListHidden.value = false;
    });
    const toggle = (wrapper: ReturnType<typeof getWrapper>) =>
      wrapper.find('[data-cy="preview-toggle-list"]');

    it("can be hidden from the header, and shown again", async () => {
      const wrapper = getWrapper(
        { type: PreviewTypes.MediaViewer },
        { canHideList: true },
      );
      await flushPromises();

      expect(toggle(wrapper).attributes("aria-label")).toBe(
        "preview-component.hide-list",
      );
      await toggle(wrapper).trigger("click");
      expect(previewListHidden.value).toBe(true);
      expect(toggle(wrapper).attributes("aria-label")).toBe(
        "preview-component.show-list",
      );
      await toggle(wrapper).trigger("click");
      expect(previewListHidden.value).toBe(false);
    });

    it("offers no toggle where the rows don't follow the preview", async () => {
      const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
      await flushPromises();

      expect(toggle(wrapper).exists()).toBe(false);
    });
  });

  it("shows where the file sits in the whole list", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 6, total: 22 } },
    );
    await flushPromises();

    expect(wrapper.find('[data-cy="preview-position"]').text()).toBe("6 / 22");
  });

  it("puts the pager before the title, also while the list is on show", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 6, total: 22 }, canHideList: true },
    );
    await flushPromises();
    const header = wrapper.find('[data-cy="preview-header"]').element;
    const pager = wrapper.find('[data-cy="preview-pager"]').element;
    const title = wrapper.find('[data-cy="preview-title"]').element;

    expect(header.contains(pager)).toBe(true);
    expect(
      pager.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("steps to the previous or next item from the pager", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 6, total: 22 } },
    );
    await flushPromises();

    await wrapper.find('[data-cy="preview-previous"]').trigger("click");
    await wrapper.find('[data-cy="preview-next"]').trigger("click");
    expect(wrapper.emitted("step")).toEqual([[-1], [1]]);
  });

  it("disables the pager arrows at the ends of the list", async () => {
    const first = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 1, total: 22 } },
    );
    const last = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 22, total: 22 } },
    );
    await flushPromises();

    expect(
      first.find('[data-cy="preview-previous"]').attributes("disabled"),
    ).toBeDefined();
    expect(
      first.find('[data-cy="preview-next"]').attributes("disabled"),
    ).toBeUndefined();
    expect(
      last.find('[data-cy="preview-next"]').attributes("disabled"),
    ).toBeDefined();
  });

  it("shows no position for a single file", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 1, total: 1 } },
    );
    await flushPromises();

    expect(wrapper.find('[data-cy="preview-pager"]').exists()).toBe(false);
  });

  it("offers no detail page when the list doesn't navigate", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    expect(wrapper.find('[data-cy="preview-open-detail"]').exists()).toBe(
      false,
    );
  });

  it("leaves focus alone when it opens by default on page load", async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    const wrapper = mountAttached({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    expect(document.activeElement).toBe(document.body);
    wrapper.unmount();
  });

  it("moves focus to its header when a control opens it", async () => {
    const eye = document.createElement("button");
    document.body.appendChild(eye);
    eye.focus();
    const wrapper = mountAttached({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    expect(document.activeElement).toBe(
      wrapper.find('[data-cy="preview-header"]').element,
    );
    wrapper.unmount();  eye.remove();
  });

  it("returns focus to the previewed row's eye after the list re-renders", async () => {
    const eye = document.createElement("button");
    eye.dataset.previewFor = "e1";
    document.body.appendChild(eye);
    const wrapper = mountAttached({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    await wrapper.find(CLOSE_SELECTOR).trigger("click");
    await flushPromises();

    expect(document.activeElement).toBe(eye);
    wrapper.unmount();
    eye.remove();
  });

  it("closes on Escape and returns focus to the control that opened it", async () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const wrapper = mountAttached({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    await wrapper
      .find('[role="complementary"]')
      .trigger("keydown", { key: "Escape" });

    expect(wrapper.emitted("closePreviewComponent")).toBeTruthy();
    await flushPromises();
    expect(document.activeElement).toBe(opener);
    wrapper.unmount();
    opener.remove();
  });
});

describe("PreviewWrapper on a small screen", () => {
  beforeEach(() => {
    isCompact.value = true;
  });
  afterEach(() => {
    isCompact.value = false;
  });

  it("leads the header with a back button that closes it", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();
    const firstControl = wrapper.find('[data-cy="preview-header"] > *');

    expect(firstControl.attributes("data-cy")).toBe("close-preview-component");
    await firstControl.trigger("click");
    expect(wrapper.emitted("closePreviewComponent")).toBeTruthy();
  });

  it("takes focus even when its opener is gone, so Escape reaches it", async () => {
    (document.activeElement as HTMLElement | null)?.blur();
    const wrapper = mountAttached({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    expect(document.activeElement).toBe(
      wrapper.find('[data-cy="preview-header"]').element,
    );
    wrapper.unmount();
  });

  it("has a single close control", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();

    expect(wrapper.findAll(CLOSE_SELECTOR)).toHaveLength(1);
  });
});

describe("PreviewWrapper initial loading", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a loader while the metadata query is in flight", async () => {
    vi.mocked(apolloClient.query).mockReturnValueOnce(
      new Promise(() => {}), // never resolves → stays loading
    );
    const wrapper = getWrapper({
      type: PreviewTypes.ColumnList,
      metadataPreviewQuery: "GetMetadataPreviewForInscription",
    });
    await flushPromises();
    expect(wrapper.find(LOADING_SELECTOR).exists()).toBe(true);
  });

  it("hides the loader once the query resolves", async () => {
    const wrapper = getWrapper({
      type: PreviewTypes.ColumnList,
      metadataPreviewQuery: "GetMetadataPreviewForInscription",
    });
    await flushPromises();
    expect(wrapper.find(LOADING_SELECTOR).exists()).toBe(false);
  });

  it("does not show a loader when the preview has no query (e.g. MediaViewer)", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();
    expect(wrapper.find(LOADING_SELECTOR).exists()).toBe(false);
  });
});

describe("PreviewWrapper forwarding relationType/parentEntityId for recrop", () => {
  const MediaViewerPreviewStub = {
    props: [
      "currentMediafile",
      "mediafiles",
      "mediafilesLoading",
      "entityId",
      "cropMediafileCoordinatesKey",
      "parentEntityId",
      "parentEntityType",
      "relationType",
      "refetchEntities",
    ],
    template: '<div class="media-stub" />',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forwards relationType and the first parentIds entry to MediaViewerPreview as relationType/parentEntityId", async () => {
    const wrapper = mount(PreviewWrapper, {
      props: {
        previewComponent: {
          type: PreviewTypes.MediaViewer,
          listItemsCoverage: ListItemCoverageTypes.OneListItem,
        },
        entityType: "asset",
        entities: [{ id: "e1" }],
        entitiesLoading: false,
        configPerViewMode: {},
        entityId: "e1",
        parentIds: ["parent-1", "parent-2"],
        cropMediafileCoordinatesKey: "coordinates",
        relationType: "refMediafiles",
      },
      global: {
        stubs: { ...stubs, MediaViewerPreview: MediaViewerPreviewStub },
      },
    });
    await flushPromises();

    const mediaViewerPreview = wrapper.findComponent(MediaViewerPreviewStub);
    expect(mediaViewerPreview.props("relationType")).toBe("refMediafiles");
    expect(mediaViewerPreview.props("parentEntityId")).toBe("parent-1");
  });

  it("forwards refetchEntities to MediaViewerPreview when provided", async () => {
    const refetchEntities = vi.fn().mockResolvedValue(undefined);
    const wrapper = mount(PreviewWrapper, {
      props: {
        previewComponent: {
          type: PreviewTypes.MediaViewer,
          listItemsCoverage: ListItemCoverageTypes.OneListItem,
        },
        entityType: "asset",
        entities: [{ id: "e1" }],
        entitiesLoading: false,
        configPerViewMode: {},
        entityId: "e1",
        parentIds: ["parent-1"],
        cropMediafileCoordinatesKey: "coordinates",
        refetchEntities,
      },
      global: {
        stubs: { ...stubs, MediaViewerPreview: MediaViewerPreviewStub },
      },
    });
    await flushPromises();

    const mediaViewerPreview = wrapper.findComponent(MediaViewerPreviewStub);
    expect(mediaViewerPreview.props("refetchEntities")).toBe(refetchEntities);
  });

  it("forwards parentEntityType to MediaViewerPreview when provided", async () => {
    const wrapper = mount(PreviewWrapper, {
      props: {
        previewComponent: {
          type: PreviewTypes.MediaViewer,
          listItemsCoverage: ListItemCoverageTypes.OneListItem,
        },
        entityType: "asset",
        entities: [{ id: "e1" }],
        entitiesLoading: false,
        configPerViewMode: {},
        entityId: "e1",
        parentIds: ["parent-1"],
        cropMediafileCoordinatesKey: "coordinates",
        parentEntityType: "inscription",
      },
      global: {
        stubs: { ...stubs, MediaViewerPreview: MediaViewerPreviewStub },
      },
    });
    await flushPromises();

    const mediaViewerPreview = wrapper.findComponent(MediaViewerPreviewStub);
    expect(mediaViewerPreview.props("parentEntityType")).toBe("inscription");
  });
});

describe("PreviewWrapper parent entity provide", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("provides the previewed entity so filters can resolve $entity references", async () => {
    const entity = { id: "e1", relationValues: { refProduction: [{ key: "PR-1" }] } };
    const injector = {
      inject: { parentEntity: { from: "ParentEntityProvider", default: undefined } },
      template: '<div class="injector-stub" />',
    };
    vi.mocked(apolloClient.query).mockResolvedValue({
      data: { PreviewElement: PRIMARY_PREVIEW_ELEMENT },
    });
    const wrapper = mount(PreviewWrapper, {
      props: {
        previewComponent: {
          listItemsCoverage: ListItemCoverageTypes.OneListItem,
          type: PreviewTypes.ColumnList,
          metadataPreviewQuery: "GetMetadataPreviewForNotification",
        },
        entityType: "notification",
        entities: [entity],
        entitiesLoading: false,
        configPerViewMode: {},
        entityId: "e1",
        parentIds: [],
        cropMediafileCoordinatesKey: "",
      },
      global: { stubs: { ...stubs, EntityColumn: injector } },
    });
    await flushPromises();

    const injected = wrapper.findComponent(injector).vm.parentEntity;
    expect(injected?.value ?? injected).toEqual(entity);
  });

});

describe("PreviewWrapper metadata under the preview", () => {
  it("renders the metadata compact, only that column", async () => {
    vi.mocked(apolloClient.query).mockResolvedValue({
      data: { PreviewElement: PRIMARY_PREVIEW_ELEMENT },
    } as any);
    const wrapper = mount(PreviewWrapper, {
      props: {
        previewComponent: {
          listItemsCoverage: ListItemCoverageTypes.OneListItem,
          type: PreviewTypes.MediaViewer,
          metadataPreviewQuery: "GetMetadataPreview",
        },
        entityType: "mediafile",
        entities: [{ id: "e1" }],
        entitiesLoading: false,
        configPerViewMode: {},
        entityId: "e1",
        parentIds: [],
        cropMediafileCoordinatesKey: "",
      },
      global: {
        stubs: {
          ...stubs,
          EntityColumn: {
            props: { compact: Boolean },
            template: '<div class="entity-column-stub" :data-compact="compact" />',
          },
        },
      },
    });
    await flushPromises();

    const column = wrapper.find(".metadata-preview .entity-column-stub");
    expect(column.attributes("data-compact")).toBe("true");
  });
});

describe("PreviewWrapper line between the viewer and the metadata", () => {
  const body = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper.find('[data-cy="preview-body"]');

  it("runs the full width of the panel under a viewer", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();
    expect(body(wrapper).classes()).toEqual(
      expect.arrayContaining(["border-t", "border-border-subtle", "px-4"]),
    );
    expect(body(wrapper).classes()).not.toContain("mx-4");
  });

  it("is left out when nothing sits above the metadata", async () => {
    const wrapper = getWrapper({});
    await flushPromises();
    expect(body(wrapper).classes()).not.toContain("border-t");
  });
});

describe("PreviewWrapper related list on top", () => {
  it("renders it compact, without repeating the preview's title", async () => {
    vi.mocked(apolloClient.query).mockResolvedValue({
      data: { PreviewElement: PRIMARY_PREVIEW_ELEMENT },
    } as any);
    const wrapper = mount(PreviewWrapper, {
      props: {
        previewComponent: {
          listItemsCoverage: ListItemCoverageTypes.OneListItem,
          type: PreviewTypes.ColumnList,
          previewQuery: "GetPreviewInNotification",
        },
        entityType: "notification",
        entities: [{ id: "e1" }],
        entitiesLoading: false,
        configPerViewMode: {},
        entityId: "e1",
        parentIds: [],
        cropMediafileCoordinatesKey: "",
      },
      global: {
        stubs: {
          ...stubs,
          EntityColumn: {
            props: { compact: Boolean, previewLabel: String },
            template:
              '<div class="entity-column-stub" :data-compact="compact" :data-label="previewLabel" />',
          },
        },
      },
    });
    await flushPromises();

    const column = wrapper.find(".primary-preview .entity-column-stub");
    expect(column.attributes("data-compact")).toBe("true");
    expect(column.attributes("data-label")).toBeUndefined();
  });
});

describe("PreviewWrapper header stays in reach", () => {
  it("is pinned to the top of the preview while its body scrolls", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();
    expect(wrapper.find('[data-cy="preview-header"]').classes()).toEqual(
      expect.arrayContaining(["sticky", "top-0"]),
    );
  });

  it("names every icon button in a tooltip", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { position: { index: 2, total: 4 }, canHideList: true },
    );
    await flushPromises();
    for (const selector of [
      "preview-previous",
      "preview-next",
      "preview-toggle-list",
      "close-preview-component",
    ]) {
      const tooltip = wrapper
        .find(`[data-cy="${selector}"]`)
        .element.closest(".base-tooltip-stub");
      expect(tooltip, selector).not.toBeNull();
    }
  });

  it("shows the list toggle as a panel arrow, not a fullscreen icon", async () => {
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer },
      { canHideList: true },
    );
    await flushPromises();
    const icon = () =>
      wrapper.findComponent('[data-cy="preview-toggle-list"]').props("icon");
    expect(icon()).toBe("AngleDoubleLeft");
    previewListHidden.value = true;
    await flushPromises();
    expect(icon()).toBe("AngleDoubleRight");
    previewListHidden.value = false;
  });
});

describe("PreviewWrapper info beside or under the viewer", () => {
  const mountWithInfo = async (extra: Record<string, unknown> = {}) => {
    vi.mocked(apolloClient.query).mockResolvedValue({
      data: { PreviewElement: PRIMARY_PREVIEW_ELEMENT },
    } as any);
    const wrapper = getWrapper(
      {
        type: PreviewTypes.MediaViewer,
        metadataPreviewQuery: "GetMetadataPreview",
        ...extra,
      },
      { canHideList: true },
    );
    await flushPromises();
    return wrapper;
  };
  const infoToggle = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper.find('[data-cy="preview-toggle-info"]');
  const viewer = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper.findComponent({ name: "MediaViewerPreview" });

  afterEach(() => {
    previewInfoHidden.value = false;
    previewListHidden.value = false;
  });

  it("offers an Info toggle, on by default", async () => {
    const wrapper = await mountWithInfo();
    expect(infoToggle(wrapper).attributes("aria-pressed")).toBe("true");
    expect(wrapper.find(".metadata-preview").exists()).toBe(true);
  });

  it("hides the info and remembers it", async () => {
    const wrapper = await mountWithInfo();
    await infoToggle(wrapper).trigger("click");
    expect(previewInfoHidden.value).toBe(true);
    expect(wrapper.find('[data-cy="preview-body"]').exists()).toBe(false);
    expect(infoToggle(wrapper).attributes("aria-pressed")).toBe("false");
  });

  it("offers no Info toggle without metadata", async () => {
    const wrapper = getWrapper({ type: PreviewTypes.MediaViewer });
    await flushPromises();
    expect(infoToggle(wrapper).exists()).toBe(false);
  });

  it("puts the info beside the viewer once the preview is wide", async () => {
    const wrapper = await mountWithInfo();
    expect(
      wrapper.find('[data-cy="preview-content"]').classes(),
    ).toContain("@4xl/preview:grid-cols-[minmax(0,1fr)_var(--preview-info-width)]");
  });

  it("keeps the changes preview under the viewer", async () => {
    const wrapper = await mountWithInfo({
      changesPreview: { windowKey: "w" },
    });
    expect(
      wrapper.find('[data-cy="preview-content"]').classes().join(" "),
    ).not.toContain("@4xl/preview:grid-cols");
  });

  it("gives the viewer more height when the list or the info is hidden", async () => {
    const wrapper = await mountWithInfo();
    expect(viewer(wrapper).props("tall")).toBe(false);
    previewInfoHidden.value = true;
    await flushPromises();
    expect(viewer(wrapper).props("tall")).toBe(true);
    previewInfoHidden.value = false;
    previewListHidden.value = true;
    await flushPromises();
    expect(viewer(wrapper).props("tall")).toBe(true);
  });
});

describe("PreviewWrapper per-field editing", () => {
  const editableMetadataPreview = {
    column: {
      elements: {
        windowElement: {
          __typename: "WindowElement",
          description: {
            __typename: "WindowElementPanel",
            isEditable: true,
            description: {
              __typename: "PanelMetaData",
              key: "description",
              inputField: { type: "baseTextareaField" },
            },
          },
        },
      },
    },
  };
  // An input field kept only for visibleIf, in a panel not marked editable.
  const nonEditablePanelPreview = {
    column: {
      elements: {
        windowElement: {
          __typename: "WindowElement",
          external_url: {
            __typename: "WindowElementPanel",
            isEditable: false,
            external_url: {
              __typename: "PanelMetaData",
              key: "external_url",
              inputField: { type: "baseTextField" },
            },
          },
        },
      },
    },
  };
  const readOnlyMetadataPreview = {
    column: {
      elements: {
        windowElement: {
          __typename: "WindowElement",
          description: {
            __typename: "WindowElementPanel",
            description: { __typename: "PanelMetaData", key: "description" },
          },
        },
      },
    },
  };
  const permissionMapping = (canUpdate: boolean) => ({
    data: {
      PermissionMappingEntityDetail: [
        { permission: Permission.Canupdate, hasPermission: canUpdate },
        { permission: Permission.Candelete, hasPermission: false },
      ],
    },
  });
  const mockQueries = (preview: unknown, canUpdate: boolean) =>
    vi.mocked(apolloClient.query).mockImplementation((({ query }: any) =>
      Promise.resolve(
        query === GetPermissionMappingEntityDetailDocument
          ? permissionMapping(canUpdate)
          : { data: { PreviewElement: preview } },
      )) as any);

  beforeEach(() => {
    vi.clearAllMocks();
    useEditMode("e1").setPermittedEditMode({ canUpdate: false, canDelete: false });
  });

  it("lets the previewed entity's fields edit in place when the user may update it", async () => {
    mockQueries(editableMetadataPreview, true);
    getWrapper({
      type: PreviewTypes.MediaViewer,
      metadataPreviewQuery: "GetMetadataPreview",
    });
    await flushPromises();
    expect(apolloClient.query).toHaveBeenCalledWith(
      expect.objectContaining({
        query: GetPermissionMappingEntityDetailDocument,
        variables: { id: "e1", entityType: "asset" },
      }),
    );
    expect(canUpdateEntity(useEditMode("e1"))).toBe(true);
  });

  it("keeps the fields read-only when the user may not update the entity", async () => {
    mockQueries(editableMetadataPreview, false);
    getWrapper({
      type: PreviewTypes.MediaViewer,
      metadataPreviewQuery: "GetMetadataPreview",
    });
    await flushPromises();
    expect(canUpdateEntity(useEditMode("e1"))).toBe(false);
  });

  it("refetches the previewed list after a field in the preview is saved", async () => {
    mockQueries(editableMetadataPreview, true);
    const refetchEntities = vi.fn().mockResolvedValue(undefined);
    const wrapper = getWrapper(
      { type: PreviewTypes.MediaViewer, metadataPreviewQuery: "GetMetadataPreview" },
      { refetchEntities },
    );
    await flushPromises();
    wrapper
      .find(".metadata-preview")
      .findComponent({ name: "EntityColumn" })
      .vm.$emit("mutatedEntityUpdated", { id: "e1" });
    expect(refetchEntities).toHaveBeenCalled();
  });

  it("asks for no permissions when no editable panel has an input field", async () => {
    mockQueries(nonEditablePanelPreview, true);
    getWrapper({
      type: PreviewTypes.MediaViewer,
      metadataPreviewQuery: "GetMetadataPreview",
    });
    await flushPromises();
    expect(apolloClient.query).not.toHaveBeenCalledWith(
      expect.objectContaining({ query: GetPermissionMappingEntityDetailDocument }),
    );
    expect(canUpdateEntity(useEditMode("e1"))).toBe(false);
  });

  it("asks for no permissions when no previewed field has an input field", async () => {
    mockQueries(readOnlyMetadataPreview, true);
    getWrapper({
      type: PreviewTypes.MediaViewer,
      metadataPreviewQuery: "GetMetadataPreview",
    });
    await flushPromises();
    expect(apolloClient.query).not.toHaveBeenCalledWith(
      expect.objectContaining({ query: GetPermissionMappingEntityDetailDocument }),
    );
  });
});
