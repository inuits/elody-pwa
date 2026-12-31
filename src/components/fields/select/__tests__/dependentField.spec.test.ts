import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";

vi.mock("@/generated-types/queries", async () => {
  const mocked = await import("@/__mocks__/queries");
  return { ...mocked, Unit: { ...mocked.Unit, Image: "IMAGE" } };
});
vi.mock("@/main", async () => (await import("./harness/mocks")).mainModule);
vi.mock("vue-i18n", async () => (await import("./harness/mocks")).i18nModule);
vi.mock("@/components/library/useBaseLibrary", async () => ({
  useBaseLibrary: (await import("./harness/fakeServer")).useFakeBaseLibrary,
}));
vi.mock(
  "@/composables/useManageEntities",
  async () => (await import("./harness/mocks")).manageEntitiesModule,
);
vi.mock(
  "@/composables/useConfirmModal",
  async () => (await import("./harness/mocks")).confirmModalModule,
);
vi.mock(
  "@/composables/useScopedEntityNavigation",
  async () => (await import("./harness/mocks")).navigationModule,
);
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: vi.fn().mockResolvedValue({}) }),
}));
const saveScope = vi.hoisted(() => vi.fn());
vi.mock("@/composables/useScopedSave", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/composables/useScopedSave")>()),
  saveScope,
}));

import { entity, server } from "./harness/fakeServer";
import { io } from "./harness/mocks";
import { mountField } from "./harness/mountField";
import { fields } from "./harness/clientFields";
import MetadataWrapper from "@/components/metadata/MetadataWrapper.vue";
import { useEditMode } from "@/composables/useEdit";
import { useEditScope } from "@/composables/useEditScope";

enableAutoUnmount(afterEach);

const MODEL = "hasDeviceModel";
const PROFILE = "hasDeviceProfile";
const link = (key: string, type: string, extra = {}) => ({
  key,
  type,
  ...extra,
});
const modelB = { label: "Model B", value: "MOD-2" };

const mountDevice = async (
  relationValues: Record<string, unknown[]> = {},
  modelField: Record<string, unknown> = {},
  {
    metadataProps = {},
    twice = false,
  }: { metadataProps?: Record<string, unknown>; twice?: boolean } = {},
) => {
  const field = await mountField({
    key: PROFILE,
    inputField: fields.pzaDeviceProfile,
    metadataProps,
    showTwice: twice,
    relationValues: {
      [MODEL]: [link("MOD-1", MODEL)],
      [PROFILE]: [link("PRF-1", PROFILE)],
      ...relationValues,
    },
    otherField: {
      key: MODEL,
      inputField: {
        ...fields.pzaDeviceProfile,
        relationType: MODEL,
        dependsOn: undefined,
        relationFilter: {
          ...fields.pzaDeviceProfile.relationFilter,
          value: `$relationValues.${MODEL}.key`,
        },
        ...modelField,
      },
    },
  });
  const wrappers = field.wrapper.findAllComponents(MetadataWrapper as any);
  const [profile] = wrappers;
  const model = wrappers[wrappers.length - 1];
  const editor = (wrapper: typeof model) =>
    wrapper.findComponent({ name: "InlineFieldEditor" });
  return {
    ...field,
    profileEditor: () => editor(profile),
    openProfile: async () => {
      await profile.find('[data-cy="field-value"]').trigger("click");
      await flushPromises();
    },
    changeModel: async (options = [modelB]) => {
      await model.find('[data-cy="field-value"]').trigger("click");
      await flushPromises();
      model
        .findComponent({ name: "BaseInputAutocomplete" })
        .vm.$emit("update:modelValue", options);
      await flushPromises();
    },
    saveModel: async () => {
      editor(model).vm.$emit("save");
      await flushPromises();
    },
    cancelModel: async () => {
      editor(model).vm.$emit("cancel");
      await flushPromises();
    },
  };
};

beforeEach(() => {
  server.reset();
  io.reset();
  server.entities = [
    entity("PRF-1", "IotDeviceProfile", "Profile A"),
    entity("PRF-2", "IotDeviceProfile", "Profile B"),
  ];
  saveScope.mockReset();
  saveScope.mockResolvedValue({ id: "E-1" });
  useEditMode("E-1").setPermittedEditMode({
    canUpdate: true,
    canDelete: false,
  });
});

describe("a field that depends on another one, on a detail page (pza)", () => {
  it("opens empty, with the matching options, after the other field is saved", async () => {
    const device = await mountDevice();
    await device.changeModel();
    expect(device.profileEditor().exists()).toBe(false);
    await device.saveModel();
    expect(device.profileEditor().exists()).toBe(true);
    expect(device.chips()).toEqual([]);
    expect(device.options()).toEqual(["Profile A", "Profile B"]);
    expect(
      server.requests.some(({ filters }) =>
        filters.some(({ value }) => value === "MOD-2"),
      ),
    ).toBe(true);
  });

  it("saves only the other field and keeps the stored value until a new one is saved", async () => {
    const device = await mountDevice();
    await device.changeModel();
    await device.saveModel();
    expect(saveScope).toHaveBeenCalledOnce();
    expect(
      saveScope.mock.calls[0][0].formInput.relations.map(
        ({ type }: { type: string }) => type,
      ),
    ).toEqual([MODEL, MODEL]);
    device.profileEditor().vm.$emit("cancel");
    await flushPromises();
    expect(saveScope).toHaveBeenCalledOnce();
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
    expect(device.chips()).toEqual(["Profile A"]);
  });

  it("keeps the stored value when the user clicks away without choosing", async () => {
    const device = await mountDevice();
    await device.changeModel();
    await device.saveModel();
    expect(device.chips()).toEqual([]);
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await flushPromises();
    expect(saveScope).toHaveBeenCalledOnce();
    expect(device.profileEditor().exists()).toBe(false);
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
    expect(device.chips()).toEqual(["Profile A"]);
  });

  it("keeps the stored value when another editor opens before a choice", async () => {
    const device = await mountDevice();
    await device.changeModel();
    await device.saveModel();
    const { requestOpen, release } = useEditScope();
    await requestOpen({ id: "other", isDirty: () => false });
    await flushPromises();
    release("other");
    expect(saveScope).toHaveBeenCalledOnce();
    expect(device.profileEditor().exists()).toBe(false);
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
    expect(device.chips()).toEqual(["Profile A"]);
  });

  it("replaces the old value by the new choice", async () => {
    const device = await mountDevice();
    await device.changeModel();
    await device.saveModel();
    await device.pick("Profile B");
    device.profileEditor().vm.$emit("save");
    await flushPromises();
    expect(
      saveScope.mock.calls[1][0].formInput.relations.map(
        ({ key, editStatus }: any) => [key, editStatus],
      ),
    ).toEqual([
      ["PRF-2", "new"],
      ["PRF-1", "deleted"],
    ]);
  });

  it("stays closed when the other field is cancelled or fails to save", async () => {
    const device = await mountDevice();
    await device.changeModel();
    await device.cancelModel();
    expect(device.profileEditor().exists()).toBe(false);
    saveScope.mockRejectedValue(new Error("no"));
    await device.changeModel();
    await device.saveModel();
    expect(device.profileEditor().exists()).toBe(false);
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
  });

  it("stays closed when it has no value", async () => {
    const device = await mountDevice({ [PROFILE]: [] });
    await device.changeModel();
    await device.saveModel();
    expect(device.profileEditor().exists()).toBe(false);
  });

  it("stays closed when only the metadata on the other link changed", async () => {
    const device = await mountDevice(
      {
        [MODEL]: [
          link("MOD-1", MODEL, { metadata: [{ key: "note", value: "old" }] }),
        ],
      },
      { metadataOnRelationFieldConfig: { enabled: true, key: "note" } },
    );
    await device.changeModel([
      {
        label: "Model A",
        value: "MOD-1",
        metadata: [{ key: "note", value: "new" }],
      } as any,
    ]);
    await device.saveModel();
    expect(saveScope).toHaveBeenCalledOnce();
    expect(device.profileEditor().exists()).toBe(false);
  });

  it("stays closed when the other relation changes without a save here", async () => {
    const device = await mountDevice();
    await device.setRelations(MODEL, [link("MOD-2", MODEL)]);
    expect(device.profileEditor().exists()).toBe(false);
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
  });

  it("opens one editor when the field is shown twice", async () => {
    const device = await mountDevice({}, {}, { twice: true });
    await device.changeModel();
    await device.saveModel();
    const editors = device.wrapper.findAllComponents({
      name: "InlineFieldEditor",
    });
    expect(editors).toHaveLength(1);
    editors[0].vm.$emit("cancel");
    await flushPromises();
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
    expect(
      device.wrapper.findAllComponents({ name: "InlineFieldEditor" }),
    ).toHaveLength(0);
  });

  it("stays closed when it is not shown", async () => {
    const device = await mountDevice(
      {},
      {},
      { metadataProps: { showOnlyInEditMode: true } },
    );
    await device.changeModel();
    await device.saveModel();
    expect(useEditScope().activeScope.value).toBeNull();
    expect(device.relationKeys(PROFILE)).toEqual(["PRF-1"]);
  });

  it("opens empty when the user goes to it straight from the changed field", async () => {
    const device = await mountDevice();
    await device.changeModel();
    await device.openProfile();
    expect(saveScope).toHaveBeenCalledOnce();
    expect(device.profileEditor().exists()).toBe(true);
    expect(device.chips()).toEqual([]);
  });
});
