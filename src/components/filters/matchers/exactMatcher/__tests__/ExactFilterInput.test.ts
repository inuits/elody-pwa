import { describe, it, expect, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import ExactFilterInput from "@/components/filters/matchers/exactMatcher/ExactFilterInput.vue";
import { AdvancedFilterTypes } from "@/generated-types/queries";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const filter = {
  inputFromState: undefined,
  advancedFilter: { key: "test", type: AdvancedFilterTypes.Text },
};

describe("ExactFilterInput", () => {
  it("applies a value carried over from the previous matcher", () => {
    const wrapper = shallowMount(ExactFilterInput, {
      props: { filter, lastTypedValue: "beethoven" },
    });

    expect(wrapper.emitted("updateValue")?.[0]?.[0]).toBe("beethoven");
  });

  it("emits nothing on mount without a carried-over value", () => {
    const wrapper = shallowMount(ExactFilterInput, { props: { filter } });

    expect(wrapper.emitted("updateValue")).toBeUndefined();
  });
});
