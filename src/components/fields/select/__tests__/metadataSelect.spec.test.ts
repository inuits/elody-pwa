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
const modal = vi.hoisted(() => ({ parentId: undefined as string | undefined }));
vi.mock("@/composables/useModalActions", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/composables/useModalActions")>();
  return {
    ...actual,
    useModalActions: () => ({
      ...actual.useModalActions(),
      getParentId: () => modal.parentId,
    }),
  };
});

import { server } from "./harness/fakeServer";
import { io } from "./harness/mocks";
import { mountField, type FieldScenario } from "./harness/mountField";
import { fields } from "./harness/clientFields";
import { useEditMode } from "@/composables/useEdit";

enableAutoUnmount(afterEach);

const view = (s: Partial<FieldScenario>) =>
  mountField({ key: "role", inputField: fields.metadataSingle, ...s });
const edit = (s: Partial<FieldScenario>) =>
  view({ isEdit: true, formFlow: "edit", ...s });

beforeEach(() => {
  server.reset();
  io.reset();
  modal.parentId = undefined;
});

describe("R1 value kinds (metadata)", () => {
  it("stores a single choice as its value string", async () => {
    const field = await edit({});
    await field.pick("Member");
    expect(field.value()).toBe("venue_member");
  });

  it("stores a multi choice as a list of value strings", async () => {
    const field = await edit({
      key: "colours",
      inputField: fields.metadataMulti,
    });
    await field.pick("Red", "Green");
    expect(field.value()).toEqual(["red", "green"]);
  });

  it("shows the stored value as a chip with the option's label", async () => {
    const field = await edit({ value: "venue_admin" });
    expect(field.chips()).toEqual(["Admin"]);
  });
});

describe("R2 cardinality (metadata)", () => {
  it("replaces the choice of a single select", async () => {
    const field = await edit({ value: "venue_admin" });
    await field.pick("Member");
    expect(field.value()).toBe("venue_member");
  });

  it("clears a single select to an empty string", async () => {
    const field = await edit({ value: "venue_admin" });
    await field.setSelection([]);
    expect(field.value()).toBe("");
  });
});

describe("R3 contexts (metadata)", () => {
  it("shows read-only chips in view mode", async () => {
    const field = await view({ value: "venue_admin" });
    expect(field.props("disabled")).toBe(true);
    expect(field.chips()).toEqual(["Admin"]);
  });

  it("offers the field's options when edited in place", async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    const field = await view({ value: "venue_admin" });
    await field.openInline();
    const dropdown = field.wrapper.findComponent({ name: "AdvancedDropdown" });
    expect(
      (dropdown.props("options") as { label: string }[]).map((o) => o.label),
    ).toEqual(["Admin", "Member"]);
  });
});

describe("R6 search (metadata, client-side)", () => {
  const colours = (value?: string[]) =>
    edit({
      key: "colours",
      inputField: fields.metadataMulti,
      value,
      realSelect: true,
    });
  type Field = Awaited<ReturnType<typeof mountField>>;
  const multiselect = (field: Field) =>
    field.wrapper.findComponent({ name: "Multiselect" });
  const search = async (field: Field, term: string) => {
    (multiselect(field).vm as any).search = term;
    await flushPromises();
  };
  const offered = (field: Field): string[] =>
    (multiselect(field).vm as any).fo.map(
      ({ label }: { label: string }) => label,
    );

  it("narrows the options to the ones matching the search", async () => {
    const field = await colours();
    await search(field, "green");
    expect(offered(field)).toEqual(["Green", "Light green"]);
  });

  it("searches on the label, ignoring case", async () => {
    const field = await colours();
    await search(field, "LIGHT G");
    expect(offered(field)).toEqual(["Light green"]);
  });

  it("keeps the label of a chosen value while searching", async () => {
    const field = await colours(["light_green"]);
    await search(field, "red");
    expect(field.chips()).toEqual(["Light green"]);
  });

  it("offers all options again when the search is emptied", async () => {
    const field = await colours();
    await search(field, "red");
    await search(field, "");
    expect(offered(field)).toEqual(["Red", "Green", "Light green"]);
  });

  it("never asks the server for static options", async () => {
    const field = await colours();
    await search(field, "red");
    expect(server.requests).toEqual([]);
  });
});

describe("R4 options that change after the field is shown (metadata)", () => {
  it("offers the new options", async () => {
    const field = await edit({
      key: "colours",
      inputField: fields.metadataMulti,
    });
    await field.updateInputField({
      options: [
        ...fields.metadataMulti.options,
        { label: "Blue", value: "blue" },
      ],
    });
    expect(field.options()).toContain("Blue");
  });

  it("shows the label of a stored value once its option arrives", async () => {
    const field = await edit({
      inputField: { ...fields.metadataSingle, options: [] },
      value: "venue_admin",
      realSelect: true,
    });
    await field.updateInputField({ options: fields.metadataSingle.options });
    const select = field.wrapper.findComponent({ name: "Multiselect" });
    expect(select.text()).toContain("Admin");
    expect(select.text()).not.toContain("venue_admin");
    expect(field.value()).toBe("venue_admin");
  });

  it("shows the image of a stored value once its option arrives", async () => {
    const field = await edit({
      inputField: { ...fields.metadataSingle, options: [] },
      value: "a",
      realSelect: true,
    });
    await field.updateInputField({
      options: [{ label: "Alpha", value: "a", image: "alpha.jpg" }],
    });
    expect(field.wrapper.findComponent({ name: "ImageViewer" }).exists()).toBe(
      true,
    );
  });

  it("keeps a stored value that is not among the options when adding one", async () => {
    const field = await edit({
      key: "colours",
      inputField: fields.metadataMulti,
      value: ["purple"],
    });
    await field.pick("Red");
    expect(field.value()).toEqual(["purple", "red"]);
  });
});

describe("R12 free-text tags (vlacc code)", () => {
  const code = (value?: string[]) =>
    edit({ key: "code", inputField: fields.vlaccCode, value });

  it("adds a typed tag on blur and lets a chip be edited by clicking it", async () => {
    const field = await code();
    expect(field.props("createOptionConfig")).toEqual(
      expect.objectContaining({
        canCreateOption: true,
        addOnBlur: true,
        editOnTagClick: true,
      }),
    );
  });

  it("stores a created tag next to the existing ones", async () => {
    const field = await code(["A1"]);
    await field.createOption("B2");
    expect(field.value()).toEqual(["A1", "B2"]);
  });

  it("does not create tags on a field that does not allow it", async () => {
    const field = await edit({
      key: "colours",
      inputField: fields.metadataMulti,
    });
    expect(field.props("createOptionConfig").canCreateOption).toBeFalsy();
  });
});

describe("R13 autoSelectable (metadata)", () => {
  it("fills an empty field with the first option (vlacc cantook status)", async () => {
    const field = await edit({
      key: "status",
      inputField: fields.vlaccCantookStatus,
    });
    expect(field.value()).toBe("unverified");
  });

  it("keeps an existing value", async () => {
    const field = await edit({
      key: "status",
      inputField: {
        ...fields.vlaccCantookStatus,
        options: [
          { label: "A", value: "a" },
          { label: "B", value: "b" },
        ],
      },
      value: "b",
    });
    expect(field.value()).toBe("b");
  });
});

describe("R17 display (metadata)", () => {
  it("shows the empty-value label instead of a select when there is no value", async () => {
    const field = await view({ value: "" });
    expect(field.exists()).toBe(false);
  });

  it("styles chips as values, not relations", async () => {
    const field = await edit({});
    expect(field.props("relationType")).toBeUndefined();
  });
});

describe("R18 accessibility (metadata)", () => {
  it("is labelled by the field label", async () => {
    const field = await edit({});
    expect(field.props("labelledBy")).toMatch(/^field-label-/);
  });
});

describe("R19 translation", () => {
  it("translates option labels", async () => {
    io.translations = { en: { "metadata.labels.unverified": "Unverified" } };
    const field = await edit({
      key: "status",
      inputField: fields.vlaccCantookStatus,
    });
    expect(field.options()).toEqual(["Unverified"]);
  });

  it("updates option labels when the locale changes", async () => {
    io.translations = {
      en: { "metadata.labels.unverified": "Unverified" },
      nl: { "metadata.labels.unverified": "Niet geverifieerd" },
    };
    const field = await edit({
      key: "status",
      inputField: fields.vlaccCantookStatus,
    });
    io.locale.value = "nl";
    await field.search("");
    expect(field.options()).toEqual(["Niet geverifieerd"]);
  });
});
