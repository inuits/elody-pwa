import type { BaseRelationValuesInput } from "@/generated-types/queries";
import type { InBulkProcessableItem } from "@/composables/useBulkOperations";
import { useFormHelper } from "@/composables/useFormHelper";

export const useRelationLinks = (
  formId: () => string,
  relationType: () => string | undefined,
) => {
  const {
    addRelations,
    getForm,
    getRelationsBasedOnType,
    replaceRelationsFromSameType,
  } = useFormHelper();

  const links = (): BaseRelationValuesInput[] => {
    const relations = getRelationsBasedOnType(formId(), relationType() ?? "");
    return Array.isArray(relations) ? relations : [];
  };

  const setNew = (items: InBulkProcessableItem[]) => {
    const type = relationType();
    if (type) addRelations(items, type, formId());
  };

  const replace = (items: InBulkProcessableItem[], removableIds?: string[]) => {
    const type = relationType();
    if (type) replaceRelationsFromSameType(items, type, formId(), removableIds);
  };

  const reset = (relations: unknown[]) =>
    getForm(formId())?.resetField(`relationValues.${relationType()}`, {
      value: JSON.parse(JSON.stringify(relations)),
    });

  return { links, setNew, replace, reset };
};
