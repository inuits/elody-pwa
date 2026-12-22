import { describe, it, expect, vi, beforeEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { reactive } from "vue";

const mocks = vi.hoisted(() => ({
  saveScope: vi.fn(),
  notify: vi.fn(),
  editState: undefined as any,
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}));
vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => mocks.editState,
}));
vi.mock("@/composables/useScopedSave", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/composables/useScopedSave")>()),
  saveScope: mocks.saveScope,
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({ displaySuccessNotification: mocks.notify }),
}));
vi.mock("@/main", () => ({ apolloClient: {} }));

import ListItemInlineField from "@/components/ListItemInlineField.vue";
import { useEditScope } from "@/composables/useEditScope";
import { defineRule } from "vee-validate";

defineRule("no_xss", () => true);
defineRule("required", (value: unknown) =>
  (value !== undefined && value !== null && value !== "" &&
    !(Array.isArray(value) && value.length === 0)) ||
  "Choose a value",
);

const roleField = (overrides: Record<string, unknown> = {}) => ({
  key: "roles",
  label: "metadata.labels.roles",
  value: { formatter: "pill", label: "admin" },
  inputField: {
    type: "dropdownSingleselectMetadata",
    options: [
      { label: "Admin", value: "admin" },
      { label: "Editor", value: "editor" },
    ],
  },
  ...overrides,
});

// The user's side of the user <-> organization relation holds the metadata.
const userRelations = {
  refOrganizations: [
    { key: "ORG-1", type: "refOrganizations", metadata: [{ key: "roles", value: "admin" }] },
  ],
};

const inlineEditorStub = {
  name: "InlineFieldEditor",
  props: ["type", "modelValue", "label", "options", "required", "saving", "errorMessage"],
  emits: ["save", "cancel", "dirty-change", "draft-change"],
  template:
    "<div data-cy='inline-editor-stub'><input type='checkbox' data-cy='editor-checkbox' /><span data-cy='editor-text'>x</span><button type='button' data-cy='editor-cancel'>Annuleer</button><button type='button' data-cy='editor-clear' @click.stop>×</button></div>",
};

const refetchEntities = vi.fn().mockResolvedValue(undefined);

const mountField = (props: Record<string, unknown> = {}) =>
  mount(ListItemInlineField, {
    props: {
      metadata: roleField() as any,
      parentEntityId: "ORG-1",
      linkedEntityId: "USER-1",
      linkedEntityRelations: userRelations,
      refetchEntities,
      ...props,
    },
    slots: { default: "<span data-cy='read-value'>Admin</span>" },
    global: { stubs: { InlineFieldEditor: inlineEditorStub, unicon: true } },
    attachTo: document.body,
  });

const value = (wrapper: ReturnType<typeof mountField>) =>
  wrapper.find('[data-cy="list-item-inline-value"]');
const editor = (wrapper: ReturnType<typeof mountField>) =>
  wrapper.findComponent({ name: "InlineFieldEditor" });

describe("ListItemInlineField", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.editState = reactive({ isEdit: false, permittedEditMode: "edit" });
    const scope = useEditScope();
    if (scope.activeScope.value) scope.release(scope.activeScope.value.id);
    document.body.innerHTML = "";
  });

  describe("at rest", () => {
    it("shows the read value with the pencil, as an edit button named after the field", () => {
      const wrapper = mountField();
      expect(value(wrapper).text()).toContain("Admin");
      expect(value(wrapper).attributes("role")).toBe("button");
      expect(value(wrapper).attributes("aria-label")).toBe("metadata.labels.roles, edit");
      expect(wrapper.find('[data-cy="field-edit-pencil"]').exists()).toBe(true);
    });

    it("stops the click from reaching the row's link", async () => {
      const wrapper = mountField();
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      const rowLink = vi.fn();
      document.body.addEventListener("click", rowLink);
      value(wrapper).element.dispatchEvent(event);
      document.body.removeEventListener("click", rowLink);
      expect(event.defaultPrevented).toBe(true);
      expect(rowLink).not.toHaveBeenCalled();
    });

    it.each([
      ["the user may not update the page entity", () => (mocks.editState.permittedEditMode = "read")],
      ["the page-wide edit mode is on", () => (mocks.editState.isEdit = true)],
    ])("is a plain value when %s", (_reason, arrange) => {
      arrange();
      const wrapper = mountField();
      expect(value(wrapper).attributes("role")).toBeUndefined();
      expect(wrapper.find('[data-cy="field-edit-pencil"]').exists()).toBe(false);
    });

    it.each([
      ["marked non-editable", { nonEditableField: true }],
      ["masked", { masked: true }],
      ["read-only for the user", { readOnly: true }],
    ])("is a plain value when the field is %s", (_reason, override) => {
      const wrapper = mountField({ metadata: roleField(override) });
      expect(value(wrapper).attributes("role")).toBeUndefined();
    });

    // A venue user may mark their own venue as past without being allowed to
    // edit the production: the field's own verdict replaces the page's.
    it("is editable when the field itself is granted, even if the page entity is not", () => {
      mocks.editState.permittedEditMode = "read";
      const wrapper = mountField({ metadata: roleField({ readOnly: false }) });
      expect(value(wrapper).attributes("role")).toBe("button");
    });

    it("doesn't take Enter from a link inside the value", () => {
      const wrapper = mountField();
      const link = document.createElement("a");
      link.href = "/elsewhere";
      value(wrapper).element.appendChild(link);
      const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
      link.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(useEditScope().isActive("ORG-1:USER-1:roles")).toBe(false);
    });

    it("is a plain value when the row has no relation back to the page entity", () => {
      const wrapper = mountField({ linkedEntityRelations: {} });
      expect(value(wrapper).attributes("role")).toBeUndefined();
    });

    it("is a plain value for a field type without an inline editor", () => {
      const wrapper = mountField({
        metadata: roleField({ inputField: { type: "fileUpload" } }),
      });
      expect(value(wrapper).attributes("role")).toBeUndefined();
    });
  });

  describe("editing", () => {
    const openEditor = async (props: Record<string, unknown> = {}) => {
      const wrapper = mountField(props);
      await value(wrapper).trigger("click");
      await flushPromises();
      return wrapper;
    };

    it("opens the inline editor with the field's type, options and current value", async () => {
      const wrapper = await openEditor();
      expect(editor(wrapper).props()).toMatchObject({
        type: "dropdownSingleselectMetadata",
        modelValue: "admin",
        label: "metadata.labels.roles",
      });
      expect(editor(wrapper).props("options")).toHaveLength(2);
      expect(useEditScope().isActive("ORG-1:USER-1:roles")).toBe(true);
    });

    it("keeps clicks inside the editor from reaching the row's link", async () => {
      const wrapper = await openEditor();
      const rowLink = vi.fn();
      document.body.addEventListener("click", rowLink);
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      wrapper.find('[data-cy="editor-text"]').element.dispatchEvent(event);
      document.body.removeEventListener("click", rowLink);
      expect(event.defaultPrevented).toBe(true);
      expect(rowLink).not.toHaveBeenCalled();
    });

    it("keeps a click on Annuleer from following the row's link", async () => {
      const wrapper = await openEditor();
      const rowLink = vi.fn();
      document.body.addEventListener("click", rowLink);
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      wrapper.find('[data-cy="editor-cancel"]').element.dispatchEvent(event);
      document.body.removeEventListener("click", rowLink);
      expect(event.defaultPrevented).toBe(true);
      expect(rowLink).not.toHaveBeenCalled();
    });

    describe("inside the row's link", () => {
      const mountInRow = () => {
        const row = document.createElement("a");
        row.href = "/users/USER-1";
        const elsewhere = document.createElement("span");
        elsewhere.dataset.cy = "row-elsewhere";
        const slot = document.createElement("div");
        row.append(elsewhere, slot);
        document.body.appendChild(row);
        const rowHandler = vi.fn();
        row.addEventListener("click", rowHandler);
        const wrapper = mount(ListItemInlineField, {
          props: {
            metadata: roleField() as any,
            parentEntityId: "ORG-1",
            linkedEntityId: "USER-1",
            linkedEntityRelations: userRelations,
            refetchEntities,
          },
          slots: { default: "<span>Admin</span>" },
          global: { stubs: { InlineFieldEditor: inlineEditorStub, unicon: true } },
          attachTo: slot,
        });
        return { wrapper, row, elsewhere, rowHandler };
      };
      const click = (element: Element) => {
        const event = new MouseEvent("click", { bubbles: true, cancelable: true });
        element.dispatchEvent(event);
        return event;
      };

      it("doesn't follow the row's link from a click elsewhere on the row while editing", async () => {
        const { wrapper, elsewhere, rowHandler } = mountInRow();
        await value(wrapper).trigger("click");
        await flushPromises();
        const event = click(elsewhere);
        expect(event.defaultPrevented).toBe(true);
        expect(rowHandler).not.toHaveBeenCalled();
      });

      it("still lets clicks inside the editor reach the editor", async () => {
        const { wrapper } = mountInRow();
        await value(wrapper).trigger("click");
        await flushPromises();
        const onCancel = vi.fn();
        wrapper.find('[data-cy="editor-cancel"]').element.addEventListener("click", onCancel);
        click(wrapper.find('[data-cy="editor-cancel"]').element);
        expect(onCancel).toHaveBeenCalled();
      });

      it("doesn't follow the link from a dropdown's X, which stops its own click", async () => {
        const { wrapper, rowHandler } = mountInRow();
        await value(wrapper).trigger("click");
        await flushPromises();
        const event = click(wrapper.find('[data-cy="editor-clear"]').element);
        expect(event.defaultPrevented).toBe(true);
        expect(rowHandler).not.toHaveBeenCalled();
      });

      it("follows the row's link again once the editor is closed", async () => {
        const { wrapper, elsewhere, rowHandler } = mountInRow();
        await value(wrapper).trigger("click");
        await flushPromises();
        editor(wrapper).vm.$emit("cancel");
        await flushPromises();
        const event = click(elsewhere);
        expect(event.defaultPrevented).toBe(false);
        expect(rowHandler).toHaveBeenCalled();
      });
    });

    it("lets a checkbox in the editor toggle (its click isn't cancelled)", async () => {
      const wrapper = await openEditor();
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      wrapper.find('[data-cy="editor-checkbox"]').element.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });

    it("releases its edit scope when the row goes away (refetch, paging)", async () => {
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("dirty-change", true);
      wrapper.unmount();
      expect(useEditScope().isActive("ORG-1:USER-1:roles")).toBe(false);
      expect(useEditScope().hasUnsavedChanges.value).toBe(false);
    });

    it("saves only this key on the user's relation to the page entity", async () => {
      mocks.saveScope.mockResolvedValue({ id: "USER-1" });
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("save", "editor");
      await flushPromises();
      expect(mocks.saveScope).toHaveBeenCalledWith({
        entityId: "USER-1",
        collection: "entities",
        formInput: {
          metadata: [],
          relations: [
            {
              key: "ORG-1",
              type: "refOrganizations",
              editStatus: "changed",
              metadata: [{ key: "roles", value: "editor" }],
            },
          ],
          updateOnlyRelations: true,
        },
      });
    });

    it("sends a single choice as a list when the relation stores that key as a list", async () => {
      mocks.saveScope.mockResolvedValue({ id: "USER-1" });
      const wrapper = await openEditor({
        linkedEntityRelations: {
          refOrganizations: [
            { key: "ORG-1", type: "refOrganizations", metadata: [{ key: "roles", value: ["admin"] }] },
          ],
        },
      });
      editor(wrapper).vm.$emit("save", "editor");
      await flushPromises();
      expect(
        mocks.saveScope.mock.calls[0][0].formInput.relations[0].metadata,
      ).toEqual([{ key: "roles", value: ["editor"] }]);
    });

    const listRoles = {
      refOrganizations: [
        { key: "ORG-1", type: "refOrganizations", metadata: [{ key: "roles", value: ["admin"] }] },
      ],
    };

    it("always sends a list when the field asks for one, even with nothing stored yet", async () => {
      mocks.saveScope.mockResolvedValue({ id: "USER-1" });
      const wrapper = await openEditor({
        linkedEntityRelations: {
          refOrganizations: [{ key: "ORG-1", type: "refOrganizations", metadata: [] }],
        },
        metadata: roleField({
          inputField: {
            type: "dropdownSingleselectMetadata",
            valueAsList: true,
            options: [],
          },
        }),
      });
      editor(wrapper).vm.$emit("save", "editor");
      await flushPromises();
      expect(
        mocks.saveScope.mock.calls[0][0].formInput.relations[0].metadata,
      ).toEqual([{ key: "roles", value: ["editor"] }]);
    });

    it("sends a cleared choice as an empty list when the key is stored as a list", async () => {
      mocks.saveScope.mockResolvedValue({ id: "USER-1" });
      const wrapper = await openEditor({ linkedEntityRelations: listRoles });
      editor(wrapper).vm.$emit("save", "");
      await flushPromises();
      expect(
        mocks.saveScope.mock.calls[0][0].formInput.relations[0].metadata,
      ).toEqual([{ key: "roles", value: [] }]);
    });

    it("starts a single choice from the stored value, unwrapped from its list", async () => {
      const wrapper = await openEditor({
        linkedEntityRelations: listRoles,
        metadata: roleField({ value: { formatter: "pill", label: ["admin"] } }),
      });
      expect(editor(wrapper).props("modelValue")).toBe("admin");
    });

    it("closes, refreshes the list and shows the usual notification after saving", async () => {
      mocks.saveScope.mockResolvedValue({ id: "USER-1" });
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("save", "editor");
      await flushPromises();
      expect(editor(wrapper).exists()).toBe(false);
      expect(refetchEntities).toHaveBeenCalled();
      expect(mocks.notify).toHaveBeenCalledWith(
        "notifications.success.entityUpdated.title",
        "notifications.success.entityUpdated.description",
      );
    });

    it("validates with the field's rules and doesn't save an invalid value", async () => {
      const wrapper = await openEditor({
        metadata: roleField({
          inputField: {
            type: "dropdownSingleselectMetadata",
            options: [],
            validation: { value: ["required"] },
          },
        }),
      });
      editor(wrapper).vm.$emit("save", "");
      await flushPromises();
      expect(mocks.saveScope).not.toHaveBeenCalled();
      expect(editor(wrapper).props("errorMessage")).toBe("Choose a value");
    });

    it("keeps the editor open with an error when saving fails", async () => {
      mocks.saveScope.mockRejectedValue(new Error("no"));
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("save", "editor");
      await flushPromises();
      expect(editor(wrapper).props("errorMessage")).toBe("Saving failed, try again");
    });

    it("closes without saving on cancel", async () => {
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("cancel");
      await flushPromises();
      expect(editor(wrapper).exists()).toBe(false);
      expect(mocks.saveScope).not.toHaveBeenCalled();
    });

    it("lets the leave prompt save the chosen value", async () => {
      mocks.saveScope.mockResolvedValue({ id: "USER-1" });
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("draft-change", "editor");
      editor(wrapper).vm.$emit("dirty-change", true);
      expect(await useEditScope().saveActive()).toBe(true);
      expect(
        mocks.saveScope.mock.calls[0][0].formInput.relations[0].metadata,
      ).toEqual([{ key: "roles", value: "editor" }]);
    });

    it("reports a changed editor to the leave prompt", async () => {
      const wrapper = await openEditor();
      editor(wrapper).vm.$emit("dirty-change", true);
      expect(useEditScope().hasUnsavedChanges.value).toBe(true);
    });
  });

  describe("a field of the row's own entity (ownField)", () => {
    const statusField = () => ({
      key: "status",
      label: "metadata.labels.status",
      value: "open",
      inputField: {
        type: "dropdownSingleselectMetadata",
        options: [
          { label: "Open", value: "open" },
          { label: "Processed", value: "processed" },
        ],
      },
    });
    const mountOwn = () =>
      mountField({
        metadata: statusField(),
        parentEntityId: "",
        linkedEntityId: "NO-1",
        linkedEntityRelations: {},
        ownField: true,
      });

    it("is editable without a relation back to a page entity", () => {
      const wrapper = mountOwn();
      expect(value(wrapper).attributes("role")).toBe("button");
      expect(wrapper.find('[data-cy="field-edit-pencil"]').exists()).toBe(true);
    });

    it("hugs the value and pencil, so the hover wash doesn't fill the whole cell", () => {
      expect(value(mountOwn()).classes()).toContain("w-fit");
    });

    // The wash bleeds out by --field-value-pad-x on both sides; capping the
    // box at the cell width would squeeze the value by that bleed in a cell
    // sized to its content (a pill clipped on a narrow list row).
    it("may be as wide as its cell plus the wash's bleed", () => {
      const classes = value(mountOwn()).classes();
      expect(classes).toContain(
        "max-w-[calc(100%_+_2*var(--field-value-pad-x))]",
      );
      expect(classes).not.toContain("max-w-full");
    });

    it("doesn't depend on a page entity's edit permission (the row's readOnly gates it)", () => {
      mocks.editState = reactive({ isEdit: false, permittedEditMode: undefined });
      expect(value(mountOwn()).attributes("role")).toBe("button");
    });

    it("opens with the entity's own value", async () => {
      const wrapper = mountOwn();
      await value(wrapper).trigger("click");
      await flushPromises();
      expect(editor(wrapper).props("modelValue")).toBe("open");
      expect(useEditScope().isActive("NO-1:status")).toBe(true);
    });

    it("saves only this key as the entity's own metadata", async () => {
      mocks.saveScope.mockResolvedValue({ id: "NO-1" });
      const wrapper = mountOwn();
      await value(wrapper).trigger("click");
      await flushPromises();
      editor(wrapper).vm.$emit("save", "processed");
      await flushPromises();
      expect(mocks.saveScope).toHaveBeenCalledWith({
        entityId: "NO-1",
        collection: "entities",
        formInput: {
          metadata: [{ key: "status", value: "processed" }],
          relations: [],
          updateOnlyRelations: false,
        },
      });
      expect(refetchEntities).toHaveBeenCalled();
    });
  });

  // A production's venues: the production holds ref_venues, the venue has
  // no relation back.
  describe("a value on the page entity's relation to the row (listingRelationType)", () => {
    const pastField = () => ({
      key: "past",
      label: "metadata.labels.past",
      value: false,
      inputField: { type: "checkbox" },
    });
    const mountVenue = (props: Record<string, unknown> = {}) =>
      mountField({
        metadata: pastField(),
        parentEntityId: "PROD-1",
        linkedEntityId: "ORG-1",
        linkedEntityRelations: {},
        listingRelationType: "ref_venues",
        ...props,
      });

    it("is editable without a relation back from the row", () => {
      expect(value(mountVenue()).attributes("role")).toBe("button");
    });

    it("is a plain value without a listing relation type", () => {
      const wrapper = mountVenue({ listingRelationType: undefined });
      expect(value(wrapper).attributes("role")).toBeUndefined();
    });

    it("saves only this key on the page entity's relation to the row", async () => {
      mocks.saveScope.mockResolvedValue({ id: "PROD-1" });
      const wrapper = mountVenue();
      await value(wrapper).trigger("click");
      await flushPromises();
      expect(editor(wrapper).props("modelValue")).toBe(false);
      editor(wrapper).vm.$emit("save", true);
      await flushPromises();
      expect(mocks.saveScope).toHaveBeenCalledWith({
        entityId: "PROD-1",
        collection: "entities",
        formInput: {
          metadata: [],
          relations: [
            {
              key: "ORG-1",
              type: "ref_venues",
              editStatus: "changed",
              metadata: [{ key: "past", value: true }],
            },
          ],
          updateOnlyRelations: true,
        },
      });
    });
  });
});
