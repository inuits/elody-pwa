import { describe, expect, it, vi } from "vitest";
import { useFormHelper } from "@/composables/useFormHelper";
import type { FormContext } from "vee-validate";
import type { BaseRelationValuesInput } from "@/generated-types/queries";
import { EditStatus } from "@/generated-types/queries";
import { apolloClient } from "@/main";
const {
  addRelations,
  createForm,
  getForm,
  parseRelationValuesForFormSubmit,
  parseInheritedRelationValuesFromFormSubmit,
  replaceRelationsFromSameType,
} = useFormHelper();

const {
  parseIntialValuesForFormSubmit,
  addEditableMetadataKeys,
  getEditableMetadataKeys,
} = useFormHelper();

vi.mock("@/main", () => ({
  apolloClient: {
    query: vi.fn(),
  },
}));

const getRelationIds = (form: FormContext, relationType: string) => {
  return form?.values.relationValues[relationType]
    .filter((item: { [key: string]: any }) => item.type === relationType)
    .map((item: { [key: string]: any }) => item.key);
};

describe("useFormHelper", () => {
  it("adds new relations to the form", () => {
    const formId = "ef78b938";
    createForm(formId, {
      intialValues: {} as any,
      relationValues: {},
    });

    const relationsToBeAdded = [
      {
        id: "ef78b938-6bd5-49469717",
        teaserMetadata: [
          {
            label: "",
            key: "filename",
            __typename: "randomTypeName",
            value: "",
          },
          {
            label: "",
            key: "mimetype",
            __typename: "randomTypeName",
            value: "",
          },
        ],
      },
      {
        id: "af6f69a95-5dec-0527472c",
        teaserMetadata: [
          {
            label: "",
            key: "filename",
            __typename: "randomTypeName",
            value: "",
          },
          {
            label: "",
            key: "mimetype",
            __typename: "randomTypeName",
            value: "",
          },
        ],
      },
    ];

    addRelations([relationsToBeAdded[0]], "hasRelation", formId);

    expect(
      getRelationIds(getForm(formId) as FormContext, "hasRelation"),
    ).toEqual([relationsToBeAdded[0].id]);

    addRelations([relationsToBeAdded[1]], "hasRelation", formId);

    expect(
      getRelationIds(getForm(formId) as FormContext, "hasRelation").sort(),
    ).toEqual([relationsToBeAdded[1].id]);
  });

  it("adds new relation without removing old ones", () => {
    const keepExisted = true;
    const initialRelations = [
      {
        key: "b88c8bdd-745d-43e4",
        type: "hasRelation",
      },
      {
        key: "f884e207-4ae9-44c1",
        type: "hasRelation",
      },
      {
        key: "ef78b938-6bd5-4946",
        type: "hasRelation",
      },
    ];
    const initialRelationIds = initialRelations.map((item) => item.key);
    const newFormId = "b88c8bdd";

    createForm(newFormId, {
      intialValues: {} as any,
      relationValues: {
        hasRelation: initialRelations,
      },
    });

    const relationsToBeAdded = [
      {
        id: "ef78b938-6bd5-49469717",
        teaserMetadata: [
          {
            label: "",
            key: "filename",
            __typename: "randomTypeName",
            value: "",
          },
          {
            label: "",
            key: "mimetype",
            __typename: "randomTypeName",
            value: "",
          },
        ],
      },
      {
        id: "af6f69a95-5dec-0527472c",
        teaserMetadata: [
          {
            label: "",
            key: "filename",
            __typename: "randomTypeName",
            value: "",
          },
          {
            label: "",
            key: "mimetype",
            __typename: "randomTypeName",
            value: "",
          },
        ],
      },
    ];

    addRelations(relationsToBeAdded, "hasRelation", newFormId, keepExisted);

    expect(
      [
        ...getRelationIds(getForm(newFormId) as FormContext, "hasRelation"),
      ].sort(),
    ).toEqual(
      [
        ...initialRelationIds,
        ...relationsToBeAdded.map((relation) => relation.id),
      ].sort(),
    );
  });

  it("replaces relations when the current value is not an array", () => {
    // A form can end up with a non-array in relationValues (e.g. a display
    // string seeded by a panel value) — replacing must not throw on it.
    const formId = "form-string-value";
    createForm(formId, {
      intialValues: {} as any,
      relationValues: { hasRelation: "Some label" } as any,
    });

    replaceRelationsFromSameType(
      [{ id: "id-1", value: "Option A" }],
      "hasRelation",
      formId,
    );

    expect(
      getRelationIds(getForm(formId) as FormContext, "hasRelation"),
    ).toEqual(["id-1"]);
  });

  it("adds relations with keepExisted when the current value is not an array", () => {
    const formId = "form-string-value-add";
    createForm(formId, {
      intialValues: {} as any,
      relationValues: { hasRelation: "Some label" } as any,
    });

    addRelations([{ id: "id-1" }], "hasRelation", formId, true);

    expect(
      getRelationIds(getForm(formId) as FormContext, "hasRelation"),
    ).toEqual(["id-1"]);
  });

  it("gets form if exists or undefined", () => {
    const formId = "ef7";
    createForm(formId, {
      intialValues: {} as any,
      relationValues: {},
    });

    expect(getForm(formId)).toBeDefined();
    expect(getForm("test")).toBeUndefined();
  });

  // it("should reset form values to initial values", async () => {
  //   const formId = "ef71giga";
  //   const initialValues = { language: "PL", description: "description" };
  //   const title = "title";
  //   createForm(formId, {
  //     intialValues: initialValues as any,
  //     relationValues: {},
  //   });

  //   const form = getForm(formId) as FormContext<any>;
  //   form.setFieldValue("initialValues.description", "test");
  //   console.log("form values: ", form.values.intialValues);

  //   expect(form.values.intialValues).toEqual({
  //     ...initialValues,
  //   });
  // });
});

describe("useFormHelper - getEditableMetadataKeys", () => {
  const makePanelMetaData = (
    key: string,
    relationType?: string,
    isMetadataField?: boolean,
  ) => ({
    __typename: "PanelMetaData" as const,
    key,
    inputField: {
      relationType: relationType ?? null,
      isMetadataField: isMetadataField ?? null,
    },
  });

  it("excludes relation fields from editable metadata keys", () => {
    const columnList = {
      title: makePanelMetaData("title"),
      ref_companies: makePanelMetaData("ref_companies", "refCompanies", false),
    };
    const keys = getEditableMetadataKeys(columnList, "test-exclude-relations");
    expect(keys).toContain("title");
    expect(keys).not.toContain("ref_companies");
  });

  it("includes relation field when isMetadataField is true", () => {
    const columnList = {
      ref_booking_agency: makePanelMetaData(
        "ref_booking_agency",
        "refBookingAgency",
        true,
      ),
    };
    const keys = getEditableMetadataKeys(
      columnList,
      "test-include-metadata-relation",
    );
    expect(keys).toContain("ref_booking_agency");
  });

  it("keeps keys registered by components when rebuilt after an entity refetch", () => {
    const formId = "test-keep-registered-keys";
    const columnList = { title: makePanelMetaData("title") };
    getEditableMetadataKeys(columnList, formId);
    addEditableMetadataKeys(["reading"], formId);

    const keys = getEditableMetadataKeys(columnList, formId);

    expect(keys).toEqual(["title", "reading"]);
  });
});

describe("useFormHelper - extractMetadataValue", () => {
  const entityId = "extract-metadata-value-entity";

  const setup = (key: string, value: unknown) => {
    addEditableMetadataKeys([key], entityId);
    return parseIntialValuesForFormSubmit({ [key]: value } as any, entityId);
  };

  it("returns plain string as-is", () => {
    const result = setup("title", "plain string");
    expect(result).toEqual([{ key: "title", value: "plain string" }]);
  });

  it("extracts label from formatter object", () => {
    const result = setup("color", { label: "red", formatter: "pill|auto" });
    expect(result).toEqual([{ key: "color", value: "red" }]);
  });

  it("returns empty string when formatter object has no label", () => {
    const result = setup("status", { formatter: "pill|danger" });
    expect(result).toEqual([{ key: "status", value: "" }]);
  });

  it("returns plain object without formatter as-is", () => {
    const result = setup("data", { someKey: "someValue" });
    expect(result).toEqual([{ key: "data", value: { someKey: "someValue" } }]);
  });

  it("returns empty string for null value", () => {
    const result = setup("empty", null);
    expect(result).toEqual([{ key: "empty", value: "" }]);
  });
});

describe("useFormHelper - parse relation values", () => {
  const rawDefaultRelations = {
    movie: [
      {
        editStatus: "new",
        key: "HotelArtemis",
        type: "isMovieFor",
        value: "HotelArtemis",
      },
    ] as BaseRelationValuesInput[],
    picture: [
      {
        editStatus: "new",
        key: "Picture1",
        type: "isPictureFor",
        value: "Picture1",
      },
    ] as BaseRelationValuesInput[],
  };

  const rawRelationsWithInheritage = {
    refLanguage: [
      {
        editStatus: "new",
        key: "",
        type: "Language",
        value: "",
        inheritFrom: {
          entityType: "script",
          relationKey: "refScript",
          valueKey: "relationValues.refLanguage.key",
        },
      },
    ] as BaseRelationValuesInput[],
  };

  it("should parse relation values for form submit", () => {
    expect(parseRelationValuesForFormSubmit(rawDefaultRelations)).toStrictEqual(
      [
        {
          editStatus: "new",
          key: "HotelArtemis",
          type: "isMovieFor",
          value: "HotelArtemis",
        },
        {
          editStatus: "new",
          key: "Picture1",
          type: "isPictureFor",
          value: "Picture1",
        },
      ],
    );
  });

  it("should parse relation values and filter out relations with inheritance", () => {
    expect(
      parseRelationValuesForFormSubmit({
        ...rawDefaultRelations,
        ...rawRelationsWithInheritage,
      }),
    ).toStrictEqual([
      {
        editStatus: "new",
        key: "HotelArtemis",
        type: "isMovieFor",
        value: "HotelArtemis",
      },
      {
        editStatus: "new",
        key: "Picture1",
        type: "isPictureFor",
        value: "Picture1",
      },
    ]);
  });

  it("should return empty array of relations", () => {
    expect(
      parseRelationValuesForFormSubmit(rawRelationsWithInheritage),
    ).toStrictEqual([]);
  });

  it("should set Unchanged editStatus when not provided", () => {
    const relations = {
      movie: [
        {
          key: "HotelArtemis",
          type: "isMovieFor",
          value: "HotelArtemis",
        },
      ] as BaseRelationValuesInput[],
    };
    const result = parseRelationValuesForFormSubmit(relations);
    expect(result[0].editStatus).toBe(EditStatus.Unchanged);
  });
});

describe("parseInheritedRelationValuesFromFormSubmit", () => {
  const rawDefaultRelations = {
    movie: [
      {
        editStatus: "new",
        key: "HotelArtemis",
        type: "refMovie",
        value: "HotelArtemis",
      },
    ] as BaseRelationValuesInput[],
    picture: [
      {
        editStatus: "new",
        key: "Picture1",
        type: "refPicture",
        value: "Picture1",
      },
    ] as BaseRelationValuesInput[],
  };

  const relationsWithInheritance = {
    refLanguage: [
      {
        editStatus: "new",
        key: "",
        type: "Language",
        value: "",
        inheritFrom: {
          entityType: "script",
          relationKey: "refLanguage",
          valueKey: "properties.testKey",
        },
      },
    ] as BaseRelationValuesInput[],
  };

  const mockEntity = {
    id: "123",
    name: "Test Entity",
    properties: {
      testKey: ["testValue"],
    },
  };

  it("should return empty array for null input", async () => {
    const result = await parseInheritedRelationValuesFromFormSubmit(null);
    expect(result).toEqual([]);
  });

  it("should return empty array when no inherited relations exist", async () => {
    const result =
      await parseInheritedRelationValuesFromFormSubmit(rawDefaultRelations);
    expect(result).toEqual([]);
  });

  it("should process inherited relations and return them", async () => {
    (apolloClient.query as vi.Mock).mockResolvedValue({
      data: { Entity: mockEntity },
    });

    const result = await parseInheritedRelationValuesFromFormSubmit({
      inheritedLanguage: [
        {
          editStatus: EditStatus.New,
          key: "",
          type: "Language",
          value: "",
          inheritFrom: {
            entityType: "movie",
            relationKey: "refMovie",
            valueKey: "properties.testKey",
          },
        },
      ],
      ...rawDefaultRelations,
    });

    expect(result).toStrictEqual([
      {
        editStatus: EditStatus.New,
        key: "testValue",
        type: "Language",
        value: "testValue",
      },
    ]);
  });

  it("should return empty array when inherited value cannot be extracted", async () => {
    (apolloClient.query as vi.Mock).mockResolvedValue({
      data: { Entity: mockEntity },
    });
    const result = await parseInheritedRelationValuesFromFormSubmit(
      relationsWithInheritance,
    );
    expect(result).toEqual([]);
  });

  it("should handle multiple inherited relations", async () => {
    const relations = {
      refLanguage: [
        {
          editStatus: EditStatus.New,
          key: "",
          type: "Language",
          value: "",
          inheritFrom: {
            entityType: "asset",
            relationKey: "refAsset",
            valueKey: "refLanguage.key",
          },
        },
      ] as BaseRelationValuesInput[],
      refCountry: [
        {
          editStatus: EditStatus.New,
          key: "",
          type: "Country",
          value: "",
          inheritFrom: {
            entityType: "asset",
            relationKey: "refMediafile",
            valueKey: "refCountry.key",
          },
        },
      ] as BaseRelationValuesInput[],
      refAsset: [
        {
          editStatus: EditStatus.New,
          key: "HotelArtemis",
          type: "refAsset",
          value: "HotelArtemis",
        },
      ] as BaseRelationValuesInput[],
      refMediafile: [
        {
          editStatus: EditStatus.New,
          key: "Picture1",
          type: "refMediafile",
          value: "Picture1",
        },
      ] as BaseRelationValuesInput[],
    };

    (apolloClient.query as vi.Mock).mockResolvedValue({
      data: {
        Entity: {
          id: "123",
          name: "Test Entity",
          refCountry: [{ key: "Spain" }],
          refLanguage: [{ key: "Spanish" }],
        },
      },
    });

    const result = await parseInheritedRelationValuesFromFormSubmit(relations);
    expect(result).toStrictEqual([
      {
        editStatus: EditStatus.New,
        key: "Spanish",
        type: "Language",
        value: "Spanish",
      },
      {
        editStatus: EditStatus.New,
        key: "Spain",
        type: "Country",
        value: "Spain",
      },
    ]);
  });

  it("should handle inherited relations and return value only for existed relations", async () => {
    const relations = {
      refLanguage: [
        {
          editStatus: EditStatus.New,
          key: "",
          type: "Language",
          value: "",
          inheritFrom: {
            entityType: "asset",
            relationKey: "refAsset",
            valueKey: "refLanguage.key",
          },
        },
      ] as BaseRelationValuesInput[],
      refCountry: [
        {
          editStatus: EditStatus.New,
          key: "",
          type: "Country",
          value: "",
          inheritFrom: {
            entityType: "asset",
            relationKey: "refUknown",
            valueKey: "refCountry.key",
          },
        },
      ] as BaseRelationValuesInput[],
      refAsset: [
        {
          editStatus: EditStatus.New,
          key: "HotelArtemis",
          type: "refAsset",
          value: "HotelArtemis",
        },
      ] as BaseRelationValuesInput[],
      refMediafile: [
        {
          editStatus: EditStatus.New,
          key: "Picture1",
          type: "refMediafile",
          value: "Picture1",
        },
      ] as BaseRelationValuesInput[],
    };

    (apolloClient.query as vi.Mock).mockResolvedValue({
      data: {
        Entity: {
          id: "123",
          name: "Test Entity",
          refCountry: [{ key: "Spain" }],
          refLanguage: [{ key: "Spanish" }],
        },
      },
    });

    const result = await parseInheritedRelationValuesFromFormSubmit(relations);
    expect(result).toStrictEqual([
      {
        editStatus: EditStatus.New,
        key: "Spanish",
        type: "Language",
        value: "Spanish",
      },
    ]);
  });
});

describe("parseRelationMetadataForFormSubmit", () => {
  const { parseRelationMetadataForFormSubmit, addEditableMetadataKeys } =
    useFormHelper();

  const relationsOfProduction = (): BaseRelationValuesInput[] => [
    { key: "ORG-000004", type: "refCompanies" } as BaseRelationValuesInput,
    { key: "ORG-000004", type: "refVenues" } as BaseRelationValuesInput,
  ];

  it("only writes the value on the relation of the listed type", () => {
    addEditableMetadataKeys(["noop"], "PR-000004");
    const relations = parseRelationMetadataForFormSubmit(
      { "past-ORG-000004@refVenues": true } as any,
      relationsOfProduction(),
      "PR-000004",
    );

    expect(relations[0].metadata).toBeUndefined();
    expect(relations[1].metadata).toEqual([{ key: "past", value: true }]);
    expect(relations[1].editStatus).toBe(EditStatus.Changed);
  });

  it("falls back to matching on key alone when no type is encoded", () => {
    addEditableMetadataKeys(["noop"], "PR-000004");
    const relations = parseRelationMetadataForFormSubmit(
      { "past-ORG-000004": true } as any,
      relationsOfProduction(),
      "PR-000004",
    );

    expect(relations[0].metadata).toEqual([{ key: "past", value: true }]);
    expect(relations[1].metadata).toEqual([{ key: "past", value: true }]);
  });
});

describe("useFormHelper - repeatable groups in form submit", () => {
  const { parseFormValuesToFormInput, addRepeatableMetadataKeys } =
    useFormHelper();

  const submitMetadata = (
    formId: string,
    intialValues: Record<string, unknown>,
    repeatablePanels?: Record<string, unknown>,
  ) => {
    const editableKeys = Object.keys(intialValues);
    addEditableMetadataKeys(editableKeys, formId);
    addRepeatableMetadataKeys(
      editableKeys.filter((key) => key.endsWith("_group")),
      formId,
    );
    const values = {
      intialValues: {
        ...intialValues,
        ...(repeatablePanels ? { "repeatable-panels": repeatablePanels } : {}),
      },
      relationValues: {},
    } as any;
    return parseFormValuesToFormInput(formId, values).metadata;
  };

  it("submits a loaded group even when unchanged", () => {
    const metadata = submitMetadata(
      "repeatable-unchanged",
      { title: "Title", isbn_group: [{ isbn: "90-6213-281-2" }] },
      { isbn_group: [{ isbn: "90-6213-281-2", invalid_isbn: [] }] },
    );

    expect(metadata).toEqual([
      { key: "title", value: "Title" },
      {
        key: "isbn_group",
        value: [{ isbn: "90-6213-281-2", invalid_isbn: [] }],
      },
    ]);
  });

  it("does not submit groups whose panel values are not loaded", () => {
    const metadata = submitMetadata(
      "repeatable-not-loaded",
      {
        title: "Title",
        isbn_group: [{ isbn: "90-6213-281-2" }],
        biblioprint_group: [{ label_type: "VF 2*4" }],
      },
      {
        isbn_group: [{ isbn: undefined, invalid_isbn: undefined }],
        biblioprint_group: [undefined],
      },
    );

    expect(metadata).toEqual([{ key: "title", value: "Title" }]);
  });

  it("does not submit empty groups as an empty string when the panels were reset", () => {
    const metadata = submitMetadata("repeatable-reset", {
      title: "Title",
      isbn_group: [{ isbn: "90-6213-281-2" }],
      ean_group: "",
    });

    expect(metadata).toEqual([{ key: "title", value: "Title" }]);
  });

  it("submits a group the user changed", () => {
    const metadata = submitMetadata(
      "repeatable-changed",
      { title: "Title", isbn_group: [{ isbn: "90-6213-281-2" }] },
      {
        isbn_group: [{ isbn: "90-6213-281-2" }, { isbn: "978-90-6213-281-9" }],
      },
    );

    expect(metadata).toEqual([
      { key: "title", value: "Title" },
      {
        key: "isbn_group",
        value: [{ isbn: "90-6213-281-2" }, { isbn: "978-90-6213-281-9" }],
      },
    ]);
  });

  it("submits a group the user emptied", () => {
    const metadata = submitMetadata(
      "repeatable-emptied",
      { isbn_group: [{ isbn: "90-6213-281-2" }] },
      { isbn_group: [{ isbn: "" }] },
    );

    expect(metadata).toEqual([{ key: "isbn_group", value: [{ isbn: "" }] }]);
  });

  it("submits a changed group that is the first editable key", () => {
    const metadata = submitMetadata(
      "repeatable-first-key",
      { ean_group: "", title: "Title" },
      { ean_group: [{ ean: "5410000000000" }] },
    );

    expect(metadata).toEqual([
      { key: "ean_group", value: [{ ean: "5410000000000" }] },
      { key: "title", value: "Title" },
    ]);
  });
});
