import { describe, expect, it } from "vitest";
import { useFilterNormalization } from "@/composables/filters/useFilterNormalization";
import { AdvancedFilterTypes } from "@/generated-types/queries";
import type { FilterListItem } from "@/composables/useStateManagement";

const RELATION_KEY = ["vlacc:1|properties.ref_series.value"];
const TITLE_KEY = [
  "vlacc:1|lookup.virtual_relations.ref_series.properties.title.value",
];
const LOOKUP = {
  from: "entities_actual",
  local_field: "properties.ref_series.value",
  foreign_field: "identifiers",
  as: "lookup.virtual_relations.ref_series",
};

const relationFilter = (
  inputFromState: Record<string, unknown>,
  containsLookup: Record<string, unknown> | null = {
    key: TITLE_KEY,
    lookup: LOOKUP,
    lookupTypes: ["title"],
  },
): FilterListItem =>
  ({
    isActive: true,
    isDisplayed: true,
    selectedMatcher: undefined,
    advancedFilter: {
      type: AdvancedFilterTypes.Selection,
      key: RELATION_KEY,
      isDisplayedByDefault: true,
      options: [],
      containsLookup,
    },
    inputFromState: {
      type: AdvancedFilterTypes.Selection,
      key: RELATION_KEY,
      ...inputFromState,
    },
  }) as unknown as FilterListItem;

const { normalizeFilterForApi } = useFilterNormalization();

describe("normalizeFilterForApi with containsLookup", () => {
  it("searches the related entity's label for a contains filter", () => {
    const filter = normalizeFilterForApi(
      relationFilter({ value: "verhaal", match_exact: false }),
    );

    expect(filter).toMatchObject({
      type: AdvancedFilterTypes.Text,
      key: TITLE_KEY,
      value: "verhaal",
      match_exact: false,
      lookup: LOOKUP,
      lookup_types: ["title"],
    });
  });

  it("keeps match_not for a contains-not filter", () => {
    const filter = normalizeFilterForApi(
      relationFilter({ value: "verhaal", match_exact: false, match_not: true }),
    );

    expect(filter).toMatchObject({
      type: AdvancedFilterTypes.Text,
      key: TITLE_KEY,
      match_not: true,
      lookup: LOOKUP,
    });
  });

  it("leaves the filter unchanged when no lookupTypes are configured", () => {
    const filter = normalizeFilterForApi(
      relationFilter(
        { value: "verhaal", match_exact: false },
        { key: TITLE_KEY, lookup: LOOKUP, lookupTypes: [] },
      ),
    );

    expect(filter.type).toBe(AdvancedFilterTypes.Selection);
    expect(filter.key).toEqual(RELATION_KEY);
    expect(filter.lookup).toBeUndefined();
  });

  it("forwards distinctBy when configured", () => {
    const filter = normalizeFilterForApi(
      relationFilter(
        { value: "verhaal", match_exact: false },
        {
          key: TITLE_KEY,
          lookup: LOOKUP,
          lookupTypes: ["title"],
          distinctBy: "id",
        },
      ),
    );

    expect(filter.distinct_by).toBe("id");
  });

  it("leaves an exact filter on the relation ids", () => {
    const filter = normalizeFilterForApi(
      relationFilter({ value: ["T-868ZAXFBC0"], match_exact: true }),
    );

    expect(filter.type).toBe(AdvancedFilterTypes.Selection);
    expect(filter.key).toEqual(RELATION_KEY);
    expect(filter.lookup).toBeUndefined();
  });

  it.each([
    ["any", "*"],
    ["none", ""],
  ])("leaves the %s matcher on the relation field", (_, value) => {
    const filter = normalizeFilterForApi(
      relationFilter({ value, match_exact: false }),
    );

    expect(filter.type).toBe(AdvancedFilterTypes.Selection);
    expect(filter.key).toEqual(RELATION_KEY);
    expect(filter.lookup).toBeUndefined();
  });

  it("leaves a contains filter without containsLookup unchanged", () => {
    const filter = normalizeFilterForApi(
      relationFilter({ value: "verhaal", match_exact: false }, null),
    );

    expect(filter.type).toBe(AdvancedFilterTypes.Selection);
    expect(filter.key).toEqual(RELATION_KEY);
    expect(filter.lookup).toBeUndefined();
  });
});
