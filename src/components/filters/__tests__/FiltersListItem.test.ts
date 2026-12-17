import { mount, shallowMount } from "@vue/test-utils";
import { describe, it, expect, vi } from "vitest";
import FiltersListItem from "@/components/filters/FiltersListItem.vue";
import FiltersListItemPanel from "@/components/filters/FiltersListItemPanel.vue";
import { Matchers, AdvancedFilterTypes } from "@/__mocks__/queries";

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: {
      id: 2,
    },
  }),
}));

vi.mock("@/composables/useBulkOperations", () => ({
  useBulkOperations: () => ({ dequeueItemForBulkProcessing: vi.fn() }),
  BulkOperationsContextEnum: { FilterOptions: "FilterOptions" },
}));

vi.mock("@/main", () => ({
  apolloClient: {
    query: vi.fn(),
    mutate: vi.fn(),
    watchQuery: vi.fn(),
  },
}));

describe("FiltersListItem Matcher Restriction", () => {
  it("correctly filters matchers based on allowedMatchers", async () => {
    const filter = {
      isActive: true,
      advancedFilter: {
        key: "test-filter",
        type: AdvancedFilterTypes.Text,
        label: "Test Label",
        allowedMatchers: [Matchers.ExactMatcher, Matchers.ContainsMatcher],
        defaultMatcher: Matchers.ExactMatcher,
      },
    };

    const mockMatchersProps = [
      { label: "Exact", value: Matchers.ExactMatcher },
      { label: "Contains", value: Matchers.ContainsMatcher },
      { label: "Between", value: Matchers.InBetweenMatcher },
      { label: "Any", value: Matchers.AnyMatcher },
    ];

    const wrapper = mount(FiltersListItem, {
      props: {
        filter,
        matchers: mockMatchersProps,
        clearAllActiveFilters: false,
        getNormalizedActiveFilters: () => ({}),
        refetchFilterOptions: false,
      },
    });

    const panel = wrapper.findComponent(FiltersListItemPanel);
    const passedMatchers = panel.props("matchers");

    expect(passedMatchers).toHaveLength(2);

    expect(passedMatchers).toEqual([
      { label: "Exact", value: Matchers.ExactMatcher },
      { label: "Contains", value: Matchers.ContainsMatcher },
    ]);

    const values = passedMatchers.map((m: any) => m.value);
    expect(values).not.toContain(Matchers.InBetweenMatcher);
    expect(values).not.toContain(Matchers.AnyMatcher);
  });

  it("correctly returns all matchers if allowedMatchers is not provided", async () => {
    const filter = {
      isActive: true,
      advancedFilter: {
        key: "test-filter",
        type: AdvancedFilterTypes.Text,
        label: "Test Label",
      },
    };

    const mockMatchersProps = [
      { label: "Exact", value: Matchers.ExactMatcher },
      { label: "Contains", value: Matchers.ContainsMatcher },
      { label: "Between", value: Matchers.InBetweenMatcher },
      { label: "Any", value: Matchers.AnyMatcher },
    ];

    const wrapper = mount(FiltersListItem, {
      props: {
        filter,
        matchers: mockMatchersProps,
        clearAllActiveFilters: false,
        getNormalizedActiveFilters: () => ({}),
        refetchFilterOptions: false,
      },
    });

    const panel = wrapper.findComponent(FiltersListItemPanel);
    const passedMatchers = panel.props("matchers");

    expect(passedMatchers).toHaveLength(4);

    expect(passedMatchers).toEqual(mockMatchersProps);

    const values = passedMatchers.map((m: any) => m.value);
    expect(values).toStrictEqual(mockMatchersProps.map((m) => m.value));
  });
});

describe("FiltersListItem - matcherLabels override", () => {
  const mockMatchersProps = [
    { label: "has a value", value: Matchers.AnyMatcher },
    { label: "has no value", value: Matchers.NoneMatcher },
    { label: "is any of", value: Matchers.ExactAutoCompleteMatcher },
  ];

  const defaultProps = {
    matchers: mockMatchersProps,
    clearAllActiveFilters: false,
    getNormalizedActiveFilters: () => ({}),
    refetchFilterOptions: false,
  };

  it("overrides the label for matchers listed in matcherLabels, leaving others unchanged", () => {
    const filter = {
      isActive: true,
      advancedFilter: {
        key: "test-filter",
        type: AdvancedFilterTypes.Selection,
        label: "Test Label",
        matcherLabels: [
          { matcher: Matchers.AnyMatcher, label: "metadata.labels.yes" },
          { matcher: Matchers.NoneMatcher, label: "metadata.labels.no" },
        ],
      },
    };

    const wrapper = mount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    const panel = wrapper.findComponent(FiltersListItemPanel);
    const passedMatchers = panel.props("matchers");

    expect(passedMatchers).toEqual([
      { label: "metadata.labels.yes", value: Matchers.AnyMatcher },
      { label: "metadata.labels.no", value: Matchers.NoneMatcher },
      { label: "is any of", value: Matchers.ExactAutoCompleteMatcher },
    ]);
  });

  it("combines allowedMatchers filtering with matcherLabels overrides", () => {
    const filter = {
      isActive: true,
      advancedFilter: {
        key: "test-filter",
        type: AdvancedFilterTypes.Selection,
        label: "Test Label",
        defaultMatcher: Matchers.AnyMatcher,
        allowedMatchers: [Matchers.AnyMatcher, Matchers.NoneMatcher],
        matcherLabels: [{ matcher: Matchers.AnyMatcher, label: "metadata.labels.yes" }],
      },
    };

    const wrapper = mount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    const panel = wrapper.findComponent(FiltersListItemPanel);
    const passedMatchers = panel.props("matchers");

    expect(passedMatchers).toEqual([
      { label: "metadata.labels.yes", value: Matchers.AnyMatcher },
      { label: "has no value", value: Matchers.NoneMatcher },
    ]);
  });

  it("leaves matchers unchanged when matcherLabels is not provided", () => {
    const filter = {
      isActive: true,
      advancedFilter: {
        key: "test-filter",
        type: AdvancedFilterTypes.Selection,
        label: "Test Label",
      },
    };

    const wrapper = mount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    const panel = wrapper.findComponent(FiltersListItemPanel);
    const passedMatchers = panel.props("matchers");

    expect(passedMatchers).toEqual(mockMatchersProps);
  });
});

describe("FiltersListItem - defaultMatcher Logic", () => {
  const mockMatchersProps = [
    { label: "Exact", value: Matchers.ExactMatcher },
    { label: "Is exactly", value: Matchers.ExactInputMatcher },
    { label: "Is any of", value: Matchers.ExactAutoCompleteMatcher },
    { label: "Contains", value: Matchers.ContainsMatcher },
  ];

  const defaultProps = {
    matchers: mockMatchersProps,
    clearAllActiveFilters: false,
    getNormalizedActiveFilters: () => ({}),
    refetchFilterOptions: false,
  };

  it("uses the explicit defaultMatcher if provided in advancedFilter", () => {
    const filter = {
      isActive: false,
      advancedFilter: {
        key: "test",
        type: AdvancedFilterTypes.Text,
        defaultMatcher: Matchers.ExactMatcher,
      },
    };

    const wrapper = mount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    expect((wrapper.vm as any).selectedMatcher).toBe(Matchers.ExactMatcher);
  });

  it("falls back to the hardcoded map if no defaultMatcher is provided", () => {
    const filter = {
      isActive: false,
      advancedFilter: {
        key: "test",
        type: AdvancedFilterTypes.Text,
      },
    };

    const wrapper = mount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    expect((wrapper.vm as any).selectedMatcher).toBe(Matchers.ContainsMatcher);
  });

  it("sets the selectedMatcher to ExactInputMatcher for Boolean types by default", () => {
    const filter = {
      isActive: false,
      advancedFilter: {
        key: "test",
        type: AdvancedFilterTypes.Boolean,
      },
    };

    const wrapper = mount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    expect((wrapper.vm as any).selectedMatcher).toBe(Matchers.ExactInputMatcher);
  });

  it("prioritizes existing selectedMatcher from state over the default", () => {
    const filter = {
      isActive: true,
      selectedMatcher: Matchers.AnyMatcher,
      advancedFilter: {
        key: "test",
        type: AdvancedFilterTypes.Text,
        defaultMatcher: Matchers.ContainsMatcher,
      },
    };

    const wrapper = shallowMount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    expect((wrapper.vm as any).selectedMatcher).toBe(Matchers.AnyMatcher);
  });

  it("falls back to the default when allowedMatchers no longer offers the saved matcher", () => {
    const filter = {
      isActive: true,
      selectedMatcher: Matchers.NoneMatcher,
      advancedFilter: {
        key: "test",
        type: AdvancedFilterTypes.Text,
        allowedMatchers: [Matchers.ContainsMatcher, Matchers.ExactInputMatcher],
      },
    };

    const wrapper = shallowMount(FiltersListItem, {
      props: { ...defaultProps, filter },
    });

    expect((wrapper.vm as any).selectedMatcher).toBe(Matchers.ContainsMatcher);
  });
});

describe("FiltersListItem - switching matcher", () => {
  it("keeps the typed value so the new matcher shows it", async () => {
    const filter = {
      isActive: false,
      advancedFilter: { key: "test", type: AdvancedFilterTypes.Text },
    };
    const wrapper = shallowMount(FiltersListItem, {
      props: {
        matchers: [
          { label: "Contains", value: Matchers.ContainsMatcher },
          { label: "Contains not", value: Matchers.ContainsNotMatcher },
        ],
        clearAllActiveFilters: false,
        getNormalizedActiveFilters: () => ({}),
        refetchFilterOptions: false,
        filter,
      },
    });
    (wrapper.vm as any).updateLastTypedValue("beethoven");

    wrapper
      .findComponent(FiltersListItemPanel)
      .vm.$emit("update:selected-matcher", Matchers.ContainsNotMatcher);
    await wrapper.vm.$nextTick();

    expect((wrapper.vm as any).lastTypedValue).toBe("beethoven");
    expect(wrapper.emitted("deactivateFilter")).toBeTruthy();
  });
});

describe("FiltersListItem - carrying the value over to the next matcher", () => {
  const mountWithMatcher = (matcher: string) => {
    const wrapper = shallowMount(FiltersListItem, {
      props: {
        matchers: [{ label: matcher, value: matcher }],
        clearAllActiveFilters: false,
        getNormalizedActiveFilters: () => ({}),
        refetchFilterOptions: false,
        filter: {
          isActive: false,
          selectedMatcher: matcher,
          advancedFilter: { key: "test", type: AdvancedFilterTypes.Selection },
        },
      },
    });
    return wrapper.vm as any;
  };

  it("remembers a single selected option as text", () => {
    const vm = mountWithMatcher(Matchers.ExactAutoCompleteMatcher);
    vm.updateFilterValue(["beethoven"]);
    expect(vm.lastTypedValue).toBe("beethoven");
  });

  it("remembers nothing when several options are selected", () => {
    const vm = mountWithMatcher(Matchers.ExactAutoCompleteMatcher);
    vm.updateLastTypedValue("beethoven");
    vm.updateFilterValue(["beethoven", "mozart"]);
    expect(vm.lastTypedValue).toBe("");
  });

  it("does not remember the wildcard of the has-a-value matcher", () => {
    const vm = mountWithMatcher(Matchers.AnyMatcher);
    vm.updateLastTypedValue("beethoven");
    vm.updateFilterValue("*");
    expect(vm.lastTypedValue).toBe("beethoven");
  });
});
