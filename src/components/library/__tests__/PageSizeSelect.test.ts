import { shallowMount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { isCompact } from "@/composables/useNavMenu";
import PageSizeSelect from "../PageSizeSelect.vue";
import AdvancedDropdown from "@/components/base/AdvancedDropdown.vue";

const mocks = vi.hoisted(() => ({
  state: undefined as any,
  cached: null as any,
  options: [
    { label: "20", value: 20 },
    { label: "50", value: 50 },
  ],
  customDocument: { kind: "Document", name: "custom" },
  customOptions: [] as any[],
}));

vi.mock("@/main", () => ({
  apolloClient: {
    query: vi.fn(async ({ query }: { query: unknown }) => ({
      data: {
        PaginationLimitOptions: {
          options:
            query === mocks.customDocument
              ? mocks.customOptions
              : mocks.options,
        },
      },
    })),
    readQuery: vi.fn(() => mocks.cached),
  },
}));
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({
    loadDocument: vi.fn(async (name: string) =>
      name === "GetCustomPaginationLimitOptions"
        ? mocks.customDocument
        : undefined,
    ),
  }),
}));
vi.mock("@/composables/useStateManagement", () => ({
  useStateManagement: () => ({ getStateForRoute: () => mocks.state }),
}));
vi.mock("@/composables/useNavMenu", async () => ({
  isCompact: (await import("vue")).ref(false),
}));
vi.mock("vue-router", () => ({ useRoute: () => ({ path: "/test" }) }));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${Object.values(params).join(",")}` : key,
  }),
}));

const getWrapper = async (total = 100) => {
  const setLimit = vi.fn();
  const wrapper = shallowMount(PageSizeSelect, {
    props: { setLimit, selectedPaginationLimitOption: 20, total },
  });
  const [[load]] = wrapper.emitted("paginationLimitOptionsPromise") as any;
  await load();
  await flushPromises();
  return { wrapper, setLimit };
};

describe("PageSizeSelect", () => {
  beforeEach(() => {
    mocks.state = undefined;
    mocks.cached = null;
  });

  it("reads 'Items: 20' like the list-screen template", async () => {
    const dropdown = (await getWrapper()).wrapper.findComponent(AdvancedDropdown);
    expect(dropdown.props("label")).toBe("library.items");
    expect(dropdown.props("addLabelToValue")).toBe(true);
    expect(
      dropdown.props("options").map((option: { label: string }) => option.label),
    ).toEqual(["20", "50"]);
  });

  it("is bordered like the other band controls", async () => {
    const dropdown = (await getWrapper()).wrapper.findComponent(AdvancedDropdown);
    expect(dropdown.props("styleType")).toBe("defaultWithBorder");
  });

  it("names the select for screen readers", async () => {
    const { wrapper } = await getWrapper();
    const label = wrapper.find("label");
    expect(label.text()).toBe("pagination.page-size");
    expect(wrapper.findComponent(AdvancedDropdown).props("inputId")).toBe(
      label.attributes("for"),
    );
  });

  it("starts from the limit saved for the route", async () => {
    mocks.state = { queryVariables: { limit: 50 } };
    const { setLimit } = await getWrapper();
    expect(setLimit).toHaveBeenCalledWith(50);
  });

  it("falls back to the first option", async () => {
    const { setLimit } = await getWrapper();
    expect(setLimit).toHaveBeenCalledWith(20);
  });

  it("hides when every result fits on the smallest page", async () => {
    const { wrapper } = await getWrapper(4);
    expect(wrapper.findComponent(AdvancedDropdown).isVisible()).toBe(false);
  });

  it("shows again when remounted after a breakpoint change, without re-running the loader", async () => {
    mocks.cached = { PaginationLimitOptions: { options: mocks.options } };
    const setLimit = vi.fn();
    const wrapper = shallowMount(PageSizeSelect, {
      props: { setLimit, selectedPaginationLimitOption: 50, total: 100 },
    });
    await flushPromises();
    const dropdown = wrapper.findComponent(AdvancedDropdown);
    expect(dropdown.exists()).toBe(true);
    expect(dropdown.props("modelValue")).toBe(50);
    expect(setLimit).not.toHaveBeenCalled();
  });

  it("stays when a larger page size was picked for a short list", async () => {
    const { wrapper } = await getWrapper(30);
    expect(wrapper.findComponent(AdvancedDropdown).isVisible()).toBe(true);
  });
});

describe("PageSizeSelect in the small-screen sort sheet", () => {
  beforeEach(() => {
    mocks.state = undefined;
    isCompact.value = true;
  });
  afterEach(() => {
    isCompact.value = false;
  });

  const chips = async () => {
    const result = await getWrapper();
    return { ...result, chips: result.wrapper.findAll('[data-cy="page-size-chip"]') };
  };

  it("offers the page sizes as chips", async () => {
    const { wrapper, chips: found } = await chips();
    expect(wrapper.findComponent(AdvancedDropdown).exists()).toBe(false);
    expect(found.map((chip) => chip.text())).toEqual(["20", "50"]);
    expect(found[0].attributes("aria-pressed")).toBe("true");
  });

  it("sets the limit from a chip", async () => {
    const { setLimit, chips: found } = await chips();
    await found[1].trigger("click");
    await flushPromises();
    expect(setLimit).toHaveBeenLastCalledWith(50, true);
  });
});

describe("PageSizeSelect default limit", () => {
  const defaultOptions = mocks.options;

  beforeEach(() => {
    mocks.state = undefined;
    mocks.cached = null;
  });

  afterEach(() => {
    mocks.options = defaultOptions;
  });

  it("uses the primary option when no limit is in state", async () => {
    mocks.options = [
      { label: "10", value: 10 },
      { label: "20", value: 20, primary: true },
      { label: "50", value: 50 },
    ] as any;
    const { setLimit } = await getWrapper();
    expect(setLimit).toHaveBeenCalledWith(20);
  });

  it("falls back to the first option when none is primary", async () => {
    mocks.options = [
      { label: "10", value: 10 },
      { label: "20", value: 20 },
    ];
    const { setLimit } = await getWrapper();
    expect(setLimit).toHaveBeenCalledWith(10);
  });

  it("keeps the limit from state over the primary option", async () => {
    mocks.state = { queryVariables: { limit: 10 } };
    mocks.options = [
      { label: "10", value: 10 },
      { label: "20", value: 20, primary: true },
    ] as any;
    const { setLimit } = await getWrapper();
    expect(setLimit).toHaveBeenCalledWith(10);
  });
});

describe("PageSizeSelect with a custom options query", () => {
  const mountWithQuery = async (
    customPaginationLimitOptions: string,
    total = 100,
  ) => {
    const setLimit = vi.fn();
    const wrapper = shallowMount(PageSizeSelect, {
      props: {
        setLimit,
        selectedPaginationLimitOption: 20,
        total,
        customPaginationLimitOptions,
      },
    });
    const [[load]] = wrapper.emitted("paginationLimitOptionsPromise") as any;
    await load();
    await flushPromises();
    return { wrapper, setLimit };
  };

  beforeEach(() => {
    mocks.state = undefined;
    mocks.cached = null;
    mocks.customOptions = [{ label: "pagination.all", value: -1 }];
  });

  it("uses the options of the named query instead of the global ones", async () => {
    mocks.customOptions = [
      { label: "12", value: 12 },
      { label: "24", value: 24 },
    ];
    const { wrapper, setLimit } = await mountWithQuery(
      "GetCustomPaginationLimitOptions",
    );
    expect(
      wrapper
        .findComponent(AdvancedDropdown)
        .props("options")
        .map((option: { value: number }) => option.value),
    ).toEqual([12, 24]);
    expect(setLimit).toHaveBeenCalledWith(12);
  });

  it("ignores a saved limit that is not one of its options", async () => {
    mocks.state = { queryVariables: { limit: 20 } };
    const { setLimit } = await mountWithQuery(
      "GetCustomPaginationLimitOptions",
    );
    expect(setLimit).toHaveBeenCalledWith(-1);
  });

  it("is hidden when the only option is all results", async () => {
    const { wrapper } = await mountWithQuery(
      "GetCustomPaginationLimitOptions",
      28,
    );
    expect(wrapper.findComponent(AdvancedDropdown).isVisible()).toBe(false);
  });

  it("falls back to the global options when the query does not exist", async () => {
    const { setLimit } = await mountWithQuery("GetMissingQuery");
    expect(setLimit).toHaveBeenCalledWith(20);
  });
});
