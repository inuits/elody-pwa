import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFormHelper } from "@/composables/useFormHelper";
import { Collection, EditStatus } from "@/generated-types/queries";
import { useRelationLinks } from "../useRelationLinks";
import { useRelationSave } from "../useRelationSave";

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("@/main", () => ({ apolloClient: { mutate } }));

const { createForm, getForm } = useFormHelper();
const AUTHOR = {
  key: "PERS-1",
  type: "ref_authors",
  metadata: [{ key: "function", value: "aut" }],
};
const EDITOR = { key: "PERS-2", type: "ref_authors", metadata: [] };

let forms = 0;
const setup = (options: Record<string, unknown> = {}) => {
  const formId = `save-${forms++}`;
  createForm(formId, {
    intialValues: {} as any,
    relationValues: { ref_authors: structuredClone([AUTHOR, EDITOR]) } as any,
  });
  const links = useRelationLinks(
    () => formId,
    () => "ref_authors",
  );
  const save = useRelationSave({
    formId: () => formId,
    relationType: () => "ref_authors",
    rules: () => "",
    label: () => "Authors",
    ...options,
  });
  save.start();
  return { formId, links, ...save };
};
const sent = () => mutate.mock.calls[0][0].variables;

beforeEach(() => {
  mutate.mockReset();
  mutate.mockResolvedValue({ data: { mutateEntityValues: undefined } });
});

describe("useRelationSave", () => {
  it("is dirty only while something differs from the start", () => {
    const { links, isDirty } = setup();
    expect(isDirty.value).toBe(false);

    links.replace([{ id: "PERS-1" }]);
    expect(isDirty.value).toBe(true);

    links.replace([{ id: "PERS-1" }, { id: "PERS-2" }]);
    expect(isDirty.value).toBe(false);
  });

  it("follows a form that is replaced while editing", () => {
    const { formId, isDirty } = setup();
    expect(isDirty.value).toBe(false);

    createForm(formId, {
      intialValues: {} as any,
      relationValues: { ref_authors: [AUTHOR] } as any,
    });

    expect(isDirty.value).toBe(true);
  });

  it("sends only what changed", async () => {
    const { formId, links, save } = setup();
    links.replace([
      { id: "PERS-1", metadata: [{ key: "function", value: "ill" }] },
      { id: "PERS-3" },
    ]);

    await save();

    expect(sent()).toEqual({
      id: formId,
      collection: Collection.Entities,
      formInput: {
        metadata: [],
        updateOnlyRelations: true,
        relations: [
          {
            key: "PERS-1",
            type: "ref_authors",
            editStatus: EditStatus.Changed,
            metadata: [{ key: "function", value: "ill" }],
          },
          {
            key: "PERS-3",
            type: "ref_authors",
            editStatus: EditStatus.New,
            metadata: [],
          },
          {
            key: "PERS-2",
            type: "ref_authors",
            editStatus: EditStatus.Deleted,
          },
        ],
      },
    });
  });

  it("sends an empty value when the metadata of a link is cleared", async () => {
    const { formId, links, save } = setup({
      linkMetadataKey: () => "function",
    });
    getForm(formId)!.setFieldValue("relationValues.ref_authors", [
      { ...AUTHOR, metadata: [] },
      EDITOR,
    ]);
    expect(links.links()).toHaveLength(2);

    await save();

    expect(sent().formInput.relations).toEqual([
      {
        key: "PERS-1",
        type: "ref_authors",
        editStatus: EditStatus.Changed,
        metadata: [{ key: "function", value: "" }],
      },
    ]);
  });

  it("saves to the entity it is given", async () => {
    const { links, save } = setup({
      entity: { id: "W-1", collection: Collection.Mediafiles },
    });
    links.replace([{ id: "PERS-1" }]);

    await save();

    expect(sent()).toMatchObject({
      id: "W-1",
      collection: Collection.Mediafiles,
    });
  });

  it("shows the stored relations after saving", async () => {
    const stored = [{ ...AUTHOR, value: "from the server" }];
    const entity = { relationValues: { ref_authors: stored } };
    mutate.mockResolvedValue({ data: { mutateEntityValues: entity } });
    const { links, save } = setup();
    links.replace([{ id: "PERS-1" }]);

    expect(await save()).toEqual(entity);
    expect(links.links()).toEqual(stored);
  });

  it("drops removed links itself when the server gives no relations back", async () => {
    const { links, save } = setup();
    links.replace([{ id: "PERS-1" }]);

    await save();

    expect(links.links()).toEqual([AUTHOR]);
  });

  it("keeps the edits when saving fails", async () => {
    mutate.mockRejectedValue(new Error("500"));
    const { links, save, isDirty } = setup();
    links.replace([{ id: "PERS-1" }]);

    await expect(save()).rejects.toThrow("500");
    expect(isDirty.value).toBe(true);
  });

  it("puts everything back on cancel", () => {
    const { links, cancel, isDirty } = setup();
    links.replace([{ id: "PERS-3" }]);

    cancel();

    expect(links.links()).toEqual([AUTHOR, EDITOR]);
    expect(isDirty.value).toBe(false);
  });

  it("gives the first error, not counting removed links", async () => {
    const required = (value: unknown[]) => value.length > 0 || "Pick one";
    const { links, validate } = setup({ rules: () => required });
    expect((await validate()).valid).toBe(true);

    links.replace([]);

    expect(await validate()).toEqual({ valid: false, error: "Pick one" });
  });

  it("validates the cells of a relation table first", async () => {
    const { formId, validate } = setup({
      tableFields: () => [
        { key: "name", inputField: { isMetadataField: false } },
        { key: "function", inputField: { isMetadataField: true } },
        { key: "hint", hidden: true, inputField: { isMetadataField: true } },
      ],
    });
    const validateField = vi
      .spyOn(getForm(formId)!, "validateField")
      .mockImplementation(async (path: any) =>
        path.endsWith("[1].metadata[0].value")
          ? { valid: false, errors: ["Function is required"] }
          : { valid: true, errors: [] },
      );

    expect(await validate()).toEqual({
      valid: false,
      error: "Function is required",
    });
    expect(validateField.mock.calls.map(([path]) => path)).toEqual([
      "relationValues.ref_authors[0].key",
      "relationValues.ref_authors[0].metadata[0].value",
      "relationValues.ref_authors[1].key",
      "relationValues.ref_authors[1].metadata[0].value",
    ]);
  });

  it("is invalid when a cell gives no message", async () => {
    const { formId, validate } = setup({
      tableFields: () => [{ key: "name" }],
    });
    vi.spyOn(getForm(formId)!, "validateField").mockResolvedValue({
      valid: false,
      errors: [],
    });

    expect((await validate()).valid).toBe(false);
  });
});
