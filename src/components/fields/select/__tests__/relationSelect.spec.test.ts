import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import { shallowRef } from "vue";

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

import { entity, server } from "./harness/fakeServer";
import { io } from "./harness/mocks";
import { mountField, type FieldScenario } from "./harness/mountField";
import { fields } from "./harness/clientFields";
import { useEditMode } from "@/composables/useEdit";
import { useFormHelper } from "@/composables/useFormHelper";

enableAutoUnmount(afterEach);

const rel = (key: string, type: string, editStatus?: string) => ({
  key,
  type,
  ...(editStatus ? { editStatus } : {}),
});

const languages = () => [
  entity("TAAL-1", "language", "English"),
  entity("TAAL-2", "language", "Dutch"),
  entity("TAAL-3", "language", "French"),
];

const view = (s: Partial<FieldScenario>) =>
  mountField({ key: "field", inputField: fields.plainRelationMulti, ...s });
const edit = (s: Partial<FieldScenario>) =>
  mountField({
    key: "field",
    inputField: fields.plainRelationMulti,
    isEdit: true,
    formFlow: "edit",
    ...s,
  });
const create = (s: Partial<FieldScenario>) =>
  edit({ formFlow: "create", relationValues: {}, ...s });

beforeEach(() => {
  server.reset();
  io.reset();
  modal.parentId = undefined;
  server.entities = languages();
});

describe("R1 value kinds", () => {
  it("binds a relation field to the form's relationValues of its relation type", async () => {
    const field = await create({});
    await field.pick("Dutch");
    expect(field.relationKeys("hasLanguage")).toEqual(["TAAL-2"]);
  });
});

describe("R2 cardinality", () => {
  it("adds to the selection of a multi select", async () => {
    const field = await create({});
    await field.pick("Dutch");
    await field.pick("French");
    expect(field.chips()).toEqual(["Dutch", "French"]);
  });

  it("replaces the selection of a single select", async () => {
    const field = await create({
      inputField: {
        ...fields.plainRelationMulti,
        type: "dropdownSingleselectRelations",
      },
    });
    await field.pick("Dutch");
    await field.pick("French");
    expect(field.chips()).toEqual(["French"]);
    expect(field.relationKeys("hasLanguage")).toEqual(["TAAL-3"]);
  });
});

describe("R3 contexts", () => {
  it("adds new relations when creating an entity", async () => {
    const field = await create({});
    await field.pick("Dutch");
    expect(field.relations("hasLanguage")).toEqual([
      expect.objectContaining({ key: "TAAL-2", editStatus: "new" }),
    ]);
  });

  it("replaces the relations of its type when editing an entity", async () => {
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await edit({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    await field.setSelection([{ label: "French", value: "TAAL-3" }]);
    expect(field.relationKeys("hasLanguage")).toEqual(["TAAL-3"]);
  });

  it("shows read-only chips, not an editable select, in view mode", async () => {
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    expect(field.props("disabled")).toBe(true);
    expect(field.chips()).toEqual(["English"]);
  });

  it("edits a relation in place from view mode", async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    await field.openInline();
    expect(field.inlineEditorOpen()).toBe(true);
    expect(field.props("disabled")).toBe(false);
  });
});

describe("R3 leaving the inline editor", () => {
  it("still shows the linked items after cancelling, without saving", async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    expect(field.chips()).toEqual(["English"]);
    await field.openInline();
    field.wrapper
      .findComponent({ name: "InlineFieldEditor" })
      .vm.$emit("cancel");
    await flushPromises();
    expect(field.inlineEditorOpen()).toBe(false);
    expect(field.chips()).toEqual(["English"]);
  });
});

describe("R4 initial options", () => {
  it("offers every entity of the field's type when creating", async () => {
    const field = await create({});
    expect(field.options()).toEqual(["English", "Dutch", "French"]);
  });

  it("offers every entity of the field's type when editing", async () => {
    const field = await edit({ relationValues: { hasLanguage: [] } });
    expect(field.options()).toEqual(["English", "Dutch", "French"]);
  });

  it("asks for the entities related to the parent in view mode", async () => {
    server.linked = { "E-1": ["TAAL-2"] };
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-2", "hasLanguage")] },
    });
    expect(server.last()?.filters).toEqual([
      expect.objectContaining({
        key: ["elody:1|relations.isLanguageFor.key"],
        value: ["E-1"],
      }),
    ]);
    expect(field.chips()).toEqual(["Dutch"]);
  });

  it("resolves a relationFilter path on the parent entity in view mode", async () => {
    server.entities = [
      entity("BIB-1", "bibliographicalReference", "Smith 1999"),
      entity("BIB-2", "bibliographicalReference", "Jones 2001"),
    ];
    const field = await view({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: {
        ref_bibliographical_references: [
          rel("BIB-2", "ref_bibliographical_references"),
        ],
      },
    });
    expect(field.chips()).toEqual(["Jones 2001"]);
  });

  it("uses the RetrievingOptions filters with the type filter as entity type", async () => {
    server.entities = [entity("CRS-1", "coordinateReferenceSystem", "WGS84")];
    await create({ inputField: fields.podiumnetNotificationVenues });
    expect(server.requests[0]).toEqual(
      expect.objectContaining({ entityType: "organization" }),
    );
  });
});

describe("R5 prefetched selection", () => {
  it("shows the selection from the entity query without asking for it again", async () => {
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
      provide: {
        EntitySelectedOptions: shallowRef({
          entityId: "E-1",
          byRelation: Promise.resolve(
            new Map([
              ["hasLanguage", [entity("TAAL-1", "language", "English")]],
            ]),
          ),
        }),
      },
    });
    expect(field.chips()).toEqual(["English"]);
    expect(server.requests).toEqual([]);
  });
});

describe("R6 search", () => {
  it("searches on the server with the SearchingOptions filter", async () => {
    const field = await create({});
    await field.search("dut");
    expect(server.last()?.filters).toContainEqual(
      expect.objectContaining({
        key: ["elody:1|properties.title.value"],
        value: "dut",
      }),
    );
    expect(field.options()).toEqual(["Dutch"]);
  });

  it("puts the search term in the '*' placeholder of the RetrievingOptions filters", async () => {
    server.entities = [
      entity("ORG-1", "organization", {
        name: "Antwerp agency",
        title: "Antwerp agency",
      }),
    ];
    const field = await create({ inputField: fields.podiumnetBookingAgency });
    await field.search("antw");
    expect(server.last()?.filters).toContainEqual(
      expect.objectContaining({
        key: ["podiumnet:1|properties.name.value"],
        value: "antw",
      }),
    );
  });

  it("debounces typing into one request", async () => {
    const field = await create({});
    const before = server.requests.length;
    await Promise.all([
      field.search("d"),
      field.search("du"),
      field.search("dut"),
    ]);
    expect(server.requests.length - before).toBe(1);
  });

  it("keeps the options of the last search when an older reply arrives later", async () => {
    const field = await create({});
    server.hold = true;
    await field.search("eng");
    await field.search("fre");
    await server.drain();
    expect(field.options()).toEqual(["French"]);
  });

  it("shows a loading state while options load", async () => {
    server.hold = true;
    const field = await create({});
    expect(field.props("loading")).toBe(true);
    server.releaseAll();
    await flushPromises();
    expect(field.props("loading")).toBe(false);
  });
});

describe("R7 variables in filters", () => {
  const crs = () => [
    entity("CRS-1", "coordinateReferenceSystem", "WGS84"),
    entity("CRS-2", "coordinateReferenceSystem", "Lambert 72"),
    entity("CRS-3", "coordinateReferenceSystem", "UTM"),
  ];

  it("fills a $variable with every related key when returnIdAtIndex is -1 (vliz)", async () => {
    server.entities = crs();
    const field = await edit({
      inputField: fields.vlizCoordinateReferenceSystem,
      relationValues: {
        hasCoordinateReferenceSystem: [
          rel("CRS-1", "hasCoordinateReferenceSystem"),
          rel("CRS-3", "hasCoordinateReferenceSystem"),
        ],
      },
    });
    expect(server.requests.flatMap(({ filters }) => filters)).toContainEqual(
      expect.objectContaining({
        key: ["vliz:1|identifiers"],
        value: ["CRS-1", "CRS-3"],
      }),
    );
    expect(field.options()).toEqual(["WGS84", "UTM"]);
  });

  it("shows the related entities through the default relation filter in view mode (vliz)", async () => {
    server.entities = crs();
    server.linked = { "E-1": ["CRS-2"] };
    const field = await view({
      inputField: fields.vlizCoordinateReferenceSystem,
      relationValues: {
        hasCoordinateReferenceSystem: [
          rel("CRS-2", "hasCoordinateReferenceSystem"),
        ],
      },
    });
    expect(server.requests[0].filters).toContainEqual(
      expect.objectContaining({
        key: ["elody:1|relations.isCoordinateReferenceSystemFor.key"],
        value: ["E-1"],
      }),
    );
    expect(field.chips()).toEqual(["Lambert 72"]);
  });

  it("prefers a newly added relation for a $variable (pza)", async () => {
    server.entities = [entity("PRF-1", "IotDeviceProfile", "Profile A")];
    await create({
      inputField: fields.pzaDeviceProfile,
      relationValues: {
        hasDeviceModel: [
          rel("MOD-1", "hasDeviceModel"),
          rel("MOD-2", "hasDeviceModel", "new"),
        ],
      },
    });
    expect(server.requests[0].filters).toContainEqual(
      expect.objectContaining({
        key: ["iot:1|properties.ref_device_model.value"],
        value: "MOD-2",
      }),
    );
  });

  it("keeps the $variable when its relations are all deleted", async () => {
    await create({
      inputField: fields.pzaDeviceProfile,
      relationValues: {
        hasDeviceModel: [rel("MOD-1", "hasDeviceModel", "deleted")],
      },
    });
    expect(server.requests[0].filters).toContainEqual(
      expect.objectContaining({ value: "$hasDeviceModel" }),
    );
  });

  it("uses the link that is left when another one is removed", async () => {
    const field = await edit({
      inputField: fields.pzaDeviceProfile,
      formId: "TRK-1",
      relationValues: {
        hasDeviceModel: [
          rel("MOD-1", "hasDeviceModel", "deleted"),
          rel("MOD-2", "hasDeviceModel"),
        ],
      },
    });
    await field.search("");
    expect(JSON.stringify(server.last()?.filters)).toContain("MOD-2");
  });

  it("resolves a $variable on the modal's parent form (podiumnet)", async () => {
    modal.parentId = "PARENT-1";
    server.entities = [entity("ORG-1", "organization", "Venue A")];
    const parentField = await create({
      formId: "PARENT-1",
      relationValues: { ref_venues: [rel("ORG-1", "ref_venues")] },
    });
    await create({ inputField: fields.podiumnetNotificationVenues });
    expect(server.last()?.filters).toContainEqual(
      expect.objectContaining({ key: ["podiumnet:1|id"], value: ["ORG-1"] }),
    );
    parentField.wrapper.unmount();
  });

  it("passes lookup and operator settings through unchanged", async () => {
    await create({ inputField: fields.podiumnetBookingAgency });
    expect(server.requests[0].filters).toContainEqual(
      expect.objectContaining({
        lookup: expect.objectContaining({ from: "users_actual" }),
        value: "user@example.org",
      }),
    );
  });
});

describe("R8 dependsOn (pza device profile)", () => {
  const mountProfile = () =>
    create({
      inputField: fields.pzaDeviceProfile,
      relationValues: { hasDeviceModel: [rel("MOD-1", "hasDeviceModel")] },
    });

  it("reloads the options when the field it depends on changes", async () => {
    server.entities = [entity("PRF-1", "IotDeviceProfile", "Profile A")];
    const field = await mountProfile();
    const before = server.requests.length;
    await field.setRelations("hasDeviceModel", [
      rel("MOD-1", "hasDeviceModel", "deleted"),
      rel("MOD-2", "hasDeviceModel", "new"),
    ]);
    expect(server.requests.length).toBeGreaterThan(before);
    expect(server.last()?.filters).toContainEqual(
      expect.objectContaining({ value: "MOD-2" }),
    );
  });

  it("clears its value when one new choice replaces another new one", async () => {
    server.entities = [entity("PRF-1", "IotDeviceProfile", "Profile A")];
    const field = await create({
      inputField: fields.pzaDeviceProfile,
      relationValues: {
        hasDeviceModel: [rel("MOD-1", "hasDeviceModel", "new")],
      },
    });
    await field.pick("Profile A");
    await field.setRelations("hasDeviceModel", [
      rel("MOD-2", "hasDeviceModel", "new"),
    ]);
    expect(field.chips()).toEqual([]);
    expect(field.relationKeys("hasDeviceProfile")).toEqual([]);
  });

  it("keeps its value when the other field is saved with the same choice", async () => {
    server.entities = [entity("PRF-1", "IotDeviceProfile", "Profile A")];
    const field = await create({
      inputField: fields.pzaDeviceProfile,
      relationValues: {
        hasDeviceModel: [
          rel("MOD-1", "hasDeviceModel", "deleted"),
          rel("MOD-2", "hasDeviceModel", "new"),
        ],
      },
    });
    await field.pick("Profile A");
    await field.setRelations("hasDeviceModel", [
      rel("MOD-2", "hasDeviceModel"),
    ]);
    expect(field.chips()).toEqual(["Profile A"]);
  });

  it("clears its value when the field it depends on really changes", async () => {
    server.entities = [entity("PRF-1", "IotDeviceProfile", "Profile A")];
    const field = await mountProfile();
    await field.pick("Profile A");
    await field.setRelations("hasDeviceModel", [
      rel("MOD-1", "hasDeviceModel", "deleted"),
      rel("MOD-2", "hasDeviceModel", "new"),
    ]);
    expect(field.chips()).toEqual([]);
  });
});

describe("R9 option labels and order", () => {
  it("labels an option with its title", async () => {
    const field = await create({});
    expect(field.options()).toContain("English");
  });

  it("builds label and secondary label from optionLabelKeys (vlacc)", async () => {
    server.entities = [
      entity("PERS-1", "person", { name: "Rubens", life_dates: "1577-1640" }),
    ];
    const field = await create({ inputField: fields.vlaccAuthorName });
    expect(field.props("options")[0]).toEqual(
      expect.objectContaining({ label: "Rubens", secondaryLabel: "1577-1640" }),
    );
  });

  it("asks the server to sort by optionsOrderByKey (podiumnet)", async () => {
    await create({ inputField: fields.podiumnetBookingAgency });
    expect(server.requests[0]).toEqual(
      expect.objectContaining({
        sortKey: "properties.name.value",
        sortAsc: true,
      }),
    );
  });

  it("shows a multilingual title in the current locale", async () => {
    io.locale.value = "nl";
    server.entities = [
      entity("TAAL-1", "language", {
        title: [
          { lang: "en", value: "English" },
          { lang: "nl", value: "Engels" },
        ],
      }),
    ];
    const field = await create({});
    expect(field.options()).toEqual(["Engels"]);
  });
});

describe("R10 prefill and preselect", () => {
  const prefilled = (key: string) =>
    create({
      inputField: fields.podiumnetBookingAgency,
      relationValues: {
        ref_booking_agency: [rel(key, "ref_booking_agency", "new")],
      },
    });
  const twoAgencies = () => [
    entity("ORG-1001", "organization", { name: "Agency" }),
    entity("ORG-1002", "organization", { name: "Other agency" }),
  ];

  it("resolves a prefilled id to its entity by id", async () => {
    server.entities = twoAgencies();
    io.entitiesById["ORG-1001"] = {
      id: "ORG-1001",
      intialValues: { title: "Agency" },
    };
    const field = await prefilled("ORG-1001");
    expect(field.chips()).toEqual(["Agency"]);
    expect(field.chipValues()).toEqual(["ORG-1001"]);
  });

  it("keeps an unknown prefilled label as a label-only chip", async () => {
    server.entities = twoAgencies();
    const field = await prefilled("Brand new agency");
    expect(field.chips()).toEqual(["Brand new agency"]);
    expect(field.chipValues()).toEqual(["Brand new agency"]);
  });
});

describe("R11 create from option", () => {
  it("asks for confirmation, creates the entity and selects it", async () => {
    const field = await create({ inputField: fields.vlaccCreatableRelation });
    await field.createOption("Thriller");
    expect(io.confirm).toHaveBeenCalledOnce();
    expect(io.createEntity).toHaveBeenCalledWith({
      entityType: "genre",
      metadata: [
        { key: "name", value: "Thriller" },
        { key: "status", value: "unverified" },
      ],
    });
    expect(field.chips()).toEqual(["Thriller"]);
    expect(field.relationKeys("ref_genres")).toEqual(["NEW-Thriller"]);
  });

  it("creates nothing when the user cancels", async () => {
    io.confirmAnswer = "cancel";
    const field = await create({ inputField: fields.vlaccCreatableRelation });
    await field.createOption("Thriller");
    expect(io.createEntity).not.toHaveBeenCalled();
    expect(field.chips()).toEqual([]);
  });

  it("offers no create option when the field does not allow it", async () => {
    const field = await create({});
    expect(field.props("createOptionConfig").canCreateOption).toBeFalsy();
  });
});

describe("R11 create from option, edge cases", () => {
  it("replaces the choice of a single select", async () => {
    server.entities = [entity("GEN-1", "genre", "Crime")];
    const field = await create({
      inputField: {
        ...fields.vlaccCreatableRelation,
        type: "dropdownSingleselectRelations",
      },
    });
    await field.pick("Crime");
    await field.createOption("Thriller");
    expect(field.chips()).toEqual(["Thriller"]);
    expect(field.relationKeys("ref_genres")).toEqual(["NEW-Thriller"]);
  });

  it("gives an entity created in the inline editor its extra metadata", async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    const field = await view({ inputField: fields.vlaccCreatableRelation });
    await field.openInline();
    await field.createOption("Thriller");
    expect(io.createEntity).toHaveBeenCalledWith({
      entityType: "genre",
      metadata: [
        { key: "name", value: "Thriller" },
        { key: "status", value: "unverified" },
      ],
    });
  });
});

describe("R13 autoSelectable (relations)", () => {
  it("keeps every prefilled value when the last search finds one entity", async () => {
    server.entities = [
      entity("ORG-1", "organization", { name: "Agency A" }),
      entity("ORG-2", "organization", { name: "Agency B" }),
    ];
    server.hold = true;
    const field = await create({
      inputField: {
        ...fields.podiumnetBookingAgency,
        type: "dropdownMultiselectRelations",
      },
      relationValues: {
        ref_booking_agency: [
          rel("Agency A", "ref_booking_agency", "new"),
          rel("Agency B", "ref_booking_agency", "new"),
        ],
      },
    });
    for (let reply = 0; reply < 3; reply++) {
      server.releaseAll();
      await flushPromises();
    }
    expect(field.relationKeys("ref_booking_agency")).toEqual([
      "ORG-1",
      "ORG-2",
    ]);
  });

  const multiAgency = {
    ...fields.podiumnetBookingAgency,
    type: "dropdownMultiselectRelations",
  };
  const agencies = () => [
    entity("ORG-1", "organization", { name: "Agency A" }),
    entity("ORG-2", "organization", { name: "Agency B" }),
  ];
  const releaseReplies = async (count: number) => {
    for (let reply = 0; reply < count; reply++) {
      server.releaseAll();
      await flushPromises();
    }
  };

  it("resolves values the form gets after the field is shown (vlacc)", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({ inputField: multiAgency });
    field.form().resetForm(
      {
        values: {
          intialValues: {},
          relationValues: { ref_booking_agency: ["Agency A"] },
        },
      },
      { force: true },
    );
    await releaseReplies(3);
    expect(field.chips()).toEqual(["Agency A"]);
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
  });

  it("keeps what the user picks while prefilled values are looked up", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: {
        ref_booking_agency: [rel("Agency A", "ref_booking_agency", "new")],
      },
    });
    await releaseReplies(1);
    await field.pick("Agency B");
    expect(field.relationKeys("ref_booking_agency")).toEqual([
      "Agency A",
      "ORG-2",
    ]);
    await releaseReplies(2);
    expect(field.relationKeys("ref_booking_agency")).toEqual([
      "ORG-1",
      "ORG-2",
    ]);
  });

  it("can be saved with its prefilled values while they are looked up", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: { ref_booking_agency: ["Agency A", "Agency B"] },
    });
    await releaseReplies(1);
    const { relationValues } = field.form().values as any;
    expect(
      useFormHelper()
        .parseRelationValuesForFormSubmit(relationValues)
        .map(({ key }: { key: string }) => key),
    ).toEqual(["Agency A", "Agency B"]);
  });

  it("ignores an empty prefilled entry", async () => {
    server.entities = agencies();
    const field = await create({
      inputField: multiAgency,
      relationValues: { ref_booking_agency: [null, "Agency A"] },
    });
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
  });

  it("does not bring back a prefilled value the user removes during its lookup", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: { ref_booking_agency: ["Agency A", "Agency B"] },
    });
    await releaseReplies(1);
    await field.setSelection(field.props("modelValue").slice(1));
    await releaseReplies(3);
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-2"]);
  });

  it("does not copy a link that was removed on the parent", async () => {
    server.entities = agencies();
    const field = await create({
      inputField: multiAgency,
      relationValues: {
        ref_booking_agency: [
          rel("Agency A", "ref_booking_agency", "new"),
          rel("Agency B", "ref_booking_agency", "deleted"),
        ],
      },
    });
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
  });

  it("links the first of several prefilled values in a single select", async () => {
    server.entities = agencies();
    const field = await create({
      inputField: fields.podiumnetBookingAgency,
      relationValues: { ref_booking_agency: ["Agency A", "Agency B"] },
    });
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
  });

  it("keeps the metadata when only the second of two equal values has it", async () => {
    server.entities = agencies();
    const metadata = [{ key: "role", value: "main" }];
    const field = await create({
      inputField: multiAgency,
      relationValues: {
        ref_booking_agency: [
          rel("Agency A", "ref_booking_agency", "new"),
          { ...rel("agency a", "ref_booking_agency", "new"), metadata },
        ],
      },
    });
    expect(field.relations("ref_booking_agency")).toEqual([
      expect.objectContaining({ key: "ORG-1", metadata }),
    ]);
  });

  it("does not select the only option again after the user cleared it in a create form", async () => {
    server.entities = agencies().slice(0, 1);
    const field = await create({ inputField: multiAgency });
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
    await field.setSelection([]);
    await field.search("zz");
    await field.search("");
    expect(field.relationKeys("ref_booking_agency")).toEqual([]);
  });

  it("writes nothing after the field is gone", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: prefilledAgencyA(),
    });
    await releaseReplies(1);
    field.wrapper.unmount();
    await releaseReplies(3);
    expect(field.relationKeys("ref_booking_agency")).toEqual([]);
  });

  it("shows the name of a value copied by id in the real select, also after another pick", async () => {
    server.entities = agencies();
    io.entitiesById["ORG-1001"] = {
      id: "ORG-1001",
      intialValues: { title: "Agency Z" },
    };
    const field = await create({
      inputField: multiAgency,
      relationValues: {
        ref_booking_agency: [rel("ORG-1001", "ref_booking_agency", "new")],
      },
      realSelect: true,
    });
    const select = field.wrapper.findComponent({ name: "Multiselect" });
    expect(select.text()).toContain("Agency Z");
    expect(select.text()).not.toContain("ORG-1001");
    (select.vm as any).select({ label: "Agency B", value: "ORG-2" });
    await flushPromises();
    expect(field.chips()).toEqual(["Agency Z", "Agency B"]);
  });

  it.each([false, true])(
    "keeps metadata typed into a chip while its value is looked up (real select: %s)",
    async (realSelect) => {
      server.entities = agencies();
      server.hold = true;
      const field = await create({
        inputField: {
          ...multiAgency,
          metadataOnRelationFieldConfig: { enabled: true, key: "role" },
        },
        relationValues: prefilledAgencyA({
          metadata: [{ key: "role", value: "main" }],
        }),
        realSelect,
      });
      await releaseReplies(1);
      expect(field.props("initialTagInputValues")).toEqual(
        new Map([["Agency A", "main"]]),
      );
      await field.setChipInputs(new Map([["Agency A", "second"]]));
      await releaseReplies(3);
      expect(field.relations("ref_booking_agency")).toEqual([
        expect.objectContaining({
          key: "ORG-1",
          metadata: [{ key: "role", value: "second" }],
        }),
      ]);
      expect(field.props("initialTagInputValues")).toEqual(
        new Map([["ORG-1", "second"]]),
      );
    },
  );

  it("does not overwrite a newer choice with a late lookup", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: prefilledAgencyA(),
    });
    await releaseReplies(1);
    field.wrapper.unmount();
    await field.setRelations("ref_booking_agency", [
      rel("ORG-2", "ref_booking_agency", "new"),
    ]);
    await releaseReplies(3);
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-2"]);
  });

  it("does not write a late lookup into a form that replaced its own under a visible field", async () => {
    server.entities = agencies();
    server.hold = true;
    await create({
      inputField: multiAgency,
      relationValues: prefilledAgencyA(),
    });
    await releaseReplies(1);
    const next = await create({ inputField: fields.plainRelationMulti });
    await releaseReplies(3);
    expect(next.relationKeys("ref_booking_agency")).toEqual([]);
  });

  it("does not write into a form that replaced its own before the field is gone", async () => {
    server.entities = agencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: prefilledAgencyA(),
    });
    await releaseReplies(1);
    const next = await create({ inputField: fields.plainRelationMulti });
    field.wrapper.unmount();
    await releaseReplies(3);
    expect(next.relationKeys("ref_booking_agency")).toEqual([]);
  });

  it("links nothing after the inline editor is cancelled", async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    server.entities = agencies().slice(0, 1);
    const field = await view({ inputField: multiAgency });
    server.hold = true;
    await field.openInline();
    field.wrapper
      .findComponent({ name: "InlineFieldEditor" })
      .vm.$emit("cancel");
    await flushPromises();
    await releaseReplies(3);
    expect(field.relationKeys("ref_booking_agency")).toEqual([]);
  });

  const manyAgencies = () => [
    ...Array.from({ length: 25 }, (_, index) =>
      entity(`ORG-X${index}`, "organization", { name: `Other ${index}` }),
    ),
    entity("ORG-1", "organization", { name: "Agency A" }),
  ];
  const prefilledAgencyA = (extra = {}) => ({
    ref_booking_agency: [
      { ...rel("Agency A", "ref_booking_agency", "new"), ...extra },
    ],
  });

  it("links the entity when the user types while its name is looked up", async () => {
    server.entities = manyAgencies();
    server.hold = true;
    const field = await create({
      inputField: multiAgency,
      relationValues: prefilledAgencyA(),
    });
    await releaseReplies(1);
    await field.search("Other 2");
    await releaseReplies(5);
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
    expect(field.options()).toContain("Other 2");
    expect(field.options()).not.toContain("Other 1");
  });

  it("does not add values of a closed create form to the next one", async () => {
    server.entities = manyAgencies();
    server.hold = true;
    const closed = await create({
      inputField: multiAgency,
      relationValues: prefilledAgencyA(),
    });
    await releaseReplies(1);
    const late = server.pending.splice(0);
    closed.wrapper.unmount();
    const field = await create({ inputField: multiAgency });
    await releaseReplies(5);
    late.forEach(({ release }) => release());
    await flushPromises();
    await releaseReplies(5);
    expect(field.relationKeys("ref_booking_agency")).toEqual([]);
  });

  it("links an entity once when its id and its name are both prefilled", async () => {
    server.entities = [entity("ORG-100", "organization", { name: "Agency A" })];
    io.entitiesById["ORG-100"] = {
      id: "ORG-100",
      intialValues: { title: "Agency A" },
    };
    const field = await create({
      inputField: multiAgency,
      relationValues: {
        ref_booking_agency: [
          rel("ORG-100", "ref_booking_agency", "new"),
          rel("Agency A", "ref_booking_agency", "new"),
        ],
      },
    });
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-100"]);
  });

  it("keeps the metadata of a prefilled link, also after another pick", async () => {
    server.entities = agencies();
    const field = await create({
      inputField: {
        ...multiAgency,
        metadataOnRelationFieldConfig: { enabled: true, key: "role" },
      },
      relationValues: prefilledAgencyA({
        metadata: [
          { key: "role", value: "main" },
          { key: "hidden", value: true },
        ],
      }),
    });
    expect(field.props("initialTagInputValues") as Map<string, string>).toEqual(
      new Map([["ORG-1", "main"]]),
    );
    await field.setChipInputs(new Map([["ORG-1", "second"]]));
    await field.pick("Agency B");
    const [first, second] = field.relations("ref_booking_agency");
    expect(first.key).toBe("ORG-1");
    expect(first.metadata).toHaveLength(2);
    expect(first.metadata).toEqual(
      expect.arrayContaining([
        { key: "role", value: "second" },
        { key: "hidden", value: true },
      ]),
    );
    expect(second).toMatchObject({ key: "ORG-2" });
  });

  it("does not link the only option again after the user cleared it", async () => {
    server.entities = agencies().slice(0, 1);
    server.hold = true;
    const field = await edit({ inputField: multiAgency });
    await field.setSelection([{ label: "Agency A", value: "ORG-1" } as any]);
    await field.setSelection([]);
    await releaseReplies(5);
    expect(field.relationKeys("ref_booking_agency")).toEqual([]);
  });

  it("does not replace a stored link by the only option when editing", async () => {
    server.entities = [
      entity("ORG-1", "organization", { name: "Only agency" }),
    ];
    const field = await edit({
      inputField: fields.podiumnetBookingAgency,
      relationValues: {
        ref_booking_agency: [rel("ORG-9", "ref_booking_agency")],
      },
    });
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-9"]);
  });

  it("selects the only option", async () => {
    server.entities = [entity("ORG-1", "organization", "Only agency")];
    const field = await create({ inputField: fields.podiumnetBookingAgency });
    expect(field.chips()).toEqual(["Only agency"]);
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-1"]);
  });

  it("selects nothing when there is more than one option", async () => {
    server.entities = [
      entity("ORG-1", "organization", "Agency A"),
      entity("ORG-2", "organization", "Agency B"),
    ];
    const field = await create({ inputField: fields.podiumnetBookingAgency });
    expect(field.chips()).toEqual([]);
  });
});

describe("R14 metadata on relation (ugent page_number)", () => {
  const bib = () => [entity("BIB-1", "bibliographicalReference", "Smith 1999")];

  it("shows an input on each chip", async () => {
    server.entities = bib();
    const field = await create({
      inputField: fields.ugentBibliographicalReferences,
    });
    expect(field.props("displayInputForTag")).toBe(true);
  });

  it("loads the chip inputs from the relations", async () => {
    server.entities = bib();
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: {
        ref_bibliographical_references: [
          {
            ...rel("BIB-1", "ref_bibliographical_references"),
            metadata: [{ key: "page_number", value: "12" }],
          },
        ],
      },
    });
    expect(field.props("initialTagInputValues")).toEqual(
      new Map([["BIB-1", "12"]]),
    );
  });

  it("writes the chip input back onto the relation", async () => {
    server.entities = bib();
    const field = await create({
      inputField: fields.ugentBibliographicalReferences,
    });
    await field.pick("Smith 1999");
    await field.setChipInputs(new Map([["BIB-1", "42"]]));
    expect(field.relations("ref_bibliographical_references")).toEqual([
      expect.objectContaining({
        key: "BIB-1",
        metadata: [{ key: "page_number", value: "42" }],
      }),
    ]);
  });
});

describe("editing a selection only touches what the user changed", () => {
  it("stores no empty metadata on a new link", async () => {
    server.entities = bibs(1);
    const field = await create({
      inputField: fields.ugentBibliographicalReferences,
    });
    await field.pick("Reference 0");
    await field.setChipInputs(new Map([["BIB-0", ""]]));
    expect(field.relations(TYPE)[0].metadata ?? []).toEqual([]);
  });

  const TYPE = "ref_bibliographical_references";
  const bibs = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      entity(`BIB-${i}`, "bibliographicalReference", `Reference ${i}`),
    );
  const linked = (count: number, metadata?: unknown[]) => ({
    [TYPE]: Array.from({ length: count }, (_, i) => ({
      ...rel(`BIB-${i}`, TYPE),
      ...(metadata ? { metadata } : {}),
    })),
  });
  const extra = () => entity("BIB-NEW", "bibliographicalReference", "Extra");
  const addExtra = async (field: Awaited<ReturnType<typeof edit>>) =>
    field.setSelection([
      ...field.props("modelValue"),
      { label: "Extra", value: "BIB-NEW" },
    ]);
  const statusOf = (field: Awaited<ReturnType<typeof edit>>, key: string) =>
    field.relations(TYPE).find((r) => r.key === key)?.editStatus;

  it("loads every linked item, not only the first page", async () => {
    server.entities = bibs(25);
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(25),
    });
    expect(field.chips()).toHaveLength(25);
  });

  it("keeps all 25 links when one is added", async () => {
    server.entities = [...bibs(25), extra()];
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(25),
    });
    await addExtra(field);
    expect(field.relationKeys(TYPE)).toHaveLength(26);
    expect(field.relations(TYPE).filter((r) => r.editStatus)).toEqual([
      expect.objectContaining({ key: "BIB-NEW", editStatus: "new" }),
    ]);
  });

  it("keeps a link whose item could not be loaded", async () => {
    server.entities = [...bibs(2), extra()];
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(3),
    });
    await addExtra(field);
    expect(field.relationKeys(TYPE)).toEqual([
      "BIB-0",
      "BIB-1",
      "BIB-2",
      "BIB-NEW",
    ]);
  });

  it("removes only the link the user takes out", async () => {
    server.entities = bibs(3);
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(3),
    });
    await field.setSelection(field.props("modelValue").slice(1));
    expect(statusOf(field, "BIB-0")).toBe("deleted");
    expect(field.relationKeys(TYPE)).toEqual(["BIB-1", "BIB-2"]);
  });

  it("still replaces a link that could not be loaded in a single select", async () => {
    server.entities = [entity("TAAL-2", "language", "Dutch")];
    const field = await edit({
      inputField: {
        ...fields.plainRelationMulti,
        type: "dropdownSingleselectRelations",
      },
      relationValues: { hasLanguage: [rel("TAAL-GONE", "hasLanguage")] },
    });
    await field.setSelection([{ label: "Dutch", value: "TAAL-2" }]);
    expect(field.relationKeys("hasLanguage")).toEqual(["TAAL-2"]);
  });

  it("keeps metadata on a link that the field does not show", async () => {
    server.entities = [...bibs(2), extra()];
    const metadata = [
      { key: "order", value: 7 },
      { key: "page_number", value: "12" },
    ];
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(2, metadata),
    });
    await addExtra(field);
    expect(field.relations(TYPE)[0].metadata).toEqual(metadata);
  });

  it("changes one metadata value and leaves the others", async () => {
    server.entities = bibs(1);
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(1, [
        { key: "order", value: 7 },
        { key: "page_number", value: "12" },
      ]),
    });
    await field.setChipInputs(new Map([["BIB-0", "42"]]));
    expect(field.relations(TYPE)).toEqual([
      expect.objectContaining({
        key: "BIB-0",
        editStatus: "changed",
        metadata: [
          { key: "order", value: 7 },
          { key: "page_number", value: "42" },
        ],
      }),
    ]);
  });

  it("sends an empty value when a metadata value is cleared, because the backend keeps what is not mentioned", async () => {
    server.entities = bibs(1);
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: linked(1, [{ key: "page_number", value: "12" }]),
    });
    await field.setChipInputs(new Map([["BIB-0", ""]]));
    expect(field.relations(TYPE)).toEqual([
      expect.objectContaining({
        editStatus: "changed",
        metadata: [{ key: "page_number", value: "" }],
      }),
    ]);
  });

  it("links an item again with its metadata when it was taken out and put back", async () => {
    server.entities = bibs(1);
    const field = await edit({
      inputField: {
        ...fields.ugentBibliographicalReferences,
        metadataOnRelationFieldConfig: undefined,
      },
      relationValues: linked(1, [{ key: "order", value: 7 }]),
    });
    const before = field.props("modelValue");
    await field.setSelection([]);
    await field.setSelection(before);
    expect(field.relations(TYPE)).toEqual([
      expect.objectContaining({
        key: "BIB-0",
        editStatus: "new",
        metadata: [{ key: "order", value: 7 }],
      }),
    ]);
  });
});

describe("changes the user made stay visible and first", () => {
  it("puts the new choice of a single select before the removed one", async () => {
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await edit({
      inputField: {
        ...fields.plainRelationMulti,
        type: "dropdownSingleselectRelations",
      },
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    await field.pick("Dutch");
    expect(field.relations()).toEqual([
      expect.objectContaining({ key: "TAAL-2", editStatus: "new" }),
      expect.objectContaining({ key: "TAAL-1", editStatus: "deleted" }),
    ]);
  });

  it("keeps an item picked while the linked items were still loading", async () => {
    server.linked = { "E-1": ["TAAL-1"] };
    server.hold = true;
    const field = await edit({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    await field.setSelection([{ label: "Dutch", value: "TAAL-2" }]);
    server.hold = false;
    await server.drain();
    await flushPromises();
    expect(field.chips()).toEqual(["English", "Dutch"]);
    await field.setSelection([{ label: "English", value: "TAAL-1" }]);
    expect(field.relationKeys()).toEqual(["TAAL-1"]);
  });

  it("shows the stored metadata again when an item is taken out and put back", async () => {
    server.entities = [entity("BIB-0", "bibliographicalReference", "Book")];
    const type = fields.ugentBibliographicalReferences.relationType;
    const field = await edit({
      inputField: fields.ugentBibliographicalReferences,
      relationValues: {
        [type]: [
          {
            ...rel("BIB-0", type),
            metadata: [{ key: "page_number", value: "12" }],
          },
        ],
      },
    });
    await field.setSelection([]);
    await field.setChipInputs(new Map());
    await field.setSelection([{ label: "Book", value: "BIB-0" }]);
    expect(field.props("initialTagInputValues")).toEqual(
      new Map([["BIB-0", "12"]]),
    );
    expect(field.relations(type)[0].metadata).toEqual([
      { key: "page_number", value: "12" },
    ]);
  });
});

describe("R16 Browse… picker", () => {
  const openInline = async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    await field.openInline();
    return field;
  };

  it("offers the picker for the field's entity type", async () => {
    const field = await openInline();
    expect(field.picker().props("acceptedType")).toBe("language");
  });

  it("adds entities picked in the picker to the selection", async () => {
    const field = await openInline();
    field.picker().vm.$emit("picked", [{ label: "Dutch", value: "TAAL-2" }]);
    await flushPromises();
    expect(field.chips()).toEqual(["English", "Dutch"]);
    expect(field.relationKeys("hasLanguage")).toEqual(["TAAL-1", "TAAL-2"]);
  });
});

describe("R16 Browse… picker create", () => {
  it("creates an entity from a label typed in the picker", async () => {
    useEditMode("E-1").setPermittedEditMode({
      canUpdate: true,
      canDelete: false,
    });
    const field = await view({
      inputField: fields.vlaccCreatableRelation,
      relationValues: { ref_genres: [] },
    });
    await field.openInline();
    field.picker().vm.$emit("create", "Thriller");
    await flushPromises();
    expect(io.createEntity).toHaveBeenCalledOnce();
    expect(field.relationKeys("ref_genres")).toEqual(["NEW-Thriller"]);
  });
});

describe("R17 display", () => {
  it("shows the empty-value label when nothing is related", async () => {
    const field = await view({ relationValues: { hasLanguage: [] } });
    expect(field.exists()).toBe(false);
  });

  it("renders read-only chips as plain text when the field asks for it (ugent)", async () => {
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await view({
      inputField: {
        ...fields.plainRelationMulti,
        readOnlyValueAsPlainText: true,
      },
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    expect(field.props("autocompleteStyle")).toBe("readOnlyAsPlainText");
  });

  it("makes chips links to the entity page when a link setting names the relation type", async () => {
    io.formattersSettings = {
      link: {
        language: { link: "/languages/$value", relationType: "hasLanguage" },
      },
    };
    server.linked = { "E-1": ["TAAL-1"] };
    const field = await view({
      relationValues: { hasLanguage: [rel("TAAL-1", "hasLanguage")] },
    });
    expect(field.props("tagsAreLinks")).toBe(true);
    await field.clickChip({ label: "English", value: "TAAL-1" });
    expect(io.navigate).toHaveBeenCalledOnce();
  });

  it("styles chips as relations", async () => {
    const field = await create({});
    expect(field.props("relationType")).toBe("hasLanguage");
  });
});

describe("R18 accessibility", () => {
  it("is labelled by the field label", async () => {
    const field = await create({});
    expect(field.props("labelledBy")).toMatch(/^field-label-/);
  });
});

describe("loading linked items and options", () => {
  const prefilledAgency = async (names: string[]) => {
    server.entities = names.map((name, index) =>
      entity(`ORG-${index + 7}`, "organization", { name }),
    );
    return create({
      inputField: fields.podiumnetBookingAgency,
      relationValues: {
        ref_booking_agency: [rel("Brand agency", "ref_booking_agency", "new")],
      },
    });
  };

  it("resolves a prefilled label to the entity with that name", async () => {
    const field = await prefilledAgency(["Brand agency", "Other agency"]);
    expect(field.chipValues()).toEqual(["ORG-7"]);
    expect(field.relationKeys("ref_booking_agency")).toEqual(["ORG-7"]);
  });

  it("does not link a prefilled label to an entity that only looks like it", async () => {
    const field = await prefilledAgency(["Brand agency Ghent", "Other"]);
    expect(field.chipValues()).toEqual(["Brand agency"]);
  });

  it("copes with search results whose title is not text", async () => {
    server.respond = () => [
      entity("ORG-6", "organization", { name: 101 }),
      entity("ORG-7", "organization", { name: "Brand agency" }),
    ];
    const field = await prefilledAgency([]);
    expect(field.chipValues()).toEqual(["ORG-7"]);
  });

  it("does not choose between two entities with the prefilled name", async () => {
    const field = await prefilledAgency(["Brand agency", "Brand agency"]);
    expect(field.chipValues()).toEqual(["Brand agency"]);
  });

  it("cancels a search when a newer one starts", async () => {
    const field = await create({});
    server.hold = true;
    await field.search("dut");
    const first = server.last()!.signal!;
    expect(first.aborted).toBe(false);
    await field.search("fre");
    expect(first.aborted).toBe(true);
    expect(server.last()!.signal!.aborted).toBe(false);
    server.hold = false;
    await server.drain();
  });

  it("loads linked items by their ids when the field has no fromRelationType", async () => {
    server.entities = [
      entity("CRS-1", "coordinateReferenceSystem", "WGS 84"),
      entity("CRS-2", "coordinateReferenceSystem", "ETRS89"),
    ];
    const field = await view({
      inputField: {
        ...fields.vlizCoordinateReferenceSystem,
        fromRelationType: "",
      },
      relationValues: {
        hasCoordinateReferenceSystem: [
          rel("CRS-1", "hasCoordinateReferenceSystem"),
        ],
      },
    });
    expect(field.chipValues()).toEqual(["CRS-1"]);
    expect(server.last()?.filters).toContainEqual(
      expect.objectContaining({ key: "identifiers", value: ["CRS-1"] }),
    );
  });
});

describe("known bugs (from reading the code; it.fails until fixed)", () => {
  it.fails(
    "B5 (new, needs confirming) shows a relation stored as a metadata id as a chip with that id",
    async () => {
      const field = await edit({
        inputField: fields.relationStoredAsMetadata,
        value: "TAAL-1",
      });
      expect(field.chipValues()).toEqual(["TAAL-1"]);
    },
  );
});
