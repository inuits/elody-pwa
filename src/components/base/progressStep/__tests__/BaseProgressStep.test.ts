import { describe, it, expect, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import BaseProgressStep from "../BaseProgressStep.vue";
import { ProgressStepStatus } from "@/generated-types/queries";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

describe("BaseProgressStep", () => {
  it("uses ink that follows the color scheme for a step that has not started", () => {
    const wrapper = shallowMount(BaseProgressStep, {
      props: { status: ProgressStepStatus.Empty, label: "step", showLabel: true },
      global: { stubs: { unicon: true } },
    });
    expect(wrapper.find("unicon-stub").classes()).toContain("fill-text-body");
    expect(wrapper.find("p").classes()).toContain("text-text-body");
  });
});
