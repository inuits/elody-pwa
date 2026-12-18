import { addCurrentTimeZoneToDateTimeString, isDateTime } from "@/helpers";
import { Matchers, AdvancedFilterTypes } from "@/generated-types/queries";
import type {
  AdvancedFilterInput,
  AdvancedFilter,
} from "@/generated-types/queries";
import { type FilterListItem } from "@/composables/useStateManagement";

export const useFilterNormalization = () => {
  const isNil = (value: unknown) => value == null || value == undefined;

  const normalizeFilterForApi = (
    filter: FilterListItem,
    ignoreFacets: boolean = true,
  ): AdvancedFilterInput => {
    const newFilter: AdvancedFilterInput = {
      type: filter.advancedFilter.type,
      parent_key: filter.advancedFilter.parentKey,
      key: filter.advancedFilter.key,
      relation_keys: filter.advancedFilter.relationKeys ?? undefined,
      value: filter.inputFromState?.value ?? undefined,
      match_exact: ignoreFacets
        ? (filter.inputFromState?.match_exact ?? undefined)
        : undefined,
      match_not: filter.inputFromState?.match_not || undefined,
      item_types: filter.inputFromState?.item_types ?? undefined,
      distinct_by: filter.advancedFilter.distinctBy ?? undefined,
      metadata_key_as_label:
        filter.inputFromState?.metadata_key_as_label ?? undefined,
      aggregation: filter.advancedFilter.aggregation,
      bucket: filter.advancedFilter.bucket ?? undefined,
      operator: filter.advancedFilter.operator ?? undefined,
      facets: ignoreFacets
        ? undefined
        : (getNormalizedFacets(filter.advancedFilter.facets) ?? undefined),
    };

    if (filter.advancedFilter.lookup) {
      newFilter.lookup = {
        from: filter.advancedFilter.lookup.from,
        local_field: filter.advancedFilter.lookup.local_field,
        foreign_field: filter.advancedFilter.lookup.foreign_field,
        as: filter.advancedFilter.lookup.as,
        resolve_to_source_ids: filter.advancedFilter.lookup.resolve_to_source_ids,
      };
    }

    const containsLookup = filter.advancedFilter.containsLookup;
    if (containsLookup?.lookupTypes?.length && isContainsSearch(newFilter)) {
      newFilter.type = AdvancedFilterTypes.Text;
      newFilter.key = containsLookup.key;
      newFilter.lookup = {
        from: containsLookup.lookup.from,
        local_field: containsLookup.lookup.local_field,
        foreign_field: containsLookup.lookup.foreign_field,
        as: containsLookup.lookup.as,
      };
      newFilter.lookup_types = containsLookup.lookupTypes;
      if (containsLookup.distinctBy)
        newFilter.distinct_by = containsLookup.distinctBy;
    }

    return JSON.parse(JSON.stringify(newFilter));
  };

  const isContainsSearch = (filter: AdvancedFilterInput): boolean =>
    !filter.match_exact &&
    typeof filter.value === "string" &&
    filter.value !== "*" &&
    filter.value !== "";

  const getNormalizedFiltersForApi = (
    filters: FilterListItem[],
    ignoreFacets: boolean = true,
  ): AdvancedFilterInput[] => {
    return filters
      .filter((filter) => filter.isActive)
      .filter((filter) => !isNil(filter.inputFromState?.value))
      .map((filter) =>
        normalizeFilterForApi(
          filter,
          ignoreFacets || !filter.advancedFilter.facets,
        ),
      );
  };

  const getNormalizedFacets = (facets?: any[]) => {
    if (!facets) return;

    const facetFilter = facets.map((item: any) => {
      const facet: { key: string; lookups?: { [key: string]: string } } = {
        key: item.key,
      };

      if (item.lookups) {
        facet.lookups = item.lookups.map((lookup: any) => ({
          from: lookup.from,
          local_field: lookup.local_field,
          foreign_field: lookup.foreign_field,
          as: lookup.as,
          resolve_to_source_ids: lookup.resolve_to_source_ids,
        }));
      }

      return facet;
    });

    return JSON.parse(JSON.stringify(facetFilter));
  };

  const shouldMatchExact = (matcher?: string): boolean => {
    return (
      !!matcher &&
      [
        Matchers.ExactMatcher,
        Matchers.ExactInputMatcher,
        Matchers.ExactAutoCompleteMatcher,
        Matchers.MinIncludedMatcher,
        Matchers.MaxIncludedMatcher,
      ].includes(matcher)
    );
  };

  const shouldMatchNot = (matcher?: string): boolean => {
    return matcher === Matchers.ContainsNotMatcher;
  };

  const normalizeFilterValue = (
    filter: { advancedFilter: AdvancedFilter },
    value: any,
    matcherType?: string,
  ): any => {
    if (matcherType === Matchers.AnyMatcher) return "*";
    if (matcherType === Matchers.NoneMatcher) return "";

    switch (matcherType) {
      case Matchers.ExactMatcher:
      case Matchers.ExactInputMatcher:
      case Matchers.ExactAutoCompleteMatcher:
        return normalizeExactValue(filter, value);
      case Matchers.ContainsMatcher:
      case Matchers.ContainsNotMatcher:
        return normalizeContainsValue(value);
      case Matchers.MinIncludedMatcher:
        return normalizeMinValue(value);
      case Matchers.MaxIncludedMatcher:
        return normalizeMaxValue(value);
      case Matchers.InBetweenMatcher:
        return normalizeRangeValue(value);
      default:
        return value;
    }
  };

  const normalizeExactValue = (
    filter: { advancedFilter: AdvancedFilter },
    value: any,
  ) => {
    switch (filter.advancedFilter.type) {
      case AdvancedFilterTypes.Date:
        return isDateTime(value)
          ? addCurrentTimeZoneToDateTimeString(value)
          : value;
      case AdvancedFilterTypes.Boolean:
        return Array.isArray(value) ? value[0] : value;
      case AdvancedFilterTypes.Selection:
        return Array.isArray(value)
          ? value.map((v) => v?.value ?? v)
          : (value?.value ?? value);
      default:
        return value;
    }
  };

  const normalizeContainsValue = (value: any) =>
    typeof value === "string" ? value : String(value);
  const normalizeMinValue = (value: any) =>
    isNil(value?.min) ? undefined : { min: value.min, included: true };
  const normalizeMaxValue = (value: any) =>
    isNil(value?.max) ? undefined : { max: value.max, included: true };
  const normalizeRangeValue = (value: any) =>
    isNil(value?.max) || isNil(value?.min)
      ? undefined
      : {
          min: value?.min,
          max: value?.max,
          included: true,
        };

  return {
    normalizeFilterForApi,
    getNormalizedFiltersForApi,
    normalizeFilterValue,
    shouldMatchExact,
    shouldMatchNot,
  };
};
