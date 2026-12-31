import { beforeEach, describe, it, expect, vi } from "vitest";
import { shallowRef } from "vue";
import { resolveFormVariable, useRelationQuery } from "../useRelationQuery";
import type { RelationConfig } from "../toRelationConfig";
import { EditStatus } from "@/generated-types/queries";

const mocks = vi.hoisted(() => {
  return {
    getForm: vi.fn(),
    calls: [] as string[],
    advancedFilters: [] as any[],
    entityType: undefined as string | undefined,
    getEntities: vi.fn().mockResolvedValue(undefined),
  };
});

// Real Vue shallowRef so mutations to `entities.value` propagate through the
// computed the state helper builds on top of it — matches production wiring.
const entitiesRef = shallowRef<any[]>([]);

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: { value: "nl" },
  }),
}));

vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({
    getForm: mocks.getForm,
  }),
}));

vi.mock("@/components/library/useBaseLibrary", () => ({
  useBaseLibrary: () => ({
    entities: entitiesRef,
    getEntities: mocks.getEntities,
    setAdvancedFilters: vi.fn((filters: any[]) => {
      mocks.advancedFilters = filters;
    }),
    setIsSearchLibrary: vi.fn(),
    setLimit: vi.fn(),
    totalEntityCount: { value: 0 },
    setsearchInputType: vi.fn(),
    setEntityType: vi.fn((entityType: string) => {
      mocks.entityType = entityType;
      mocks.calls.push("setEntityType");
    }),
    setSortKey: vi.fn((key: string) => mocks.calls.push(`setSortKey:${key}`)),
    setSortOrder: vi.fn((isAsc: boolean) =>
      mocks.calls.push(`setSortOrder:${isAsc}`),
    ),
  }),
}));

const config = (overrides: Partial<RelationConfig> = {}): RelationConfig => ({
  entityType: "genre",
  relationType: "refGenres",
  fromRelationType: "",
  optionsFilters: [],
  linksFilters: [],
  ...overrides,
});

describe("resolveFormVariable", () => {
  const relation = (key: string, editStatus?: EditStatus) => ({
    key,
    editStatus,
  });

  it.each([undefined, null, "text", []])(
    "keeps the variable when there are no relations (%s)",
    (relations) => {
      expect(resolveFormVariable(relations, "$ref")).toBe("$ref");
    },
  );

  it("gives the first relation", () => {
    expect(resolveFormVariable([relation("a"), relation("b")], "$ref")).toBe(
      "a",
    );
  });

  it("gives the relation at the index", () => {
    expect(resolveFormVariable([relation("a"), relation("b")], "$ref", 1)).toBe(
      "b",
    );
  });

  it("keeps the variable when there is no relation at the index", () => {
    expect(resolveFormVariable([relation("a")], "$ref", 3)).toBe("$ref");
  });

  it("gives every key for index -1", () => {
    expect(
      resolveFormVariable([relation("a"), relation("b")], "$ref", -1),
    ).toEqual(["a", "b"]);
  });

  it("prefers a new relation over the index", () => {
    expect(
      resolveFormVariable(
        [relation("a"), relation("b"), relation("c", EditStatus.New)],
        "$ref",
        1,
      ),
    ).toBe("c");
  });

  it("ignores deleted relations", () => {
    const deleted = relation("a", EditStatus.Deleted);
    expect(resolveFormVariable([deleted, relation("b")], "$ref")).toBe("b");
    expect(resolveFormVariable([deleted], "$ref")).toBe("$ref");
  });
});

describe("optionsOrderByKey", () => {
  const optionsFilters = [
    { type: "type", key: "type", value: "organization", match_exact: true },
  ] as any;

  const createState = (optionsOrderByKey?: string) => {
    mocks.calls.length = 0;
    return useRelationQuery(
      config({
        entityType: "organization",
        optionsFilters,
        orderByKey: optionsOrderByKey,
      }),
    );
  };

  it("sorts the options ascending by the configured key, after the entity type is set", async () => {
    await createState("properties.name.value").load();

    // setEntityType resets searchValue, so the sort must be applied after it
    expect(mocks.calls).toEqual([
      "setEntityType",
      "setSortOrder:true",
      "setSortKey:properties.name.value",
    ]);
  });

  it("also sorts the options fetched while searching", async () => {
    await createState("properties.name.value").search("ant");

    expect(mocks.calls).toEqual([
      "setSortOrder:true",
      "setSortKey:properties.name.value",
    ]);
  });

  it("does not sort when no key is configured", async () => {
    await createState(undefined).load();

    expect(mocks.calls).toEqual(["setEntityType"]);
  });
});

describe("optionLabelKeys", () => {
  const createState = (optionLabelKeys?: string[]) =>
    useRelationQuery(config({ labelKeys: optionLabelKeys }));

  const optionFor = (intialValues: Record<string, any>, keys?: string[]) => {
    const { options } = createState(keys);
    entitiesRef.value = [{ id: "genre-1", intialValues }];
    return options.value[0];
  };

  it("shows the first key as label and the others as secondary label", () => {
    const option = optionFor(
      { title: "fantasy", audience_type: "jeugd", genre_type: "vormgenre" },
      ["title", "audience_type", "genre_type"],
    );

    expect(option.label).toBe("fantasy");
    expect(option.secondaryLabel).toBe("jeugd · vormgenre");
  });

  it("skips keys without a value", () => {
    const option = optionFor({ title: "fantasy", audience_type: "" }, [
      "title",
      "audience_type",
      "missing_key",
    ]);

    expect(option.label).toBe("fantasy");
    expect(option.secondaryLabel).toBeUndefined();
  });

  it("promotes the next present value when the first key is missing", () => {
    const option = optionFor({ audience_type: "jeugd" }, [
      "title",
      "audience_type",
    ]);

    expect(option.label).toBe("jeugd");
    expect(option.secondaryLabel).toBeUndefined();
  });

  it("resolves multilingual values to the current locale", () => {
    const option = optionFor(
      {
        title: [
          { lang: "en", value: "fantasy" },
          { lang: "nl", value: "fantastiek" },
        ],
        audience_type: "jeugd",
      },
      ["title", "audience_type"],
    );

    expect(option.label).toBe("fantastiek");
    expect(option.secondaryLabel).toBe("jeugd");
  });

  it("joins plain array values", () => {
    const option = optionFor(
      { title: "fantasy", genre_type: ["vormgenre", "etiketgenre"] },
      ["title", "genre_type"],
    );

    expect(option.secondaryLabel).toBe("vormgenre, etiketgenre");
  });

  it("removes the search highlight tags from the labels", () => {
    const entity = {
      title: "<mark>Canning</mark>, Victor",
      audience_type: "<mark>jeugd</mark>",
    };

    const option = optionFor(entity, ["title", "audience_type"]);
    expect(option.label).toBe("Canning, Victor");
    expect(option.secondaryLabel).toBe("jeugd");
    expect(optionFor(entity).label).toBe("Canning, Victor");
  });

  it("falls back to the entity title when no keys are configured", () => {
    const option = optionFor({ title: "fantasy", audience_type: "jeugd" });

    expect(option.label).toBe("fantasy");
    expect(option.secondaryLabel).toBeUndefined();
  });

  it("falls back to the entity title when no configured key resolves", () => {
    const option = optionFor({ name: "fantasy" }, ["missing_key"]);

    expect(option.label).toBe("fantasy");
    expect(option.secondaryLabel).toBeUndefined();
  });
});

describe("selected options of a relation field", () => {
  const relationFilter = {
    type: "selection",
    key: ["vlacc:1|identifiers"],
    value: "$relationValues.ref_subjects.key",
    match_exact: true,
  } as any;
  const parent = shallowRef({
    id: "W-1",
    relationValues: { ref_subjects: [{ key: "PERS-1" }, { key: "NOM-1" }] },
  }) as any;

  const initializeWith = async (optionsFilters: any[]) => {
    await useRelationQuery(
      config({
        entityType: "nomen",
        relationType: "ref_subjects",
        linksFilters: optionsFilters,
        relationFilter,
      }),
      { formId: "W-1", linksOf: parent },
    ).load();
  };

  const textFilter = {
    type: "text",
    key: ["vlacc:1|properties.title.value"],
    value: "*",
    match_exact: false,
  };

  it("keeps a selection filter on the type key so every allowed type is fetched", async () => {
    const typeSelection = {
      type: "selection",
      key: "type",
      value: ["nomen", "person", "corporation"],
      match_exact: true,
    };

    await initializeWith([textFilter, typeSelection]);

    expect(mocks.advancedFilters).toEqual([
      { ...typeSelection, item_types: [] },
      { ...relationFilter, value: ["PERS-1", "NOM-1"] },
    ]);
    expect(mocks.entityType).toBe("nomen");
  });

  it("keeps a selection filter on a prefixed type key", async () => {
    const typeSelection = {
      type: "selection",
      key: ["vlacc:1|type"],
      value: ["person", "corporation"],
      match_exact: true,
    };

    await initializeWith([textFilter, typeSelection]);

    expect(mocks.advancedFilters[0]).toEqual({
      ...typeSelection,
      item_types: [],
    });
    expect(mocks.entityType).toBe("nomen");
  });

  it("drops selection filters on other keys", async () => {
    const levelSelection = {
      type: "selection",
      key: ["vlacc:1|properties.level.value"],
      value: ["Rug"],
      match_exact: true,
    };

    await initializeWith([textFilter, levelSelection]);

    expect(mocks.advancedFilters).toEqual([
      { ...relationFilter, value: ["PERS-1", "NOM-1"] },
    ]);
    expect(mocks.entityType).toBe("nomen");
  });

  it("still uses a type filter as entity type", async () => {
    const typeFilter = { type: "type", value: "genre", match_exact: true };

    await initializeWith([textFilter, typeFilter]);

    expect(mocks.advancedFilters[0]).toEqual({
      ...typeFilter,
      key: undefined,
      item_types: [],
    });
    expect(mocks.entityType).toBe("genre");
  });
});

describe("labels the server sends in the separate labels query", () => {
  const selectedOptions = [
    { id: "GN-1", type: "genre", intialValues: { name: "Comedy" } },
  ];
  const createState = (labels?: () => Promise<unknown[] | null>) =>
    useRelationQuery(
      config({
        relationType: "ref_genres",
        linksFilters: [
          {
            type: "selection",
            key: "type",
            value: ["genre"],
            match_exact: true,
          },
        ] as any,
        relationFilter: {
          type: "selection",
          key: ["podiumnet:1|identifiers"],
          value: "$relationValues.ref_genres.key",
          match_exact: true,
        } as any,
      }),
      {
        formId: "PR-1",
        linksOf: shallowRef({ id: "PR-1" } as any),
        prefetchedLinks: labels as any,
      },
    );

  beforeEach(() => {
    mocks.getEntities.mockClear();
    entitiesRef.value = [];
  });

  it("shows them without asking for them again", async () => {
    const state = createState(async () => selectedOptions);
    await state.load();
    expect(mocks.getEntities).not.toHaveBeenCalled();
    expect(state.options.value.map((option) => option.label)).toEqual([
      "Comedy",
    ]);
  });

  it("waits for labels that arrive after the field is shown", async () => {
    let arrive: (options: unknown[]) => void = () => {};
    const state = createState(
      () => new Promise((resolve) => (arrive = resolve)),
    );
    const initialized = state.load();
    expect(mocks.getEntities).not.toHaveBeenCalled();
    arrive(selectedOptions);
    await initialized;
    expect(mocks.getEntities).not.toHaveBeenCalled();
    expect(state.options.value.map((option) => option.label)).toEqual([
      "Comedy",
    ]);
  });

  it("is loading while it waits for the labels, so the field shows no empty value", async () => {
    let arrive: (options: unknown[]) => void = () => {};
    const state = createState(
      () => new Promise((resolve) => (arrive = resolve)),
    );
    const initialized = state.load();
    expect(state.loading.value).toBe(true);
    arrive(selectedOptions);
    await initialized;
    expect(state.loading.value).toBe(false);
  });

  it("asks for them on a later load, when the relations may have changed", async () => {
    const state = createState(async () => selectedOptions);
    await state.load();
    await state.load();
    expect(mocks.getEntities).toHaveBeenCalledTimes(1);
  });

  it("asks for them when the labels query has none for the field", async () => {
    await createState(async () => null).load();
    expect(mocks.getEntities).toHaveBeenCalledTimes(1);
  });

  it("asks for them when the labels query failed", async () => {
    await createState(() => Promise.reject(new Error("down"))).load();
    expect(mocks.getEntities).toHaveBeenCalledTimes(1);
  });

  it("asks for them when there is no labels query", async () => {
    await createState(undefined).load();
    expect(mocks.getEntities).toHaveBeenCalledTimes(1);
  });
});
