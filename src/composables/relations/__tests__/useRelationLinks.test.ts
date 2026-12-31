import { describe, expect, it, vi } from "vitest";
import { useFormHelper } from "@/composables/useFormHelper";
import { EditStatus } from "@/generated-types/queries";
import { useRelationLinks } from "../useRelationLinks";

vi.mock("@/main", () => ({ apolloClient: {} }));

const { createForm, getForm } = useFormHelper();
const AUTHOR = {
  key: "PERS-1",
  type: "ref_authors",
  metadata: [
    { key: "function", value: "aut" },
    { key: "main_author", value: true },
  ],
};
const EDITOR = { key: "PERS-2", type: "ref_authors", metadata: [] };

let forms = 0;
const setup = (stored: unknown = [AUTHOR, EDITOR]) => {
  const formId = `links-${forms++}`;
  createForm(formId, {
    intialValues: {} as any,
    relationValues: { ref_authors: structuredClone(stored) } as any,
  });
  return {
    formId,
    ...useRelationLinks(
      () => formId,
      () => "ref_authors",
    ),
  };
};
const summary = (links: any[]) =>
  links.map(({ key, editStatus }) => [key, editStatus]);

describe("useRelationLinks", () => {
  it("has no links when the form holds something else or does not exist", () => {
    expect(setup("Some label").links()).toEqual([]);
    expect(
      useRelationLinks(
        () => "unknown",
        () => "ref_authors",
      ).links(),
    ).toEqual([]);
  });

  it("adds and removes links, the removed ones last", () => {
    const { links, replace } = setup();

    replace([{ id: "PERS-2" }, { id: "PERS-3" }]);

    expect(summary(links())).toEqual([
      ["PERS-2", undefined],
      ["PERS-3", EditStatus.New],
      ["PERS-1", EditStatus.Deleted],
    ]);
  });

  it("changes one metadata value and keeps the others", () => {
    const { links, replace } = setup();

    replace([
      { id: "PERS-1", metadata: [{ key: "function", value: "ill" }] },
      { id: "PERS-2" },
    ]);

    expect(links()[0]).toEqual({
      ...AUTHOR,
      editStatus: EditStatus.Changed,
      metadata: [
        { key: "function", value: "ill" },
        { key: "main_author", value: true },
      ],
    });
    expect(links()[1].editStatus).toBeUndefined();
  });

  it("keeps links it is not allowed to remove", () => {
    const { links, replace } = setup();

    replace([], ["PERS-1"]);

    expect(summary(links())).toEqual([
      ["PERS-2", undefined],
      ["PERS-1", EditStatus.Deleted],
    ]);
  });

  it("sets new links in a create form", () => {
    const { links, setNew } = setup([]);

    setNew([{ id: "PERS-3", value: "Canning, Victor" }]);

    expect(links()).toMatchObject([
      { key: "PERS-3", value: "Canning, Victor", editStatus: EditStatus.New },
    ]);
  });

  it("puts links back as the unchanged state of the form", () => {
    const { formId, links, replace, reset } = setup();
    const before = JSON.parse(JSON.stringify(links()));

    replace([]);
    reset(before);

    expect(links()).toEqual([AUTHOR, EDITOR]);
    expect(getForm(formId)?.isFieldDirty("relationValues.ref_authors")).toBe(
      false,
    );
  });

  it.each(["", undefined])(
    "leaves the form alone when the relation type is %j",
    (relationType) => {
      const { formId, links } = setup();
      const untyped = useRelationLinks(
        () => formId,
        () => relationType,
      );

      untyped.setNew([{ id: "PERS-3" }]);
      untyped.replace([{ id: "PERS-3" }]);

      expect(links()).toEqual([AUTHOR, EDITOR]);
    },
  );
});
