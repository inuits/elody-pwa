import { describe, it, expect, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import AutocompleteFilter from "@/components/filters/matchers/exactMatcher/AutocompleteFilter.vue";
import { AdvancedFilterTypes } from "@/generated-types/queries";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const mountWith = (initialInputValue?: string) =>
  shallowMount(AutocompleteFilter, {
    props: {
      filter: {
        inputFromState: undefined,
        advancedFilter: { key: "test", type: AdvancedFilterTypes.Selection },
      } as any,
      options: [],
      initialInputValue,
    },
  });

describe("AutocompleteFilter", () => {
  it("selects a value carried over from the previous matcher as an own term", async () => {
    const wrapper = mountWith("beethoven");
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted("updateValue")?.at(-1)?.[0]).toEqual(["beethoven"]);
  });

  it("selects nothing without a carried-over value", async () => {
    const wrapper = mountWith();
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted("updateValue")).toBeUndefined();
  });
});
