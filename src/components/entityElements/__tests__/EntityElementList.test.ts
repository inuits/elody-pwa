import { mount } from "@vue/test-utils";
import { ref } from "vue";
import EntityElementList from "../EntityElementList.vue";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import {
  BaseLibraryModes,
  EntityListViewMode,
  RelationActions,
} from "@/generated-types/queries";
import { flushPromises } from "@vue/test-utils";

vi.mock("@/composables/useImport", () => ({
  useImport: () => ({
    loadDocument: vi.fn(),
  }),
}));

// The component imports from "@/composables/upload/useUpload"; expose a
// controllable uploadStatus ref so tests can drive the upload state machine.
const uploadMocks = vi.hoisted(() => ({ uploadStatus: { ref: null as any } }));

vi.mock("@/composables/upload/useUpload", async () => {
  const { ref: vueRef } = await import("vue");
  uploadMocks.uploadStatus.ref = vueRef("no-upload");
  return {
    default: () => ({ uploadStatus: uploadMocks.uploadStatus.ref }),
  };
});

vi.mock("@/composables/useEntityMediafileSelector", () => ({
  useEntityMediafileSelector: () => ({
    mediafileSelectionState: ref({
      selectedMediafile: undefined,
    }),
  }),
}));

const deferredCount = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/components/windowPanel/fetchDeferredLibraryCount", () => ({
  fetchDeferredLibraryCount: deferredCount.fetch,
}));

vi.mock("@/components/library/BaseLibrary.vue", () => ({
  default: {
    template: '<div data-test="base-library-stub"></div>',
  },
}));

const getBasicProps = () => ({
  label: "panel-labels",
  isCollapsed: false,
  entityList: [],
  identifiers: ["2142414-24124124124", "2142414-24124124124"],
  relationType: "zones",
  entityUuid: "2142414-24124124124",
  types: ["Area", "BakeryArea"],
  customBulkOperations: "GetDevicesZonesServedBulkOperations",
  viewMode: EntityListViewMode.Library,
  baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
  entityListElements: [],
  allowedActionsOnRelations: [RelationActions.AddRelation],
  enableAdvancedFilters: false,
  customQuery: "",
  customQueryRelationType: "",
  customQueryFilters: "",
  searchInputType: "",
  entityId: "2142414-24124124124",
  entityType: "mediafile",
  id: "test-id",
});

describe("EntityElementList", () => {
  beforeEach(() => {
    if (uploadMocks.uploadStatus.ref) uploadMocks.uploadStatus.ref.value = "no-upload";
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.resetAllMocks();
  });

  it("renders the entity element list when advanced permissions are not provided", async () => {
    const wrapper = mount(EntityElementList, {
      props: getBasicProps(),
    });

    await flushPromises();

    const entityElementList = await wrapper.find(
      '[data-test="entity-element-wrapper"]',
    );
    expect(entityElementList.exists()).toBe(true);
  });

  it("leaves no padding under the panel header when the panel is collapsed", async () => {
    const wrapper = mount(EntityElementList, {
      props: { ...getBasicProps(), isCollapsed: true },
    });

    await flushPromises();

    expect(
      wrapper.find('[data-test="entity-element-wrapper"]').classes(),
    ).not.toContain("pb-1");
  });

  it("refetches the parent entity when an upload finishes so $entity-based filters resolve against fresh relations", async () => {
    const refetchParentEntity = vi.fn();

    mount(EntityElementList, {
      props: {
        ...getBasicProps(),
        customQuery: "GetEntities",
        customQueryFilters: "GetWebInscriptionRefMediafilesFilter",
      },
      global: {
        provide: { RefetchParentEntity: refetchParentEntity },
      },
    });

    await flushPromises();
    expect(refetchParentEntity).not.toHaveBeenCalled();

    uploadMocks.uploadStatus.ref.value = "upload-finished";
    await flushPromises();

    expect(refetchParentEntity).toHaveBeenCalledTimes(1);
  });

  describe("count while collapsed", () => {
    const collapsedProps = () => ({
      ...getBasicProps(),
      isCollapsed: true,
      customQuery: "GetAssetPartsMediafilesAssets",
      customQueryFilters: "GetAssetParentOrAssetFilters",
    });

    it("fetches the count up front when configured", async () => {
      const parentEntity = { id: "parent" };
      deferredCount.fetch.mockResolvedValue(() => {});
      mount(EntityElementList, {
        props: { ...collapsedProps(), showCountWhenCollapsed: true },
        global: { provide: { ParentEntityProvider: ref(parentEntity) } },
      });
      await flushPromises();

      expect(deferredCount.fetch).toHaveBeenCalledWith({
        list: {
          customQueryFilters: "GetAssetParentOrAssetFilters",
          entityTypes: ["Area", "BakeryArea"],
        },
        libraryDataKey: "GetAssetParentOrAssetFilters",
        identifiers: getBasicProps().identifiers,
        parentEntity,
      });
    });

    it("hands the registered count to the panel header", async () => {
      const { registerLibraryDataCount } = await import(
        "@/components/library/useBaseLibrary"
      );
      let release: () => void = () => {};
      deferredCount.fetch.mockImplementation(async ({ libraryDataKey }) => {
        release = registerLibraryDataCount(libraryDataKey, 4);
        return release;
      });
      const wrapper = mount(EntityElementList, {
        props: { ...collapsedProps(), showCountWhenCollapsed: true },
        global: { stubs: { ResultCountChip: true } },
      });
      await flushPromises();

      expect(
        wrapper.findComponent({ name: "EntityElementWrapper" }).props(
          "collapsedCount",
        ),
      ).toBe(4);
      wrapper.unmount();
      release();
    });

    it("keeps the last count after the list was opened, without the flag", async () => {
      const { registerLibraryDataCount } = await import(
        "@/components/library/useBaseLibrary"
      );
      const wrapper = mount(EntityElementList, {
        props: { ...collapsedProps(), isCollapsed: false },
        global: { stubs: { ResultCountChip: true } },
      });
      const release = registerLibraryDataCount(
        "GetAssetParentOrAssetFilters",
        9,
      );
      await flushPromises();
      release();
      await wrapper.setProps({ isCollapsed: true });

      expect(
        wrapper.findComponent({ name: "EntityElementWrapper" }).props(
          "collapsedCount",
        ),
      ).toBe(9);
      expect(deferredCount.fetch).not.toHaveBeenCalled();
    });

    it.each([
      ["not configured", { showCountWhenCollapsed: false }],
      ["open", { showCountWhenCollapsed: true, isCollapsed: false }],
    ])("does not fetch the count when %s", async (_, props) => {
      mount(EntityElementList, { props: { ...collapsedProps(), ...props } });
      await flushPromises();

      expect(deferredCount.fetch).not.toHaveBeenCalled();
    });
  });

  // The completeness-overview panels all list mediafiles over the same
  // relation, so the relation type alone gave every panel one shared bulk
  // selection queue: ticking a poster showed up as a selection in the
  // scene-images panel and got zipped along with it.
  it.each(["media", undefined])(
    "passes its page-size options query to the library (type %s)",
    async (type) => {
      const wrapper = mount(EntityElementList, {
        props: {
          ...getBasicProps(),
          type,
          customPaginationLimitOptions: "GetCustomPaginationLimitOptions",
        },
      });
      await flushPromises();

      expect(
        wrapper.findComponent('[data-test="base-library-stub"]').vm.$attrs[
          "custom-pagination-limit-options"
        ],
      ).toBe("GetCustomPaginationLimitOptions");
    },
  );

  it("gives each panel its own bulk selection context", async () => {
    const contextOf = (wrapper: any) =>
      wrapper
        .find('[data-test="base-library-stub"]')
        .attributes("bulk-operations-context");

    const posters = mount(EntityElementList, {
      props: {
        ...getBasicProps(),
        relationType: "refMediafiles",
        customQueryFilters: "GetRelatedMediafilesWithTypePosterFilters",
      },
    });
    const sceneImages = mount(EntityElementList, {
      props: {
        ...getBasicProps(),
        relationType: "refMediafiles",
        customQueryFilters: "GetRelatedMediafilesWithTypeSceneImagesFilters",
      },
    });

    await flushPromises();

    expect(contextOf(posters)).toBeTruthy();
    expect(contextOf(posters)).not.toBe(contextOf(sceneImages));
  });

  it("falls back to the element label when no custom query filters are configured", async () => {
    const contextOf = (wrapper: any) =>
      wrapper
        .find('[data-test="base-library-stub"]')
        .attributes("bulk-operations-context");

    const first = mount(EntityElementList, {
      props: { ...getBasicProps(), label: "element-labels.zones" },
    });
    const second = mount(EntityElementList, {
      props: { ...getBasicProps(), label: "element-labels.areas" },
    });

    await flushPromises();

    expect(contextOf(first)).toContain("element-labels.zones");
    expect(contextOf(first)).not.toBe(contextOf(second));
  });

  it("does not refetch the parent entity while an upload is only in progress", async () => {
    const refetchParentEntity = vi.fn();

    mount(EntityElementList, {
      props: {
        ...getBasicProps(),
        customQuery: "GetEntities",
        customQueryFilters: "GetWebInscriptionRefMediafilesFilter",
      },
      global: {
        provide: { RefetchParentEntity: refetchParentEntity },
      },
    });

    await flushPromises();

    uploadMocks.uploadStatus.ref.value = "uploading";
    await flushPromises();

    expect(refetchParentEntity).not.toHaveBeenCalled();
  });
});
