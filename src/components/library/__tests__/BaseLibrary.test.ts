import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import { defineComponent, onMounted, ref, reactive, watch } from "vue";
import { DefaultApolloClient } from "@vue/apollo-composable";
import { ViewModes } from "@/generated-types/queries";

// --- Hoisted mutable state (changes between tests) ---------------------------
const mocks = vi.hoisted(() => ({
  entityUuid: "entity-123" as string | undefined,
  addRefetchFunction: undefined as unknown as ReturnType<typeof vi.fn>,
  addMutationCallback: undefined as unknown as ReturnType<typeof vi.fn>,
  displayMap: false,
  displayGrid: false,
  gridCompact: false,
  toggles: [] as unknown[],
}));

// Module-level refs shared with the useBaseLibrary mock — cannot go in
// vi.hoisted() because ref() is not available before imports are resolved.
const libEntities = ref<any[]>([]);
const libTotalEntityCount = ref(0);
const libFetchSequence = ref(0);
const libGetEntities = vi.fn().mockResolvedValue([]);
const libEnqueuePromise = vi.fn();
const libEntitiesLoading = ref(false);
const libLoadFailed = ref(false);
const libManipulationQuery = ref<any>(undefined);
const libDetermineViewModes = vi.fn();
const libSavePreferredViewMode = vi.fn();
const libGetUserPreferredViewModeConfiguration = vi.fn();

// Reactive route object — allows triggering the route watcher in BaseLibrary
const mockRoute = reactive({
  name: "TestRoute",
  path: "/test",
  fullPath: "/test",
  meta: { entityType: "BaseEntity" },
  params: {} as Record<string, unknown>,
});

const mockSetNavigationEntities = vi.fn();
const libGetQueryVariables = vi.fn(() => ({ skip: 1, limit: 20 }));
const libFetchEntitiesWithVariables = vi.fn();
const mockUpdateStateForRoute = vi.fn();

// --- Edit composable (the behavioral seam under test) ------------------------
vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => ({
    addRefetchFunction: mocks.addRefetchFunction,
    addMutationCallback: mocks.addMutationCallback,
    isEdit: ref(false),
  }),
}));

// --- Entity single: controls getEntityUuid -----------------------------------
vi.mock("@/composables/useEntitySingle", () => ({
  default: () => ({
    getEntityUuid: () => mocks.entityUuid,
    setEntityUuid: vi.fn(),
    setEntityType: vi.fn(),
    getEntityType: vi.fn(),
    setRefetch: vi.fn(),
    getRefetch: vi.fn(),
  }),
}));

// --- useBaseLibrary: returns the data/query helpers --------------------------
vi.mock("@/components/library/useBaseLibrary", () => ({
  useBaseLibrary: () => ({
    enqueuePromise: libEnqueuePromise,
    entities: libEntities,
    placeholderEntities: ref([]),
    placeholderEntitiesAmount: ref(0),
    entitiesLoading: libEntitiesLoading,
    loadFailed: libLoadFailed,
    fetchAllPromises: vi.fn().mockResolvedValue(undefined),
    getEntities: libGetEntities,
    getQueryVariables: libGetQueryVariables,
    fetchEntitiesWithVariables: libFetchEntitiesWithVariables,
    getEntityById: vi.fn().mockResolvedValue(undefined),
    manipulationQuery: libManipulationQuery,
    setAdvancedFilters: vi.fn(),
    setEntityType: vi.fn(),
    setIsSearchLibrary: vi.fn(),
    setLimit: vi.fn(),
    setManipulationOfQuery: vi.fn(),
    setParentEntityIdentifiers: vi.fn(),
    setParentEntityId: vi.fn(),
    setLocalSortKey: vi.fn(),
    setsearchInputType: vi.fn(),
    setSkip: vi.fn(),
    setLocale: vi.fn(),
    setSortKey: vi.fn(),
    setSortOrder: vi.fn(),
    resetQueryVariablesForNewPath: vi.fn(),
    totalEntityCount: libTotalEntityCount,
    fetchSequence: libFetchSequence,
    exactTotalCount: ref(null),
    exactCountLoading: ref(false),
    revealExactCount: vi.fn().mockResolvedValue(undefined),
  }),
}));

// --- Pagination store ---------------------------------------------------------
const libPaginationTotalPages = ref(1);
vi.mock("../usePaginationStore", () => ({
  PaginationStoreKey: Symbol("PaginationStoreKey"),
  createPaginationStore: () => ({
    setLimit: vi.fn(),
    setPage: vi.fn(),
    updateTotalAmount: vi.fn(),
    skip: ref(1),
    limit: ref(20),
    totalPages: libPaginationTotalPages,
  }),
}));

// --- Other composables used at setup / onMounted -----------------------------
vi.mock("@/composables/useStateManagement", () => ({
  useStateManagement: () => ({
    getStateForRoute: vi.fn(() => ({})),
    updateStateForRoute: mockUpdateStateForRoute,
  }),
}));

vi.mock("@/composables/useBreadcrumbs", () => ({
  useBreadcrumbs: () => ({ iterateOverBreadcrumbs: vi.fn() }),
  breadcrumbPathFinished: ref(false),
  breadcrumbRoutes: ref([]),
}));

vi.mock("@/composables/useMaps", () => ({
  useMaps: () => ({ getBasicMapProperties: vi.fn(() => ({ mapType: "" })) }),
}));

vi.mock("@/composables/useNavMenu", async () => ({
  isCompact: (await import("vue")).ref(false),
}));

const bulkMocks = vi.hoisted(() => ({
  enqueue: vi.fn(),
  dequeue: vi.fn(),
  trigger: vi.fn(),
  count: vi.fn(() => 0),
  isEnqueued: vi.fn(() => false),
}));
vi.mock("@/composables/useBulkOperations", () => ({
  useBulkOperations: () => ({
    enqueueItemForBulkProcessing: bulkMocks.enqueue,
    dequeueItemForBulkProcessing: bulkMocks.dequeue,
    triggerBulkSelectionEvent: bulkMocks.trigger,
    getEnqueuedItemCount: bulkMocks.count,
    isEnqueued: bulkMocks.isEnqueued,
  }),
  BulkOperationsContextEnum: {
    EntityElementListEntityPickerModal: "EntityElementListEntityPickerModal",
    EntityElementMediaEntityPickerModal: "EntityElementMediaEntityPickerModal",
    GuidedFlowStepPicker: "GuidedFlowStepPicker",
  },
}));

vi.mock("@/composables/useBulkOperationsActionsBar", () => ({
  useBulkOperationsActionsBar: () => ({
    bulkOperations: ref([]),
    selectedBulkOperation: ref(undefined),
    subDropdownOptions: ref([]),
    clearSubDropdownOptions: vi.fn(),
    handleSelectedBulkOperation: vi.fn(),
  }),
}));

vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ closeModal: vi.fn() }),
}));

vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({
    replaceRelationsFromSameType: vi.fn(),
    getForm: vi.fn(() => undefined),
  }),
}));

vi.mock("@/composables/upload/useUpload", () => ({
  default: () => ({ uploadStatus: ref("idle") }),
}));

vi.mock("@/composables/useEntityPickerModal", () => ({
  default: () => ({
    setAcceptedTypes: vi.fn(),
    setEntityUuid: vi.fn(),
    setEntityId: vi.fn(),
    setRelationType: vi.fn(),
    setCustomGetEntitiesQuery: vi.fn(),
    setCustomGetEntitiesFiltersQuery: vi.fn(),
    setParentEntityType: vi.fn(),
    setRefetchEntitiesFunction: vi.fn(),
    setCropMode: vi.fn(),
    setCropCoordinatesKey: vi.fn(),
    setActionsOnResult: vi.fn(),
  }),
}));

vi.mock("@/composables/useViewModes", () => ({
  useViewModes: () => ({
    displayList: ref(!mocks.displayGrid),
    displayGrid: ref(mocks.displayGrid),
    gridCompact: ref(mocks.gridCompact),
    displayTable: ref(false),
    displayPreview: ref(false),
    displayMap: ref(mocks.displayMap),
    displayPipeline: ref(false),
    expandFilters: ref(false),
    toggles: ref(mocks.toggles),
    configPerViewMode: ref({}),
    viewModesIncludeViewModesMedia: ref(false),
    showViewModesList: ref(false),
    determineViewModes: libDetermineViewModes,
    getUserPreferredViewModeConfiguration: libGetUserPreferredViewModeConfiguration,
    savePreferredViewMode: libSavePreferredViewMode,
    resetToListView: vi.fn(),
  }),
}));

vi.mock("@/composables/useUpdateRelation", () => ({
  saveRelatedEntityData: vi.fn(),
}));

vi.mock("@/composables/useEntityNavigation", () => ({
  useEntityNavigation: () => ({
    setNavigationEntities: mockSetNavigationEntities,
  }),
}));

vi.mock("@/helpers", () => ({
  formatTeaserMetadata: vi.fn(() => ({})),
  getEntityTitle: vi.fn(() => "title"),
}));

vi.mock("@/main", () => ({
  auth: { isAuthenticated: ref(true) },
}));

// Note: @/generated-types/queries is intentionally NOT mocked. The SFC
// templates reference real enum members (e.g. DamsIcons, ActionsOnResultTypes)
// that must resolve at render time, so the real module is used directly.
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key, te: () => true, locale: ref("en") }),
}));

vi.mock("vue-router", () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({
    currentRoute: ref({ name: "TestRoute" }),
  }),
}));

import BaseLibrary from "../BaseLibrary.vue";
import ViewModesList from "../view-modes/ViewModesList.vue";
import ViewModesTable from "../view-modes/ViewModesTable.vue";
import LibraryBar from "../LibraryBar.vue";
import ResultCountChip from "../ResultCountChip.vue";
import { isCompact } from "@/composables/useNavMenu";
import { BaseLibraryModes } from "@/generated-types/queries";

// --- Props / wrapper factories ------------------------------------------------
const getDefaultProps = () => ({
  id: "lib-1",
  listItemRouteName: "SingleEntity",
  bulkOperationsContext: undefined,
  entityType: "BaseEntity",
});

const predefinedEntityFixture = () => ({
  id: "e1",
  uuid: "e1",
  allowedViewModes: { viewModes: [] },
});

const config = {
  features: {
    hasBulkSelect: false,
    multilanguage: { supportsMultilingualMetadataEditing: false },
  },
};

const getWrapper = (
  props: Record<string, unknown> = {},
  extraProvide: Record<string, unknown> = {},
) =>
  shallowMount(BaseLibrary, {
    props: { ...getDefaultProps(), ...props },
    global: {
      provide: {
        ...extraProvide,
        config,
        [DefaultApolloClient as symbol]: { query: vi.fn(), mutate: vi.fn() },
        IsPreviewElement: false,
        showCurrentPreviewFlow: true,
        ParentEntityProvider: undefined,
      },
      stubs: {
        teleport: true,
      },
      renderStubDefaultSlot: true,
    },
  });

describe("BaseLibrary.vue enableSelection", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  const enableSelectionOf = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper.findComponent(ViewModesList).props("enableSelection");

  it("is enabled for pickers that opt out of the bulk toolbar but still want single-item selection (e.g. tagging)", () => {
    wrapper = getWrapper({ enableBulkOperations: false });
    expect(enableSelectionOf(wrapper)).toBe(true);
  });

  it("stays disabled for informational pickers that explicitly opt out of selection", () => {
    wrapper = getWrapper({ enableBulkOperations: false, selectionEnabled: false });
    expect(enableSelectionOf(wrapper)).toBe(false);
  });

  it("stays disabled for search libraries regardless of selectionEnabled", () => {
    wrapper = getWrapper({ enableBulkOperations: false, isSearchLibrary: true });
    expect(enableSelectionOf(wrapper)).toBe(false);
  });
});

describe("BaseLibrary.vue syncEditStateCallbacks", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("does not register edit-state callbacks when predefinedEntities is provided", async () => {
    wrapper = getWrapper({ predefinedEntities: [predefinedEntityFixture()] });
    await flushPromises();

    expect(mocks.addRefetchFunction).not.toHaveBeenCalled();
    expect(mocks.addMutationCallback).not.toHaveBeenCalled();
  });

  it("registers the refetch callback when predefinedEntities is not provided", async () => {
    wrapper = getWrapper();
    await flushPromises();

    expect(mocks.addRefetchFunction).toHaveBeenCalled();
  });

  it("registers the mutation callback when an entity id is present and predefinedEntities is not provided", async () => {
    mocks.entityUuid = "entity-123";
    wrapper = getWrapper();
    await flushPromises();

    expect(mocks.addMutationCallback).toHaveBeenCalled();
  });

  it("does not register the mutation callback when there is no entity id", async () => {
    mocks.entityUuid = undefined;
    wrapper = getWrapper();
    await flushPromises();

    expect(mocks.addRefetchFunction).toHaveBeenCalled();
    expect(mocks.addMutationCallback).not.toHaveBeenCalled();
  });
});

describe("BaseLibrary.vue syncTotalCountWithOptimisticChange", () => {
  const makeEntity = (id: string) => ({ id, uuid: id, allowedViewModes: { viewModes: [] } });
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    libEntities.value = [];
    libTotalEntityCount.value = 0;
    libFetchSequence.value = 0;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("adjusts totalEntityCount when entities are removed optimistically", async () => {
    libEntities.value = [makeEntity("a"), makeEntity("b"), makeEntity("c")];
    libTotalEntityCount.value = 10;
    wrapper = getWrapper();
    await flushPromises();

    libEntities.value = [makeEntity("a"), makeEntity("b")];
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(9);
  });

  it("adjusts totalEntityCount when entities are added optimistically", async () => {
    libEntities.value = [makeEntity("a")];
    libTotalEntityCount.value = 5;
    wrapper = getWrapper();
    await flushPromises();

    libEntities.value = [makeEntity("a"), makeEntity("b"), makeEntity("c")];
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(7);
  });

  it("does not double-adjust when server updates both entities and totalEntityCount", async () => {
    libEntities.value = [makeEntity("a"), makeEntity("b")];
    libTotalEntityCount.value = 20;
    wrapper = getWrapper();
    await flushPromises();

    libEntities.value = [makeEntity("c"), makeEntity("d"), makeEntity("e")];
    libTotalEntityCount.value = 30;
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(30);
  });

  it("never sets totalEntityCount below zero", async () => {
    libEntities.value = [makeEntity("a"), makeEntity("b")];
    libTotalEntityCount.value = 1;
    wrapper = getWrapper();
    await flushPromises();

    libEntities.value = [];
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(0);
  });

  it("does not adjust totalEntityCount when entities change due to a page fetch", async () => {
    libEntities.value = [makeEntity("a"), makeEntity("b"), makeEntity("c")];
    libTotalEntityCount.value = 45;
    wrapper = getWrapper();
    await flushPromises();

    libEntitiesLoading.value = true;
    await flushPromises();
    libEntities.value = [makeEntity("d"), makeEntity("e")];
    libTotalEntityCount.value = 45;
    libEntitiesLoading.value = false;
    libFetchSequence.value += 1;
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(45);
  });

  it("does not misapply an optimistic adjustment when a coalesced pagination refetch keeps entitiesLoading pinned at true across the flush", async () => {
    // Reproduces the page-size-change bug: changing the pagination limit
    // fires getEntities twice (once directly, once via the paginationStore
    // watcher). The second call is queued as a pending fetch and re-raises
    // entitiesLoading back to true in the same synchronous tick that the
    // first fetch just resolved it to false, so the watcher only ever
    // observes loading as true -> true (no visible transition) even though a
    // real fetch just landed and grew `entities` to fill the larger page.
    libEntities.value = [makeEntity("a"), makeEntity("b"), makeEntity("c")];
    libTotalEntityCount.value = 30;
    libEntitiesLoading.value = true;
    wrapper = getWrapper();
    await flushPromises();

    libEntities.value = [
      makeEntity("a"),
      makeEntity("b"),
      makeEntity("c"),
      makeEntity("d"),
      makeEntity("e"),
    ];
    libTotalEntityCount.value = 30; // backend total is unchanged
    libFetchSequence.value += 1; // a real fetch applied this response
    // libEntitiesLoading stays true throughout - never visibly transitions
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(30);
  });
});

describe("BaseLibrary.vue route navigation triggers refetch", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    libGetEntities.mockResolvedValue([]);
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    libEntities.value = [];
    libTotalEntityCount.value = 0;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("calls getEntities again when the route path changes", async () => {
    wrapper = getWrapper();
    await flushPromises();
    const callsAfterMount = libGetEntities.mock.calls.length;

    mockRoute.path = "/other";
    await flushPromises();

    expect(libGetEntities.mock.calls.length).toBeGreaterThan(callsAfterMount);
  });

  it("does not re-fetch once the navigation unmounts it", async () => {
    // vue-router updates `route` BEFORE the outgoing page's components unmount,
    // so this watcher also fires in libraries that are on their way out. They
    // would refetch with filters whose entity context is already gone (the
    // backend rejects those: missing `value`) and double the traffic of every
    // navigation.
    //
    // A post-flush watcher reproduces that order faithfully: pre-flush watchers
    // (the library's) run first, then the render flush swaps <router-view> and
    // tears the outgoing component down.
    const local = getWrapper();
    wrapper = local;
    await flushPromises();
    const callsAfterMount = libGetEntities.mock.calls.length;

    const stopUnmountOnNavigate = watch(
      () => mockRoute.path,
      () => {
        local.unmount();
        wrapper = null;
      },
      { flush: "post" },
    );

    mockRoute.path = "/other";
    await flushPromises();
    stopUnmountOnNavigate();

    expect(libGetEntities.mock.calls.length).toBe(callsAfterMount);
  });

  it("does not re-fetch when predefinedEntities is provided", async () => {
    const predefined = [{ id: "e1", uuid: "e1", allowedViewModes: { viewModes: [] } }];
    wrapper = getWrapper({ predefinedEntities: predefined });
    await flushPromises();
    const callsAfterMount = libGetEntities.mock.calls.length;

    mockRoute.path = "/other";
    await flushPromises();

    expect(libGetEntities.mock.calls.length).toBe(callsAfterMount);
  });
});

describe("BaseLibrary.vue predefinedEntities initialization", () => {
  const makePredefined = (id: string) => ({
    id,
    uuid: id,
    allowedViewModes: { viewModes: [] },
  });
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    libEntities.value = [];
    libTotalEntityCount.value = 0;
    libEntitiesLoading.value = false;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("sets isInitialLoading to false when predefinedEntities are provided", async () => {
    wrapper = getWrapper({ predefinedEntities: [makePredefined("e1")] });
    await flushPromises();

    expect((wrapper.vm as any).isInitialLoading).toBe(false);
  });

  it("keeps isInitialLoading false even while entities are loading when predefinedEntities are provided", async () => {
    libEntitiesLoading.value = true;
    wrapper = getWrapper({ predefinedEntities: [makePredefined("e1")] });
    await flushPromises();

    expect((wrapper.vm as any).isInitialLoading).toBe(false);
  });

  it("copies predefinedEntities into entities", async () => {
    const predefined = [makePredefined("e1"), makePredefined("e2")];
    wrapper = getWrapper({ predefinedEntities: predefined });
    await flushPromises();

    expect((wrapper.vm as any).entities).toHaveLength(2);
    expect((wrapper.vm as any).entities.map((e: any) => e.uuid)).toEqual([
      "e1",
      "e2",
    ]);
  });

  it("copies predefinedEntities into a new array rather than reusing the prop reference", async () => {
    const predefined = [makePredefined("e1")];
    wrapper = getWrapper({ predefinedEntities: predefined });
    await flushPromises();

    expect((wrapper.vm as any).entities).not.toBe(predefined);
    expect((wrapper.vm as any).entities).toEqual(predefined);
  });

  it("passes ViewModesPipeline through to determineViewModes outside the entity picker", async () => {
    const predefined = [
      {
        ...makePredefined("e1"),
        allowedViewModes: {
          viewModes: [
            { viewMode: ViewModes.ViewModesList, config: null },
            { viewMode: ViewModes.ViewModesPipeline, config: null },
          ],
        },
      },
    ];
    wrapper = getWrapper({ predefinedEntities: predefined });
    await flushPromises();

    expect(libDetermineViewModes).toHaveBeenCalledWith([
      ViewModes.ViewModesList,
      ViewModes.ViewModesPipeline,
    ]);
  });

  it("strips ViewModesPipeline from the view modes inside the entity picker", async () => {
    const predefined = [
      {
        ...makePredefined("e1"),
        allowedViewModes: {
          viewModes: [
            { viewMode: ViewModes.ViewModesList, config: null },
            { viewMode: ViewModes.ViewModesPipeline, config: null },
          ],
        },
      },
    ];
    wrapper = getWrapper({
      predefinedEntities: predefined,
      bulkOperationsContext: "EntityElementListEntityPickerModal",
    });
    await flushPromises();

    expect(libDetermineViewModes).toHaveBeenCalledWith([
      ViewModes.ViewModesList,
    ]);
  });

  it("reflects predefinedEntities in entities when they are provided after mount", async () => {
    wrapper = getWrapper();
    await flushPromises();

    const predefined = [makePredefined("late-1")];
    await wrapper.setProps({ predefinedEntities: predefined });
    await flushPromises();

    expect((wrapper.vm as any).entities.map((e: any) => e.uuid)).toEqual([
      "late-1",
    ]);
    expect((wrapper.vm as any).isInitialLoading).toBe(false);
  });
});

describe("BaseLibrary.vue optimistic entity add does not re-initialize view modes", () => {
  const makePickerEntity = (id: string) => ({
    id,
    uuid: id,
    allowedViewModes: {
      viewModes: [{ viewMode: "ViewModesList" }, { viewMode: "ViewModesTable" }],
    },
  });
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    libEntities.value = [];
    libTotalEntityCount.value = 0;
    libEntitiesLoading.value = false;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("does not re-initialize view modes when an optimistic entity is added to an empty library", async () => {
    wrapper = getWrapper();
    await flushPromises();
    libDetermineViewModes.mockClear();
    libGetUserPreferredViewModeConfiguration.mockClear();

    libEntities.value = [makePickerEntity("e1")];
    await flushPromises();

    expect(libDetermineViewModes).not.toHaveBeenCalled();
    expect(libGetUserPreferredViewModeConfiguration).not.toHaveBeenCalled();
  });

  it("initializes view modes from server data when entitiesLoading transitions to false", async () => {
    wrapper = getWrapper();
    await flushPromises();
    libDetermineViewModes.mockClear();
    libGetUserPreferredViewModeConfiguration.mockClear();

    libEntitiesLoading.value = true;
    await flushPromises();
    libEntities.value = [makePickerEntity("e1")];
    libEntitiesLoading.value = false;
    await flushPromises();

    expect(libDetermineViewModes).toHaveBeenCalled();
    expect(libGetUserPreferredViewModeConfiguration).toHaveBeenCalled();
  });

  it("does not re-restore view mode preferences on a second fetch of the same entity type (e.g. clicking Apply on filters)", async () => {
    wrapper = getWrapper();
    await flushPromises();

    libEntitiesLoading.value = true;
    await flushPromises();
    libEntities.value = [makePickerEntity("e1")];
    libEntitiesLoading.value = false;
    await flushPromises();

    libGetUserPreferredViewModeConfiguration.mockClear();

    libEntitiesLoading.value = true;
    await flushPromises();
    libEntities.value = [makePickerEntity("e2")];
    libEntitiesLoading.value = false;
    await flushPromises();

    expect(libGetUserPreferredViewModeConfiguration).not.toHaveBeenCalled();
  });
  it("restores the view mode preferences after navigating to another page of the same entity type", async () => {
    wrapper = getWrapper();
    await flushPromises();
    libEntitiesLoading.value = true;
    await flushPromises();
    libEntities.value = [makePickerEntity("e1")];
    libEntitiesLoading.value = false;
    await flushPromises();
    libGetUserPreferredViewModeConfiguration.mockClear();

    mockRoute.path = "/other";
    await flushPromises();
    libEntitiesLoading.value = true;
    await flushPromises();
    libEntities.value = [makePickerEntity("e2")];
    libEntitiesLoading.value = false;
    await flushPromises();

    expect(libGetUserPreferredViewModeConfiguration).toHaveBeenCalled();
  });
});

describe("BaseLibrary.vue pager and page size", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;
  const paginationSelector = '[data-test="list-pager"]';
  const pageSizeSelector = '[data-cy="list-footer"] page-size-select-stub';

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    libEntities.value = [];
    libTotalEntityCount.value = 0;
    libEntitiesLoading.value = false;
    libPaginationTotalPages.value = 1;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("shows pagination in BasicBaseLibraryWithBorder mode when there is more than one page (the reeks/series relation panel)", async () => {
    libPaginationTotalPages.value = 4;
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibraryWithBorder,
    });
    await flushPromises();

    expect(wrapper.find(paginationSelector).exists()).toBe(true);
  });

  it("shows pagination in plain BasicBaseLibrary mode when there is more than one page", async () => {
    libPaginationTotalPages.value = 2;
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find(paginationSelector).exists()).toBe(true);
  });

  it("hides pagination when everything fits on a single page", async () => {
    libPaginationTotalPages.value = 1;
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibraryWithBorder,
    });
    await flushPromises();

    expect(wrapper.find(paginationSelector).exists()).toBe(false);
  });

  it("puts the pager in the list footer, under the results", async () => {
    libPaginationTotalPages.value = 4;
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(
      wrapper.find('[data-cy="list-footer"] [data-test="list-pager"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-cy="list-header"] [data-test="list-pager"]').exists(),
    ).toBe(false);
  });

  it("lines the footer up on the right: page size, then pager", async () => {
    libPaginationTotalPages.value = 4;
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    const footer = wrapper.find('[data-cy="list-footer"]');
    expect(footer.classes()).toContain("justify-end");
    const order = [...footer.element.children].map((el) =>
      el.matches("page-size-select-stub") ? "size" : "pager",
    );
    expect(order).toEqual(["size", "pager"]);
  });

  it("keeps the pager and page size in the band on a small screen", async () => {
    isCompact.value = true;
    libPaginationTotalPages.value = 4;
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="list-footer"]').exists()).toBe(false);
    expect(
      wrapper.find('[data-cy="list-header"] [data-test="list-pager"]').exists(),
    ).toBe(true);
    expect(
      wrapper.findComponent(LibraryBar).find("page-size-select-stub").exists(),
    ).toBe(true);
    isCompact.value = false;
  });

  it("keeps the pager when the library bar is disabled", async () => {
    libPaginationTotalPages.value = 4;
    wrapper = getWrapper({ disableLibraryBar: true });
    await flushPromises();

    expect(wrapper.find(paginationSelector).exists()).toBe(true);
  });

  it("puts the selection bar in its own row under the band, inside the results panel", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
      enableBulkOperations: true,
    });
    await flushPromises();
    const bar = { name: "BulkOperationsActionsBar" };

    expect(
      wrapper.find('[data-cy="list-header"]').findComponent(bar).exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-cy="results-panel"]').findComponent(bar).exists(),
    ).toBe(true);
  });

  it("joins the band and the list into one white panel", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="list-header"]').classes()).toContain(
      "rounded-t-card",
    );
    expect(wrapper.find('[data-cy="results-panel"]').classes()).toEqual(
      expect.arrayContaining(["bg-surface", "border-border-panel", "rounded-card"]),
    );
  });

  it("sizes the white panel to its rows, up to the available height", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="results-panel"]').classes()).toEqual(
      expect.arrayContaining([
        "self-start",
        "mt-(--page-pad-top)",
        "max-h-[calc(100%-var(--page-pad-top))]",
      ]),
    );
  });

  it("styles the header of the main library as the accent-light results band", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="list-header"]').classes()).toEqual(
      expect.arrayContaining(["bg-surface-panel-header", "border-border-panel"]),
    );
  });

  it("sets the band's dropdowns in the small ui text, like the list template", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="list-header"]').classes()).toContain(
      "[--vs-font-size:var(--text-ui)]",
    );
  });

  it("leaves a compact relation list's header unstyled", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find('[data-cy="list-header"]').classes()).not.toContain(
      "bg-surface-panel-header",
    );
  });

  it("puts the page size in the list footer of the main library", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find(pageSizeSelector).exists()).toBe(true);
  });

  it("keeps the library bar on the right of the band, without the page size", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    const bar = wrapper.findComponent(LibraryBar);
    expect(bar.find("page-size-select-stub").exists()).toBe(false);
    expect(bar.element.parentElement?.classList).toContain("ml-auto");
  });

  // user, 2026-11-02: the view switch ends the band, away from the Filters
  // button; it changes how results look, like sort and page size
  it("puts the view switch at the end of the band, after the library bar", async () => {
    mocks.toggles = [{}, {}];
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();

    const band = wrapper.find('[data-cy="list-header"]').element;
    const children = [...band.children];
    const toggle = wrapper.findComponent({ name: "BaseToggleGroup" }).element;
    const barWrapper = wrapper.findComponent(LibraryBar).element.parentElement!;
    expect(children.indexOf(toggle.parentElement!)).toBe(
      children.indexOf(barWrapper) + 1,
    );
    mocks.toggles = [];
  });

  it("saves the view as the preference only when the user picks one", async () => {
    mocks.toggles = [{}, {}];
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    await flushPromises();
    expect(libSavePreferredViewMode).not.toHaveBeenCalled();

    wrapper
      .findComponent({ name: "BaseToggleGroup" })
      .vm.$emit("selected", { viewMode: ViewModes.Table });
    expect(libSavePreferredViewMode).toHaveBeenCalledWith(ViewModes.Table);
    mocks.toggles = [];
  });

  it("leaves the page size out of compact relation lists", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.find(pageSizeSelector).exists()).toBe(false);
  });
});

describe("BaseLibrary.vue does not own route state inside a preview subtree", () => {
  // EntityDetailModal renders a whole EntitySingle (with all its relation
  // panels) from AppModals, which lives OUTSIDE <router-view>. Those panels see
  // the live overview route, so if they saved their handful of filters under
  // that route's key they would replace the page's own filter set — and the
  // next visit restores a cache missing every filter the page actually has.
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  const getPreviewWrapper = () =>
    shallowMount(BaseLibrary, {
      props: getDefaultProps(),
      global: {
        provide: {
          config,
          [DefaultApolloClient as symbol]: { query: vi.fn(), mutate: vi.fn() },
          IsPreviewElement: true,
          OwnsRouteState: false,
          showCurrentPreviewFlow: true,
          ParentEntityProvider: undefined,
        },
        stubs: { teleport: true },
      },
    });

  beforeEach(() => {
    vi.clearAllMocks();
    libGetEntities.mockResolvedValue([]);
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  const getModalWrapper = () =>
    shallowMount(BaseLibrary, {
      props: getDefaultProps(),
      global: {
        provide: {
          config,
          [DefaultApolloClient as symbol]: { query: vi.fn(), mutate: vi.fn() },
          IsPreviewElement: false,
          OwnsRouteState: false,
          showCurrentPreviewFlow: true,
          ParentEntityProvider: undefined,
        },
        stubs: { teleport: true },
      },
    });

  it("tells its filters not to use route state when it is a preview", async () => {
    wrapper = getPreviewWrapper();
    await flushPromises();
    const filters = wrapper.findComponent({ name: "FiltersBase" });
    expect(filters.exists()).toBe(true);
    expect(filters.props("shouldUseStateForRoute")).toBe(false);
  });

  it("tells its filters not to use route state inside a detail modal", async () => {
    // the modal renders the entity's real columns, so it must NOT be marked as
    // a preview (that flag drops `flex` and stacks them) — it disclaims route
    // state ownership through its own key instead
    wrapper = getModalWrapper();
    await flushPromises();
    const filters = wrapper.findComponent({ name: "FiltersBase" });
    expect(filters.props("shouldUseStateForRoute")).toBe(false);
  });

  it("still uses route state when it is the page's own library", async () => {
    wrapper = getWrapper();
    await flushPromises();
    const filters = wrapper.findComponent({ name: "FiltersBase" });
    expect(filters.props("shouldUseStateForRoute")).toBe(true);
  });
});

describe("BaseLibrary.vue navigation cache", () => {
  // Entity detail pages render their own nested BaseLibrary instances for
  // related entities (e.g. a "Mediafiles" tab). Those must never overwrite
  // the prev/next navigation cache populated by the page's real overview
  // library, or the header arrows end up navigating through the wrong list.
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mockRoute.params = {};
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  // vitestSetup.ts mocks vue's `inject` to drop the default-value argument
  // for every key except "config", so `inject("OwnsRouteState", true)`
  // resolves to undefined unless explicitly provided here — this mirrors
  // what the real default (true) would be in the app itself.
  const getOverviewWrapper = (
    props: Record<string, unknown> = {},
    provideOverrides: Record<string, unknown> = {},
  ) =>
    shallowMount(BaseLibrary, {
      props: { ...getDefaultProps(), ...props },
      global: {
        provide: {
          config,
          [DefaultApolloClient as symbol]: { query: vi.fn(), mutate: vi.fn() },
          IsPreviewElement: false,
          OwnsRouteState: true,
          showCurrentPreviewFlow: true,
          ParentEntityProvider: undefined,
          ...provideOverrides,
        },
        stubs: { teleport: true },
      },
    });

  it("caches entities for navigation when it is the page's own overview library", () => {
    wrapper = getOverviewWrapper();

    expect(mockSetNavigationEntities).toHaveBeenCalledWith(
      libEntities,
      "SingleEntity",
      expect.objectContaining({
        getPage: expect.any(Function),
        fetchPage: expect.any(Function),
      }),
    );
  });

  it("lets navigation load another page of the overview and remembers it", async () => {
    wrapper = getOverviewWrapper();
    const paging = mockSetNavigationEntities.mock.calls[0][2];
    const page = [{ id: "21" }];
    libFetchEntitiesWithVariables.mockResolvedValueOnce({
      results: page,
      count: 41,
    });
    mockRoute.path = "/test/21";
    mockRoute.name = "SingleEntity";

    const results = await paging.fetchPage(2);

    expect(results).toEqual(page);
    expect(libFetchEntitiesWithVariables).toHaveBeenCalledWith(
      { skip: 2, limit: 20 },
      expect.objectContaining({ path: "/test", name: "TestRoute" }),
    );
    expect(mockUpdateStateForRoute).toHaveBeenCalledWith(
      expect.objectContaining({ path: "/test" }),
      { queryVariables: { skip: 2, limit: 20 } },
    );
    mockRoute.path = "/test";
    mockRoute.name = "TestRoute";
  });

  it("does not cache entities when embedded in a detail page (route has an id param)", () => {
    mockRoute.params = { id: "entity-123" };

    wrapper = getOverviewWrapper();

    expect(mockSetNavigationEntities).not.toHaveBeenCalled();
  });

  it("does not cache entities inside a preview subtree", () => {
    wrapper = getOverviewWrapper({}, { IsPreviewElement: true });

    expect(mockSetNavigationEntities).not.toHaveBeenCalled();
  });

  it("does not cache entities for search libraries", () => {
    wrapper = getOverviewWrapper({ isSearchLibrary: true });

    expect(mockSetNavigationEntities).not.toHaveBeenCalled();
  });
});

describe("BaseLibrary.vue additional default filters for picker libraries", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    libGetEntities.mockResolvedValue([]);
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    libManipulationQuery.value = { filtersDocument: { kind: "Document" } };
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    libManipulationQuery.value = undefined;
  });

  it("does not add the route's default filters to a guided-flow step picker", async () => {
    wrapper = getWrapper({ bulkOperationsContext: "GuidedFlowStepPicker" });
    await flushPromises();
    const filters = wrapper.findComponent({ name: "FiltersBase" });
    expect(filters.exists()).toBe(true);
    expect(filters.props("additionalDefaultFiltersEnabled")).toBeFalsy();
  });

  it("does not add the route's default filters to an entity-picker modal", async () => {
    wrapper = getWrapper({
      bulkOperationsContext: "EntityElementListEntityPickerModal",
    });
    await flushPromises();
    const filters = wrapper.findComponent({ name: "FiltersBase" });
    expect(filters.props("additionalDefaultFiltersEnabled")).toBeFalsy();
  });

  it("still adds the route's default filters to a page's own library", async () => {
    wrapper = getWrapper();
    await flushPromises();
    const filters = wrapper.findComponent({ name: "FiltersBase" });
    expect(filters.props("additionalDefaultFiltersEnabled")).toBeTruthy();
  });
});

describe("BaseLibrary.vue simple search in a preview", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.entityUuid = "entity-123";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  const setSimpleSearchOf = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper.findComponent(LibraryBar).props("setSimpleSearch");

  it("keeps the simple search in a normal library", () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    });
    expect(setSimpleSearchOf(wrapper)).toBeTypeOf("function");
  });

  it("drops the simple search in a preview library", () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.PreviewBaseLibrary,
    });
    expect(setSimpleSearchOf(wrapper)).toBeUndefined();
  });
});

describe("BaseLibrary.vue map view", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  afterEach(() => {
    mocks.displayMap = false;
    wrapper?.unmount();
    wrapper = null;
  });

  it("does not mount the hidden list and table, which would render every map entity", () => {
    mocks.displayMap = true;
    wrapper = getWrapper();
    expect(wrapper.findComponent(ViewModesList).exists()).toBe(false);
    expect(wrapper.findComponent(ViewModesTable).exists()).toBe(false);
  });

  it("mounts the list and table outside map view", () => {
    wrapper = getWrapper();
    expect(wrapper.findComponent(ViewModesList).exists()).toBe(true);
    expect(wrapper.findComponent(ViewModesTable).exists()).toBe(true);
  });
});

describe("BaseLibrary.vue list header count chip", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    libEntities.value = [];
    libTotalEntityCount.value = 1258;
    libEntitiesLoading.value = false;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("shows the list total in the header", async () => {
    wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.findComponent(ResultCountChip).props("count")).toBe(1258);
  });

  it("leaves the count out of compact relation lists", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibrary,
    });
    await flushPromises();

    expect(wrapper.findComponent(ResultCountChip).exists()).toBe(false);
  });
});

describe("BaseLibrary.vue on a small screen", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    libEntities.value = [
      { id: "a", uuid: "ua", teaserMetadata: {}, intialValues: {} },
      { id: "b", uuid: "ub", teaserMetadata: {}, intialValues: {} },
    ] as any;
    libTotalEntityCount.value = 2;
    libEntitiesLoading.value = false;
    isCompact.value = true;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    isCompact.value = false;
  });

  const metaRow = () => wrapper!.find('[data-cy="list-meta-row"]');
  const selectPage = () =>
    wrapper!.findComponent({ name: "BaseInputCheckbox" });

  it("moves the count out of the band into the meta row", async () => {
    wrapper = getWrapper({ enableBulkOperations: true });
    await flushPromises();

    expect(
      wrapper.find('[data-cy="list-header"]').findComponent(ResultCountChip)
        .exists(),
    ).toBe(false);
    expect(metaRow().findComponent(ResultCountChip).props("count")).toBe(2);
  });

  it("puts the selection bar in the meta row", async () => {
    wrapper = getWrapper({ enableBulkOperations: true });
    await flushPromises();

    expect(
      metaRow().findComponent({ name: "BulkOperationsActionsBar" }).exists(),
    ).toBe(true);
  });

  it("selects the page from the meta row's checkbox", async () => {
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    selectPage().vm.$emit("update:modelValue", true);

    expect(bulkMocks.enqueue).toHaveBeenCalledTimes(2);
  });

  it("ticks the checkbox when every row is selected", async () => {
    bulkMocks.isEnqueued.mockReturnValue(true);
    bulkMocks.count.mockReturnValue(2);
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    expect(selectPage().props("modelValue")).toBe(true);
  });

  it("swaps the count for the selection once rows are selected", async () => {
    bulkMocks.count.mockReturnValue(1);
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    expect(metaRow().findComponent(ResultCountChip).exists()).toBe(false);
  });

  it("has no checkbox without selection", async () => {
    wrapper = getWrapper({
      enableBulkOperations: false,
      selectionEnabled: false,
    });
    await flushPromises();

    expect(selectPage().exists()).toBe(false);
  });

  it("leaves compact relation lists without a meta row", async () => {
    wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.BasicBaseLibrary,
    });
    await flushPromises();

    expect(metaRow().exists()).toBe(false);
    expect(selectPage().exists()).toBe(false);
  });

  it("keeps the large-screen band unchanged", async () => {
    isCompact.value = false;
    wrapper = getWrapper({ enableBulkOperations: true });
    await flushPromises();

    expect(selectPage().exists()).toBe(false);
    expect(
      wrapper.find('[data-cy="list-header"]').findComponent(ResultCountChip)
        .exists(),
    ).toBe(true);
  });
});

describe("BaseLibrary.vue select-all in the list header", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    libEntities.value = [
      { id: "a", uuid: "ua", teaserMetadata: {}, intialValues: {} },
      { id: "b", uuid: "ub", teaserMetadata: {}, intialValues: {} },
    ] as any;
    libEntitiesLoading.value = false;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it("selects the page", async () => {
    wrapper = getWrapper();
    await flushPromises();

    wrapper.findComponent(ViewModesList).vm.$emit("togglePageSelection", true);

    expect(bulkMocks.enqueue).toHaveBeenCalledTimes(2);
  });

  it("clears the page", async () => {
    wrapper = getWrapper();
    await flushPromises();

    wrapper.findComponent(ViewModesList).vm.$emit("togglePageSelection", false);

    expect(bulkMocks.dequeue).toHaveBeenCalledWith(undefined, "ua");
    expect(bulkMocks.dequeue).toHaveBeenCalledWith(undefined, "b");
  });

  it("tells the rows to re-read their checkboxes after clearing the page", async () => {
    wrapper = getWrapper();
    await flushPromises();
    bulkMocks.trigger.mockClear();

    wrapper.findComponent(ViewModesList).vm.$emit("togglePageSelection", false);

    expect(bulkMocks.trigger).toHaveBeenCalledWith(undefined);
  });
});

describe("BaseLibrary.vue create action placement", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    libEntitiesLoading.value = false;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  const createInPageHeader = (props: Record<string, unknown>) =>
    getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
      enableBulkOperations: true,
      ...props,
    })
      .findComponent({ name: "BulkOperationsActionsBar" })
      .props("createInPageHeader");

  it("sends the page's own library's create action to the page header", () => {
    expect(createInPageHeader({})).toBe(true);
  });

  it("keeps a relation list's create in its own bar", () => {
    expect(createInPageHeader({ parentEntityIdentifiers: ["parent"] })).toBe(
      false,
    );
  });
});

describe("BaseLibrary.vue filter rail width", () => {
  it("gives the filter rail 30% (250px felt too narrow; user, 2026-10-19)", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.find(".grid").classes()).toContain(
      "grid-cols-[30%_70%]",
    );
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue inside a detail panel", () => {
  it("caps the relation list's height, so its pager stays in view", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      {
        baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
        parentEntityIdentifiers: ["PR-1"],
      },
      { InsidePanel: true },
    );
    await flushPromises();

    expect(
      wrapper.find('[data-cy="base-library-grid-container"]').classes(),
    ).toContain("max-h-(--panel-list-max-height)");
    wrapper.unmount();
  });

  it("leaves a gap between its bar and the list", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      { baseLibraryMode: BaseLibraryModes.NormalBaseLibrary },
      { InsidePanel: true },
    );
    await flushPromises();

    expect(wrapper.find('[data-cy="list-header"]').classes()).toContain("pb-2");
    wrapper.unmount();
  });

  it("leaves the search modal's results uncapped", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      { baseLibraryMode: BaseLibraryModes.NormalBaseLibrary, isSearchLibrary: true },
      { InsidePanel: true },
    );
    await flushPromises();

    expect(
      wrapper.find('[data-cy="base-library-grid-container"]').classes(),
    ).not.toContain("max-h-(--panel-list-max-height)");
    wrapper.unmount();
  });

  it("draws no results band or border of its own (never a box inside a panel)", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      { baseLibraryMode: BaseLibraryModes.NormalBaseLibrary, enableBulkOperations: true },
      { InsidePanel: true },
    );
    await flushPromises();

    expect(wrapper.find('[data-cy="list-header"]').classes()).not.toContain(
      "bg-surface-panel-header",
    );
    expect(wrapper.find('[data-cy="results-panel"]').classes()).not.toContain(
      "border-border-panel",
    );
    expect(wrapper.find('[data-cy="results-panel"]').classes()).not.toContain(
      "self-start",
    );
    expect(wrapper.find(".grid").classes()).not.toContain("bg-background-normal");
    expect(
      wrapper.findComponent({ name: "BulkOperationsActionsBar" }).classes(),
    ).not.toContain("px-(--list-band-pad)");
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue result count in a detail panel", () => {
  it("hands the count to the panel header instead of showing it itself", async () => {
    mockRoute.path = "/test";
    const panelCount = ref();
    const wrapper = getWrapper(
      { baseLibraryMode: BaseLibraryModes.NormalBaseLibrary },
      { InsidePanel: true, PanelCount: panelCount },
    );
    await flushPromises();

    expect(wrapper.findAllComponents(ResultCountChip)).toHaveLength(0);
    expect(panelCount.value).toMatchObject({
      count: libTotalEntityCount.value,
      exactCount: null,
      exactCountLoading: false,
    });
    wrapper.unmount();
    expect(panelCount.value).toBeUndefined();
  });

  it("keeps the count in the list header without a panel header to go to", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      { baseLibraryMode: BaseLibraryModes.NormalBaseLibrary },
      { InsidePanel: true },
    );
    await flushPromises();

    expect(
      wrapper.find('[data-cy="list-header"]').findComponent(ResultCountChip).exists(),
    ).toBe(true);
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue add pills in a detail panel", () => {
  it("gives the list header a spot for the add pills and points the bar at it", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      { baseLibraryMode: BaseLibraryModes.NormalBaseLibrary, enableBulkOperations: true },
      { InsidePanel: true },
    );
    await flushPromises();

    const spot = wrapper.find('[data-cy="list-header"] [data-list-actions]');
    expect(spot.exists()).toBe(true);
    expect(
      wrapper.findComponent({ name: "BulkOperationsActionsBar" }).props("listHeaderTarget"),
    ).toBe(`[data-list-actions="${spot.attributes("data-list-actions")}"]`);
    wrapper.unmount();
  });

  it("leaves the actions in the bar on the list's own page", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
      enableBulkOperations: true,
    });
    await flushPromises();

    expect(
      wrapper.findComponent({ name: "BulkOperationsActionsBar" }).props("listHeaderTarget"),
    ).toBeUndefined();
    wrapper.unmount();
  });

  it("drops only the grey well on a white surface (a guided-flow picker step)", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      {
        baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
        parentEntityIdentifiers: ["work-1"],
      },
      { OnWhiteSurface: true },
    );
    await flushPromises();

    expect(wrapper.find(".grid").classes()).not.toContain("bg-background-normal");
    expect(wrapper.find('[data-cy="list-header"]').classes()).toContain(
      "bg-surface-panel-header",
    );
    // the picker lines up with the step strip above it (F4)
    expect(wrapper.find(".grid").classes()).not.toContain("px-3");
    expect(wrapper.find('[data-cy="results-panel"]').classes()).not.toContain(
      "mt-(--page-pad-top)",
    );
    expect(wrapper.find(".grid > .z-header").classes()).not.toContain(
      "pt-(--page-pad-top)",
    );
    wrapper.unmount();
  });

  it("fills the white surface's fixed height, so opening the filters pane doesn't resize it", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      {
        baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
        parentEntityIdentifiers: ["work-1"],
      },
      { OnWhiteSurface: true },
    );
    await flushPromises();

    const panelClasses = wrapper.find('[data-cy="results-panel"]').classes();
    expect(panelClasses).toContain("h-full");
    expect(panelClasses).not.toContain("self-start");
    wrapper.unmount();
  });

  // ui_kits ListScreen: the list page has the page padding (14px 18px)
  it("pads the main list page with the page padding", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper({ baseLibraryMode: BaseLibraryModes.NormalBaseLibrary });
    await flushPromises();

    expect(wrapper.find(".grid").classes()).toContain("px-(--page-pad-x)");
    expect(wrapper.find(".grid").classes()).not.toContain("px-6");
    expect(wrapper.find(".grid > .z-header").classes()).toContain(
      "pt-(--page-pad-top)",
    );
    wrapper.unmount();
  });

  // user, 2026-10-30 (F1–F3): "Filters" opens the rail from the band; no bar
  // above the list while it is closed
  describe("filters toggle in the band", () => {
    const mountMain = async (props = {}) => {
      mockRoute.path = "/test";
      const wrapper = getWrapper({
        baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
        enableAdvancedFilters: true,
        ...props,
      });
      await flushPromises();
      return wrapper;
    };

    it("leads the band with a spot for the filters toggle and hands it to the filters", async () => {
      const wrapper = await mountMain();
      const spot = wrapper.find('[data-cy="list-header"] > [data-filters-toggle]');
      expect(spot.exists()).toBe(true);
      expect(spot.element).toBe(
        wrapper.find('[data-cy="list-header"]').element.firstElementChild,
      );
      const id = spot.attributes("data-filters-toggle");
      expect(wrapper.findComponent({ name: "FiltersBase" }).props("toggleTarget")).toBe(
        `[data-filters-toggle="${id}"]`,
      );
      wrapper.unmount();
    });

    it("has no toggle spot without filters", async () => {
      const wrapper = await mountMain({ enableAdvancedFilters: false });
      expect(wrapper.find("[data-filters-toggle]").exists()).toBe(false);
      wrapper.unmount();
    });

    it("in the rail layout, hides the filter column while closed and shows it when open", async () => {
      localStorage.setItem("elody.filtersLayout", "rail");
      try {
        const closed = await mountMain();
        expect(closed.find(".grid > .z-header").classes()).toContain("hidden");
        closed.unmount();
        const open = await mountMain({ forceShowFilters: true });
        expect(open.find(".grid > .z-header").classes()).not.toContain("hidden");
        expect(open.findComponent({ name: "FiltersPane" }).exists()).toBe(false);
        open.unmount();
      } finally {
        localStorage.removeItem("elody.filtersLayout");
      }
    });

    // user, 2026-10-30 (pane layout, the default): the filters open as a
    // column inside the results panel, the Filters button at its top
    it("opens the filters in a pane inside the results panel, the button at its top", async () => {
      const wrapper = await mountMain({ forceShowFilters: true });
      const pane = wrapper
        .find('[data-cy="results-panel"]')
        .findComponent({ name: "FiltersPane" });
      expect(pane.props("open")).toBe(true);
      const id = pane.props("paneId");
      expect(wrapper.findComponent({ name: "FiltersBase" }).props("toggleTarget")).toBe(
        `[data-filters-pane-head="${id}"]`,
      );
      expect(wrapper.findComponent({ name: "FiltersBase" }).props("inPane")).toBe(true);
      expect(wrapper.find(".grid > .z-header").classes()).toContain("hidden");
      expect(wrapper.find('[data-cy="results-panel"]').classes()).toContain("col-span-2");
      // the band meets the pane: only its outer (right) top corner is round
      const band = wrapper.find('[data-cy="list-header"]').classes();
      expect(band).toContain("rounded-tr-card");
      expect(band).not.toContain("rounded-t-card");
      wrapper.unmount();
    });

    it("closes the pane when its small-screen sheet is dismissed", async () => {
      const wrapper = await mountMain({ forceShowFilters: true });
      const pane = wrapper.findComponent({ name: "FiltersPane" });

      pane.vm.$emit("close");
      await flushPromises();

      expect(pane.props("open")).toBe(false);
      wrapper.unmount();
    });

    it("keeps the pane shut and the button in the band while closed", async () => {
      const wrapper = await mountMain();
      const pane = wrapper.findComponent({ name: "FiltersPane" });
      expect(pane.props("open")).toBe(false);
      const spot = wrapper.find("[data-filters-toggle]").attributes("data-filters-toggle");
      expect(wrapper.findComponent({ name: "FiltersBase" }).props("toggleTarget")).toBe(
        `[data-filters-toggle="${spot}"]`,
      );
      wrapper.unmount();
    });

    it("starts the results panel at the page padding below the top bar", async () => {
      const wrapper = await mountMain();
      expect(wrapper.find('[data-cy="results-panel"]').classes()).toContain(
        "mt-(--page-pad-top)",
      );
      wrapper.unmount();
    });
  });
});

describe("BaseLibrary.vue as a relation list in a panel", () => {
  it("drops its side padding when the panel is narrow", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper({
      baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
      parentEntityIdentifiers: ["NO-1"],
    });
    await flushPromises();

    expect(wrapper.find(".grid").classes()).toEqual(
      expect.arrayContaining(["px-3", "@max-2xl/wrapper-content:px-0"]),
    );
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue in grid view", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    libEntities.value = [
      { id: "a", uuid: "ua", teaserMetadata: {}, intialValues: {} },
      { id: "b", uuid: "ub", teaserMetadata: {}, intialValues: {} },
    ] as any;
    libTotalEntityCount.value = 2;
    libEntitiesLoading.value = false;
    mocks.displayGrid = true;
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    mocks.displayGrid = false;
    bulkMocks.isEnqueued.mockImplementation(() => false);
  });

  const selectPage = () =>
    wrapper!.findComponent({ name: "BaseInputCheckbox" });

  it("puts a labelled select-page checkbox in the selection bar", async () => {
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    expect(selectPage().props("label")).toBe("bulk-operations.select-page");
  });

  it("selects the page from it", async () => {
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    selectPage().vm.$emit("update:modelValue", true);

    expect(bulkMocks.enqueue).toHaveBeenCalledTimes(2);
  });

  it("has one view switch, and shows compact cards for the compact grid", async () => {
    mocks.toggles = [
      { viewMode: ViewModes.ViewModesList, isOn: false, label: "list" },
      { viewMode: ViewModes.ViewModesGrid, isOn: true, label: "grid" },
    ];
    mocks.displayGrid = true;
    mocks.gridCompact = true;
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    expect(wrapper.findAllComponents({ name: "BaseToggleGroup" })).toHaveLength(1);
    expect(
      wrapper.findComponent({ name: "ViewModesList" }).props("compact"),
    ).toBe(true);
    mocks.toggles = [];
    mocks.displayGrid = false;
    mocks.gridCompact = false;
  });

  it("is indeterminate while only part of the page is selected", async () => {
    bulkMocks.isEnqueued.mockImplementation(
      (_context: unknown, id: unknown) => id === "ua",
    );
    wrapper = getWrapper({ enableBulkOperations: false });
    await flushPromises();

    expect(selectPage().props("modelValue")).toBe(false);
    expect(selectPage().props("indeterminate")).toBe(true);
  });
});

describe("BaseLibrary.vue in a compact preview", () => {
  it("lines its rows' content up with the block heading above it", async () => {
    mockRoute.path = "/test";
    const wrapper = getWrapper(
      {
        baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
        parentEntityIdentifiers: ["NO-1"],
      },
      { InsidePanel: true, CompactPreview: true },
    );
    await flushPromises();

    const classes = wrapper.find(".grid").classes();
    expect(classes).not.toContain("px-3");
    expect(classes).toContain("-mx-2");
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue first fetch and the filters", () => {
  it("waits for the filters' promise before its first fetch, without a filters pane", async () => {
    vi.clearAllMocks();
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    mockRoute.path = "/test";
    const advancedFiltersPromise = vi.fn();
    const FiltersBaseStub = defineComponent({
      name: "FiltersBase",
      emits: ["advancedFiltersPromise"],
      setup(_, { emit }) {
        onMounted(() => emit("advancedFiltersPromise", advancedFiltersPromise));
        return () => null;
      },
    });
    const wrapper = shallowMount(BaseLibrary, {
      props: {
        ...getDefaultProps(),
        baseLibraryMode: BaseLibraryModes.PreviewBaseLibrary,
        disableLibraryBar: true,
        enableAdvancedFilters: true,
      },
      attachTo: document.body,
      global: {
        provide: {
          config,
          [DefaultApolloClient as symbol]: { query: vi.fn(), mutate: vi.fn() },
          IsPreviewElement: false,
          showCurrentPreviewFlow: true,
          ParentEntityProvider: undefined,
        },
        stubs: { teleport: false, FiltersBase: FiltersBaseStub },
        renderStubDefaultSlot: true,
      },
    });
    await flushPromises();

    expect(libEnqueuePromise).toHaveBeenCalledWith(advancedFiltersPromise);
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue select page", () => {
  const entity = (id: string, uuid: string) => ({
    id,
    uuid,
    type: "asset",
    teaserMetadata: [],
    intialValues: {},
    relationValues: {},
    allowedViewModes: { viewModes: [] },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    libEntities.value = [];
    libEntitiesLoading.value = false;
  });

  it("skips entities that are already linked, whether listed by id or by uuid", async () => {
    const wrapper = getWrapper({
      predefinedEntities: [
        entity("linked-by-id", "uuid-1"),
        entity("id-2", "linked-by-uuid"),
        entity("id-3", "uuid-3"),
      ],
      idsOfNonSelectableEntities: ["linked-by-id", "linked-by-uuid"],
    });
    await flushPromises();

    (wrapper.vm as any).bulkSelect();

    expect(
      bulkMocks.enqueue.mock.calls.map(([, item]: any[]) => item.id),
    ).toEqual(["uuid-3"]);
    expect(
      (wrapper.vm as any).selectablePage.map((e: any) => e.uuid),
    ).toEqual(["uuid-3"]);
    wrapper.unmount();
  });
});

describe("BaseLibrary.vue custom bulk operations", () => {
  let wrapper: ReturnType<typeof getWrapper> | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.path = "/test";
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  const applyFromBar = async (fetchBulkOperations: () => Promise<void>) => {
    wrapper = getWrapper({ customBulkOperations: "GetCustomBulkOperations" });
    await flushPromises();
    const bar = wrapper.findComponent({ name: "BulkOperationsActionsBar" });
    bar.vm.$emit("customBulkOperationsPromise", fetchBulkOperations);
    bar.vm.$emit("applyCustomBulkOperations");
    await flushPromises();
  };

  it("fetches the custom bulk operations when the bar asks for them", async () => {
    const fetchBulkOperations = vi.fn().mockResolvedValue(undefined);
    await applyFromBar(fetchBulkOperations);
    expect(fetchBulkOperations).toHaveBeenCalledTimes(1);
  });

  it("does not make the list data wait for the custom bulk operations", async () => {
    const fetchBulkOperations = vi.fn().mockResolvedValue(undefined);
    await applyFromBar(fetchBulkOperations);
    expect(libEnqueuePromise).not.toHaveBeenCalledWith(fetchBulkOperations);
  });
});

describe("BaseLibrary.vue before its first fetch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    mockRoute.path = "/test";
    libEntities.value = [];
    libEntitiesLoading.value = false;
  });
  afterEach(() => {
    libGetEntities.mockResolvedValue([]);
  });

  it("shows no empty result while the first fetch has not finished", async () => {
    libGetEntities.mockReturnValue(new Promise(() => {}));
    const wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.text()).not.toContain("search.noresult");
  });

  it("shows the loading rows while the first fetch has not finished", async () => {
    libGetEntities.mockReturnValue(new Promise(() => {}));
    const wrapper = getWrapper();
    await flushPromises();
    expect(
      wrapper.findComponent({ name: "ListItemSkeleton" }).attributes("style") ??
        "",
    ).not.toContain("display: none");
  });

  it("shows the empty result once the first fetch found nothing", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.text()).toContain("search.noresult");
  });
});

describe("BaseLibrary.vue when loading the list fails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.addRefetchFunction = vi.fn();
    mocks.addMutationCallback = vi.fn();
    mockRoute.path = "/test";
    libEntities.value = [];
    libTotalEntityCount.value = 0;
    libEntitiesLoading.value = false;
    libLoadFailed.value = true;
  });
  afterEach(() => {
    libLoadFailed.value = false;
    libEntities.value = [];
    libTotalEntityCount.value = 0;
  });
  const failure = (wrapper: ReturnType<typeof getWrapper>) =>
    wrapper.findComponent({ name: "LoadFailedMessage" });

  it("shows the failure instead of an empty result", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    expect(failure(wrapper).exists()).toBe(true);
    expect(wrapper.text()).not.toContain("search.noresult");
    wrapper.unmount();
  });

  it("fetches the list again on retry", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    libGetEntities.mockClear();
    failure(wrapper).vm.$emit("retry");
    await flushPromises();
    expect(libGetEntities).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("hides the failure while the list loads again", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    libEntitiesLoading.value = true;
    await flushPromises();
    expect(failure(wrapper).exists()).toBe(false);
    wrapper.unmount();
  });

  it("does not subtract the dropped rows from the total", async () => {
    libLoadFailed.value = false;
    libEntities.value = [{ id: "a" }, { id: "b" }];
    libTotalEntityCount.value = 60;
    const wrapper = getWrapper();
    await flushPromises();

    libLoadFailed.value = true;
    libEntities.value = [];
    await flushPromises();

    expect(libTotalEntityCount.value).toBe(60);
    wrapper.unmount();
  });
});
