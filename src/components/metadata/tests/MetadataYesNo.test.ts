import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

import MetadataYesNo from "@/components/metadata/MetadataYesNo.vue";

const uniconStub = { name: "unicon", props: ["name", "height"], template: "<i />" };
const render = (value: unknown, checkbox = false) =>
  mount(MetadataYesNo, {
    props: { value, checkbox },
    global: { stubs: { unicon: uniconStub } },
  });

describe("MetadataYesNo", () => {
  it("reads like any other value: value size and colour", () => {
    expect(render(true).classes()).toEqual(
      expect.arrayContaining(["text-value", "text-text-secondary"]),
    );
  });

  it("says yes with a check in the success colour", () => {
    const wrapper = render(true);
    expect(wrapper.text()).toBe("metadata.labels.yes");
    const icon = wrapper.findComponent(uniconStub);
    expect(icon.props("height")).toBe("14");
    expect(icon.classes()).toContain("text-success");
  });

  it("says no with a cross in the value colour", () => {
    const wrapper = render(false);
    expect(wrapper.text()).toBe("metadata.labels.no");
    expect(wrapper.findComponent(uniconStub).classes()).toContain("text-text-secondary");
  });

  describe("as a checkbox", () => {
    const box = (value: unknown) =>
      render(value, true).find<HTMLInputElement>('input[type="checkbox"]');

    it("shows a checked box for yes", () => {
      expect(box(true).element.checked).toBe(true);
    });

    it("shows an unchecked box for no", () => {
      expect(box(false).element.checked).toBe(false);
    });

    it("leaves the box out of the tab order and the accessibility tree", () => {
      expect(box(true).attributes("tabindex")).toBe("-1");
      expect(box(true).attributes("aria-hidden")).toBe("true");
    });

    it("keeps the yes/no text, without the icon", () => {
      const wrapper = render(true, true);
      expect(wrapper.text()).toBe("metadata.labels.yes");
      expect(wrapper.findComponent(uniconStub).exists()).toBe(false);
    });
  });
});
