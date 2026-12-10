import { describe, it, expect, vi, beforeEach } from "vitest";
import { useFilterOptions } from "../useFilterOptions";
import { AdvancedFilterTypes } from "@/generated-types/queries";

const i18nMocks = vi.hoisted(() => ({ locale: "en" }));

const baseLibraryMocks = vi.hoisted(() => {
  const instances: any[] = [];
  const makeLibraryInstance = () => ({
    entities: { value: [] },
    facets: { value: [] },
    entitiesLoading: { value: false },
    setAdvancedFilters: vi.fn().mockResolvedValue(undefined),
    setEntityType: vi.fn().mockResolvedValue(undefined),
    setsearchInputType: vi.fn(),
    setSortOrder: vi.fn().mockResolvedValue(undefined),
    setSortKey: vi.fn().mockResolvedValue(undefined),
    setLimit: vi.fn().mockResolvedValue(undefined),
    getEntities: vi.fn().mockResolvedValue(undefined),
  });
  const useBaseLibrary = vi.fn(() => {
    const instance = makeLibraryInstance();
    instances.push(instance);
    return instance;
  });
  return { useBaseLibrary, instances };
});

vi.mock("@/components/library/useBaseLibrary", () => ({
  useBaseLibrary: baseLibraryMocks.useBaseLibrary,
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string) => `t:${key}`,
    locale: {
      get value() {
        return i18nMocks.locale;
      },
    },
  }),
}));

vi.mock("@/main", () => ({
  apolloClient: {
    query: vi.fn(),
    mutate: vi.fn(),
    watchQuery: vi.fn(),
  },
}));

vi.mock("@/composables/useImport", () => ({
  useImport: () => ({
    loadDocument: vi.fn().mockResolvedValue("GET_FILTER_OPTIONS_DOC"),
    loadQuery: vi.fn(),
    loadQueryVariables: vi.fn(),
  }),
}));

vi.mock(import("@/helpers"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getEntityTitle: vi.fn().mockImplementation((entity) => entity?.title || ""),
  };
});

beforeEach(() => {
  baseLibraryMocks.instances.length = 0;
});

describe("useFilterOptions - data mapping", () => {
  it("should directly return dropdownOptions when available", () => {
    const { options, dropdownOptions } = useFilterOptions();

    const mockOptions = [
      { label: "Option 1", value: "1", icon: expect.anything() },
      { label: "Option 2", value: "2", icon: expect.anything() },
    ];

    dropdownOptions.value = mockOptions;

    expect(options.value).toEqual(mockOptions);
  });

  it("should map entities using provided label/value paths", async () => {
    const { options, entities, init } = useFilterOptions();

    const mockEntities = [
      { id: "1", customName: "Entity 1", code: "E1" },
      { id: "2", customName: "Entity 2", code: "E2" },
    ];

    entities.value = mockEntities;

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "customName",
        value: "code",
      },
    });

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "Entity 1", value: "E1" },
      { icon: expect.anything(), label: "Entity 2", value: "E2" },
    ]);
  });

  it("should map entities using provided label/value paths from an array", async () => {
    const { options, entities, init } = useFilterOptions();

    const mockEntities = [
      { id: "1", code: ["E1", "E4"] },
      { id: "2", code: "E2" },
    ];

    entities.value = mockEntities;

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "code",
        value: "code",
      },
    });

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "E1", value: "E1" },
      { icon: expect.anything(), label: "E4", value: "E4" },
      { icon: expect.anything(), label: "E2", value: "E2" },
    ]);
  });

  it("translates option labels with the translation key of the mapping", async () => {
    const { options, entities, init } = useFilterOptions();

    entities.value = [
      { id: "1", type: "work" },
      { id: "2", type: "nomen" },
    ];

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "type",
        value: "type",
        translationKey: "entity-translations.$value",
      },
    });

    expect(options.value).toEqual([
      {
        icon: expect.anything(),
        label: "t:entity-translations.work",
        value: "work",
      },
      {
        icon: expect.anything(),
        label: "t:entity-translations.nomen",
        value: "nomen",
      },
    ]);
  });

  it("translates option labels from an array with the translation key of the mapping", async () => {
    const { options, entities, init } = useFilterOptions();

    entities.value = [{ id: "1", types: ["work", "person"] }];

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "types",
        value: "types",
        translationKey: "entity-translations.$value",
      },
    });

    expect(options.value.map((option) => option.label)).toEqual([
      "t:entity-translations.work",
      "t:entity-translations.person",
    ]);
  });

  it("should fall back to default id and title when no mapping provided", () => {
    const { options, entities, init } = useFilterOptions();

    const mockEntities = [
      { id: "1", title: "Entity 1" },
      { id: "2", title: "Entity 2" },
    ];

    entities.value = mockEntities;
    init({ entityType: "TEST_ENTITY" });

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "Entity 1", value: "1" },
      { icon: expect.anything(), label: "Entity 2", value: "2" },
    ]);
  });

  it("should use getEntityTitle when no label path is provided", async () => {
    const { options, entities } = useFilterOptions();

    const mockEntities = [
      { id: "1", name: "Entity 1", title: "Fallback Title 1" },
      { id: "2", name: "Entity 2", title: "Fallback Title 2" },
    ];

    entities.value = mockEntities;

    await useFilterOptions().init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: { value: "id" },
    });

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "Fallback Title 1", value: "1" },
      { icon: expect.anything(), label: "Fallback Title 2", value: "2" },
    ]);
  });

  it("extracts dropdown options labels and values from formatter value correctly", async () => {
    const { options, entities, init } = useFilterOptions();

    const mockEntities = [
      {
        id: "1",
        name: "Entity 1",
        title: { label: "title1", formatter: "pill" },
      },
      {
        id: "2",
        name: "Entity 2",
        title: { label: "title2", formatter: "pill" },
      },
    ];

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: { value: "title", label: "title" },
    });

    entities.value = mockEntities;

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "title1", value: "title1" },
      { icon: expect.anything(), label: "title2", value: "title2" },
    ]);
  });
});

describe("useFilterOptions - multilingual (translation) values", () => {
  beforeEach(() => {
    i18nMocks.locale = "en";
  });

  const buildEntities = () => [
    {
      id: "SC-M9VG4EYHR",
      intialValues: {
        name: [
          { key: "name", value: "AAAtest123", lang: "en" },
          { key: "name", value: "arabic", lang: "ar" },
        ],
      },
    },
  ];

  const multilingualTitleEntity = () => [
    {
      id: "LANG-1",
      title: [
        { key: "name", value: "Arabic", lang: "en" },
        { key: "name", value: "Arabisch", lang: "nl" },
      ],
    },
  ];

  it("resolves a multilingual fallback title to the current locale", async () => {
    i18nMocks.locale = "nl";
    const { options, entities, init } = useFilterOptions();
    await init({ entityType: "TEST_ENTITY", filterOptionsMapping: { value: "id" } });

    entities.value = multilingualTitleEntity();

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "Arabisch", value: "LANG-1" },
    ]);
  });

  it("falls back to the first entry of a multilingual title for another locale", async () => {
    i18nMocks.locale = "fr";
    const { options, entities, init } = useFilterOptions();
    await init({ entityType: "TEST_ENTITY", filterOptionsMapping: { value: "id" } });

    entities.value = multilingualTitleEntity();

    expect(options.value[0].label).toBe("Arabic");
  });

  it("resolves the current locale value when label/value paths share a translation array", async () => {
    const { options, entities, init } = useFilterOptions();

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "intialValues.name",
        value: "intialValues.name",
      },
    });

    entities.value = buildEntities();

    expect(options.value).toEqual([
      {
        icon: expect.anything(),
        label: "AAAtest123",
        value: "AAAtest123",
      },
    ]);
  });

  it("produces a single option (not one per language) for a translation array", () => {
    const { options, entities, init } = useFilterOptions();

    init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "intialValues.name",
        value: "intialValues.name",
      },
    });

    entities.value = buildEntities();

    expect(options.value).toHaveLength(1);
  });

  it("falls back to the first translation entry when the locale has no match", async () => {
    i18nMocks.locale = "fr";
    const { options, entities, init } = useFilterOptions();

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "intialValues.name",
        value: "intialValues.name",
      },
    });

    entities.value = buildEntities();

    expect(options.value).toEqual([
      {
        icon: expect.anything(),
        label: "AAAtest123",
        value: "AAAtest123",
      },
    ]);
  });

  it("resolves the matching locale value for a non-default language", async () => {
    i18nMocks.locale = "ar";
    const { options, entities, init } = useFilterOptions();

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "intialValues.name",
        value: "intialValues.name",
      },
    });

    entities.value = buildEntities();

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "arabic", value: "arabic" },
    ]);
  });

  it("resolves translation arrays when label and value paths differ", async () => {
    const { options, entities, init } = useFilterOptions();

    await init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "intialValues.title",
        value: "intialValues.name",
      },
    });

    entities.value = [
      {
        id: "SC-1",
        intialValues: {
          name: [
            { key: "name", value: "name-en", lang: "en" },
            { key: "name", value: "name-ar", lang: "ar" },
          ],
          title: [
            { key: "name", value: "title-en", lang: "en" },
            { key: "name", value: "title-ar", lang: "ar" },
          ],
        },
      },
    ];

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "title-en", value: "name-en" },
    ]);
  });
});

describe("useFilterOptions.setPredefinedOptions", () => {
  it("translates each option label via t() and exposes them as options", () => {
    const { setPredefinedOptions, options } = useFilterOptions();
    setPredefinedOptions([
      { icon: "NoIcon", label: "metadata.labels.role", value: "admin" } as any,
    ]);
    expect(options.value).toEqual([
      { icon: "NoIcon", label: "t:metadata.labels.role", value: "admin" },
    ]);
  });

  it("does not fetch entities when predefined options are set", () => {
    const { setPredefinedOptions, entities } = useFilterOptions();
    setPredefinedOptions([
      { icon: "NoIcon", label: "metadata.labels.role", value: "admin" } as any,
    ]);
    expect(entities.value).toEqual([]);
  });
});

describe("useFilterOptions - limitConfig", () => {
  const facetRequestFilters = [
    { type: AdvancedFilterTypes.Selection, key: "type", value: ["person"] },
  ] as any;

  it("calls setLimit on the options library with the configured optionsLimit", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [optionsLibrary] = baseLibraryMocks.instances;

    await init({
      entityType: "TEST_ENTITY",
      limitConfig: { optionsLimit: 5 },
    });
    await loadOptionsAndFacets();

    expect(optionsLibrary.setLimit).toHaveBeenCalledWith(5);
  });

  it("does not call setLimit on the options library when optionsLimit is not configured", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [optionsLibrary] = baseLibraryMocks.instances;

    await init({ entityType: "TEST_ENTITY" });
    await loadOptionsAndFacets();

    expect(optionsLibrary.setLimit).not.toHaveBeenCalled();
  });

  it("calls setLimit on the facets library with the configured facetsLimit when facet filters are requested", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [, facetsLibrary] = baseLibraryMocks.instances;

    await init({
      entityType: "TEST_ENTITY",
      limitConfig: { facetsLimit: 3 },
    });
    await loadOptionsAndFacets(facetRequestFilters);

    expect(facetsLibrary.setLimit).toHaveBeenCalledWith(3);
  });

  it("does not call setLimit on the facets library when no facet filters are requested, even if facetsLimit is configured", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [, facetsLibrary] = baseLibraryMocks.instances;

    await init({
      entityType: "TEST_ENTITY",
      limitConfig: { facetsLimit: 3 },
    });
    await loadOptionsAndFacets();

    expect(facetsLibrary.setLimit).not.toHaveBeenCalled();
  });
});

describe("useFilterOptions - options restricted to facet results", () => {
  const facetRequestFilters = [
    { type: AdvancedFilterTypes.Type, value: "inscription" },
  ] as any;
  const facetBuckets = (entries: { _id: string | null; count: number }[]) => [
    { lookup__ref__id: entries },
  ];
  const idFilterOf = (library: any) =>
    library.setAdvancedFilters.mock.calls
      .at(-1)?.[0]
      ?.find((filter: any) => filter.key === "id");

  it("fetches exactly the options that have facet results, beyond the default page size", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [optionsLibrary, facetsLibrary] = baseLibraryMocks.instances;
    const ids = Array.from({ length: 30 }, (_, index) => `T-${index}`);
    facetsLibrary.facets.value = facetBuckets([
      ...ids.map((id) => ({ _id: id, count: 1 })),
      { _id: "T-unused", count: 0 },
      { _id: null, count: 82 },
    ]);

    await init({ entityType: "typology", selectedOptions: [] });
    await loadOptionsAndFacets(facetRequestFilters);

    expect(idFilterOf(optionsLibrary)).toMatchObject({
      type: AdvancedFilterTypes.Selection,
      value: ids,
      match_exact: true,
    });
    expect(optionsLibrary.setLimit).toHaveBeenCalledWith(30);
  });

  it("keeps selected options in the fetch even when they have no facet results", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [optionsLibrary, facetsLibrary] = baseLibraryMocks.instances;
    facetsLibrary.facets.value = facetBuckets([{ _id: "T-1", count: 4 }]);

    await init({ entityType: "typology", selectedOptions: ["T-9"] });
    await loadOptionsAndFacets(facetRequestFilters);

    expect(idFilterOf(optionsLibrary).value).toEqual(["T-1", "T-9"]);
  });

  it("fetches the facets before the options", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [optionsLibrary, facetsLibrary] = baseLibraryMocks.instances;
    facetsLibrary.facets.value = facetBuckets([{ _id: "T-1", count: 1 }]);

    await init({ entityType: "typology" });
    await loadOptionsAndFacets(facetRequestFilters);

    expect(facetsLibrary.getEntities.mock.invocationCallOrder[0]).toBeLessThan(
      optionsLibrary.getEntities.mock.invocationCallOrder[0],
    );
  });

  it("does not fetch options when no facet has results and nothing is selected", async () => {
    const { init, loadOptionsAndFacets, options } =
      useFilterOptions();
    const [optionsLibrary, facetsLibrary] = baseLibraryMocks.instances;
    facetsLibrary.facets.value = facetBuckets([{ _id: "T-1", count: 0 }]);
    optionsLibrary.entities.value = [{ id: "T-stale" }];

    await init({ entityType: "typology" });
    await loadOptionsAndFacets(facetRequestFilters);

    expect(optionsLibrary.getEntities).not.toHaveBeenCalled();
    expect(options.value).toEqual([]);
  });

  it("does not restrict by id when the option value is mapped to a field", async () => {
    const { init, loadOptionsAndFacets } = useFilterOptions();
    const [optionsLibrary, facetsLibrary] = baseLibraryMocks.instances;
    facetsLibrary.facets.value = facetBuckets([{ _id: "High", count: 3 }]);

    await init({
      entityType: "inscription",
      filterOptionsMapping: {
        label: "intialValues.significance",
        value: "intialValues.significance",
      },
    });
    await loadOptionsAndFacets(facetRequestFilters);

    expect(idFilterOf(optionsLibrary)).toBeUndefined();
    expect(optionsLibrary.getEntities).toHaveBeenCalled();
  });
});

describe("useFilterOptions - nested array values", () => {
  beforeEach(() => {
    i18nMocks.locale = "en";
  });

  const initWithSourcesMapping = async (instance: any) =>
    instance.init({
      entityType: "TEST_ENTITY",
      filterOptionsMapping: {
        label: "intialValues.sources",
        value: "intialValues.sources",
      },
    });

  it("maps a value nested one level deeper to a single option", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      { id: "1", intialValues: { sources: [["CloudLibrary"]] } },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
    ]);
  });

  it("maps every value of every group and deduplicates them", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      { id: "1", intialValues: { sources: [["CloudLibrary", "Cantook"]] } },
      { id: "2", intialValues: { sources: [["CloudLibrary"], ["Overdrive"]] } },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
      { icon: expect.anything(), label: "Cantook", value: "Cantook" },
      { icon: expect.anything(), label: "Overdrive", value: "Overdrive" },
    ]);
  });

  it("keeps mapping a flat array of values", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      { id: "1", intialValues: { sources: ["CloudLibrary", "Cantook"] } },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
      { icon: expect.anything(), label: "Cantook", value: "Cantook" },
    ]);
  });

  it("keeps mapping a single value that is not an array", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      { id: "1", intialValues: { sources: "CloudLibrary" } },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
    ]);
  });

  it("reads the label of a nested formatter value", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      {
        id: "1",
        intialValues: {
          sources: [[{ label: "CloudLibrary", formatter: "pill" }]],
        },
      },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
    ]);
  });

  it("resolves a nested translation array to one option for the active locale", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      {
        id: "1",
        intialValues: {
          sources: [
            [
              { key: "sources", value: "CloudLibrary", lang: "en" },
              { key: "sources", value: "WolkBibliotheek", lang: "nl" },
            ],
          ],
        },
      },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
    ]);
  });

  it("skips empty values instead of producing empty options", async () => {
    const instance = useFilterOptions();
    await initWithSourcesMapping(instance);

    instance.entities.value = [
      { id: "1", intialValues: { sources: [[null, "", "CloudLibrary"], []] } },
    ];

    expect(instance.options.value).toEqual([
      { icon: expect.anything(), label: "CloudLibrary", value: "CloudLibrary" },
    ]);
  });
});

describe("useFilterOptions - optionLabelKeys", () => {
  const person = {
    id: "entities/1",
    title: "fallback title",
    intialValues: {
      name: "Bender, Justus",
      life_dates: "1981-",
      roman_numeral: "",
      qualification: ["journalist", "auteur"],
    },
  };

  it("builds the label and secondary label from the configured keys", async () => {
    const { options, entities, init } = useFilterOptions();
    entities.value = [person];

    await init({
      entityType: "person",
      optionLabelKeys: ["name", "life_dates", "roman_numeral", "qualification"],
    });

    expect(options.value).toEqual([
      {
        icon: expect.anything(),
        label: "Bender, Justus",
        secondaryLabel: "1981- · journalist, auteur",
        value: "entities/1",
      },
    ]);
  });

  it("omits the secondary label when only the first key has a value", async () => {
    const { options, entities, init } = useFilterOptions();
    entities.value = [{ ...person, intialValues: { name: "Bender, Justus" } }];

    await init({ entityType: "person", optionLabelKeys: ["name", "life_dates"] });

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "Bender, Justus", value: "entities/1" },
    ]);
  });

  it("falls back to the entity title when no configured key has a value", async () => {
    const { options, entities, init } = useFilterOptions();
    entities.value = [{ ...person, intialValues: {} }];

    await init({ entityType: "person", optionLabelKeys: ["name"] });

    expect(options.value).toEqual([
      { icon: expect.anything(), label: "fallback title", value: "entities/1" },
    ]);
  });

  it("keeps the mapped value as option value", async () => {
    const { options, entities, init } = useFilterOptions();
    entities.value = [{ ...person, code: "P1" }];

    await init({
      entityType: "person",
      filterOptionsMapping: { value: "code" },
      optionLabelKeys: ["name", "life_dates"],
    });

    expect(options.value).toEqual([
      {
        icon: expect.anything(),
        label: "Bender, Justus",
        secondaryLabel: "1981-",
        value: "P1",
      },
    ]);
  });
});
