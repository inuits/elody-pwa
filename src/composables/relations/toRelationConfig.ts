import type {
  AdvancedFilterInput,
  InputField,
} from "@/generated-types/queries";

export type RelationConfig = {
  entityType?: string;
  relationType: string;
  fromRelationType: string;
  optionsFilters: AdvancedFilterInput[];
  linksFilters: AdvancedFilterInput[];
  searchFilter?: AdvancedFilterInput;
  relationFilter?: AdvancedFilterInput;
  orderByKey?: string;
  labelKeys?: string[];
};

const firstFilled = (
  ...filters: (AdvancedFilterInput[] | null | undefined)[]
): AdvancedFilterInput[] => filters.find((entry) => entry?.length) ?? [];

export const toRelationConfig = (
  field: Partial<InputField>,
  fallbackEntityType?: string,
): RelationConfig => {
  const all = field.advancedFilterInputForRetrievingAllOptions as any;
  const related = field.advancedFilterInputForRetrievingRelatedOptions as any;
  const retrieving = field.advancedFilterInputForRetrievingOptions as any;
  const searchFilter = field.advancedFilterInputForSearchingOptions as any;

  return {
    entityType:
      field.entityType || searchFilter?.item_types?.[0] || fallbackEntityType,
    relationType: field.relationType || "",
    fromRelationType: field.fromRelationType || "",
    optionsFilters: firstFilled(all, related, retrieving),
    linksFilters: firstFilled(related, retrieving),
    searchFilter: searchFilter || undefined,
    relationFilter: (field.relationFilter as any) || undefined,
    orderByKey: field.optionsOrderByKey || undefined,
    labelKeys: (field.optionLabelKeys as string[]) || undefined,
  };
};
