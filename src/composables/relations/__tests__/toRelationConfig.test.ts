import { describe, expect, it } from "vitest";
import { toRelationConfig } from "../toRelationConfig";

const retrieving = [{ type: "type", value: "retrieving" }];
const related = [{ type: "type", value: "related" }];
const all = [{ type: "type", value: "all" }];

const toConfig = (field: Record<string, unknown>, fallback?: string) =>
  toRelationConfig(field as any, fallback);

describe("toRelationConfig", () => {
  it("takes the entity type from the field, the search filter or the fallback", () => {
    const searchFilter = { item_types: ["person"] };
    expect(
      toConfig(
        {
          entityType: "agent",
          advancedFilterInputForSearchingOptions: searchFilter,
        },
        "ref_agent",
      ).entityType,
    ).toBe("agent");
    expect(
      toConfig(
        { advancedFilterInputForSearchingOptions: searchFilter },
        "ref_agent",
      ).entityType,
    ).toBe("person");
    expect(toConfig({}, "ref_agent").entityType).toBe("ref_agent");
  });

  it("uses the general filters for options and links", () => {
    expect(
      toConfig({ advancedFilterInputForRetrievingOptions: retrieving }),
    ).toMatchObject({ optionsFilters: retrieving, linksFilters: retrieving });
  });

  it("prefers the filters made for options or for links", () => {
    expect(
      toConfig({
        advancedFilterInputForRetrievingOptions: retrieving,
        advancedFilterInputForRetrievingRelatedOptions: related,
        advancedFilterInputForRetrievingAllOptions: all,
      }),
    ).toMatchObject({ optionsFilters: all, linksFilters: related });
  });

  it("skips an empty or missing filter list", () => {
    expect(
      toConfig({
        advancedFilterInputForRetrievingOptions: retrieving,
        advancedFilterInputForRetrievingRelatedOptions: null,
        advancedFilterInputForRetrievingAllOptions: [],
      }),
    ).toMatchObject({ optionsFilters: retrieving, linksFilters: retrieving });
  });

  it("turns the nulls GraphQL sends into defaults", () => {
    expect(
      toConfig({
        relationType: null,
        fromRelationType: null,
        relationFilter: null,
        optionsOrderByKey: null,
        optionLabelKeys: null,
      }),
    ).toEqual({
      entityType: undefined,
      relationType: "",
      fromRelationType: "",
      optionsFilters: [],
      linksFilters: [],
      searchFilter: undefined,
      relationFilter: undefined,
      orderByKey: undefined,
      labelKeys: undefined,
    });
  });
});
