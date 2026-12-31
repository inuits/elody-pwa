import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, provide, reactive, shallowRef } from "vue";
import { defineRule, useForm } from "vee-validate";
import MetadataWrapper from "@/components/metadata/MetadataWrapper.vue";
import TableCellInputField from "@/components/tableInputFields/TableCellInputField.vue";
import { useFormHelper } from "@/composables/useFormHelper";
import type { DropdownOption } from "@/generated-types/queries";

export const SEARCH_DEBOUNCE_MS = 250;

export type FieldScenario = {
  key: string;
  inputField: Record<string, unknown>;
  value?: unknown;
  isEdit?: boolean;
  formFlow?: "edit" | "create";
  formId?: string;
  relationValues?: Record<string, unknown[]>;
  intialValues?: Record<string, unknown>;
  parentEntity?: Record<string, unknown>;
  linkedEntityId?: string;
  provide?: Record<string | symbol, unknown>;
  realSelect?: boolean;
  metadataProps?: Record<string, unknown>;
  showTwice?: boolean;
  otherField?: { key: string; inputField: Record<string, unknown> };
};

const autocompleteStub = defineComponent({
  name: "BaseInputAutocomplete",
  props: [
    "modelValue",
    "options",
    "autocompleteStyle",
    "relationType",
    "tagsAreLinks",
    "selectType",
    "disabled",
    "labelledBy",
    "loading",
    "createOptionConfig",
    "searchFilter",
    "displayInputForTag",
    "initialTagInputValues",
    "disableVirtualKeyboardContext",
    "replaceOnTagClick",
  ],
  emits: [
    "update:modelValue",
    "searchChange",
    "addOption",
    "handleTagClick",
    "update:tagInputValues",
  ],
  template: `<div data-cy="select-field">
    <span v-for="o in (modelValue || [])" :key="o.value" data-cy="chip">{{ o.label }}</span>
  </div>`,
});

const simpleStubs = {
  unicon: { template: "<i />" },
  ImageViewer: true,
  BaseTooltip: {
    template: '<div><slot name="activator" :on="{}" /><slot /></div>',
  },
  "base-tooltip": {
    template: '<div><slot name="activator" :on="{}" /><slot /></div>',
  },
  MultilingualLocaleSelector: true,
  BaseVirtualKeyboard: true,
  MetadataTruncatedText: { template: "<div><slot /></div>" },
  MetadataFormatter: true,
  MetadataValueTooltip: true,
  BaseCopyToClipboard: true,
  AdvancedDropdown: {
    name: "AdvancedDropdown",
    props: ["modelValue", "options", "multiple", "disable", "labelledBy"],
    template: "<div data-cy='advanced-dropdown' />",
  },
};

const pickerStub = defineComponent({
  name: "RelationPickerModal",
  props: ["acceptedType", "relationConfig", "formId", "single", "canCreate"],
  emits: ["picked", "create"],
  template: "<div data-cy='relation-picker' />",
});

export const mountField = async (input: FieldScenario) => {
  const scenario: FieldScenario = {
    ...input,
    inputField: reactive({ options: [], ...input.inputField }),
  };
  const formId = scenario.formId ?? "E-1";
  const isEdit = scenario.isEdit ?? false;
  const parent = shallowRef({
    id: formId,
    uuid: formId,
    intialValues: scenario.intialValues ?? {},
    relationValues: scenario.relationValues ?? {},
    ...scenario.parentEntity,
  });

  let form: ReturnType<typeof useForm> | undefined;
  const Harness = defineComponent({
    setup() {
      form = useForm({
        initialValues: {
          intialValues: {
            [scenario.key]: scenario.value,
            ...scenario.intialValues,
          },
          relationValues: JSON.parse(
            JSON.stringify(scenario.relationValues ?? {}),
          ),
        },
      });
      useFormHelper().addForm(formId, form as any);
      defineRule("no_xss", () => true);
      provide("ParentEntityProvider", parent);
      provide("entityFormData", { onSaved: () => undefined });
      Object.entries(scenario.provide ?? {}).forEach(([k, v]) => provide(k, v));
      const renderField = ({
        key,
        inputField,
        value,
        metadataProps,
      }: Pick<
        FieldScenario,
        "key" | "inputField" | "value" | "metadataProps"
      >) =>
        h(MetadataWrapper as any, {
          formId,
          isEdit,
          formFlow: scenario.formFlow ?? "edit",
          linkedEntityId: scenario.linkedEntityId,
          metadata: {
            __typename: "PanelMetaData",
            key,
            label: `metadata.labels.${key}`,
            value,
            ...metadataProps,
            inputField: {
              __typename: "InputField",
              options: [],
              ...inputField,
            },
          },
        });
      return () => [
        renderField(scenario),
        scenario.showTwice && renderField(scenario),
        scenario.otherField && renderField(scenario.otherField),
      ];
    },
  });

  const wrapper = mount(Harness, {
    global: {
      stubs: {
        ...(scenario.realSelect
          ? {}
          : { BaseInputAutocomplete: autocompleteStub }),
        ...simpleStubs,
        RelationPickerModal: pickerStub,
      },
    },
  });
  await flushPromises();
  return fieldDriver(wrapper, () => form!, scenario);
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const fieldDriver = (
  wrapper: VueWrapper<any>,
  form: () => ReturnType<typeof useForm>,
  scenario: FieldScenario,
) => {
  const select = () => wrapper.findComponent({ name: "BaseInputAutocomplete" });
  const relationType = scenario.inputField.relationType as string | undefined;

  const driver = {
    wrapper,
    exists: () => select().exists() && select().isVisible(),
    props: (name: string) => select().props(name),
    options: (): string[] =>
      ((select().props("options") as DropdownOption[]) ?? []).map(
        (o) => o.label,
      ),
    optionValues: (): string[] =>
      ((select().props("options") as DropdownOption[]) ?? []).map((o) =>
        String(o.value),
      ),
    chips: (): string[] =>
      ((select().props("modelValue") as DropdownOption[]) ?? []).map(
        (o) => o.label,
      ),
    chipValues: (): string[] =>
      ((select().props("modelValue") as DropdownOption[]) ?? []).map((o) =>
        String(o.value),
      ),
    text: () => wrapper.text(),
    async search(term: string) {
      select().vm.$emit("searchChange", term);
      await wait(SEARCH_DEBOUNCE_MS + 20);
      await flushPromises();
    },
    async pick(...labels: string[]) {
      const options = (select().props("options") as DropdownOption[]) ?? [];
      const current = (select().props("modelValue") as DropdownOption[]) ?? [];
      const picked = labels.map((label) => {
        const found = options.find((o) => o.label === label);
        if (!found) throw new Error(`option "${label}" not offered`);
        return found;
      });
      const next =
        select().props("selectType") === "single"
          ? picked
          : [...current, ...picked];
      select().vm.$emit("update:modelValue", next);
      await flushPromises();
    },
    async setSelection(options: DropdownOption[]) {
      select().vm.$emit("update:modelValue", options);
      await flushPromises();
    },
    async createOption(label: string) {
      select().vm.$emit("addOption", { label, value: label });
      await flushPromises();
    },
    async clickChip(option: DropdownOption) {
      select().vm.$emit("handleTagClick", option);
      await flushPromises();
    },
    async setChipInputs(values: Map<string, string>) {
      select().vm.$emit("update:tagInputValues", values);
      await wait(SEARCH_DEBOUNCE_MS + 20);
      await flushPromises();
    },
    relations: (type = relationType): any[] =>
      (form().values as any).relationValues?.[type as string] ?? [],
    relationKeys(type = relationType): string[] {
      return driver
        .relations(type)
        .filter((r) => r.editStatus !== "deleted")
        .map((r) => r.key);
    },
    value: () => (form().values as any).intialValues?.[scenario.key],
    form,
    async updateInputField(patch: Record<string, unknown>) {
      Object.assign(scenario.inputField, patch);
      await flushPromises();
    },
    async openInline() {
      await wrapper.find('[data-cy="field-value"]').trigger("click");
      await flushPromises();
    },
    inlineEditorOpen: () =>
      wrapper.findComponent({ name: "InlineFieldEditor" }).exists(),
    picker: () => wrapper.findComponent({ name: "RelationPickerModal" }),
    async setRelations(type: string, relations: unknown[]) {
      (form() as any).setFieldValue(`relationValues.${type}`, relations);
      await flushPromises();
    },
  };
  return driver;
};

export type CellScenario = {
  key: string;
  inputField: Record<string, unknown>;
  value?: unknown;
  formId?: string;
  disabled?: boolean;
  candidateIds?: string[];
};

export const mountCell = async (input: CellScenario) => {
  const formId = input.formId ?? "E-1";
  const fieldKey = `rows[0].${input.key}`;
  let form: ReturnType<typeof useForm> | undefined;
  const Harness = defineComponent({
    setup() {
      form = useForm({
        initialValues: { rows: [{ [input.key]: input.value }] },
      });
      useFormHelper().addForm(formId, form as any);
      defineRule("no_xss", () => true);
      return () =>
        h(TableCellInputField as any, {
          fieldKey,
          formId,
          disabled: input.disabled,
          candidateIds: input.candidateIds,
          subField: {
            key: input.key,
            label: `metadata.labels.${input.key}`,
            inputField: { options: [], ...input.inputField },
          },
        });
    },
  });
  const wrapper = mount(Harness, {
    global: {
      stubs: { BaseInputAutocomplete: autocompleteStub, ...simpleStubs },
    },
  });
  await flushPromises();
  const driver = fieldDriver(wrapper, () => form!, {
    key: input.key,
    inputField: input.inputField,
  });
  return {
    ...driver,
    value: () => (form!.values as any).rows[0][input.key],
    linkedEntityMissing: () =>
      wrapper
        .findComponent(TableCellInputField as any)
        .emitted("linked-entity-missing")
        ?.at(-1)?.[0],
  };
};
