import {
  type AdvancedFilter,
  type AdvancedFilterInput,
  AdvancedFilterTypes,
  type LookupInput,
  Operator,
} from "@/generated-types/queries";

type FilterDefinition = Pick<AdvancedFilter, "key" | "options">;

export type SimpleSearchLookupKey = {
  key: string;
  lookup: LookupInput;
  distinctBy?: string;
};

const predefinedOptionsForKey = (
  key: string,
  filterDefinitions: FilterDefinition[],
) =>
  filterDefinitions.find(
    (definition) =>
      definition.options?.length && [definition.key].flat().includes(key),
  )?.options;

export const buildSimpleSearchFilters = ({
  searchTerm,
  keys,
  relationKeys = [],
  lookupKeys = [],
  filterDefinitions,
  translate,
}: {
  searchTerm: string;
  keys: string[];
  relationKeys?: string[];
  lookupKeys?: SimpleSearchLookupKey[];
  filterDefinitions: FilterDefinition[];
  translate: (key: string) => string;
}): AdvancedFilterInput[] => {
  const term = searchTerm.toLowerCase();
  const textKeys: string[] = [];
  const selectionFilters: AdvancedFilterInput[] = [];

  keys.forEach((key) => {
    const options = predefinedOptionsForKey(key, filterDefinitions);
    if (!options) {
      textKeys.push(key);
      return;
    }
    const matchingValues = options
      .filter(
        (option) =>
          translate(option.label).toLowerCase().includes(term) ||
          String(option.value).toLowerCase().includes(term),
      )
      .map((option) => option.value);
    if (matchingValues.length)
      selectionFilters.push({
        key: [key],
        value: matchingValues,
        type: AdvancedFilterTypes.Selection,
        operator: Operator.Or,
        match_exact: true,
      });
  });

  const needsTextFilter = textKeys.length || !selectionFilters.length;
  const textFilter: AdvancedFilterInput = {
    key: textKeys.length ? textKeys : keys,
    value: searchTerm,
    type: AdvancedFilterTypes.Text,
    operator: Operator.Or,
    match_exact: false,
    ...(relationKeys.length ? { relation_keys: relationKeys } : {}),
  };

  const lookupFilters: AdvancedFilterInput[] = lookupKeys.map(
    ({ key, lookup, distinctBy }) => ({
      // filters_v2 only parses a schema prefix ("podiumnet:1|") on a list key.
      // The lookup key needs the same prefix as `keys`: an $or from another
      // schema group overwrites the own-key $or instead of joining it.
      key: [key],
      lookup,
      value: searchTerm,
      type: AdvancedFilterTypes.Text,
      operator: Operator.Or,
      match_exact: false,
      ...(distinctBy ? { distinct_by: distinctBy } : {}),
    }),
  );

  return [
    ...(needsTextFilter ? [textFilter] : []),
    ...selectionFilters,
    ...lookupFilters,
  ];
};
