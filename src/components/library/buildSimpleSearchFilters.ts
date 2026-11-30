import {
  type AdvancedFilter,
  type AdvancedFilterInput,
  AdvancedFilterTypes,
  Operator,
} from "@/generated-types/queries";

type FilterDefinition = Pick<AdvancedFilter, "key" | "options">;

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
  filterDefinitions,
  translate,
}: {
  searchTerm: string;
  keys: string[];
  relationKeys?: string[];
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

  return [...(needsTextFilter ? [textFilter] : []), ...selectionFilters];
};
