import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach } from "vitest";
import LibraryBar from "../LibraryBar.vue";
import { apolloClient } from "@/main";
import { useStateManagement } from "@/composables/useStateManagement";
import { useRoute } from "vue-router";
import { nextTick, reactive } from "vue";
import { flushPromises } from "@vue/test-utils";

vi.mock("@/main", () => ({
  apolloClient: {
    query: vi.fn(),
  },
}));

vi.mock("vue-router", () => ({
  useRoute: vi.fn(() => ({
    name: "TestRoute",
    fullPath: "/test/path",
    meta: { queries: { getSortOptions: "MockQuery" } },
  })),
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock("@/composables/useStateManagement", () => ({
  useStateManagement: vi.fn(),
}));

vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: vi.fn((q) => q) }),
}));

vi.mock("lodash.debounce", () => ({
  default: (fn: any) => fn,
}));

describe("LibraryBar.vue Sort Logic", () => {
  let wrapper: any;
  const setSortOrderMock = vi.fn();
  const setSortKeyMock = vi.fn();
  const setLimitMock = vi.fn();

  const getStateForRouteMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useStateManagement as any).mockReturnValue({
      getStateForRoute: getStateForRouteMock,
    });
  });

  const createWrapper = () => {
    return mount(LibraryBar, {
      props: {
        setSortOrder: setSortOrderMock,
        setSortKey: setSortKeyMock,
        setLimit: setLimitMock,
        selectedPaginationLimitOption: 20,
      },
      global: {
        stubs: {
          AdvancedDropdown: true,
        },
      },
    });
  };

  it("applies isAsc from API response as 'asc' if not in state and calls setSortOrder(val, false)", async () => {
    wrapper = createWrapper();

    (apolloClient.query as any).mockResolvedValue({
      data: {
        EntityTypeSortOptions: {
          sortOptions: {
            isAsc: "asc",
            options: [{ value: "name", label: "Name" }],
          },
        },
      },
    });

    getStateForRouteMock.mockReturnValue({
      queryVariables: {
        searchValue: {
          order_by: "name",
        },
      },
    });

    const emitted = wrapper.emitted("sortOptionsPromise");
    expect(emitted).toBeTruthy();
    const sortPromiseFunc = emitted[0][0];

    await sortPromiseFunc("some_entity_type");
    expect(setSortOrderMock).toHaveBeenCalledWith(true, false);
  });

  it("applies isAsc from API response as 'desc' if not in state and calls setSortOrder(val, false)", async () => {
    wrapper = createWrapper();

    (apolloClient.query as any).mockResolvedValue({
      data: {
        EntityTypeSortOptions: {
          sortOptions: {
            isAsc: "desc",
            options: [{ value: "name", label: "Name" }],
          },
        },
      },
    });

    getStateForRouteMock.mockReturnValue({
      queryVariables: {
        searchValue: {
          order_by: "name",
        },
      },
    });

    const emitted = wrapper.emitted("sortOptionsPromise");
    expect(emitted).toBeTruthy();
    const sortPromiseFunc = emitted[0][0];

    await sortPromiseFunc("some_entity_type");
    expect(setSortOrderMock).toHaveBeenCalledWith(false, false);
  });

  it("applies isAsc as true from state and calls setSortOrder(val, false)", async () => {
    wrapper = createWrapper();

    (apolloClient.query as any).mockResolvedValue({
      data: {
        EntityTypeSortOptions: {
          sortOptions: {
            isAsc: "desc",
            options: [{ value: "name", label: "Name" }],
          },
        },
      },
    });

    getStateForRouteMock.mockReturnValue({
      queryVariables: {
        searchValue: {
          isAsc: true,
          order_by: "name",
        },
      },
    });

    const emitted = wrapper.emitted("sortOptionsPromise");
    expect(emitted).toBeTruthy();
    const sortPromiseFunc = emitted[0][0];

    await sortPromiseFunc("some_entity_type");
    expect(setSortOrderMock).toHaveBeenCalledWith(true, false);
  });

  it("applies isAsc as false from state and calls setSortOrder(val, false)", async () => {
    wrapper = createWrapper();

    (apolloClient.query as any).mockResolvedValue({
      data: {
        EntityTypeSortOptions: {
          sortOptions: {
            isAsc: "asc",
            options: [{ value: "name", label: "Name" }],
          },
        },
      },
    });

    getStateForRouteMock.mockReturnValue({
      queryVariables: {
        searchValue: {
          isAsc: false,
          order_by: "name",
        },
      },
    });

    const emitted = wrapper.emitted("sortOptionsPromise");
    expect(emitted).toBeTruthy();
    const sortPromiseFunc = emitted[0][0];

    await sortPromiseFunc("some_entity_type");
    expect(setSortOrderMock).toHaveBeenCalledWith(false, false);
  });

  it("triggers watcher and calls setSortOrder(val, true) when sort direction changes", async () => {
    wrapper = createWrapper();

    (apolloClient.query as any).mockResolvedValue({
      data: {
        EntityTypeSortOptions: { sortOptions: { isAsc: "desc", options: [] } },
      },
    });
    getStateForRouteMock.mockReturnValue({});

    const emitted = wrapper.emitted("sortOptionsPromise");
    const sortPromiseFunc = emitted[0][0];
    await sortPromiseFunc("entity");

    setSortOrderMock.mockClear();

    wrapper.vm.selectedSortDirection = "asc";
    await wrapper.vm.$nextTick();
    expect(setSortOrderMock).toHaveBeenCalledWith(true, true);

    wrapper.vm.selectedSortDirection = "desc";
    await wrapper.vm.$nextTick();
    expect(setSortOrderMock).toHaveBeenCalledWith(false, true);
  });
});

describe("LibraryBar.vue Simple Search", () => {
  const setSortOrderMock = vi.fn();
  const setSortKeyMock = vi.fn();
  const setLimitMock = vi.fn();
  const setSimpleSearchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useStateManagement as any).mockReturnValue({
      getStateForRoute: vi.fn(),
    });
    (apolloClient.query as any).mockResolvedValue({
      data: {
        PaginationLimitOptions: { options: [{ label: "20", value: 20 }] },
        EntityTypeSortOptions: { sortOptions: { isAsc: "asc", options: [] } },
      },
    });
  });

  const mountWithRouteMeta = async (
    meta: Record<string, any>,
    extraProps = {},
  ) => {
    (useRoute as any).mockReturnValueOnce({
      name: "TestRoute",
      fullPath: "/test/path",
      meta,
    });
    const wrapper = mount(LibraryBar, {
      props: {
        setSortOrder: setSortOrderMock,
        setSortKey: setSortKeyMock,
        setLimit: setLimitMock,
        selectedPaginationLimitOption: 20,
        simpleSearchValue: "",
        setSimpleSearch: setSimpleSearchMock,
        ...extraProps,
      },
      global: {
        stubs: {
          AdvancedDropdown: true,
        },
      },
    });

    // the whole template is gated behind both promises resolving, same as
    // the "Sort Logic" tests above
    await wrapper.emitted("paginationLimitOptionsPromise")[0][0]("entity");
    await wrapper.emitted("sortOptionsPromise")[0][0]("entity");
    await wrapper.vm.$nextTick();

    return wrapper;
  };

  it("does not render the search box when the route has no simpleSearch keys configured", async () => {
    const wrapper = await mountWithRouteMeta({
      queries: { getSortOptions: "MockQuery" },
    });

    expect(wrapper.find('[data-cy="simple-search"]').exists()).toBe(false);
  });

  it("does not render the search box when no setSimpleSearch handler is provided, even if the route configures keys", async () => {
    const wrapper = await mountWithRouteMeta(
      { simpleSearch: { keys: ["podiumnet:1|properties.title.value"] } },
      { setSimpleSearch: undefined },
    );

    expect(wrapper.find('[data-cy="simple-search"]').exists()).toBe(false);
  });

  it("renders the search box with a placeholder derived from the route's breadcrumb title when simpleSearch keys are configured", async () => {
    const wrapper = await mountWithRouteMeta({
      simpleSearch: { keys: ["podiumnet:1|properties.title.value"] },
      breadcrumbs: [{ title: "navigation.productions" }],
    });

    const input = wrapper.find('[data-cy="simple-search"] input');
    expect(input.exists()).toBe(true);
    expect(input.attributes("placeholder")).toBe(
      "library.simple-search-placeholder",
    );
  });

  it("calls setSimpleSearch with the typed value", async () => {
    const wrapper = await mountWithRouteMeta({
      simpleSearch: { keys: ["podiumnet:1|properties.title.value"] },
    });

    const input = wrapper.find('[data-cy="simple-search"] input');
    await input.setValue("production A");

    expect(setSimpleSearchMock).toHaveBeenCalledWith("production A");
  });

  it("syncs the input from simpleSearchValue when the parent clears it externally", async () => {
    const wrapper = await mountWithRouteMeta(
      { simpleSearch: { keys: ["podiumnet:1|properties.title.value"] } },
      { simpleSearchValue: "production A" },
    );

    const input = wrapper.find('[data-cy="simple-search"] input');
    expect((input.element as HTMLInputElement).value).toBe("production A");

    setSimpleSearchMock.mockClear();
    await wrapper.setProps({ simpleSearchValue: "" });

    expect((input.element as HTMLInputElement).value).toBe("");
    expect(setSimpleSearchMock).not.toHaveBeenCalled();
  });
});

describe("LibraryBar.vue Group By", () => {
  const groupByOption = {
    key: "intialValues.category",
    filterKey: ["vlacc:1|properties.category.value"],
    distinctBy: "properties.category.value",
    groupOrderBy: "properties.last_activity_at.value",
    label: "Categorie",
    primary: true,
  };
  const commentsRoute = {
    name: "MyComments",
    fullPath: "/myComments",
    meta: {
      entityType: "comment",
      queries: { getGroupByOptions: "GetGroupByOptionsForComments" },
    },
  };
  const worksRoute = {
    name: "Works",
    fullPath: "/works",
    meta: { entityType: "work", queries: {} },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (useStateManagement as any).mockReturnValue({
      getStateForRoute: vi.fn(),
    });
    (apolloClient.query as any).mockResolvedValue({
      data: { EntityTypeGroupByOptions: { options: [groupByOption] } },
    });
  });

  const mountOn = (initialRoute: typeof commentsRoute | typeof worksRoute) => {
    const route = reactive({ ...initialRoute });
    (useRoute as any).mockReturnValue(route);
    const setGroupBy = vi.fn();
    mount(LibraryBar, {
      props: {
        setSortOrder: vi.fn(),
        setSortKey: vi.fn(),
        setLimit: vi.fn(),
        selectedPaginationLimitOption: 20,
        showGroupBy: true,
        setGroupBy,
      },
      global: { stubs: { AdvancedDropdown: true } },
    });
    return { route, setGroupBy };
  };

  const navigate = async (
    route: Record<string, unknown>,
    target: typeof commentsRoute | typeof worksRoute,
  ) => {
    Object.assign(route, target);
    await nextTick();
    await flushPromises();
  };

  const groupByQueries = () =>
    (apolloClient.query as any).mock.calls.filter(
      ([options]: any[]) => options.query === "GetGroupByOptionsForComments",
    );

  it("loads the group by options of the route it is mounted on", async () => {
    const { setGroupBy } = mountOn(commentsRoute);
    await flushPromises();

    expect(groupByQueries()[0][0].variables).toEqual({ entityType: "comment" });
    expect(setGroupBy).toHaveBeenLastCalledWith(groupByOption);
  });

  it("loads the group by options when navigating to a route that has them", async () => {
    const { route, setGroupBy } = mountOn(worksRoute);
    await flushPromises();
    expect(groupByQueries()).toHaveLength(0);

    await navigate(route, commentsRoute);

    expect(groupByQueries()).toHaveLength(1);
    expect(setGroupBy).toHaveBeenLastCalledWith(groupByOption);
  });

  it("drops the group by options when navigating to a route without them", async () => {
    const { route, setGroupBy } = mountOn(commentsRoute);
    await flushPromises();

    await navigate(route, worksRoute);

    expect(setGroupBy).toHaveBeenLastCalledWith(null);
  });
});

describe("LibraryBar.vue Pagination Limit Default", () => {
  const setLimitMock = vi.fn();
  const getStateForRouteMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useStateManagement as any).mockReturnValue({
      getStateForRoute: getStateForRouteMock,
    });
  });

  const resolveWithOptions = async (options: any[]) => {
    (apolloClient.query as any).mockResolvedValue({
      data: { PaginationLimitOptions: { options } },
    });
    const wrapper = mount(LibraryBar, {
      props: {
        setSortOrder: vi.fn(),
        setSortKey: vi.fn(),
        setLimit: setLimitMock,
        selectedPaginationLimitOption: 20,
      },
      global: { stubs: { AdvancedDropdown: true } },
    });
    await wrapper.emitted("paginationLimitOptionsPromise")[0][0]("entity");
    await flushPromises();
  };

  it("uses the primary option as default when no limit is in state", async () => {
    getStateForRouteMock.mockReturnValue(undefined);
    await resolveWithOptions([
      { label: "10", value: 10 },
      { label: "20", value: 20, primary: true },
      { label: "50", value: 50 },
    ]);
    expect(setLimitMock).toHaveBeenCalledWith(20);
  });

  it("falls back to the first option when none is primary", async () => {
    getStateForRouteMock.mockReturnValue(undefined);
    await resolveWithOptions([
      { label: "10", value: 10 },
      { label: "20", value: 20 },
    ]);
    expect(setLimitMock).toHaveBeenCalledWith(10);
  });

  it("keeps the limit from state over the primary option", async () => {
    getStateForRouteMock.mockReturnValue({ queryVariables: { limit: 10 } });
    await resolveWithOptions([
      { label: "10", value: 10 },
      { label: "20", value: 20, primary: true },
    ]);
    expect(setLimitMock).toHaveBeenCalledWith(10);
  });
});
