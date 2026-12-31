import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enableAutoUnmount } from "@vue/test-utils";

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
import { mountCell } from "./harness/mountField";
import { fields } from "./harness/clientFields";

enableAutoUnmount(afterEach);

const people = () => [
  entity("PERS-1001", "person", { name: "Rubens", life_dates: "1577-1640" }),
  entity("PERS-1002", "person", { name: "Van Dyck" }),
  entity("CORP-1001", "corporation", { name: "Plantin" }),
];

const cell = (s: Partial<Parameters<typeof mountCell>[0]> = {}) =>
  mountCell({ key: "name", inputField: fields.vlaccAuthorName, ...s });

beforeEach(() => {
  server.reset();
  io.reset();
  modal.parentId = undefined;
  server.entities = people();
});

describe("R1/R2 table cell value", () => {
  it("stores the picked entity's id as the cell value", async () => {
    const field = await cell();
    await field.pick("Van Dyck");
    expect(field.value()).toBe("PERS-1002");
  });

  it("is a single select", async () => {
    const field = await cell();
    expect(field.props("selectType")).toBe("single");
  });

  it("shows the label of a stored id", async () => {
    io.entitiesById["PERS-1001"] = {
      id: "PERS-1001",
      intialValues: { name: "Rubens" },
    };
    const field = await cell({ value: "PERS-1001" });
    expect(field.chips()).toEqual(["Rubens"]);
  });
});

describe("R4/R9 table cell options", () => {
  it("offers every allowed type from the RetrievingOptions filters", async () => {
    const field = await cell();
    expect(field.optionValues()).toEqual([
      "PERS-1001",
      "PERS-1002",
      "CORP-1001",
    ]);
  });

  it("labels options with optionLabelKeys", async () => {
    const field = await cell();
    expect(field.props("options")[0]).toEqual(
      expect.objectContaining({ label: "Rubens", secondaryLabel: "1577-1640" }),
    );
  });

  it("searches on the server", async () => {
    const field = await cell();
    await field.search("plan");
    expect(field.options()).toEqual(["Plantin"]);
  });
});

describe("R11 deferred creation (vlacc authors)", () => {
  it("keeps a typed label as the value without creating an entity", async () => {
    const field = await cell();
    await field.createOption("New author");
    expect(io.createEntity).not.toHaveBeenCalled();
    expect(field.value()).toBe("New author");
    expect(field.chips()).toEqual(["New author"]);
  });

  it("creates the entity right away when creation is not deferred", async () => {
    const field = await cell({
      inputField: { ...fields.vlaccAuthorName, deferEntityCreation: false },
    });
    await field.createOption("New author");
    expect(io.createEntity).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: "person",
        metadata: [{ key: "name", value: "New author" }],
      }),
    );
    expect(field.value()).toBe("NEW-New author");
  });
});

describe("R15 candidate list", () => {
  it("offers only the candidates among the matches for the stored label", async () => {
    server.entities = [
      ...people(),
      entity("PERS-1003", "person", { name: "Rubens junior" }),
    ];
    const field = await cell({ value: "Rubens", candidateIds: ["PERS-1003"] });
    expect(field.optionValues()).toEqual(["PERS-1003"]);
  });

  it("offers every match again once the user types a search", async () => {
    const field = await cell({
      value: "Rubens",
      candidateIds: ["PERS-1001"],
    });
    await field.search("van");
    expect(field.options()).toEqual(["Van Dyck"]);
  });

  it("reports a linked entity that no longer exists", async () => {
    io.missingIds = ["PERS-9999"];
    const field = await cell({ value: "PERS-9999" });
    expect(field.linkedEntityMissing()).toBe(true);
  });
});

describe("R17 table cell display", () => {
  it("loads no options when the cell is read-only", async () => {
    await cell({ disabled: true });
    expect(server.requests).toEqual([]);
  });
});
