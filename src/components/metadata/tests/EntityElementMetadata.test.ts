import { mount } from "@vue/test-utils";
import EntityElementMetadata from "../EntityElementMetadata.vue";
import { nextTick } from "vue";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { stringIsUrl, stringIsHtml } from "@/helpers";

vi.mock(import("@/helpers"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    convertUnitToReadbleFormat: vi
      .fn()
      .mockImplementation((_unit, value) => value ?? ""),
    stringIsUrl: vi.fn(),
    stringIsHtml: vi.fn(),
  };
});

const mocks = vi.hoisted(() => {
  return {
    t: vi.fn(),
  };
});

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: mocks.t,
    te: () => false,
  }),
}));

vi.mock("@/components/CustomIcon.vue", () => ({
  default: {
    template: "<span></span>",
  },
}));

describe("EntityElementMetadata", () => {
  beforeEach(() => {
    stringIsUrl.mockReturnValue(false);
    stringIsHtml.mockReturnValue(false);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("Translation functionality", () => {
    it("should replace $value with readableValue when translationKey is provided", async () => {
      mocks.t.mockReturnValue("Translated: test");
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "test", translationKey: "translated.value.$value" },
      });
      await nextTick();
      expect(wrapper.find('[data-cy="metadata-value"]').text()).toBe(
        "Translated: test",
      );
    });

    it("should replace $value with boolean value when translationKey is provided", async () => {
      mocks.t.mockReturnValue("Positive");
      const wrapper = mount(EntityElementMetadata, {
        props: { value: true, translationKey: "translated.booleans.$value" },
      });
      await nextTick();
      expect(wrapper.find('[data-cy="metadata-value"]').text()).toBe(
        "Positive",
      );
    });

    it("should translate every item of an array value when translationKey is provided", async () => {
      mocks.t.mockImplementation(
        (key: string) =>
          ({
            "translated.keys.description": "Beschrijving",
            "translated.keys.title": "Titel",
          })[key] ?? key,
      );
      const wrapper = mount(EntityElementMetadata, {
        props: {
          value: ["description", "title"],
          translationKey: "translated.keys.$value",
        },
      });
      await nextTick();
      expect(
        wrapper
          .findAll('[data-cy="metadata-value"]')
          .map((item) => item.text()),
      ).toStrictEqual(["Beschrijving", "Titel"]);
    });

    it("should fallback per array item when its translation is not found", async () => {
      mocks.t.mockImplementation((key: string) =>
        key === "translated.keys.title" ? "Titel" : key,
      );
      const wrapper = mount(EntityElementMetadata, {
        props: {
          value: ["unknown", "title"],
          translationKey: "translated.keys.$value",
        },
      });
      await nextTick();
      expect(
        wrapper
          .findAll('[data-cy="metadata-value"]')
          .map((item) => item.text()),
      ).toStrictEqual(["unknown", "Titel"]);
    });

    it("should not translate the lines of a multiline string value", async () => {
      mocks.t.mockReturnValue("Translated");
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "first\nsecond", translationKey: "translated.$value" },
      });
      await nextTick();
      expect(
        wrapper
          .findAll('[data-cy="metadata-value"]')
          .map((item) => item.text()),
      ).toStrictEqual(["first", "second"]);
    });

    it("should fallback to readableValue when translation is not found", async () => {
      mocks.t.mockReturnValue("missing.translation.opened");
      const wrapper = mount(EntityElementMetadata, {
        props: {
          value: "opened",
          translationKey: "missing.translation.$value",
        },
      });
      await nextTick();
      expect(wrapper.find('[data-cy="metadata-value"]').text()).toBe("opened");
    });

    it('should show "No value" when readableValue is empty and no translation exists', async () => {
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "", translationKey: "some.key.$value" },
      });
      await nextTick();
      expect(wrapper.find('[data-cy="metadata-value"]').text()).toBe(
        "No value",
      );
    });
  });

  describe("Other display scenarios", () => {
    it("should show coordinates correctly", async () => {
      const wrapper = mount(EntityElementMetadata, {
        props: { value: { latitude: 40.7128, longitude: -74.006 } },
      });
      await nextTick();
      expect(wrapper.text()).toContain("(40.7128, -74.006)");
    });

    it("should show customValue when provided", async () => {
      const wrapper = mount(EntityElementMetadata, {
        props: { customValue: "Custom content" },
      });
      await nextTick();
      expect(wrapper.text()).toContain("Custom content");
    });

    it("should handle array values", async () => {
      const wrapper = mount(EntityElementMetadata, {
        props: { value: ["test1", "test2"] },
      });
      await nextTick();
      expect(wrapper.findAll('[data-cy="metadata-value"]')[0].text()).toBe(
        "test1",
      );
      expect(wrapper.findAll('[data-cy="metadata-value"]')[1].text()).toBe(
        "test2",
      );
    });

    it('should show "No value" when value is an empty array', async () => {
      const wrapper = mount(EntityElementMetadata, { props: { value: [] } });
      await nextTick();
      expect(wrapper.text()).toBe("No value");
    });
  });

  describe("Multiline text values", () => {
    it("should render each newline-separated URL as its own link", async () => {
      stringIsUrl.mockImplementation(
        (value: unknown) =>
          typeof value === "string" && value.startsWith("https://"),
      );
      const wrapper = mount(EntityElementMetadata, {
        props: {
          value:
            "https://diconab.huma-num.fr/inscriptions/73\nhttps://ociana.osu.edu/inscriptions/14022",
        },
      });
      await nextTick();
      const links = wrapper.findAll("a");
      expect(links).toHaveLength(2);
      expect(links[0].attributes("href")).toBe(
        "https://diconab.huma-num.fr/inscriptions/73",
      );
      expect(links[1].attributes("href")).toBe(
        "https://ociana.osu.edu/inscriptions/14022",
      );
    });

    it("should render non-url lines as plain text alongside links", async () => {
      stringIsUrl.mockImplementation(
        (value: unknown) =>
          typeof value === "string" && value.startsWith("https://"),
      );
      const wrapper = mount(EntityElementMetadata, {
        props: {
          value: "see also\nhttps://ociana.osu.edu/inscriptions/14022",
        },
      });
      await nextTick();
      const links = wrapper.findAll("a");
      expect(links).toHaveLength(1);
      expect(wrapper.find('[data-cy="metadata-value"]').text()).toBe(
        "see also",
      );
    });

    it("should render highlight markup of each line as sanitized html", async () => {
      stringIsHtml.mockImplementation(
        (value: unknown) => typeof value === "string" && value.includes("<"),
      );
      const wrapper = mount(EntityElementMetadata, {
        props: {
          value:
            "<mark>s</mark>¹ṭ | mʿ | ḏġbt | <mark>s</mark>¹nt\nʾḥdy | hnʾ<mark>s</mark>¹",
        },
      });
      await nextTick();
      const lines = wrapper.findAll('[data-cy="sanitized-value"]');
      expect(lines.map((line) => line.html())).toStrictEqual([
        expect.stringContaining(
          "<mark>s</mark>¹ṭ | mʿ | ḏġbt | <mark>s</mark>¹nt",
        ),
        expect.stringContaining("ʾḥdy | hnʾ<mark>s</mark>¹"),
      ]);
    });

    it("should render highlight markup of array items as sanitized html", async () => {
      stringIsHtml.mockImplementation(
        (value: unknown) => typeof value === "string" && value.includes("<"),
      );
      const wrapper = mount(EntityElementMetadata, {
        props: { value: ["<mark>first</mark>", "second"] },
      });
      await nextTick();
      expect(wrapper.find('[data-cy="sanitized-value"] mark').text()).toBe(
        "first",
      );
      expect(wrapper.find('[data-cy="metadata-value"]').text()).toBe("second");
    });

    it("should not render markup of plain text lines as text", async () => {
      stringIsHtml.mockImplementation(
        (value: unknown) => typeof value === "string" && value.includes("<"),
      );
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "<mark>a</mark>\nb" },
      });
      await nextTick();
      expect(wrapper.text()).not.toContain("<mark>");
    });

    it("should not split a single-line value into the multi-line renderer", async () => {
      stringIsUrl.mockReturnValue(true);
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "https://diconab.huma-num.fr/inscriptions/73" },
      });
      await nextTick();
      const links = wrapper.findAll("a");
      expect(links).toHaveLength(1);
      expect(links[0].attributes("href")).toBe(
        "https://diconab.huma-num.fr/inscriptions/73",
      );
    });
  });

  describe("URL values", () => {
    beforeEach(() =>
      stringIsUrl.mockImplementation(
        (value: unknown) =>
          typeof value === "string" && value.startsWith("https://"),
      ),
    );

    it("marks a single URL as external with a glyph after the link", async () => {
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "https://podiumnet.be" },
      });
      await nextTick();
      const glyph = wrapper.find('[data-cy="external-link-glyph"]');
      expect(glyph.exists()).toBe(true);
      expect(glyph.attributes("aria-hidden")).toBe("true");
    });

    it("marks each URL line as external", async () => {
      const wrapper = mount(EntityElementMetadata, {
        props: { value: "https://a.be\nplain\nhttps://b.be" },
      });
      await nextTick();
      expect(wrapper.findAll('[data-cy="external-link-glyph"]')).toHaveLength(2);
    });
  });
});

describe("EntityElementMetadata - long values", () => {
  const mountWith = (compactPreview: boolean) =>
    mount(EntityElementMetadata, {
      props: { value: "file_example_MP4_1280_10MG.mp4" },
      global: {
        provide: { CompactPreview: compactPreview },
        mocks: { $t: (key: string) => key },
      },
    });

  it("wraps a long unbroken value in a preview instead of cutting it", () => {
    const root = mountWith(true).find('[data-cy="entity-element-metadata"]');
    expect(root.classes()).toContain("break-words");
  });

  it("keeps whole words elsewhere", () => {
    const root = mountWith(false).find('[data-cy="entity-element-metadata"]');
    expect(root.classes()).toContain("break-normal");
  });
});
