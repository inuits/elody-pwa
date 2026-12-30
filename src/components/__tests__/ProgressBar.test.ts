import { describe, it, expect, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import ProgressBar from "../ProgressBar.vue";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const mountBar = (busy: boolean) =>
  shallowMount(ProgressBar, { props: { progress: 40, busy } });

describe("ProgressBar", () => {
  it("shows the percentage", () => {
    expect(mountBar(false).find("progress").attributes("value")).toBe("40");
  });

  it("only shows the moving segment while busy", () => {
    expect(mountBar(false).find(".busy-segment").exists()).toBe(false);
    expect(mountBar(true).find(".busy-segment").exists()).toBe(true);
    expect(mountBar(true).attributes("aria-busy")).toBe("true");
  });
});
