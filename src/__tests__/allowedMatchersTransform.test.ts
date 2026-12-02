import { describe, expect, it } from "vitest";
import { gql } from "@apollo/client/core";
import { print } from "graphql";
import { allowedMatchersTransform } from "@/allowedMatchersTransform";

const transform = (query: string) =>
  print(allowedMatchersTransform.transformDocument(gql(query)));

const normalize = (query: string) => print(gql(query));

describe("allowedMatchersTransform", () => {
  it("selects allowedMatchers on an advancedFilter that does not", () => {
    expect(
      transform(
        `query Q { filters { title: advancedFilter(type: text) { type key } } }`,
      ),
    ).toBe(
      normalize(
        `query Q { filters { title: advancedFilter(type: text) { type key allowedMatchers } } }`,
      ),
    );
  });

  it("leaves an advancedFilter that already selects allowedMatchers untouched", () => {
    const query = `query Q { filters { title: advancedFilter(type: text) { key allowedMatchers } } }`;
    expect(transform(query)).toBe(normalize(query));
  });

  it("also adds it next to a fragment spread, which GraphQL merges", () => {
    expect(
      transform(
        `query Q { filters { title: advancedFilter(type: text) { ...advancedFilter } } } fragment advancedFilter on AdvancedFilter { key allowedMatchers }`,
      ),
    ).toBe(
      normalize(
        `query Q { filters { title: advancedFilter(type: text) { ...advancedFilter allowedMatchers } } } fragment advancedFilter on AdvancedFilter { key allowedMatchers }`,
      ),
    );
  });

  it("leaves other fields untouched", () => {
    const query = `query Q { filters { advancedFilters { key } } }`;
    expect(transform(query)).toBe(normalize(query));
  });
});
