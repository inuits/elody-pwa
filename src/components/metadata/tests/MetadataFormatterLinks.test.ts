import { mount } from "@vue/test-utils";
import MetadataFormatter from "../MetadataFormatter.vue";
import MetadataFormatterLink from "../MetadataFormatterLink.vue";
import { describe, it, expect, vi } from "vitest";

vi.mock("@/main", () => ({ formattersSettings: { link: {} } }));

vi.mock("@/helpers", () => ({
  convertUnitToReadbleFormat: (_unit: unknown, value: unknown) => value ?? "",
  getChildrenOfHomeRoutes: () => [],
  requiresAuthForEntity: () => false,
}));

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

vi.mock("@/composables/useScopedEntityNavigation", () => ({
  useScopedEntityNavigation: () => ({
    isScoped: false,
    navigate: vi.fn(),
    resolveTarget: vi.fn(),
  }),
}));

const mountFormatter = (props: Record<string, unknown>) =>
  mount(MetadataFormatter, {
    props: { formatter: "link|work", ...props },
    global: { provide: { config: {} }, stubs: { unicon: true } },
  });

describe("MetadataFormatter with several links", () => {
  it("renders one link per item", () => {
    const wrapper = mountFormatter({
      label: "Lijmen, Het been",
      links: [
        { label: "Lijmen", link: "/work/W-1", openInNewTab: false },
        { label: "Het been", link: "/work/W-2", openInNewTab: false },
      ],
    });

    const anchors = wrapper.findAll("a");
    expect(anchors.map((anchor) => anchor.text())).toEqual([
      "Lijmen",
      "Het been",
    ]);
    expect(anchors.map((anchor) => anchor.attributes("href"))).toEqual([
      "/work/W-1",
      "/work/W-2",
    ]);
  });

  it("keeps rendering a single link without links", () => {
    const wrapper = mountFormatter({ label: "Lijmen", link: "/work/W-1" });

    expect(wrapper.findAllComponents(MetadataFormatterLink)).toHaveLength(1);
    expect(wrapper.find("a").attributes("href")).toBe("/work/W-1");
  });
});
