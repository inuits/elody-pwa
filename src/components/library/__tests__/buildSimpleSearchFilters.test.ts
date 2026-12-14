import { describe, it, expect } from "vitest";
import { AdvancedFilterTypes, Operator } from "@/generated-types/queries";
import { buildSimpleSearchFilters } from "../buildSimpleSearchFilters";

const TITLE = "podiumnet:1|properties.title.value";
const STATUS = "podiumnet:1|properties.status.value";
const UPDATED_KEYS = "podiumnet:1|properties.updated_keys.value";

const translations: Record<string, string> = {
  "fields.poster": "Affiches",
  "fields.ref_seasons": "Seizoenen",
  "status.processed": "Verwerkt",
  "status.open": "Open",
};
const translate = (key: string) => translations[key] ?? key;

const filterDefinitions = [
  { key: [TITLE], options: [] },
  {
    key: [UPDATED_KEYS],
    options: [
      { label: "fields.poster", value: "poster" },
      { label: "fields.ref_seasons", value: "ref_seasons" },
    ],
  },
  {
    key: [STATUS],
    options: [
      { label: "status.open", value: "open" },
      { label: "status.processed", value: "processed" },
    ],
  },
] as any[];

const textFilter = (key: string[], value: string) => ({
  key,
  value,
  type: AdvancedFilterTypes.Text,
  operator: Operator.Or,
  match_exact: false,
});

const selectionFilter = (key: string, value: string[]) => ({
  key: [key],
  value,
  type: AdvancedFilterTypes.Selection,
  operator: Operator.Or,
  match_exact: true,
});

describe("buildSimpleSearchFilters", () => {
  it("builds one text filter over all keys when no key has predefined options", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "hamlet",
        keys: [TITLE],
        filterDefinitions: [],
        translate,
      }),
    ).toEqual([textFilter([TITLE], "hamlet")]);
  });

  it("matches keys with predefined options on their translated labels instead of the text filter", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "affiche",
        keys: [TITLE, UPDATED_KEYS],
        filterDefinitions,
        translate,
      }),
    ).toEqual([
      textFilter([TITLE], "affiche"),
      selectionFilter(UPDATED_KEYS, ["poster"]),
    ]);
  });

  it("also matches the raw option values", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "SEASON",
        keys: [TITLE, UPDATED_KEYS],
        filterDefinitions,
        translate,
      }),
    ).toEqual([
      textFilter([TITLE], "SEASON"),
      selectionFilter(UPDATED_KEYS, ["ref_seasons"]),
    ]);
  });

  it("leaves out the selection filter when no option matches", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "hamlet",
        keys: [TITLE, STATUS, UPDATED_KEYS],
        filterDefinitions,
        translate,
      }),
    ).toEqual([textFilter([TITLE], "hamlet")]);
  });

  it("builds a selection filter per key with predefined options", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "verwerkt",
        keys: [TITLE, STATUS, UPDATED_KEYS],
        filterDefinitions,
        translate,
      }),
    ).toEqual([
      textFilter([TITLE], "verwerkt"),
      selectionFilter(STATUS, ["processed"]),
    ]);
  });

  it("keeps the text filter on all keys when every key has options and none match", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "hamlet",
        keys: [UPDATED_KEYS],
        filterDefinitions,
        translate,
      }),
    ).toEqual([textFilter([UPDATED_KEYS], "hamlet")]);
  });

  it("keeps the relation keys on the text filter", () => {
    expect(
      buildSimpleSearchFilters({
        searchTerm: "hamlet",
        keys: [TITLE],
        relationKeys: ["podiumnet:1|properties.ref_production.value"],
        filterDefinitions: [],
        translate,
      }),
    ).toEqual([
      {
        ...textFilter([TITLE], "hamlet"),
        relation_keys: ["podiumnet:1|properties.ref_production.value"],
      },
    ]);
  });

  it("adds an or text filter per lookup key next to the own-key text filter", () => {
    const lookup = {
      from: "organizations_actual",
      local_field: "properties.ref_organizations.value",
      foreign_field: "id",
      as: "lookup.virtual_relations.ref_organizations",
      preserve_null_and_empty_arrays: true,
    };
    const organizationName =
      "podiumnet:1|lookup.virtual_relations.ref_organizations.properties.name.value";

    expect(
      buildSimpleSearchFilters({
        searchTerm: "hamlet",
        keys: [TITLE],
        lookupKeys: [{ key: organizationName, lookup, distinctBy: "id" }],
        filterDefinitions: [],
        translate,
      }),
    ).toEqual([
      textFilter([TITLE], "hamlet"),
      {
        ...textFilter([organizationName], "hamlet"),
        lookup,
        distinct_by: "id",
      },
    ]);
  });
});
