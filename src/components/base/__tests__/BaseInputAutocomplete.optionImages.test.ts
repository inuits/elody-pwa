// src/components/base/__tests__/BaseInputAutocomplete.optionImages.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, provide, ref, nextTick } from "vue";
import BaseInputAutocomplete from "../BaseInputAutocomplete.vue";

// --- Mock @vueform/multiselect ---
const mockOpen = vi.fn();
const mockSearchRef = ref("");

vi.mock("@vueform/multiselect", () => ({
  default: defineComponent({
    name: "MockMultiselect",
    props: {
      modelValue: { default: undefined },
      options: { default: () => [] },
      searchable: { default: true },
      showOptions: { default: true },
      closeOnSelect: { default: true },
      classes: { default: () => ({}) },
      caret: { default: true },
      placeholder: { default: "" },
      appendTo: { default: "body" },
      loading: { default: false },
      disabled: { default: false },
      noOptionsText: { default: "" },
      object: { default: true },
      createOption: { default: false },
      searchFilter: { default: undefined },
      label: { default: "label" },
      valueProp: { default: "value" },
      mode: { default: "tags" },
    },
    emits: ["update:modelValue", "search-change"],
    setup(_, { emit, expose }) {
      expose({
        open: mockOpen,
        close: () => {},
        get search() {
          return mockSearchRef.value;
        },
        set search(v: string) {
          mockSearchRef.value = v;
          emit("search-change", v);
        },
      });
      return {};
    },
    template: `<div data-cy="multiselect"><slot /><template v-for="option in options" :key="'option-' + option.value"><slot name="option" :option="option" :search="''" /></template><template v-for="option in (modelValue || [])" :key="option.value"><slot name="tag" :option="option" :handleTagRemove="() => {}" :disabled="true" /></template><slot name="afterlist" /></div>`,
  }),
}));

vi.mock("@/composables/useEntitySingle", () => ({
  default: () => ({ getEntityUuid: () => "test-uuid" }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ someModalIsOpened: ref(false) }),
}));
vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => ({ isEdit: ref(true) }),
}));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));
vi.mock("@/components/base/BaseInputTextNumberDatetime.vue", () => ({
  default: { template: "<div />" },
}));

const mountWithOptions = (options: Record<string, unknown>[]) => {
  const Parent = defineComponent({
    components: { BaseInputAutocomplete },
    setup: () => ({ options }),
    template: `<BaseInputAutocomplete
      :model-value="[]"
      :options="options"
      autocomplete-style="default"
    />`,
  });
  return mount(Parent, {
    attachTo: document.body,
    global: { stubs: { ImageViewer: true } },
  });
};

const dropdownClasses = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findComponent({ name: "MockMultiselect" }).props("classes").dropdown;

describe("BaseInputAutocomplete — option images", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchRef.value = "";
  });

  it("keeps the regular dropdown height without option images", () => {
    const wrapper = mountWithOptions([
      { label: "A", value: "a" },
      { label: "B", value: "b" },
    ]);

    expect(dropdownClasses(wrapper)).toBe("multiselect-dropdown -bottom-px");
  });

  it("gives the dropdown more room when options show an image", () => {
    const wrapper = mountWithOptions([
      { label: "A", value: "a", image: "abc-logo.jpg" },
      { label: "B", value: "b" },
    ]);

    expect(dropdownClasses(wrapper)).toBe(
      "multiselect-dropdown -bottom-px !max-h-96",
    );
  });

  describe("selected values", () => {
    const mountWithSelected = (selected: Record<string, unknown>[]) => {
      const Parent = defineComponent({
        components: { BaseInputAutocomplete },
        setup: () => ({ selected }),
        template: `<BaseInputAutocomplete
          :model-value="selected"
          :options="selected"
          autocomplete-style="default"
        />`,
      });
      return mount(Parent, {
        attachTo: document.body,
        global: { stubs: { ImageViewer: true } },
      });
    };

    it("shows the image next to the pill instead of inside it", () => {
      const wrapper = mountWithSelected([
        { label: "12", value: "12", image: "pegi-12.jpg" },
      ]);

      const pill = wrapper.find("[data-cy='autocomplete-tag']");
      const image = wrapper.find("[data-cy='autocomplete-tag-image']");
      expect(pill.text()).toContain("12");
      expect(image.exists()).toBe(true);
      expect(pill.find("image-viewer-stub").exists()).toBe(false);
      expect(image.find("image-viewer-stub").exists()).toBe(true);
    });

    it("caps the size of a large image next to the pill", () => {
      const wrapper = mountWithSelected([
        { label: "TOR", value: "TOR", image: "genre-TOR.png" },
      ]);

      const viewer = wrapper.find(
        "[data-cy='autocomplete-tag-image'] image-viewer-stub",
      );
      expect(viewer.attributes()).toMatchObject({
        widthclass: "w-auto max-w-32",
        heightclass: "h-auto max-h-14",
      });
    });

    it("caps the size of a large image in the dropdown", () => {
      const wrapper = mountWithSelected([
        { label: "TOR", value: "TOR", image: "genre-TOR.png" },
      ]);

      const viewer = wrapper.find(
        "[data-cy='autocomplete-option'] image-viewer-stub",
      );
      expect(viewer.attributes()).toMatchObject({
        widthclass: "w-auto max-w-32",
        heightclass: "h-auto max-h-14",
      });
    });

    it("puts every value on its own row when the field has images", () => {
      const wrapper = mountWithSelected([
        { label: "AVI 2", value: "AVI 2", image: "avi-2.png" },
        {
          label: "Zonder AVI (nieuw)",
          value: "Zonder AVI (nieuw)",
          image: "avi-za.png",
        },
      ]);

      const rows = wrapper.findAll("[data-cy='autocomplete-tag-row']");
      expect(rows).toHaveLength(2);
      rows.forEach((row) => expect(row.classes()).toContain("basis-full"));
    });

    it("puts the image above the pill", () => {
      const wrapper = mountWithSelected([
        { label: "AVI 4", value: "AVI 4", image: "avi-4.png" },
      ]);

      expect(
        wrapper.find("[data-cy='autocomplete-tag-row']").classes(),
      ).toEqual(expect.arrayContaining(["flex", "flex-col", "items-start"]));
    });

    it("puts the image above the label of a dropdown option", () => {
      const wrapper = mountWithSelected([
        { label: "AVI 4", value: "AVI 4", image: "avi-4.png" },
      ]);

      expect(
        wrapper.find("[data-cy='autocomplete-option']").classes(),
      ).toEqual(expect.arrayContaining(["flex", "flex-col", "items-start"]));
    });

    it("keeps an option without image on one line", () => {
      const wrapper = mountWithSelected([{ label: "Roman", value: "roman" }]);

      expect(
        wrapper.find("[data-cy='autocomplete-option']").classes(),
      ).not.toContain("flex-col");
    });

    it("leaves the layout of a field without images untouched", () => {
      const wrapper = mountWithSelected([{ label: "Roman", value: "roman" }]);

      expect(
        wrapper.find("[data-cy='autocomplete-tag-row']").classes(),
      ).toEqual(["contents"]);
    });

    it("renders only the pill for a value without image", () => {
      const wrapper = mountWithSelected([{ label: "Roman", value: "roman" }]);

      expect(wrapper.find("[data-cy='autocomplete-tag']").exists()).toBe(true);
      expect(wrapper.find("[data-cy='autocomplete-tag-image']").exists()).toBe(
        false,
      );
    });
  });
});
