import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { computed, defineComponent, h, nextTick, provide, ref } from "vue";
import { useField, useForm, defineRule } from "vee-validate";

vi.mock("@/main", () => ({
  i18n: {
    global: {
      t: (key: string) => key,
    },
  },
  typeUrlMapping: {
    mapping: {},
    reverseMapping: {},
  },
  apolloClient: {
    query: vi.fn().mockResolvedValue({ data: {} }),
  },
  auth: {
    isAuthenticated: ref(true),
  },
}));

const loadDocumentMock = vi.fn().mockResolvedValue({ kind: "Document" });

const scopedSave = vi.hoisted(() => ({ saveScope: vi.fn() }));
vi.mock("@/composables/useScopedSave", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/composables/useScopedSave")>()),
  saveScope: scopedSave.saveScope,
}));
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: loadDocumentMock }),
}));

import MetadataWrapper from "../MetadataWrapper.vue";
import MetadataMaskedValue from "../MetadataMaskedValue.vue";
import { InputFieldTypes, TypeModals } from "@/generated-types/queries";
import { useBaseModal } from "@/composables/useBaseModal";
import { useFormHelper } from "@/composables/useFormHelper";
import { useEditMode } from "@/composables/useEdit";
import { useEditScope } from "@/composables/useEditScope";
import { SAVED_FLASH_MS, provideSavedFlash } from "@/composables/useSavedFlash";
import {
  copyFromParentContextKey,
  type CopyFromParentContext,
} from "@/composables/useCopyFromParent";

const uniconStub = {
  template: "<div></div>",
  props: ["height", "name"],
};

const baseTooltipStub = {
  template: '<div><slot name="activator" :on="{}" /><slot /></div>',
};

const editStub = {
  template: '<div data-testid="metadata-edit-stub"></div>',
  props: [
    "fieldKey",
    "value",
    "field",
    "hiddenField",
    "formId",
    "formFlow",
    "unit",
    "linkText",
    "isMetadataOnRelation",
    "isRootdataOnRelation",
    "error",
    "relationFilter",
    "showErrors",
    "copyValueFromParent",
    "extractValueFromParent",
    "fieldIsValid",
    "isFieldRequired",
    "repeatablePanelConfig",
    "disabled",
    "defaultValue",
  ],
};

// useFieldLock resolves a field as locked when its key is present in the
// entity form's intialValues.lockedProperties. The harness below registers
// "title" as locked so metadata keyed "title" reliably resolves to locked.
const buildProps = (key: string, isEdit: boolean) => ({
  formId: "MW-TEST",
  isEdit,
  baseLibraryMode: "normalBaseLibrary",
  formFlow: "edit" as const,
  showErrors: false,
  metadata: {
    key,
    label: "metadata.labels.test",
    value: "hello",
    __typename: "PanelMetaData",
    inputField: {
      type: InputFieldTypes.Text,
      options: [],
      __typename: "InputField",
    },
  },
});

// What EntityForm provides; onSaved hands the saved entity back to the page.
const entityFormData = { onSaved: vi.fn() };
// The panel around the row: its header flashes the saved check.
const panelFlash = vi.fn();
// Entities handed to the relation search from the picker ("Blader…").
const relationPicks = vi.fn();
const relationCreates = vi.fn();

const mountWrapper = async (
  props: ReturnType<typeof buildProps>,
  copyContext?: CopyFromParentContext,
  relationValues: Record<string, unknown[]> = {},
  extraProvide: Record<string, unknown> = {},
) => {
  const Harness = defineComponent({
    setup() {
      const form = useForm({
        initialValues: {
          intialValues: { lockedProperties: ["title"] },
          relationValues,
        },
      });
      useFormHelper().addForm(props.formId, form);
      defineRule("no_xss", () => true);
      provide("entityFormData", entityFormData);
      provideSavedFlash(panelFlash);
      return () => h(MetadataWrapper, props as any);
    },
  });

  const wrapper = mount(Harness, {
    global: {
      provide: {
        ...(copyContext
          ? { [copyFromParentContextKey as unknown as symbol]: copyContext }
          : {}),
        ...extraProvide,
      },
      stubs: {
        ImageViewer: true,
        unicon: uniconStub,
        BaseTooltip: baseTooltipStub,
        "base-tooltip": baseTooltipStub,
        EntityElementMetadataEdit: editStub,
        "entity-element-metadata-edit": editStub,
        MultilingualLocaleSelector: true,
        BaseVirtualKeyboard: true,
        MetadataTruncatedText: { template: "<div><slot /></div>" },
        MetadataFormatter: true,
        TableInputField: {
          name: "TableInputField",
          props: [
            "modelValue",
            "subFields",
            "formId",
            "parentFieldKey",
            "relationType",
            "disabled",
            "isFlowRelationValues",
          ],
          template: "<div data-cy='table-stub'></div>",
        },
        ViewModesAutocompleteRelations: {
          name: "ViewModesAutocompleteRelations",
          props: [
            "editing",
            "mode",
            "formId",
            "relationType",
            "selectType",
            "disabled",
            "isReadOnly",
          ],
          template:
            "<div data-cy='relations-stub'><span class='multiselect-tag' data-tag-link data-cy='relation-chip'>Maker<span data-tag-input data-cy='relation-chip-input'><input disabled /></span></span><span class='multiselect-tag' data-cy='relation-chip-plain'>Uitgever</span></div>",
          methods: {
            addPicked: (options: unknown) => relationPicks(options),
            createFromLabel: (label: unknown) => relationCreates(label),
          },
        },
        RelationPickerModal: {
          name: "RelationPickerModal",
          props: ["acceptedType", "relationConfig", "single", "canCreate"],
          emits: ["picked", "create"],
          template: "<div data-cy='relation-picker-stub'></div>",
        },
        ViewModesAutocompleteMetadata: true,
        BaseCopyToClipboard: true,
        MetadataValueTooltip: true,
        EntityElementMetadata: { template: "<span>value</span>" },
        InlineFieldEditor: {
          name: "InlineFieldEditor",
          props: [
            "type",
            "modelValue",
            "label",
            "options",
            "required",
            "saving",
            "errorMessage",
            "mask",
            "maskTokens",
            "addsUrlScheme",
            "dirty",
          ],
          emits: ["save", "cancel", "dirty-change", "draft-change"],
          methods: { setDraft: inlineSetDraft },
          template:
            "<div data-cy='inline-editor-stub'><slot name='input' /></div>",
        },
      },
    },
  });

  await nextTick();
  await nextTick();
  return wrapper;
};

describe("MetadataWrapper — locked field rendering", () => {
  it("renders the editable field when the field is not locked", async () => {
    const wrapper = await mountWrapper(buildProps("unlocked_key", true));

    expect(wrapper.find('[data-testid="metadata-edit-stub"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-testid="locked-field-indicator"]').exists(),
    ).toBe(false);
  });

  it("falls back to the read-only view with a lock indicator when the field is locked while editing", async () => {
    const wrapper = await mountWrapper(buildProps("title", true));

    expect(wrapper.find('[data-testid="metadata-edit-stub"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="locked-field-indicator"]').exists(),
    ).toBe(true);
  });

  it("tints the read-only view container's background when locked", async () => {
    const wrapper = await mountWrapper(buildProps("title", true));

    const container = wrapper.find(
      '[data-testid="locked-field-view-container"]',
    );
    expect(container.classes()).toContain("bg-background-normal/70");
  });

  it("does not tint the view container when the field is not locked", async () => {
    const wrapper = await mountWrapper(buildProps("unlocked_key", false));

    const container = wrapper.find(
      '[data-testid="locked-field-view-container"]',
    );
    expect(container.classes()).not.toContain("bg-background-normal/70");
  });

  it("adds the locked-field hook class that overrides the autocomplete's own white background", async () => {
    const wrapper = await mountWrapper(buildProps("title", true));

    const container = wrapper.find(
      '[data-testid="locked-field-view-container"]',
    );
    expect(container.classes()).toContain("locked-field");
  });

  it("does not add the locked-field hook class when the field is not locked", async () => {
    const wrapper = await mountWrapper(buildProps("unlocked_key", false));

    const container = wrapper.find(
      '[data-testid="locked-field-view-container"]',
    );
    expect(container.classes()).not.toContain("locked-field");
  });

  it("never applies an element-opacity utility to the view container, so text stays fully legible", async () => {
    const wrapper = await mountWrapper(buildProps("title", true));

    const container = wrapper.find(
      '[data-testid="locked-field-view-container"]',
    );
    expect(container.classes().some((c) => /^opacity-/.test(c))).toBe(false);
  });

  it("still shows the lock indicator and background tint when merely viewing (not editing) a lockable field", async () => {
    const wrapper = await mountWrapper(buildProps("title", false));

    expect(
      wrapper.find('[data-testid="locked-field-indicator"]').exists(),
    ).toBe(true);
    const container = wrapper.find(
      '[data-testid="locked-field-view-container"]',
    );
    expect(container.classes()).toContain("bg-background-normal/70");
  });
});

// tooltip.md: light text on the inverted surface. The value component sets its
// own secondary ink, which was dark on dark.
describe("MetadataWrapper — full-value tooltip", () => {
  it("shows the value in the tooltip's own light ink", async () => {
    const wrapper = await mountWrapper(buildProps("unlocked_key", false));
    const tooltipValue = wrapper.find('[data-cy="field-value-tooltip"]');

    expect(tooltipValue.classes()).toContain("!text-inherit");
    expect(tooltipValue.classes()).not.toContain("text-text-placeholder");
  });
});

describe("MetadataWrapper — copy-from-parent button layout", () => {
  const copy = vi.fn();
  const context: CopyFromParentContext = {
    buttonFor: () => ({ label: "bulk-operations.copy-title-from-work", copy }),
  };

  it("renders the copy button when the form provides one for this field", async () => {
    const wrapper = await mountWrapper(buildProps("subtitle", true), context);

    expect(wrapper.find('[data-cy="copy-from-parent"]').exists()).toBe(true);
  });

  it("renders no copy button when the form provides none", async () => {
    const wrapper = await mountWrapper(buildProps("subtitle", true), {
      buttonFor: () => undefined,
    });

    expect(wrapper.find('[data-cy="copy-from-parent"]').exists()).toBe(false);
  });

  it("renders no copy button outside edit mode", async () => {
    const wrapper = await mountWrapper(buildProps("subtitle", false), context);

    expect(wrapper.find('[data-cy="copy-from-parent"]').exists()).toBe(false);
  });

  it("wraps the button in a width-owning container so it cannot take the whole row", async () => {
    // BaseButtonNew's root <button> hard-codes w-full, so as a direct flex child it
    // resolves to 100% of the row and squeezes the input to nothing. It has to sit
    // in a shrink-to-fit wrapper, the same way BulkEditClearFieldButton does.
    const wrapper = await mountWrapper(buildProps("subtitle", true), context);

    const action = wrapper.find('[data-testid="copy-from-parent-action"]');
    expect(action.exists()).toBe(true);
    expect(action.classes()).toContain("shrink-0");
    expect(action.classes()).toContain("w-fit");
    expect(
      wrapper.find('[data-cy="copy-from-parent"]').element.parentElement,
    ).toBe(action.element);
  });

  it("forces the label to stay visible - the button has no icon to fall back on", async () => {
    // BaseButtonNew hides its label in narrow containers unless forceShowLabel is
    // set; with no icon configured that would render an empty box.
    const wrapper = await mountWrapper(buildProps("subtitle", true), context);

    expect(
      wrapper.findComponent({ name: "BaseButtonNew" }).props("forceShowLabel"),
    ).toBe(true);
  });

  it("copies through the provided context when clicked", async () => {
    const wrapper = await mountWrapper(buildProps("subtitle", true), context);
    await wrapper.find('[data-cy="copy-from-parent"]').trigger("click");

    expect(copy).toHaveBeenCalled();
  });
});

describe("MetadataWrapper — masked field delegation", () => {
  const buildMaskedProps = (extra: Record<string, unknown> = {}) => ({
    ...buildProps("_key", false),
    metadata: {
      key: "_key",
      label: "metadata.labels.test",
      value: "elk_secret",
      masked: true,
      copyToClipboard: true,
      __typename: "PanelMetaData",
      inputField: {
        type: InputFieldTypes.Text,
        options: [],
        __typename: "InputField",
      },
      ...extra,
    },
  });

  it("hands a masked field to MetadataMaskedValue with the reveal config", async () => {
    const wrapper = await mountWrapper(
      buildMaskedProps({ revealQuery: "GetTokenSecret" }) as any,
    );

    const masked = wrapper.findComponent(MetadataMaskedValue);
    expect(masked.exists()).toBe(true);
    expect(masked.props()).toMatchObject({
      metadataKey: "_key",
      revealQuery: "GetTokenSecret",
      entityId: "MW-TEST",
      copyToClipboard: true,
    });
  });

  it("does not render its own copy button for a masked field", async () => {
    const wrapper = await mountWrapper(buildMaskedProps() as any);

    // the masked component owns copying, so the value is never exposed twice
    expect(wrapper.findComponent(MetadataMaskedValue).exists()).toBe(true);
    expect(wrapper.text()).not.toContain("elk_secret");
  });

  it("leaves ordinary fields on the normal render path", async () => {
    const wrapper = await mountWrapper(buildProps("plain_key", false));

    expect(wrapper.findComponent(MetadataMaskedValue).exists()).toBe(false);
  });
});

describe("MetadataWrapper — in-place editing affordance", () => {
  const editableProps = (key = "year", type = InputFieldTypes.Text) => {
    const props = buildProps(key, false);
    props.metadata.inputField.type = type;
    return props;
  };

  const allowUpdate = (canUpdate: boolean) =>
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate,
      canDelete: false,
    });

  const fieldValue = async (props = editableProps()) =>
    (await mountWrapper(props)).find('[data-cy="field-value"]');

  beforeEach(() => {
    allowUpdate(true);
    useEditScope().release("MW-TEST:year");
  });

  it("makes an editable value a button named after its field", async () => {
    const value = await fieldValue();
    expect(value.attributes("role")).toBe("button");
    expect(value.attributes("tabindex")).toBe("0");
    expect(value.attributes("aria-label")).toBe("metadata.labels.test, edit");
  });

  it("leaves an unlabelled value named by its content, not by ', edit'", async () => {
    const props = editableProps();
    props.metadata.label = "";
    const value = await fieldValue(props);
    expect(value.attributes("role")).toBe("button");
    expect(value.attributes("aria-label")).toBeUndefined();
  });

  it("pads the hover wash while keeping the text aligned with the label", async () => {
    expect((await fieldValue()).classes()).toEqual(
      expect.arrayContaining([
        "px-(--field-value-pad-x)",
        "-mx-(--field-value-pad-x)",
      ]),
    );
  });

  it("pads the hover wash above and below too, without moving the value", async () => {
    expect((await fieldValue()).classes()).toEqual(
      expect.arrayContaining([
        "py-(--field-value-pad-y)",
        "-my-(--field-value-pad-y)",
      ]),
    );
  });

  it("keeps the label clear of the hover wash and focus ring", async () => {
    const wrapper = await mountWrapper(editableProps());
    expect(wrapper.find('[data-cy="field-label-row"]').classes()).toContain(
      "mb-(--field-label-gap)",
    );
  });

  it("adds no label gap above a value without a label (a panel-header status)", async () => {
    const props = editableProps();
    const wrapper = await mountWrapper({
      ...props,
      metadata: { ...props.metadata, label: undefined },
    } as any);
    expect(wrapper.find('[data-cy="field-label-row"]').classes()).not.toContain(
      "mb-(--field-label-gap)",
    );
  });

  it("gives every value row the same minimum height, editable or not", async () => {
    expect((await fieldValue()).classes()).toContain(
      "min-h-(--field-value-min-height)",
    );
    const props = editableProps();
    (props.metadata as any).readOnly = true;
    expect((await fieldValue(props)).classes()).toContain(
      "min-h-(--field-value-min-height)",
    );
  });

  it("washes the whole value on hover", async () => {
    expect((await fieldValue()).classes()).toContain(
      "hover:bg-surface-editable-hover",
    );
  });

  it("underlines the value text itself, without rounded corners", async () => {
    const wrapper = await mountWrapper(editableProps());
    const text = wrapper.find('[data-cy="field-value-text"]');
    expect(text.classes()).toEqual(
      expect.arrayContaining([
        "border-b",
        "border-dashed",
        "border-border-dashed",
      ]),
    );
    expect(text.classes().some((c) => c.startsWith("rounded"))).toBe(false);
    expect(wrapper.find('[data-cy="field-value"]').classes()).not.toContain(
      "border-b",
    );
  });

  it.each([[""], [null], [[]]])(
    "does not underline an empty value (%j), which shows 'Geen waarde'",
    async (empty) => {
      const props = editableProps();
      (props.metadata as any).value = empty;
      const text = (await mountWrapper(props)).find(
        '[data-cy="field-value-text"]',
      );
      expect(text.classes()).not.toContain("border-dashed");
    },
  );

  it("does not underline a read-only value", async () => {
    const props = editableProps();
    (props.metadata as any).readOnly = true;
    const text = (await mountWrapper(props)).find(
      '[data-cy="field-value-text"]',
    );
    expect(text.classes()).not.toContain("border-dashed");
  });

  it("always shows the pencil on an editable value, not only on hover", async () => {
    const pencil = (await mountWrapper(editableProps())).find(
      '[data-cy="field-edit-pencil"]',
    );
    expect(pencil.exists()).toBe(true);
    expect(pencil.attributes("aria-hidden")).toBe("true");
    expect(pencil.classes().some((c) => c.includes("opacity-0"))).toBe(false);
    expect(pencil.classes()).toContain("text-text-subtle");
  });

  it("opens the field's edit scope on click", async () => {
    await (await fieldValue()).trigger("click");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(true);
  });

  it("opens the field's edit scope with Enter", async () => {
    await (await fieldValue()).trigger("keydown", { key: "Enter" });
    expect(useEditScope().isActive("MW-TEST:year")).toBe(true);
  });

  it("is editable when the field config arrives without a __typename", async () => {
    const props = editableProps();
    delete (props.metadata as any).__typename;
    expect((await fieldValue(props)).attributes("role")).toBe("button");
  });

  it("is plain text for metadata on a relation", async () => {
    const props = editableProps();
    (props.metadata as any).__typename = "PanelRelationMetaData";
    expect((await fieldValue(props)).attributes("role")).toBeUndefined();
  });

  it("opens the scope when clicking a value whose display stops click events", async () => {
    const props = editableProps(
      "year",
      InputFieldTypes.DropdownSingleselectMetadata,
    );
    (props.metadata.inputField as any).options = [
      { label: "Nieuw", value: "new" },
    ];
    (props.metadata as any).unit = "text";
    const wrapper = await mountWrapper(props);
    const display = wrapper.find("view-modes-autocomplete-metadata-stub");
    expect(display.exists()).toBe(true);
    await display.trigger("click");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(true);
  });

  it("is plain text for a read-only field", async () => {
    const props = editableProps();
    (props.metadata as any).readOnly = true;
    expect((await fieldValue(props)).attributes("role")).toBeUndefined();
  });

  it("is plain text when the user may not update the entity", async () => {
    allowUpdate(false);
    expect((await fieldValue()).attributes("role")).toBeUndefined();
  });

  it("is plain text for a locked field", async () => {
    expect(
      (await fieldValue(editableProps("title"))).attributes("role"),
    ).toBeUndefined();
  });

  it("is plain text for a field type without an inline editor yet", async () => {
    expect(
      (
        await fieldValue(editableProps("year", InputFieldTypes.FileUpload))
      ).attributes("role"),
    ).toBeUndefined();
  });

  it("releases its edit scope when the field goes away with the editor open", async () => {
    const wrapper = await mountWrapper(editableProps());
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(true);
    wrapper.unmount();
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });

  it("leaves a click on the copy button to the copy button", async () => {
    const props = editableProps();
    (props.metadata as any).copyToClipboard = true;
    const wrapper = await mountWrapper(props);
    await wrapper.find("base-copy-to-clipboard-stub").trigger("click");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });

  it("always shows the copy button, like the pencil", async () => {
    const props = editableProps();
    (props.metadata as any).copyToClipboard = true;
    const copy = (await mountWrapper(props)).find(
      "base-copy-to-clipboard-stub",
    );
    expect(copy.classes().some((c) => c.includes("opacity"))).toBe(false);
  });

  it("doesn't block Enter on a value that can't be edited (its links still work)", async () => {
    allowUpdate(false);
    const value = await fieldValue();
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    value.element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it("doesn't take Enter from a link inside an editable value", async () => {
    const value = await fieldValue();
    const link = document.createElement("a");
    link.href = "/elsewhere";
    value.element.appendChild(link);
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });

  it("does not open a scope for a read-only value", async () => {
    allowUpdate(false);
    await (await fieldValue()).trigger("click");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });
});

const inlineSetDraft = vi.fn();

describe("MetadataWrapper — inline editing", () => {
  const props = () => {
    const p = buildProps("year", false);
    p.metadata.inputField.type = InputFieldTypes.Text;
    return p;
  };

  const openEditor = async () => {
    const wrapper = await mountWrapper(props());
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    return wrapper;
  };
  const inlineEditor = (wrapper: any) =>
    wrapper.findComponent({ name: "InlineFieldEditor" });

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:year");
  });

  it("swaps the value for the inline editor with the current value", async () => {
    const wrapper = await openEditor();
    expect(inlineEditor(wrapper).props("modelValue")).toBe("hello");
    expect(inlineEditor(wrapper).props("type")).toBe(InputFieldTypes.Text);
    expect(wrapper.find('[data-cy="field-value"]').exists()).toBe(false);
  });

  describe("virtual keyboard by the label", () => {
    const layouts = { Semitic: { default: ["ā"], shift: ["Ā"] } };
    const openWithKeyboard = async () => {
      const p = props();
      (p.metadata.inputField as any).virtualKeyboardConfig = { layouts };
      const wrapper = await mountWrapper(p);
      await wrapper.find('[data-cy="field-value"]').trigger("click");
      return wrapper;
    };
    const keyboard = (wrapper: any) =>
      wrapper.findComponent({ name: "BaseVirtualKeyboard" });

    it("is offered while editing in place, on the inline draft", async () => {
      const wrapper = await openWithKeyboard();
      expect(keyboard(wrapper).exists()).toBe(true);
      expect(keyboard(wrapper).props("layouts")).toEqual(layouts);
      expect(keyboard(wrapper).props("input")).toBe("hello");
      inlineEditor(wrapper).vm.$emit("draft-change", "hellō");
      await nextTick();
      expect(keyboard(wrapper).props("input")).toBe("hellō");
    });

    it("types into the inline editor's draft", async () => {
      inlineSetDraft.mockReset();
      const wrapper = await openWithKeyboard();
      keyboard(wrapper).vm.$emit("onChange", "helloā");
      expect(inlineSetDraft).toHaveBeenCalledWith("helloā");
    });

    it("is not offered while only reading", async () => {
      const p = props();
      (p.metadata.inputField as any).virtualKeyboardConfig = { layouts };
      const wrapper = await mountWrapper(p);
      expect(keyboard(wrapper).exists()).toBe(false);
    });
  });

  it("saves only the edited key", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(scopedSave.saveScope).toHaveBeenCalledWith({
      entityId: "MW-TEST",
      collection: "entities",
      formInput: {
        metadata: [{ key: "year", value: "2020" }],
        relations: [],
        updateOnlyRelations: false,
      },
    });
  });

  it("hands the saved entity back to the page", async () => {
    entityFormData.onSaved.mockClear();
    scopedSave.saveScope.mockResolvedValue({
      id: "MW-TEST",
      intialValues: { year: "2020" },
    });
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(entityFormData.onSaved).toHaveBeenCalledWith({
      id: "MW-TEST",
      intialValues: { year: "2020" },
    });
  });

  it("saves a single choice as a list when the field asks for one", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const p = props();
    (p.metadata.inputField as any).valueAsList = true;
    const wrapper = await mountWrapper(p);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
      { key: "year", value: ["2020"] },
    ]);
  });

  it("closes the editor and announces the save", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(inlineEditor(wrapper).exists()).toBe(false);
    expect(wrapper.find('[role="status"]').text()).toBe("Saved");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });

  it("swaps the pencil for a saved check for 2s and flashes the panel", async () => {
    vi.useFakeTimers();
    panelFlash.mockClear();
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(wrapper.find('[data-cy="field-saved-check"]').exists()).toBe(true);
    expect(wrapper.find('[data-cy="field-edit-pencil"]').exists()).toBe(false);
    expect(panelFlash).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SAVED_FLASH_MS);
    await flushPromises();
    expect(wrapper.find('[data-cy="field-saved-check"]').exists()).toBe(false);
    vi.useRealTimers();
  });

  it("shows no saved check when the save fails", async () => {
    panelFlash.mockClear();
    scopedSave.saveScope.mockRejectedValue(new Error("no"));
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(wrapper.find('[data-cy="field-saved-check"]').exists()).toBe(false);
    expect(panelFlash).not.toHaveBeenCalled();
  });

  describe("opening another field", () => {
    const changeTo = async (wrapper: any, value: string) => {
      inlineEditor(wrapper).vm.$emit("draft-change", value);
      inlineEditor(wrapper).vm.$emit("dirty-change", true);
      await nextTick();
    };
    const openOther = () =>
      useEditScope().requestOpen({ id: "MW-TEST:other", isDirty: () => false });

    afterEach(() => useEditScope().release("MW-TEST:other"));

    it("saves the changed field first, then opens the other one", async () => {
      scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
      const wrapper = await openEditor();
      await changeTo(wrapper, "2020");
      expect(await openOther()).toBe(true);
      await flushPromises();
      expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
        { key: "year", value: "2020" },
      ]);
      expect(inlineEditor(wrapper).exists()).toBe(false);
      expect(useEditScope().isActive("MW-TEST:other")).toBe(true);
    });

    it("saves once when leaving the editor and opening the other field go together", async () => {
      scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
      const wrapper = await openEditor();
      await changeTo(wrapper, "2020");
      inlineEditor(wrapper).vm.$emit("save", "2020");
      await openOther();
      await flushPromises();
      expect(scopedSave.saveScope).toHaveBeenCalledTimes(1);
    });

    it("keeps the changed field open, with its error, when its save fails", async () => {
      scopedSave.saveScope.mockRejectedValue(new Error("server says no"));
      const wrapper = await openEditor();
      await changeTo(wrapper, "2020");
      expect(await openOther()).toBe(false);
      await flushPromises();
      expect(inlineEditor(wrapper).props("errorMessage")).toBe(
        "Saving failed, try again",
      );
      expect(useEditScope().isActive("MW-TEST:year")).toBe(true);
    });
  });

  it("keeps the editor open with an error when the save fails", async () => {
    scopedSave.saveScope.mockRejectedValue(new Error("server says no"));
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("save", "2020");
    await flushPromises();
    expect(inlineEditor(wrapper).exists()).toBe(true);
    expect(inlineEditor(wrapper).props("errorMessage")).toBe(
      "Saving failed, try again",
    );
  });

  it("does not save a value that fails the field's validation", async () => {
    defineRule(
      "regex",
      (value: string, [pattern]: string[]) =>
        new RegExp(pattern).test(value ?? "") || "Invalid format",
    );
    const p = props();
    (p.metadata.inputField as any).validation = {
      value: ["regex:/^[0-9]{4}$/"],
    };
    const wrapper = await mountWrapper(p);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    inlineEditor(wrapper).vm.$emit("save", "123456");
    await flushPromises();
    expect(scopedSave.saveScope).not.toHaveBeenCalled();
    expect(inlineEditor(wrapper).exists()).toBe(true);
    expect(inlineEditor(wrapper).props("errorMessage")).toBeTruthy();
  });

  it("shows the field's own validation message instead of the generic one", async () => {
    defineRule(
      "regex",
      (value: string, [pattern]: string[]) =>
        new RegExp(pattern).test(value ?? "") || "Invalid format",
    );
    const p = props();
    (p.metadata.inputField as any).validation = {
      value: ["regex:/^[0-9]{4}$/"],
      fastValidationMessage: "metadata.validation.year",
    };
    const wrapper = await mountWrapper(p);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    inlineEditor(wrapper).vm.$emit("save", "123456");
    await flushPromises();
    expect(inlineEditor(wrapper).props("errorMessage")).toBe(
      "metadata.validation.year",
    );
  });

  it("hands the field's input mask to the inline editor", async () => {
    const p = props();
    (p.metadata.inputField as any).validation = {
      value: [],
      mask: "####:X",
      maskTokens: "X:[0-9]:multiple",
    };
    const wrapper = await mountWrapper(p);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    expect(inlineEditor(wrapper).props("mask")).toBe("####:X");
    expect(inlineEditor(wrapper).props("maskTokens")).toBe("X:[0-9]:multiple");
  });

  it("lets the inline editor add https:// to a field with the url rule", async () => {
    defineRule("url", () => true);
    const p = props();
    (p.metadata.inputField as any).validation = { value: ["url"] };
    const wrapper = await mountWrapper(p);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    expect(inlineEditor(wrapper).props("addsUrlScheme")).toBe(true);
  });

  it("closes without saving on cancel", async () => {
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("cancel");
    await flushPromises();
    expect(inlineEditor(wrapper).exists()).toBe(false);
    expect(scopedSave.saveScope).not.toHaveBeenCalled();
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });

  it("reports unsaved changes while the editor holds a changed draft", async () => {
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("dirty-change", true);
    await flushPromises();
    expect(useEditScope().hasUnsavedChanges.value).toBe(true);
  });
});

describe("MetadataWrapper — leaving with an open editor", () => {
  const openEditor = async () => {
    const p = buildProps("year", false);
    const wrapper = await mountWrapper(p);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    return wrapper;
  };
  const inlineEditor = (wrapper: any) =>
    wrapper.findComponent({ name: "InlineFieldEditor" });

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:year");
  });

  it("saves the typed draft when the leave prompt asks to save", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("draft-change", "2021");
    inlineEditor(wrapper).vm.$emit("dirty-change", true);
    expect(await useEditScope().saveActive()).toBe(true);
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
      { key: "year", value: "2021" },
    ]);
  });

  it("reports a failed save so the user stays on the page", async () => {
    scopedSave.saveScope.mockRejectedValue(new Error("no"));
    const wrapper = await openEditor();
    inlineEditor(wrapper).vm.$emit("draft-change", "2021");
    inlineEditor(wrapper).vm.$emit("dirty-change", true);
    expect(await useEditScope().saveActive()).toBe(false);
    useEditScope().release("MW-TEST:year");
  });
});

describe("MetadataWrapper — checkbox toggle", () => {
  const props = (value: unknown = false) => {
    const p = buildProps("year", false);
    p.metadata.inputField.type = InputFieldTypes.Checkbox;
    (p.metadata as any).value = value;
    return p;
  };
  const fieldValue = (wrapper: any) => wrapper.find('[data-cy="field-value"]');
  const toggle = async (wrapper: any) => {
    await fieldValue(wrapper).trigger("click");
    await flushPromises();
  };

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:year");
  });

  it("is a checkbox named after its field, showing its value", async () => {
    const value = fieldValue(await mountWrapper(props(true)));
    expect(value.attributes("role")).toBe("checkbox");
    expect(value.attributes("aria-checked")).toBe("true");
    expect(value.attributes("aria-label")).toBe("metadata.labels.test");
  });

  it("saves the flipped value on one click, without opening an editor", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await mountWrapper(props(false));
    await toggle(wrapper);
    expect(wrapper.findComponent({ name: "InlineFieldEditor" }).exists()).toBe(
      false,
    );
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
      { key: "year", value: true },
    ]);
  });

  it("shows the new value, the saved check and the announcement", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await mountWrapper(props(false));
    await toggle(wrapper);
    expect(fieldValue(wrapper).attributes("aria-checked")).toBe("true");
    expect(wrapper.find('[data-cy="field-saved-check"]').exists()).toBe(true);
    expect(wrapper.find('[role="status"]').text()).toBe("Saved");
    expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
  });

  it("shows no pencil: the box is the affordance", async () => {
    const wrapper = await mountWrapper(props());
    expect(wrapper.find('[data-cy="field-edit-pencil"]').exists()).toBe(false);
  });

  it("toggles with Space", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await mountWrapper(props(false));
    await fieldValue(wrapper).trigger("keydown", { key: " " });
    await flushPromises();
    expect(scopedSave.saveScope).toHaveBeenCalledTimes(1);
  });

  describe("when the save fails", () => {
    const failedToggle = async () => {
      scopedSave.saveScope.mockRejectedValue(new Error("no"));
      const wrapper = await mountWrapper(props(false));
      await toggle(wrapper);
      return wrapper;
    };

    it("flips the value back", async () => {
      const wrapper = await failedToggle();
      expect(fieldValue(wrapper).attributes("aria-checked")).toBe("false");
    });

    it("says why, linked to the checkbox", async () => {
      const wrapper = await failedToggle();
      const error = wrapper.find('[data-cy="field-toggle-error"]');
      expect(error.attributes("role")).toBe("alert");
      expect(error.text()).toBe("Saving failed, try again");
      expect(fieldValue(wrapper).attributes("aria-describedby")).toBe(
        error.attributes("id"),
      );
    });

    it("frees the field, so it can be toggled again", async () => {
      await failedToggle();
      expect(useEditScope().isActive("MW-TEST:year")).toBe(false);
    });

    it("keeps the stored value after a fast double click", async () => {
      let fail!: (error: Error) => void;
      scopedSave.saveScope.mockReturnValue(
        new Promise((_, reject) => (fail = reject)),
      );
      const wrapper = await mountWrapper(props(false));
      await fieldValue(wrapper).trigger("click");
      await fieldValue(wrapper).trigger("click");
      fail(new Error("no"));
      await flushPromises();
      expect(scopedSave.saveScope).toHaveBeenCalledTimes(1);
      expect(fieldValue(wrapper).attributes("aria-checked")).toBe("false");
    });
  });
});

describe("MetadataWrapper — inline relation editing", () => {
  const relation = (key: string, extra: Record<string, unknown> = {}) => ({
    key,
    type: "hasCreator",
    ...extra,
  });

  const relationProps = (inputField: Record<string, unknown> = {}) => {
    const p = buildProps("creator", false);
    (p.metadata as any).value = "";
    (p.metadata as any).inputField = {
      type: InputFieldTypes.DropdownMultiselectRelations,
      relationType: "hasCreator",
      advancedFilterInputForSearchingOptions: {
        type: "text",
        item_types: ["person"],
      },
      options: [],
      __typename: "InputField",
      ...inputField,
    };
    return p;
  };

  const form = () => useFormHelper().getForm("MW-TEST")!;
  const setRelations = async (relations: unknown[]) => {
    form().setFieldValue("relationValues.hasCreator", relations);
    await flushPromises();
  };
  const inlineEditor = (wrapper: any) =>
    wrapper.findComponent({ name: "InlineFieldEditor" });

  const mountRelations = (
    inputField: Record<string, unknown> = {},
    relations: unknown[] = [relation("c1", { value: "Ada" })],
  ) =>
    mountWrapper(relationProps(inputField), undefined, {
      hasCreator: relations,
    });

  const openEditor = async (
    inputField: Record<string, unknown> = {},
    relations?: unknown[],
  ) => {
    const wrapper = await mountRelations(inputField, relations);
    await wrapper
      .find('[data-cy="field-value"]')
      .trigger("keydown", { key: "Enter" });
    await flushPromises();
    return wrapper;
  };

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:creator");
  });

  describe("Blader… (the entity picker)", () => {
    const browse = (wrapper: any) =>
      wrapper.find('[data-cy="relation-browse"]');
    const pickerModal = (wrapper: any) =>
      wrapper.findComponent({ name: "RelationPickerModal" });

    beforeEach(() => {
      relationPicks.mockClear();
      useBaseModal().closeModal(TypeModals.RelationPicker);
    });

    it("offers a Browse… link under the search that opens the picker for the field's entity type", async () => {
      const wrapper = await openEditor();
      expect(browse(wrapper).element.tagName).toBe("BUTTON");
      expect(browse(wrapper).text()).toBe("Browse…");
      expect(pickerModal(wrapper).props()).toMatchObject({
        acceptedType: "person",
        single: false,
        canCreate: false,
        relationConfig: expect.objectContaining({ entityType: "person" }),
      });
      await browse(wrapper).trigger("click");
      expect(useBaseModal().getModalInfo(TypeModals.RelationPicker).open).toBe(
        true,
      );
    });

    it("adds the picked entities to the search's choice, without saving", async () => {
      const wrapper = await openEditor();
      const options = [{ label: "Bob", value: "c2" }];
      pickerModal(wrapper).vm.$emit("picked", options);
      await flushPromises();
      expect(relationPicks).toHaveBeenCalledWith(options);
      expect(scopedSave.saveScope).not.toHaveBeenCalled();
      expect(inlineEditor(wrapper).exists()).toBe(true);
    });

    it("creates from the picker's query through the search's create flow", async () => {
      const wrapper = await openEditor({ canCreateEntityFromOption: true });
      expect(pickerModal(wrapper).props("canCreate")).toBe(true);
      pickerModal(wrapper).vm.$emit("create", "Nieuw Huis");
      await flushPromises();
      expect(relationCreates).toHaveBeenCalledWith("Nieuw Huis");
    });

    it("lets a single select pick one", async () => {
      const wrapper = await openEditor({
        type: InputFieldTypes.DropdownSingleselectRelations,
      });
      expect(pickerModal(wrapper).props("single")).toBe(true);
    });

    it("offers no Browse… when the field names no entity type to pick", async () => {
      const wrapper = await openEditor({
        advancedFilterInputForSearchingOptions: { type: "text" },
      });
      expect(browse(wrapper).exists()).toBe(false);
      expect(pickerModal(wrapper).exists()).toBe(false);
    });
  });

  describe("at rest", () => {
    it("makes a relation value editable in place", async () => {
      const wrapper = await mountRelations();
      expect(wrapper.find('[data-cy="field-value"]').attributes("role")).toBe(
        "button",
      );
    });

    it("keeps a relation dropdown that saves as metadata read-only", async () => {
      const wrapper = await mountRelations({ isMetadataField: true });
      expect(
        wrapper.find('[data-cy="field-value"]').attributes("role"),
      ).toBeUndefined();
    });

    it("keeps inherited relations read-only", async () => {
      const p = relationProps();
      (p.metadata as any).hiddenField = { inherited: true };
      const wrapper = await mountWrapper(p, undefined, { hasCreator: [] });
      expect(
        wrapper.find('[data-cy="field-value"]').attributes("role"),
      ).toBeUndefined();
    });

    it("lets a click on a relation chip navigate instead of opening the editor", async () => {
      const wrapper = await mountRelations();
      await wrapper.find('[data-cy="relation-chip"]').trigger("click");
      expect(useEditScope().isActive("MW-TEST:creator")).toBe(false);
    });

    it("opens the editor from a click on a chip's value box (page number)", async () => {
      const wrapper = await mountRelations({
        metadataOnRelationFieldConfig: { enabled: true, key: "page_number" },
      });
      await wrapper.find('[data-cy="relation-chip-input"]').trigger("click");
      expect(useEditScope().isActive("MW-TEST:creator")).toBe(true);
    });

    it("opens the editor from a click beside the chips", async () => {
      const wrapper = await mountRelations();
      await wrapper.find('[data-cy="relations-stub"]').trigger("click");
      expect(useEditScope().isActive("MW-TEST:creator")).toBe(true);
    });

    it("opens the editor from a chip that isn't a link", async () => {
      const wrapper = await mountRelations();
      await wrapper.find('[data-cy="relation-chip-plain"]').trigger("click");
      expect(useEditScope().isActive("MW-TEST:creator")).toBe(true);
    });
  });

  describe("editing", () => {
    it("renders the relation autocomplete, editable, inside the inline editor", async () => {
      const wrapper = await openEditor();
      const input = inlineEditor(wrapper).findComponent({
        name: "ViewModesAutocompleteRelations",
      });
      expect(input.props()).toMatchObject({
        editing: true,
        mode: "edit",
        formId: "MW-TEST",
        relationType: "hasCreator",
        selectType: "multi",
      });
      expect(input.props("disabled")).toBeFalsy();
    });

    it("is pristine until the relations change", async () => {
      const wrapper = await openEditor();
      expect(inlineEditor(wrapper).props("dirty")).toBe(false);
      // The autocomplete re-writes the same selection: still pristine.
      await setRelations([relation("c1", { value: "Ada", editStatus: "new" })]);
      expect(inlineEditor(wrapper).props("dirty")).toBe(false);
      await setRelations([
        relation("c1", { value: "Ada", editStatus: "new" }),
        relation("c2", { value: "Bo", editStatus: "new" }),
      ]);
      expect(inlineEditor(wrapper).props("dirty")).toBe(true);
      expect(useEditScope().hasUnsavedChanges.value).toBe(true);
    });

    it("saves only the added relation", async () => {
      scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
      const wrapper = await openEditor();
      await setRelations([
        relation("c1", { value: "Ada", editStatus: "new" }),
        relation("c2", { value: "Bo", editStatus: "new" }),
      ]);
      inlineEditor(wrapper).vm.$emit("save", undefined);
      await flushPromises();
      expect(scopedSave.saveScope).toHaveBeenCalledWith({
        entityId: "MW-TEST",
        collection: "entities",
        formInput: {
          metadata: [],
          relations: [
            {
              key: "c2",
              type: "hasCreator",
              value: "Bo",
              metadata: [],
              editStatus: "new",
            },
          ],
          updateOnlyRelations: true,
        },
      });
    });

    it("saves only the removed relation", async () => {
      scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
      const wrapper = await openEditor({}, [
        relation("c1", { value: "Ada" }),
        relation("c2", { value: "Bo" }),
      ]);
      await setRelations([
        relation("c1", { value: "Ada", editStatus: "new" }),
        relation("c2", { value: "Bo", editStatus: "deleted" }),
      ]);
      inlineEditor(wrapper).vm.$emit("save", undefined);
      await flushPromises();
      expect(scopedSave.saveScope.mock.calls[0][0].formInput.relations).toEqual(
        [{ key: "c2", type: "hasCreator", editStatus: "deleted" }],
      );
    });

    describe("metadata on the relation", () => {
      const config = {
        metadataOnRelationFieldConfig: { enabled: true, key: "page_number" },
      };

      it("saves a changed value on an existing relation", async () => {
        scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
        const wrapper = await openEditor(config, [
          relation("c1", { metadata: [{ key: "page_number", value: "12" }] }),
        ]);
        await setRelations([
          relation("c1", {
            editStatus: "new",
            metadata: [{ key: "page_number", value: "13" }],
          }),
        ]);
        inlineEditor(wrapper).vm.$emit("save", undefined);
        await flushPromises();
        expect(
          scopedSave.saveScope.mock.calls[0][0].formInput.relations,
        ).toEqual([
          {
            key: "c1",
            type: "hasCreator",
            editStatus: "changed",
            metadata: [{ key: "page_number", value: "13" }],
          },
        ]);
      });

      it("saves a cleared value as empty", async () => {
        scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
        const wrapper = await openEditor(config, [
          relation("c1", { metadata: [{ key: "page_number", value: "12" }] }),
        ]);
        await setRelations([relation("c1", { editStatus: "new" })]);
        inlineEditor(wrapper).vm.$emit("save", undefined);
        await flushPromises();
        expect(
          scopedSave.saveScope.mock.calls[0][0].formInput.relations,
        ).toEqual([
          {
            key: "c1",
            type: "hasCreator",
            editStatus: "changed",
            metadata: [{ key: "page_number", value: "" }],
          },
        ]);
      });

      it("is pristine when a relation without a value still has none", async () => {
        const wrapper = await openEditor(config, [relation("c1")]);
        await setRelations([relation("c1", { editStatus: "new" })]);
        expect(inlineEditor(wrapper).props("dirty")).toBe(false);
      });
    });

    it("validates the relations with the field's relation rules", async () => {
      defineRule("required", (value: unknown) => !!value || "Required");
      defineRule(
        "has_required_relation",
        (value: unknown[]) =>
          (Array.isArray(value) && value.length > 0) || "Choose a maker",
      );
      const wrapper = await openEditor({
        validation: { value: ["has_required_relation:1:hasCreator:false"] },
      });
      await setRelations([relation("c1", { editStatus: "deleted" })]);
      inlineEditor(wrapper).vm.$emit("save", undefined);
      await flushPromises();
      expect(scopedSave.saveScope).not.toHaveBeenCalled();
      expect(inlineEditor(wrapper).props("errorMessage")).toBe(
        "Choose a maker",
      );
    });

    it("restores the relations on cancel", async () => {
      const wrapper = await openEditor();
      await setRelations([relation("c2", { value: "Bo", editStatus: "new" })]);
      inlineEditor(wrapper).vm.$emit("cancel");
      await flushPromises();
      expect(form().values.relationValues.hasCreator).toEqual([
        relation("c1", { value: "Ada" }),
      ]);
      expect(inlineEditor(wrapper).exists()).toBe(false);
    });

    it("keeps the relations the server stored after a save", async () => {
      scopedSave.saveScope.mockResolvedValue({
        id: "MW-TEST",
        relationValues: {
          hasCreator: [
            relation("c1", { value: "Ada" }),
            relation("c2", { value: "Bo" }),
          ],
        },
      });
      const wrapper = await openEditor();
      await setRelations([
        relation("c1", { value: "Ada", editStatus: "new" }),
        relation("c2", { value: "Bo", editStatus: "new" }),
      ]);
      inlineEditor(wrapper).vm.$emit("save", undefined);
      await flushPromises();
      expect(form().values.relationValues.hasCreator).toEqual([
        relation("c1", { value: "Ada" }),
        relation("c2", { value: "Bo" }),
      ]);
      expect(inlineEditor(wrapper).exists()).toBe(false);
      expect(wrapper.find('[role="status"]').text()).toBe("Saved");
    });

    it("hands the saved entity back to the page", async () => {
      entityFormData.onSaved.mockClear();
      const saved = { id: "MW-TEST", relationValues: { hasCreator: [] } };
      scopedSave.saveScope.mockResolvedValue(saved);
      const wrapper = await openEditor();
      await setRelations([
        relation("c1", { value: "Ada", editStatus: "deleted" }),
      ]);
      inlineEditor(wrapper).vm.$emit("save", undefined);
      await flushPromises();
      expect(entityFormData.onSaved).toHaveBeenCalledWith(saved);
    });

    it("lets the leave prompt save the changed relations", async () => {
      scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
      await openEditor();
      await setRelations([
        relation("c1", { value: "Ada", editStatus: "new" }),
        relation("c2", { value: "Bo", editStatus: "new" }),
      ]);
      expect(await useEditScope().saveActive()).toBe(true);
      expect(scopedSave.saveScope).toHaveBeenCalled();
    });
  });
});

describe("MetadataWrapper — a relation table edited in place", () => {
  const author = (key: string, functionIndication = "aut", extra = {}) => ({
    key,
    type: "refAuthors",
    metadata: [{ key: "function_indication", value: functionIndication }],
    ...extra,
  });

  const tableProps = () => {
    const p = buildProps("refAuthors", false);
    (p.metadata as any).value = "";
    (p.metadata as any).inputField = {
      type: InputFieldTypes.InputFieldWithSubFields,
      relationType: "refAuthors",
      isMetadataField: false,
      subFields: [
        {
          key: "name",
          label: "metadata.labels.name",
          inputField: {
            type: InputFieldTypes.DropdownSingleselectRelations,
            isMetadataField: false,
          },
        },
        {
          key: "function_indication",
          label: "metadata.labels.function-indication",
          inputField: { type: InputFieldTypes.Text, isMetadataField: true },
        },
      ],
      options: [],
      __typename: "InputField",
    };
    return p;
  };

  const form = () => useFormHelper().getForm("MW-TEST")!;
  const setRows = async (rows: unknown[]) => {
    form().setFieldValue("relationValues.refAuthors", rows);
    await flushPromises();
  };
  const inlineEditor = (wrapper: any) =>
    wrapper.findComponent({ name: "InlineFieldEditor" });
  const save = async (wrapper: any) => {
    inlineEditor(wrapper).vm.$emit("save", undefined);
    await flushPromises();
  };

  const openTable = async (rows: unknown[] = [author("p1")]) => {
    const wrapper = await mountWrapper(tableProps(), undefined, {
      refAuthors: rows,
    });
    await wrapper
      .find('[data-cy="field-value"]')
      .trigger("keydown", { key: "Enter" });
    await flushPromises();
    return wrapper;
  };

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:refAuthors");
  });

  it("makes the table editable in place", async () => {
    const wrapper = await mountWrapper(tableProps(), undefined, {
      refAuthors: [author("p1")],
    });
    expect(wrapper.find('[data-cy="field-value"]').attributes("role")).toBe(
      "button",
    );
  });

  // The table has its own borders; a dashed line under it adds nothing.
  it("does not underline the table", async () => {
    const wrapper = await mountWrapper(tableProps(), undefined, {
      refAuthors: [author("p1")],
    });
    expect(
      wrapper.find('[data-cy="field-value-text"]').classes(),
    ).not.toContain("border-dashed");
  });

  it("renders the table, editable, inside the inline editor", async () => {
    const wrapper = await openTable();
    const table = inlineEditor(wrapper).findComponent({
      name: "TableInputField",
    });
    expect(table.props()).toMatchObject({
      formId: "MW-TEST",
      parentFieldKey: "relationValues.refAuthors",
      relationType: "refAuthors",
      disabled: false,
    });
  });

  it("saves only the added row, with its metadata", async () => {
    const wrapper = await openTable();
    await setRows([author("p1"), author("p2", "ill", { editStatus: "new" })]);
    expect(inlineEditor(wrapper).props("dirty")).toBe(true);
    await save(wrapper);
    expect(scopedSave.saveScope.mock.calls[0][0].formInput).toEqual({
      metadata: [],
      relations: [
        {
          key: "p2",
          type: "refAuthors",
          metadata: [{ key: "function_indication", value: "ill" }],
          editStatus: "new",
        },
      ],
      updateOnlyRelations: true,
    });
  });

  it("saves a changed value in an existing row", async () => {
    const wrapper = await openTable();
    await setRows([author("p1", "ill")]);
    await save(wrapper);
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.relations).toEqual([
      {
        key: "p1",
        type: "refAuthors",
        editStatus: "changed",
        metadata: [{ key: "function_indication", value: "ill" }],
      },
    ]);
  });

  it("ignores a new row with no entity chosen", async () => {
    const wrapper = await openTable();
    await setRows([author("p1"), author("", "", { editStatus: "new" })]);
    expect(inlineEditor(wrapper).props("dirty")).toBe(false);
  });

  it("does not save while a cell is invalid", async () => {
    defineRule("required", (value: unknown) => !!value || "Name is required");
    const wrapper = await openTable();
    await setRows([author("p1"), author("", "ill", { editStatus: "new" })]);
    mount(
      defineComponent({
        setup() {
          useField("relationValues.refAuthors[1].key", "required", {
            form: form(),
          });
          return () => null;
        },
      }),
    );
    await save(wrapper);
    expect(scopedSave.saveScope).not.toHaveBeenCalled();
    expect(inlineEditor(wrapper).props("errorMessage")).toBe(
      "Name is required",
    );
  });

  it("restores the rows on cancel", async () => {
    const wrapper = await openTable();
    await setRows([author("p1"), author("p2", "ill", { editStatus: "new" })]);
    inlineEditor(wrapper).vm.$emit("cancel");
    await flushPromises();
    expect(form().values.relationValues.refAuthors).toEqual([author("p1")]);
  });
});

describe("MetadataWrapper — a field in a repeatable row", () => {
  const helper = () => ({
    fieldKey: "isbn_group",
    // The composable puts the value in the row it saves as.
    rowsForSave: vi.fn(() => [{ isbn: "111" }, { isbn: "333", note: "x" }]),
    markSaved: vi.fn(),
  });
  const rowProps = (rows: ReturnType<typeof helper>, index = 1) => {
    const p = buildProps("isbn", false);
    (p.metadata as any).value = { isbn: "222", note: "x" };
    (p as any).repeatablePanelConfig = {
      isRepeatable: true,
      index,
      field: undefined,
      repeatableFieldsHelper: rows,
    };
    return p;
  };
  const inlineEditor = (wrapper: any) =>
    wrapper.findComponent({ name: "InlineFieldEditor" });

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:isbn[1]");
  });

  it("is editable in place, in its own scope per row", async () => {
    const wrapper = await mountWrapper(rowProps(helper()));
    const value = wrapper.find('[data-cy="field-value"]');
    expect(value.attributes("role")).toBe("button");
    await value.trigger("click");
    expect(useEditScope().isActive("MW-TEST:isbn[1]")).toBe(true);
  });

  it("saves the whole list with this row's value changed", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const rows = helper();
    const wrapper = await mountWrapper(rowProps(rows));
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    inlineEditor(wrapper).vm.$emit("save", "333");
    await flushPromises();
    const saved = [{ isbn: "111" }, { isbn: "333", note: "x" }];
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
      { key: "isbn_group", value: saved },
    ]);
    expect(rows.rowsForSave).toHaveBeenCalledWith(1, "isbn", "333");
    expect(rows.markSaved).toHaveBeenCalledWith(saved, 1);
  });
});

describe("MetadataWrapper — color field view", () => {
  const buildColorProps = (value: string) => ({
    ...buildProps("color", false),
    metadata: {
      ...buildProps("color", false).metadata,
      value,
      // keeps the view off the image branch, which matches an undefined unit
      unit: "text",
      inputField: {
        type: InputFieldTypes.Color,
        options: [],
        __typename: "InputField",
      },
    },
  });

  it("shows a swatch in the color next to the hex value", async () => {
    const wrapper = await mountWrapper(buildColorProps("#ff0000"));
    const value = wrapper.find('[data-cy="metadata-color-value"]');

    expect(value.text()).toBe("#ff0000");
    expect(
      value.find('[data-cy="metadata-color-swatch"]').attributes("style"),
    ).toContain("background-color: rgb(255, 0, 0)");
  });

  it("sizes the hex value like other values and outlines the swatch with a token", async () => {
    const wrapper = await mountWrapper(buildColorProps("#ff0000"));
    const value = wrapper.find('[data-cy="metadata-color-value"]');
    const swatch = value.find('[data-cy="metadata-color-swatch"]');

    expect(value.classes()).toContain("text-value");
    expect(value.classes()).not.toContain("text-sm");
    expect(swatch.classes()).toEqual(
      expect.arrayContaining(["border-border-default", "rounded-chip"]),
    );
    expect(swatch.classes().join(" ")).not.toMatch(/rgba/);
  });

  it("falls back to the regular view when there is no color", async () => {
    const wrapper = await mountWrapper(buildColorProps(""));

    expect(wrapper.find('[data-cy="metadata-color-value"]').exists()).toBe(
      false,
    );
  });
});

describe("MetadataWrapper — a multilingual field", () => {
  // What MultilingualWrapper provides for the field (multilingual:<key>).
  const multilingualField = (enabled = true) => ({
    currentValue: computed(() => "hello"),
    selectedLocale: ref("fr"),
    localeOptions: computed(() => [
      { icon: undefined, label: "Frans", value: "fr" },
    ]),
    isEnabled: computed(() => enabled),
    showSelector: true,
    updateValue: vi.fn(),
  });
  const multilingualProps = () => {
    const p = buildProps("year", false);
    (p.metadata as any).isMultilingual = true;
    return p;
  };
  const mountMultilingual = (
    field = multilingualField(),
    p = multilingualProps(),
  ) => mountWrapper(p, undefined, {}, { "multilingual:year": field });

  beforeEach(() => {
    scopedSave.saveScope.mockReset();
    useEditMode("MW-TEST").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    useEditScope().release("MW-TEST:year");
  });

  it("is editable in place", async () => {
    const value = (await mountMultilingual()).find('[data-cy="field-value"]');
    expect(value.attributes("role")).toBe("button");
  });

  it("saves the value in the selected language only", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const field = multilingualField();
    const wrapper = await mountMultilingual(field);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    wrapper
      .findComponent({ name: "InlineFieldEditor" })
      .vm.$emit("save", "salut");
    await flushPromises();
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
      { key: "year", value: "salut", lang: "fr" },
    ]);
    expect(field.updateValue).toHaveBeenCalledWith("salut");
  });

  it("fixes the language while editing: a chip instead of the language picker", async () => {
    const wrapper = await mountMultilingual();
    expect(
      wrapper.findComponent({ name: "MultilingualLocaleSelector" }).exists(),
    ).toBe(true);
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    expect(
      wrapper.findComponent({ name: "MultilingualLocaleSelector" }).exists(),
    ).toBe(false);
    expect(wrapper.find('[data-cy="field-editing-locale"]').text()).toBe(
      "Frans",
    );
  });

  it("saves without a language when multilingual editing is off", async () => {
    scopedSave.saveScope.mockResolvedValue({ id: "MW-TEST" });
    const wrapper = await mountMultilingual(multilingualField(false));
    await wrapper.find('[data-cy="field-value"]').trigger("click");
    wrapper.findComponent({ name: "InlineFieldEditor" }).vm.$emit("save", "x");
    await flushPromises();
    expect(scopedSave.saveScope.mock.calls[0][0].formInput.metadata).toEqual([
      { key: "year", value: "x" },
    ]);
  });

  it("stays read-only in a repeatable row, which saves no language", async () => {
    const p = multilingualProps();
    (p as any).repeatablePanelConfig = {
      isRepeatable: true,
      index: 0,
      field: undefined,
      repeatableFieldsHelper: {
        fieldKey: "g",
        rowsForSave: vi.fn(),
        markSaved: vi.fn(),
      },
    };
    const value = (await mountMultilingual(multilingualField(), p)).find(
      '[data-cy="field-value"]',
    );
    expect(value.attributes("role")).toBeUndefined();
  });
});

// preview-panel.md / ui_kits/clients: the preview's metadata is one label/value
// grid; each field takes a row of the grid its window panel lays out.
describe("MetadataWrapper — compact preview row", () => {
  it("takes one row of the preview grid: label left, value right", async () => {
    const wrapper = await mountWrapper(
      buildProps("unlocked_key", false),
      undefined,
      {},
      { CompactPreview: true },
    );
    const row = wrapper.find('[data-cy="metadata-wrapper"]');

    expect(row.classes()).toEqual(
      expect.arrayContaining(["grid", "grid-cols-subgrid", "col-span-2"]),
    );
    expect(wrapper.find('[data-cy="field-label-row"]').classes()).not.toContain(
      "mb-(--field-label-gap)",
    );
  });

  it("keeps an empty field in the preview", async () => {
    const props = buildProps("credit", false);
    (props.metadata as any).value = undefined;
    const wrapper = await mountWrapper(
      props,
      undefined,
      {},
      {
        CompactPreview: true,
      },
    );

    expect(wrapper.find('[data-cy="metadata-wrapper"]').exists()).toBe(true);
  });

  it("keeps the stacked field row outside a preview", async () => {
    const wrapper = await mountWrapper(buildProps("unlocked_key", false));

    expect(
      wrapper.find('[data-cy="metadata-wrapper"]').classes(),
    ).not.toContain("grid-cols-subgrid");
  });
});

// A field with an editFormQuery edits in place as on a list row, e.g. a
// notification's status in its preview.
describe("MetadataWrapper — editFormQuery", () => {
  const editFormQueryProps = (isEdit = false) => {
    const props = buildProps("status", isEdit);
    return {
      ...props,
      metadata: {
        ...props.metadata,
        inputField: undefined,
        editFormQuery: "GetEditNotificationStatusForm",
      },
    } as any;
  };

  it("edits the value with the form of its editFormQuery, for the form's entity", async () => {
    const refetch = vi.fn();
    const wrapper = await mountWrapper(
      editFormQueryProps(),
      undefined,
      {},
      {
        RefetchPreviewEntities: refetch,
      },
    );
    const editable = wrapper.findComponent({ name: "ListItemEditableValue" });

    expect(editable.exists()).toBe(true);
    expect(editable.props()).toMatchObject({
      editFormQuery: "GetEditNotificationStatusForm",
      entityId: "MW-TEST",
      refetchEntities: refetch,
    });
    expect(editable.find('[data-cy="field-value"]').exists()).toBe(true);
  });

  it("keeps a value without an editFormQuery as it is", async () => {
    const wrapper = await mountWrapper(buildProps("unlocked_key", false));

    expect(
      wrapper
        .findComponent({ name: "ListItemEditableValue" })
        .props("editFormQuery"),
    ).toBeUndefined();
  });

  it("leaves the value to the page while the page is in edit mode", async () => {
    const wrapper = await mountWrapper(editFormQueryProps(true));

    expect(
      wrapper
        .findComponent({ name: "ListItemEditableValue" })
        .props("editFormQuery"),
    ).toBeUndefined();
  });
});

describe("MetadataWrapper — IIIF image view", () => {
  const buildImageProps = (value: string) => ({
    ...buildProps("icon_filename", false),
    metadata: {
      ...buildProps("icon_filename", false).metadata,
      value,
      unit: "IIIF_IMAGE",
    },
  });

  it("shows the image of the mediafile in its own size", async () => {
    const wrapper = await mountWrapper(buildImageProps("abc-pegi-3.jpg"));
    const image = wrapper.findComponent({ name: "ImageViewer" });

    expect(image.props()).toMatchObject({
      url: "/api/iiif/3/abc-pegi-3.jpg/full/max/0/default.png",
      heightClass: "h-auto",
      widthClass: "w-auto max-w-none",
    });
  });

  it("shows no image without a value", async () => {
    const wrapper = await mountWrapper(buildImageProps(""));

    expect(wrapper.findComponent({ name: "ImageViewer" }).exists()).toBe(false);
  });
});
