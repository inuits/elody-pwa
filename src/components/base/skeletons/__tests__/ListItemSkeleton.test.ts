import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import ListItemSkeleton from "@/components/base/skeletons/ListItemSkeleton.vue";

describe("ListItemSkeleton", () => {
  it("renders the requested amount of loading rows", () => {
    const wrapper = mount(ListItemSkeleton, { props: { amount: 3 } });

    expect(wrapper.findAll(".animate-pulse.w-4").length).toBe(3);
  });

  it("leaves scrolling to the list it loads in, so it never nests a second scrollbar", () => {
    const wrapper = mount(ListItemSkeleton, { props: { amount: 3 } });

    expect(wrapper.classes()).not.toContain("overflow-y-auto");
    expect(wrapper.classes()).not.toContain("max-h-[80vh]");
  });
});
