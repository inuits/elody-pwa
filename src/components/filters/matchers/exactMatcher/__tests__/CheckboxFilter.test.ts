import { describe, it, expect, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import CheckboxFilter from "@/components/filters/matchers/exactMatcher/CheckboxFilter.vue";

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key} ${JSON.stringify(params)}` : key,
  }),
}));

vi.mock("@/components/base/BaseInputCheckbox.vue", () => ({
  default: {
    name: "BaseInputCheckbox",
    props: ["label", "size", "ariaLabel"],
    template: "<div />",
  },
}));

const getWrapper = () =>
  shallowMount(CheckboxFilter, {
    props: {
      options: [
        { label: "BOEK (812)", value: "book" },
        { label: "DVD", value: "dvd" },
      ],
      filter: { inputFromState: undefined } as any,
    },
  });

describe("CheckboxFilter", () => {
  it("renders option rows at the table text size", () => {
    expect(getWrapper().classes()).toContain("text-table");
  });

  it("uses compact checkboxes for its option rows", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    const sizes = wrapper
      .findAllComponents({ name: "BaseInputCheckbox" })
      .map((checkbox) => checkbox.props("size"));
    expect(sizes).toEqual(["compact", "compact"]);
  });

  it("shows the option count in its own muted column, like the catalogue", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    const [book, dvd] = wrapper.findAll('[data-cy="checkbox-filter-option"]');
    expect(book.findComponent({ name: "BaseInputCheckbox" }).props("label")).toBe("BOEK");
    expect(book.find('[data-cy="checkbox-filter-count"]').text()).toBe("812");
    expect(book.find('[data-cy="checkbox-filter-count"]').classes()).toContain(
      "text-text-subtle",
    );
    expect(dvd.find('[data-cy="checkbox-filter-count"]').exists()).toBe(false);
  });

  it("keeps the count in the checkbox's accessible name (handoff)", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    expect(
      wrapper.findAllComponents({ name: "BaseInputCheckbox" })[0].props("ariaLabel"),
    ).toBe("BOEK, 812");
  });

  it("highlights an option row on hover", async () => {
    const wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.find('[data-cy="checkbox-filter-option"]').classes()).toContain(
      "hover:bg-accent-wash",
    );
  });

  describe("long option lists", () => {
    const manyOptions = (amount: number) =>
      Array.from({ length: amount }, (_, index) => ({
        label: `Option ${index} (1)`,
        value: `option-${index}`,
      }));
    const mountWith = (amount: number, selected?: string[]) =>
      shallowMount(CheckboxFilter, {
        props: {
          options: manyOptions(amount),
          filter: { inputFromState: selected && { value: selected } } as any,
        },
      });
    const rows = (wrapper: ReturnType<typeof mountWith>) =>
      wrapper.findAll('[data-cy="checkbox-filter-option"]');
    const toggle = (wrapper: ReturnType<typeof mountWith>) =>
      wrapper.find('[data-cy="checkbox-filter-show-all"]');

    it("shows every option and no toggle up to 30 options", async () => {
      const wrapper = mountWith(30);
      await flushPromises();
      expect(rows(wrapper)).toHaveLength(30);
      expect(toggle(wrapper).exists()).toBe(false);
    });

    it("shows the first 30 options and a show-all toggle with the total", async () => {
      const wrapper = mountWith(100);
      await flushPromises();
      expect(rows(wrapper)).toHaveLength(30);
      expect(toggle(wrapper).attributes("label")).toBe(
        'filters.showAllOptions {"count":100}',
      );
    });

    it("toggles between all options and the first 30", async () => {
      const wrapper = mountWith(100);
      await flushPromises();
      await toggle(wrapper).trigger("click");
      expect(rows(wrapper)).toHaveLength(100);
      expect(toggle(wrapper).attributes("label")).toBe("filters.showFewerOptions");
      await toggle(wrapper).trigger("click");
      expect(rows(wrapper)).toHaveLength(30);
    });

    it("shows all options when a selected option is past the first 30", async () => {
      const wrapper = mountWith(100, ["option-50"]);
      await flushPromises();
      expect(rows(wrapper)).toHaveLength(100);
    });
  });
});

describe("CheckboxFilter secondary label", () => {
  const labelsFor = async (options: any[]) => {
    const wrapper = shallowMount(CheckboxFilter, {
      props: { options, filter: { inputFromState: undefined } as any },
    });
    await flushPromises();
    return wrapper
      .findAllComponents({ name: "BaseInputCheckbox" })
      .map((checkbox) => checkbox.props("label"));
  };

  it("shows the plain label when an option has no secondary label", async () => {
    expect(await labelsFor([{ label: "Dieren", value: "nomen-1" }])).toEqual([
      "Dieren",
    ]);
  });

  it("appends the secondary label to the option label", async () => {
    expect(
      await labelsFor([
        { label: "Dieren", secondaryLabel: "jeugd", value: "nomen-1" },
        { label: "Dieren", secondaryLabel: "volwassenen", value: "nomen-2" },
      ]),
    ).toEqual(["Dieren · jeugd", "Dieren · volwassenen"]);
  });

  it("keeps the count out of the label when there is a secondary label", async () => {
    expect(
      await labelsFor([
        { label: "Dieren (4)", secondaryLabel: "jeugd", value: "nomen-1" },
      ]),
    ).toEqual(["Dieren · jeugd"]);
  });
});
