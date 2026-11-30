import { describe, it, expect } from "vitest";
import { nextTick } from "vue";
import { shallowMount } from "@vue/test-utils";
import CheckboxFilter from "../CheckboxFilter.vue";
import BaseInputCheckbox from "@/components/base/BaseInputCheckbox.vue";
import { DamsIcons } from "@/generated-types/queries";

const mountWithOptions = (options: any[]) =>
  shallowMount(CheckboxFilter, {
    props: {
      options,
      filter: { inputFromState: { value: [] } } as any,
    },
  });

const checkboxLabels = (wrapper: ReturnType<typeof mountWithOptions>) =>
  wrapper
    .findAllComponents(BaseInputCheckbox)
    .map((checkbox) => checkbox.props("label"));

describe("CheckboxFilter", () => {
  it("shows the plain label when an option has no secondary label", async () => {
    const wrapper = mountWithOptions([
      { icon: DamsIcons.NoIcon, label: "Dieren", value: "nomen-1" },
    ]);
    await nextTick();

    expect(checkboxLabels(wrapper)).toEqual(["Dieren"]);
  });

  it("appends the secondary label to the option label", async () => {
    const wrapper = mountWithOptions([
      {
        icon: DamsIcons.NoIcon,
        label: "Dieren",
        secondaryLabel: "jeugd",
        value: "nomen-1",
      },
      {
        icon: DamsIcons.NoIcon,
        label: "Dieren",
        secondaryLabel: "volwassenen",
        value: "nomen-2",
      },
    ]);
    await nextTick();

    expect(checkboxLabels(wrapper)).toEqual([
      "Dieren · jeugd",
      "Dieren · volwassenen",
    ]);
  });
});
