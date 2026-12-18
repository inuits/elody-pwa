/**
 * Tests for TableInputField, TableCellInputField, and AutocompleteRelationCell
 */
import { flushPromises, mount, shallowMount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { h, ref } from "vue";
import { apolloClient } from "@/main";
import { useField } from "vee-validate";
import { EditStatus, InputFieldTypes } from "@/generated-types/queries";
import type { SubField, InputField } from "@/generated-types/queries";

// ─── vee-validate mock ────────────────────────────────────────────────────────

const mockFields = ref<Array<{ key: string; value: Record<string, any> }>>([]);
const mockPush = vi.fn((item: Record<string, any>) => {
  mockFields.value = [
    ...mockFields.value,
    { key: String(mockFields.value.length), value: { ...item } },
  ];
});
const mockRemove = vi.fn((i: number) => {
  mockFields.value = mockFields.value.filter((_, idx) => idx !== i);
});
const mockReplace = vi.fn();

vi.mock("vee-validate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vee-validate")>();
  return {
    ...actual,
    useFieldArray: vi.fn(() => ({
      fields: mockFields,
      push: mockPush,
      remove: mockRemove,
      replace: mockReplace,
    })),
    useField: vi.fn(() => ({
      value: ref(""),
      validate: () => {},
      errorMessage: ref(""),
    })),
  };
});

// ─── useFormHelper mock ───────────────────────────────────────────────────────

const mockSetFieldValue = vi.fn();
const mockGetForm = vi.fn(() => ({ setFieldValue: mockSetFieldValue }));
vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: vi.fn(() => ({
    getForm: mockGetForm,
  })),
}));

// ─── vue-i18n mock ────────────────────────────────────────────────────────────

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

// ─── useFieldValidation mock ──────────────────────────────────────────────────

vi.mock("@/components/metadata/useFieldValidation", () => ({
  useFieldValidation: vi.fn(() => ({
    getValidationRules: vi.fn(() => "no_xss"),
  })),
}));

// ─── useGetDropdownOptions mock ───────────────────────────────────────────────

const mockEntityDropdownOptions = ref<any[]>([]);
vi.mock("@/composables/useGetDropdownOptions", () => ({
  useGetDropdownOptions: vi.fn(() => ({
    entityDropdownOptions: mockEntityDropdownOptions,
    entitiesLoading: ref(false),
    initialize: vi.fn().mockResolvedValue(undefined),
    getAutocompleteOptions: vi.fn(),
    getFormWithRelationFieldCheck: vi.fn(),
  })),
}));

// ─── useManageEntities mock ───────────────────────────────────────────────────

vi.mock("@/composables/useManageEntities", () => ({
  useManageEntities: vi.fn(() => ({
    createEntity: vi.fn(),
  })),
}));

const mockOpenModal = vi.fn();
vi.mock("@/composables/useBaseModal", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/composables/useBaseModal")>();
  return {
    ...actual,
    useBaseModal: () => ({ ...actual.useBaseModal(), openModal: mockOpenModal }),
  };
});

// ─── helpers mock (getTranslatedMessage uses i18n.global which is unavailable in tests) ───

vi.mock("@/helpers", () => ({
  getTranslatedMessage: vi.fn((key: string) => key),
  looksLikeEntityId: vi.fn((value: string) => /^[A-Z]+-/.test(value ?? "")),
  getEntityTitle: vi.fn((entity: any) => entity?.intialValues?.name ?? ""),
}));

// ─── Lazy component imports (must come after vi.mock() calls) ─────────────────

const { default: TableInputField } = await import("@/components/tableInputFields/TableInputField.vue");
const { default: TableCellInputField } = await import("@/components/tableInputFields/TableCellInputField.vue");
const { default: TableRowInputField } = await import("@/components/tableInputFields/TableRowInputField.vue");
const { default: AutocompleteRelationCell } = await import(
  "@/components/tableInputFields/AutocompleteRelationCell.vue"
);
const { default: BaseButtonNew } = await import("@/components/base/BaseButtonNew.vue");
const { default: BaseInputAutocomplete } = await import(
  "@/components/base/BaseInputAutocomplete.vue"
);

// ─── Fixtures ─────────────────────────────────────────────────────────────────

function makeSubField(
  key: string,
  label: string,
  type: InputFieldTypes,
  isMetadataField = true,
  options: any[] = [],
  hidden = false,
): SubField {
  return {
    key,
    label,
    hidden,
    inputField: {
      type,
      isMetadataField,
      options: options.length ? options : undefined,
    } as InputField,
  };
}

const textSubField = makeSubField("name", "metadata.labels.name", InputFieldTypes.Text);
const checkboxSubField = makeSubField("active", "metadata.labels.active", InputFieldTypes.Checkbox);
const dropdownSubField = makeSubField("status", "metadata.labels.status", InputFieldTypes.Dropdown);

// Relation mode sub-fields: one relation-key field + two metadata fields
const relationKeySubField = makeSubField(
  "name",
  "metadata.labels.name",
  InputFieldTypes.DropdownSingleselectRelations,
  false, // isMetadataField: false → this is the relation key
);
const functionSubField = makeSubField(
  "function_indication",
  "metadata.labels.function",
  InputFieldTypes.Dropdown,
  true,
  [{ label: "aut", value: "aut" }],
);
const mainAuthorSubField = makeSubField(
  "main_author",
  "metadata.labels.main-author",
  InputFieldTypes.Checkbox,
  true,
);

const relationSubFields = [relationKeySubField, functionSubField, mainAuthorSubField];

// Hidden creation-hint metadata sub-field (e.g. entity_type for person/corporation).
// It must never render as a column but must still travel as relation metadata.
const hiddenEntityTypeSubField = makeSubField(
  "entity_type",
  "metadata.labels.entity-type",
  InputFieldTypes.Text,
  true,
  [],
  true, // hidden
);

const relationSubFieldsWithHidden = [
  relationKeySubField,
  functionSubField,
  mainAuthorSubField,
  hiddenEntityTypeSubField,
];

// Flat item as it arrives from copyValueFromParent / vee-validate initFields pre-seeding
const flatAuthor = {
  name: "RUEB, M",
  function_indication: "aut",
  main_author: true,
  key: "__vue_devtool_undefined__",
  metadata: [{ value: "__vue_devtool_undefined__" }, { value: "__vue_devtool_undefined__" }],
};

// Correctly serialized BaseRelationValuesInput shape
const serializedAuthor = {
  key: "RUEB, M",
  type: "ref_work_authors",
  editStatus: EditStatus.New,
  metadata: [
    { key: "function_indication", value: "aut" },
    { key: "main_author", value: true },
  ],
};

// ─── TableInputField ──────────────────────────────────────────────────────────

describe("TableInputField", () => {
  beforeEach(() => {
    mockFields.value = [];
    vi.clearAllMocks();
    mockGetForm.mockReturnValue({ setFieldValue: mockSetFieldValue });
  });

  // ── visibility ───────────────────────────────────────────────────────────────

  describe("visibility", () => {
    it("renders nothing when subFields is empty", () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [], formId: "form-1", parentFieldKey: "authors" },
      });
      expect(wrapper.find(".relation-metadata-list-field").exists()).toBe(false);
    });

    it("renders the table when subFields has entries", () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "form-1", parentFieldKey: "authors" },
      });
      expect(wrapper.find(".relation-metadata-list-field").exists()).toBe(true);
    });
  });

  // ── hidden sub-fields ─────────────────────────────────────────────────────────
  //
  // A hidden sub-field (e.g. the entity_type person/corporation creation hint
  // pre-filled from an external source) must never render as a column, but must
  // still be carried as relation metadata so the backend can act on it.

  describe("hidden sub-fields", () => {
    it("does not render a column header for a hidden sub-field", () => {
      const wrapper = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFieldsWithHidden,
          formId: "form-1",
          parentFieldKey: "relationValues.refAuthors",
          relationType: "refAuthors",
          disabled: true,
        },
      });
      const headers = wrapper.findAll(".font-medium").map((h) => h.text());
      expect(headers).not.toContain("metadata.labels.entity-type");
      // the three visible sub-fields still render
      expect(headers).toHaveLength(3);
    });

    it("excludes the hidden sub-field from the grid columns", () => {
      const visible = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFields,
          formId: "f",
          parentFieldKey: "k",
          relationType: "refAuthors",
          disabled: true,
        },
      });
      const withHidden = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFieldsWithHidden,
          formId: "f",
          parentFieldKey: "k",
          relationType: "refAuthors",
          disabled: true,
        },
      });
      const cols = (w: any) =>
        ((w.find(".grid").attributes("style") ?? "") as string)
          .split(" ")
          .filter((s: string) => s.includes("content") || s.includes("minmax"))
          .length;
      // adding a hidden sub-field must not add a grid column
      expect(cols(withHidden)).toBe(cols(visible));
    });

    it("still includes the hidden sub-field as relation metadata on addRow", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFieldsWithHidden,
          formId: "form-1",
          parentFieldKey: "relationValues.refAuthors",
          relationType: "refAuthors",
        },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      const pushed = mockPush.mock.calls[0][0];
      expect(pushed.metadata).toContainEqual({ key: "entity_type", value: "" });
    });

    it("carries a pre-filled hidden entity_type through serialization", () => {
      mockFields.value = [];
      const corporationAuthor = {
        name: "The Beatles",
        function_indication: "prf",
        main_author: true,
        entity_type: "corporation",
      };

      shallowMount(TableInputField, {
        props: {
          modelValue: [corporationAuthor],
          subFields: relationSubFieldsWithHidden,
          formId: "form-1",
          parentFieldKey: "relationValues.refAuthors",
          relationType: "refAuthors",
        },
      });

      const pushed = mockPush.mock.calls[0][0];
      expect(pushed.key).toBe("The Beatles");
      expect(pushed.metadata).toContainEqual({
        key: "entity_type",
        value: "corporation",
      });
    });
  });

  // ── add button ────────────────────────────────────────────────────────────────

  describe("add button", () => {
    it("is visible when not disabled", () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "form-1", parentFieldKey: "authors", disabled: false },
      });
      expect(wrapper.find(".absolute.top-0.right-0").exists()).toBe(true);
    });

    it("is hidden when disabled", () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "form-1", parentFieldKey: "authors", disabled: true },
      });
      expect(wrapper.find(".absolute.top-0.right-0").exists()).toBe(false);
    });
  });

  // ── grid style ────────────────────────────────────────────────────────────────

  describe("grid style", () => {
    it("uses minmax for non-checkbox columns", () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "form-1", parentFieldKey: "authors", disabled: true },
      });
      expect(wrapper.find(".grid").attributes("style")).toContain("minmax(max-content, 1fr)");
    });

    it("uses max-content for checkbox columns", () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [checkboxSubField], formId: "form-1", parentFieldKey: "authors", disabled: true },
      });
      const style = wrapper.find(".grid").attributes("style") ?? "";
      expect(style).toContain("max-content");
      expect(style).not.toContain("minmax");
    });

    it("adds an action column when not disabled", () => {
      const countCols = (w: any) =>
        ((w.find(".grid").attributes("style") ?? "") as string)
          .split(" ")
          .filter((s: string) => s.includes("content") || s.includes("minmax")).length;

      const editable = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "f", parentFieldKey: "k", disabled: false },
      });
      const disabled = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "f", parentFieldKey: "k", disabled: true },
      });
      expect(countCols(editable)).toBe(countCols(disabled) + 1);
    });
  });

  // ── addRow — metadata mode ────────────────────────────────────────────────────

  describe("addRow — metadata mode", () => {
    it("calls useFieldArray.push with empty flat item on add click", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [textSubField, checkboxSubField], formId: "form-1", parentFieldKey: "authors" },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      expect(mockPush).toHaveBeenCalledWith({ name: "", active: false });
    });

    it("initialises Text sub-fields to empty string", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [textSubField], formId: "form-1", parentFieldKey: "authors" },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      expect(mockPush.mock.calls[0][0].name).toBe("");
    });

    it("initialises Checkbox sub-fields to false", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [checkboxSubField], formId: "form-1", parentFieldKey: "authors" },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      expect(mockPush.mock.calls[0][0].active).toBe(false);
    });

    it("initialises Dropdown sub-fields to empty string", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: { subFields: [dropdownSubField], formId: "form-1", parentFieldKey: "authors" },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      expect(mockPush.mock.calls[0][0].status).toBe("");
    });
  });

  // ── addRow — relation mode ────────────────────────────────────────────────────

  describe("addRow — relation mode", () => {
    it("pushes a BaseRelationValuesInput-shaped item with empty key", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.refAuthors",
          relationType: "refAuthors",
        },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      const pushed = mockPush.mock.calls[0][0];
      expect(pushed.key).toBe("");
      expect(pushed.type).toBe("refAuthors");
      expect(pushed.editStatus).toBe(EditStatus.New);
    });

    it("includes metadata entries for each isMetadataField=true sub-field", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.refAuthors",
          relationType: "refAuthors",
        },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      const pushed = mockPush.mock.calls[0][0];
      expect(pushed.metadata).toContainEqual({ key: "function_indication", value: "" });
      expect(pushed.metadata).toContainEqual({ key: "main_author", value: false });
    });

    it("does not include the relation-key sub-field in metadata", async () => {
      const wrapper = shallowMount(TableInputField, {
        props: {
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.refAuthors",
          relationType: "refAuthors",
        },
      });
      await wrapper.findAllComponents(BaseButtonNew)[0].vm.$emit("click");
      const pushed = mockPush.mock.calls[0][0];
      const metaKeys = (pushed.metadata ?? []).map((m: any) => m.key);
      expect(metaKeys).not.toContain("name");
    });
  });

  // ── initial seeding from modelValue ──────────────────────────────────────────
  //
  // These tests cover the copyValueFromParent use case:
  // - modelValue arrives as flat objects (name, function_indication, main_author, ...)
  // - TableInputField must convert them to BaseRelationValuesInput shape before storing
  //
  // Two scenarios:
  //   A) fields is empty when the watcher fires (normal path)
  //   B) fields is already pre-populated with flat items by vee-validate's initFields()
  //      (flush:'sync' beats our flush:'pre' watcher — the actual bug)

  describe("initial seeding from modelValue", () => {
    it("pushes serialized BaseRelationValuesInput when fields is empty and modelValue has flat items", () => {
      mockFields.value = [];

      shallowMount(TableInputField, {
        props: {
          modelValue: [flatAuthor],
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.ref_work_authors",
          relationType: "ref_work_authors",
        },
      });

      expect(mockPush).toHaveBeenCalledWith(serializedAuthor);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("calls replace with serialized items when fields is already pre-populated with flat items", () => {
      // Simulate vee-validate's initFields() having pre-seeded fields with flat items
      // before our Vue watcher ran (the actual bug scenario)
      mockFields.value = [{ key: "0", value: { ...flatAuthor } }];

      shallowMount(TableInputField, {
        props: {
          modelValue: [flatAuthor],
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.ref_work_authors",
          relationType: "ref_work_authors",
        },
      });

      expect(mockReplace).toHaveBeenCalledWith([serializedAuthor]);
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("does not push or replace when modelValue is already in BaseRelationValuesInput shape", () => {
      mockFields.value = [{ key: "0", value: { ...serializedAuthor } }];

      shallowMount(TableInputField, {
        props: {
          modelValue: [serializedAuthor],
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.ref_work_authors",
          relationType: "ref_work_authors",
        },
      });

      expect(mockPush).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("re-syncs pre-seeded rows whose metadata is misaligned/keyless via replace", () => {
      // EntityForm seeds relationValues directly, so the field array can already
      // hold a relation whose metadata omits main_author. The watcher must
      // normalize it (replace) rather than leave a keyless slot that submits {}.
      const seeded = {
        key: "PERS-1",
        type: "ref_work_authors",
        editStatus: EditStatus.Unchanged,
        metadata: [{ key: "function_indication", value: ["aut"] }],
      };
      mockFields.value = [{ key: "0", value: { ...seeded } }];

      shallowMount(TableInputField, {
        props: {
          modelValue: [seeded],
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.ref_work_authors",
          relationType: "ref_work_authors",
        },
      });

      expect(mockReplace).toHaveBeenCalledTimes(1);
      const replaced = mockReplace.mock.calls[0][0];
      expect(replaced[0].metadata).toEqual([
        { key: "function_indication", value: ["aut"] },
        { key: "main_author", value: false },
      ]);
    });

    it("normalizes an existing relation whose metadata omits a sub-field, filling a keyed default", () => {
      // Relation from the backend that never had a main_author entry. Without
      // normalization the checkbox cell writes into a keyless {} slot and the
      // mutation rejects it ("Field key of required type String! not provided").
      mockFields.value = [];
      const relationMissingMainAuthor = {
        key: "PERS-1",
        type: "ref_work_authors",
        editStatus: EditStatus.Unchanged,
        metadata: [{ key: "function_indication", value: ["aut"] }],
      };

      shallowMount(TableInputField, {
        props: {
          modelValue: [relationMissingMainAuthor],
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.ref_work_authors",
          relationType: "ref_work_authors",
        },
      });

      const pushed = mockPush.mock.calls[0][0];
      expect(pushed.key).toBe("PERS-1");
      expect(pushed.editStatus).toBe(EditStatus.Unchanged);
      expect(pushed.metadata).toEqual([
        { key: "function_indication", value: ["aut"] },
        { key: "main_author", value: false },
      ]);
      // No keyless metadata entries may survive.
      expect(
        pushed.metadata.every((m: any) => typeof m.key === "string" && m.key),
      ).toBe(true);
    });

    it("does not push or replace again when modelValue changes to already-serialized data", async () => {
      mockFields.value = [];

      const wrapper = shallowMount(TableInputField, {
        props: {
          modelValue: [flatAuthor],
          subFields: relationSubFields,
          formId: "form-1",
          parentFieldKey: "relationValues.ref_work_authors",
          relationType: "ref_work_authors",
        },
      });

      // First seeding happened at mount (push called once)
      expect(mockPush).toHaveBeenCalledTimes(1);

      // Simulate modelValue changing (e.g. reactive feedback from replace())
      await wrapper.setProps({ modelValue: [serializedAuthor] });

      // Should NOT push or replace again
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });

  // ── row deletion ──────────────────────────────────────────────────────────────
  //
  // Regression tests for: deleting the middle row of 3 pre-loaded rows also
  // removing the last row from the UI.
  //
  // Root cause: TableCellInputField calls useField(props.fieldKey) with a plain
  // string — the path is fixed at mount time. When remove(1) shifts row 2 → index 1,
  // the cell's useField is still bound to authors[2].name which vee-validate no
  // longer has, so the cell reads undefined and appears blank/deleted.
  //
  // Fix: pass a getter () => props.fieldKey so the binding is reactive.

});



// ─── AutocompleteRelationCell ─────────────────────────────────────────────────

describe("AutocompleteRelationCell", () => {
  const inputField: InputField = {
    type: InputFieldTypes.DropdownSingleselectRelations,
    isMetadataField: false,
    relationType: "refAuthors",
    advancedFilterInputForSearchingOptions: {
      type: "text" as any,
      key: ["name"],
      value: "*",
      match_exact: false,
    },
    advancedFilterInputForRetrievingOptions: [] as any,
    advancedFilterInputForRetrievingAllOptions: [] as any,
  };

  it("renders BaseInputAutocomplete", () => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue: undefined, inputField, formId: "form-1" },
    });
    expect(wrapper.findComponent(BaseInputAutocomplete).exists()).toBe(true);
  });

  it("emits update:modelValue with entity ID on selection", async () => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue: undefined, inputField, formId: "form-1" },
    });
    await wrapper
      .findComponent(BaseInputAutocomplete)
      .vm.$emit("update:modelValue", [{ value: "entity-uuid-42", label: "Author A" }]);

    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["entity-uuid-42"]);
  });

  it("does not call setFieldValue from useFormHelper", async () => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue: undefined, inputField, formId: "form-1" },
    });
    await wrapper
      .findComponent(BaseInputAutocomplete)
      .vm.$emit("update:modelValue", [{ value: "entity-uuid-42", label: "Author A" }]);

    expect(mockSetFieldValue).not.toHaveBeenCalled();
  });

  it("passes a search filter that keeps every backend option", () => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue: undefined, inputField, formId: "form-1" },
    });

    const searchFilter = wrapper
      .findComponent(BaseInputAutocomplete)
      .props("searchFilter") as (option: any, query: string) => any;

    expect(typeof searchFilter).toBe("function");
    expect(
      searchFilter(
        { label: "<mark>De</mark> <mark>kat</mark> van Fien", value: "1" },
        "de kat",
      ),
    ).toBeTruthy();
    expect(
      searchFilter({ label: "Something else", value: "2" }, "de kat"),
    ).toBeTruthy();
  });

  it("shows a prefilled name while the options are still loading", async () => {
    const { useGetDropdownOptions } = await import(
      "@/composables/useGetDropdownOptions"
    );
    vi.mocked(useGetDropdownOptions).mockReturnValueOnce({
      entityDropdownOptions: mockEntityDropdownOptions,
      entitiesLoading: ref(true),
      initialize: vi.fn(() => new Promise<void>(() => {})),
      getAutocompleteOptions: vi.fn(),
      getFormWithRelationFieldCheck: vi.fn(),
    } as any);

    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue: "Frezal's world", inputField, formId: "form-1" },
    });
    await flushPromises();

    expect(
      wrapper.findComponent(BaseInputAutocomplete).props("modelValue"),
    ).toEqual([{ label: "Frezal's world", value: "Frezal's world" }]);
  });

  describe("new entity warning", () => {
    const deferredField: InputField = {
      ...inputField,
      canCreateEntityFromOption: true,
      deferEntityCreation: true,
    };

    const mountCell = (
      modelValue: string | undefined,
      field: InputField = deferredField,
      candidateIds?: string[],
    ) =>
      shallowMount(AutocompleteRelationCell, {
        props: { modelValue, inputField: field, formId: "form-1", candidateIds },
      });

    it("shows the warning for a name that is not an existing entity", () => {
      const wrapper = mountCell("Nieuwe reeks");
      const warning = wrapper.find('[data-testid="new-entity-warning"]');
      expect(warning.exists()).toBe(true);
      expect(warning.text()).toBe("autocomplete.will-create-entity");
    });

    it("hides the warning for an existing entity id", () => {
      const wrapper = mountCell("T-ABC123");
      expect(wrapper.find('[data-testid="new-entity-warning"]').exists()).toBe(
        false,
      );
    });

    it("hides the warning when there is no value", () => {
      const wrapper = mountCell(undefined);
      expect(wrapper.find('[data-testid="new-entity-warning"]').exists()).toBe(
        false,
      );
    });

    it("shows only the candidate warning when candidates are offered", () => {
      const wrapper = mountCell("King, Stephen", deferredField, [
        "PERS-1",
        "PERS-2",
      ]);
      expect(wrapper.find('[data-testid="candidate-warning"]').exists()).toBe(
        true,
      );
      expect(wrapper.find('[data-testid="new-entity-warning"]').exists()).toBe(
        false,
      );
    });

    it("hides the warning when entity creation is not deferred", () => {
      const wrapper = mountCell("Nieuwe reeks", {
        ...inputField,
        canCreateEntityFromOption: true,
      });
      expect(wrapper.find('[data-testid="new-entity-warning"]').exists()).toBe(
        false,
      );
    });
  });
});

// ─── TableCellInputField ──────────────────────────────────────────────────────
//
// The key regression: TableCellInputField must pass a getter (() => props.fieldKey)
// to useField instead of a plain string. Without it, when rowIndex shifts after a
// deletion (e.g. row 2 becomes row 1), the cell keeps reading from the now-stale
// authors[2].name path which vee-validate has already cleared, causing the last row
// to appear as if it was deleted too.

describe("TableCellInputField", () => {
  beforeEach(() => {
    vi.mocked(useField).mockClear();
  });

  it("passes a getter function — not a plain string — to useField", () => {
    shallowMount(TableCellInputField, {
      props: {
        modelValue: "Alice",
        subField: textSubField,
        fieldKey: "authors[2].name",
        formId: "form-1",
      },
    });

    expect(vi.mocked(useField)).toHaveBeenCalledOnce();
    const firstArg = vi.mocked(useField).mock.calls[0][0];
    expect(typeof firstArg).toBe("function");
  });

  it("the getter returns the current fieldKey at mount time", () => {
    shallowMount(TableCellInputField, {
      props: {
        modelValue: "Alice",
        subField: textSubField,
        fieldKey: "authors[2].name",
        formId: "form-1",
      },
    });

    const getter = vi.mocked(useField).mock.calls[0][0] as () => string;
    expect(getter()).toBe("authors[2].name");
  });

  it("the getter reflects the updated fieldKey after a rowIndex shift (regression for middle-row deletion bug)", async () => {
    const wrapper = shallowMount(TableCellInputField, {
      props: {
        modelValue: "Charlie",
        subField: textSubField,
        fieldKey: "authors[2].name",
        formId: "form-1",
      },
    });

    // Grab the getter that was passed to useField at mount
    const getter = vi.mocked(useField).mock.calls[0][0] as () => string;
    expect(getter()).toBe("authors[2].name");

    // Simulate the rowIndex shifting from 2 → 1 after the middle row is deleted
    await wrapper.setProps({ fieldKey: "authors[1].name" });

    // The getter must now return the new path so vee-validate reads the correct value
    expect(getter()).toBe("authors[1].name");
  });
});

// ─── Relations whose linked entity no longer exists ───────────────────────────

const notFoundError = {
  graphQLErrors: [{ message: "404: NOT FOUND", extensions: { response: { status: 404 } } }],
};
const serverError = {
  graphQLErrors: [{ message: "500", extensions: { response: { status: 500 } } }],
};

describe("AutocompleteRelationCell — missing linked entity", () => {
  const inputField = {
    type: InputFieldTypes.DropdownSingleselectRelations,
    isMetadataField: false,
    relationType: "ref_authors",
    entityType: "person",
  } as InputField;

  const mountCell = async (modelValue: string) => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue, inputField, formId: "form-1", disabled: true },
    });
    await flushPromises();
    return wrapper;
  };

  beforeEach(() => {
    vi.mocked(apolloClient.query).mockReset();
  });

  it("emits linked-entity-missing true when the linked entity is not found", async () => {
    vi.mocked(apolloClient.query).mockRejectedValue(notFoundError);
    const wrapper = await mountCell("PERS-274S72F");
    expect(wrapper.emitted("linked-entity-missing")?.at(-1)).toEqual([true]);
  });

  it("emits linked-entity-missing false when the linked entity exists", async () => {
    vi.mocked(apolloClient.query).mockResolvedValue({
      data: { Entity: { intialValues: { name: "Patterson, James" } } },
    } as any);
    const wrapper = await mountCell("PERS-D0RAP5H");
    expect(wrapper.emitted("linked-entity-missing")?.at(-1)).toEqual([false]);
  });

  it("does not treat other errors as a missing linked entity", async () => {
    vi.mocked(apolloClient.query).mockRejectedValue(serverError);
    const wrapper = await mountCell("PERS-D0RAP5H");
    expect(wrapper.emitted("linked-entity-missing")?.at(-1)).toEqual([false]);
  });
});

describe("AutocompleteRelationCell — open entity in modal", () => {
  const inputField = {
    type: InputFieldTypes.DropdownSingleselectRelations,
    isMetadataField: false,
    relationType: "ref_authors",
    entityType: "person",
    canOpenEntityInModal: true,
  } as InputField;

  const mountCell = async (
    modelValue: string | undefined,
    field: InputField = inputField,
  ) => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: { modelValue, inputField: field, formId: "form-1", disabled: true },
    });
    await flushPromises();
    return wrapper;
  };

  const openButton = (wrapper: ReturnType<typeof shallowMount>) =>
    wrapper.find('[data-testid="open-entity-in-modal"]');

  beforeEach(() => {
    mockOpenModal.mockReset();
    vi.mocked(apolloClient.query).mockReset();
    vi.mocked(apolloClient.query).mockResolvedValue({
      data: {
        Entity: {
          type: "corporation",
          intialValues: { name: "Uitgeverij X" },
        },
      },
    } as any);
  });

  it("shows the button for an existing entity", async () => {
    const wrapper = await mountCell("CORP-ABC123");
    expect(openButton(wrapper).exists()).toBe(true);
  });

  it("opens the existing entity in the detail modal with its own type", async () => {
    const wrapper = await mountCell("CORP-ABC123");
    await openButton(wrapper).trigger("click");
    expect(mockOpenModal).toHaveBeenCalledTimes(1);
    expect(mockOpenModal.mock.calls[0][0]).toBe("EntityDetailModal");
    expect(mockOpenModal.mock.calls[0].at(-1)).toEqual({
      entityId: "CORP-ABC123",
      entityType: "corporation",
    });
  });

  it("hides the button for a name that will become a new entity", async () => {
    const wrapper = await mountCell("Nieuwe auteur");
    expect(openButton(wrapper).exists()).toBe(false);
  });

  it("hides the button when the linked entity does not exist", async () => {
    vi.mocked(apolloClient.query).mockRejectedValue(notFoundError);
    const wrapper = await mountCell("PERS-GONE");
    expect(openButton(wrapper).exists()).toBe(false);
  });

  it("keeps the button after choosing another existing entity", async () => {
    const wrapper = await mountCell("CORP-ABC123");
    await wrapper
      .findComponent(BaseInputAutocomplete)
      .vm.$emit("update:modelValue", [
        { value: "CORP-NEW999", label: "Uitgeverij Y" },
      ]);
    await wrapper.setProps({ modelValue: "CORP-NEW999" });
    await flushPromises();

    expect(openButton(wrapper).exists()).toBe(true);
    await openButton(wrapper).trigger("click");
    expect(mockOpenModal.mock.calls[0].at(-1)).toEqual({
      entityId: "CORP-NEW999",
      entityType: "corporation",
    });
  });

  it("hides the button when the field does not allow it", async () => {
    const wrapper = await mountCell("CORP-ABC123", {
      ...inputField,
      canOpenEntityInModal: false,
    });
    expect(openButton(wrapper).exists()).toBe(false);
  });
});

describe("TableCellInputField — missing linked entity", () => {
  it("forwards linked-entity-missing from the relation cell", async () => {
    const wrapper = shallowMount(TableCellInputField, {
      props: {
        modelValue: "PERS-274S72F",
        subField: relationKeySubField,
        fieldKey: "relationValues.ref_authors[0].key",
        formId: "form-1",
      },
    });
    await wrapper
      .findComponent(AutocompleteRelationCell)
      .vm.$emit("linked-entity-missing", true);
    expect(wrapper.emitted("linked-entity-missing")?.at(-1)).toEqual([true]);
  });
});

describe("TableRowInputField — missing linked entity", () => {
  const item = {
    key: "PERS-274S72F",
    type: "ref_authors",
    metadata: [
      { key: "function_indication", value: "aut" },
      { key: "main_author", value: false },
    ],
  };

  const mountRow = () =>
    mount(
      {
        render: () =>
          h("div", [
            h(TableRowInputField, {
              rowIndex: 0,
              item,
              subFields: relationSubFields,
              formId: "form-1",
              parentFieldKey: "relationValues.ref_authors",
              relationType: "ref_authors",
              disabled: false,
            }),
          ]),
      },
      { global: { stubs: { TableCellInputField: true, BaseButtonNew: true } } },
    );

  const rowCells = (wrapper: ReturnType<typeof mountRow>) =>
    wrapper.findAll(":scope > div");

  it("shows the row while its linked entity exists", () => {
    const wrapper = mountRow();
    expect(rowCells(wrapper).every((cell) => cell.isVisible())).toBe(true);
  });

  it("hides the whole row once the relation cell reports a missing linked entity", async () => {
    const wrapper = mountRow();
    await wrapper
      .findAllComponents(TableCellInputField)[0]
      .vm.$emit("linked-entity-missing", true);
    expect(rowCells(wrapper).length).toBeGreaterThan(0);
    expect(rowCells(wrapper).some((cell) => cell.isVisible())).toBe(false);
  });

  it("disables the hidden row's cells so they never block saving", async () => {
    const wrapper = mountRow();
    await wrapper
      .findAllComponents(TableCellInputField)[0]
      .vm.$emit("linked-entity-missing", true);
    const cells = wrapper.findAllComponents(TableCellInputField);
    expect(cells.every((cell) => cell.props("disabled") === true)).toBe(true);
  });
});

// ─── Rows with several matching candidates ────────────────────────────────────

const candidateListSubField: SubField = {
  ...makeSubField(
    "candidates",
    "metadata.labels.candidates",
    InputFieldTypes.Text,
    true,
    [],
    true,
  ),
  isCandidateList: true,
};

describe("TableRowInputField — candidates", () => {
  const subFields = [relationKeySubField, functionSubField, candidateListSubField];

  const mountRow = (key: string, candidates: unknown) =>
    mount(
      {
        render: () =>
          h("div", [
            h(TableRowInputField, {
              rowIndex: 0,
              item: {
                key,
                type: "ref_authors",
                metadata: [
                  { key: "function_indication", value: "aut" },
                  { key: "candidates", value: candidates },
                ],
              },
              subFields,
              formId: "form-1",
              parentFieldKey: "relationValues.ref_authors",
              relationType: "ref_authors",
            }),
          ]),
      },
      { global: { stubs: { TableCellInputField: true, BaseButtonNew: true } } },
    );

  it("passes the candidate ids to the relation key cell while it is unresolved", () => {
    const cells = mountRow("King, Stephen", ["PERS-1", "PERS-2"]).findAllComponents(
      TableCellInputField,
    );
    expect(cells[0].props("candidateIds")).toEqual(["PERS-1", "PERS-2"]);
    expect(cells[1].props("candidateIds")).toBeUndefined();
  });

  it("drops the candidates once the row points at an entity", () => {
    const cells = mountRow("PERS-2", ["PERS-1", "PERS-2"]).findAllComponents(
      TableCellInputField,
    );
    expect(cells[0].props("candidateIds")).toBeUndefined();
  });

  it("has no candidates when the candidate list is empty", () => {
    const cells = mountRow("Di Giorgio", "").findAllComponents(TableCellInputField);
    expect(cells[0].props("candidateIds")).toBeUndefined();
  });
});

describe("TableCellInputField — candidates", () => {
  beforeEach(() => {
    vi.mocked(useField).mockClear();
  });

  const mountCell = (candidateIds?: string[]) =>
    shallowMount(TableCellInputField, {
      props: {
        modelValue: "King, Stephen",
        subField: relationKeySubField,
        fieldKey: "relationValues.ref_authors[0].key",
        formId: "form-1",
        candidateIds,
      },
    });

  const rules = () => (vi.mocked(useField).mock.calls[0][1] as any).value;

  it("forwards the candidate ids to the relation cell", () => {
    const wrapper = mountCell(["PERS-1", "PERS-2"]);
    expect(
      wrapper.findComponent(AutocompleteRelationCell).props("candidateIds"),
    ).toEqual(["PERS-1", "PERS-2"]);
  });

  it("blocks saving until an entity is chosen", () => {
    mountCell(["PERS-1", "PERS-2"]);
    expect(rules()("King, Stephen")).toBe("autocomplete.choose-candidate");
    expect(rules()("PERS-2")).toBe(true);
  });

  it("leaves the message to the candidate warning instead of repeating it", async () => {
    vi.mocked(useField).mockReturnValueOnce({
      value: ref("King, Stephen"),
      validate: () => {},
      errorMessage: ref("autocomplete.choose-candidate"),
    } as any);
    const wrapper = mountCell(["PERS-1", "PERS-2"]);
    expect(wrapper.find('[data-testid="inputfield-error"]').exists()).toBe(false);
  });

  it("keeps the configured rules without candidates", () => {
    mountCell();
    expect(rules()).toBe("no_xss");
  });
});

describe("AutocompleteRelationCell — candidates", () => {
  const inputField = {
    type: InputFieldTypes.DropdownSingleselectRelations,
    isMetadataField: false,
    relationType: "ref_authors",
    entityType: "person",
  } as InputField;

  const lastDropdownHelper = async () => {
    const { useGetDropdownOptions } = await import(
      "@/composables/useGetDropdownOptions"
    );
    return vi.mocked(useGetDropdownOptions).mock.results.at(-1)!.value;
  };

  const mountCell = async (candidateIds?: string[]) => {
    const wrapper = shallowMount(AutocompleteRelationCell, {
      props: {
        modelValue: "King, Stephen",
        inputField,
        formId: "form-1",
        candidateIds,
      },
    });
    await flushPromises();
    return wrapper;
  };

  beforeEach(() => {
    mockEntityDropdownOptions.value = [
      { value: "PERS-1", label: "King, Stephen", secondaryLabel: "1947-" },
      { value: "PERS-9", label: "King, Stephen R." },
      { value: "PERS-2", label: "King, Stephen", secondaryLabel: "1958-" },
    ];
  });

  it("searches the row label and offers only the candidates", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    const helper = await lastDropdownHelper();

    expect(helper.getAutocompleteOptions).toHaveBeenCalledWith("King, Stephen");
    expect(
      (wrapper.findComponent(BaseInputAutocomplete).props("options") as any[]).map(
        (option) => option.value,
      ),
    ).toEqual(["PERS-1", "PERS-2"]);
  });

  it("shows a warning while unresolved", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    expect(wrapper.find('[data-testid="candidate-warning"]').text()).toBe(
      "autocomplete.choose-candidate",
    );
  });

  it("offers every option again once the user searches", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    await wrapper.findComponent(BaseInputAutocomplete).vm.$emit("search-change", "King");

    expect(
      (wrapper.findComponent(BaseInputAutocomplete).props("options") as any[]).length,
    ).toBe(3);
  });

  it("keeps offering the candidates when the search is cleared", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    const helper = await lastDropdownHelper();
    const autocomplete = wrapper.findComponent(BaseInputAutocomplete);
    await autocomplete.vm.$emit("search-change", "King");
    await autocomplete.vm.$emit("search-change", "");

    expect(
      (autocomplete.props("options") as any[]).map((option) => option.value),
    ).toEqual(["PERS-1", "PERS-2"]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(helper.getAutocompleteOptions).toHaveBeenLastCalledWith("King, Stephen");
  });

  it("keeps searching the original label after the value is cleared", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    const helper = await lastDropdownHelper();
    await wrapper.setProps({ modelValue: undefined });
    await wrapper.findComponent(BaseInputAutocomplete).vm.$emit("search-change", "");
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(helper.getAutocompleteOptions).toHaveBeenLastCalledWith("King, Stephen");
    expect(wrapper.find('[data-testid="candidate-warning"]').exists()).toBe(true);
  });

  it("lets a click on the selected value open the candidate list", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    expect(
      wrapper.findComponent(BaseInputAutocomplete).props("replaceOnTagClick"),
    ).toBe(true);
  });

  it("keeps the normal click behaviour once an entity is chosen", async () => {
    const wrapper = await mountCell(["PERS-1", "PERS-2"]);
    await wrapper.setProps({ modelValue: "PERS-1" });
    expect(
      wrapper.findComponent(BaseInputAutocomplete).props("replaceOnTagClick"),
    ).toBe(false);
  });

  it("has no warning and no candidate search without candidates", async () => {
    const wrapper = await mountCell();
    const helper = await lastDropdownHelper();

    expect(wrapper.find('[data-testid="candidate-warning"]').exists()).toBe(false);
    expect(helper.getAutocompleteOptions).not.toHaveBeenCalled();
  });
});
