import type { BaseRelationValuesInput } from "@/generated-types/queries";
import type { PrefilledOption } from "@/composables/relations/useAutoSelect";
import type { InBulkProcessableItem } from "@/composables/useBulkOperations";

type MetadataOnRelationConfig = {
  enabled: boolean;
  key: string;
};

export const mapDropdownOptionsToBulkProcessableItem = (
  dropdownOptions: PrefilledOption[],
  metadataOnRelationConfig?: MetadataOnRelationConfig,
  tagInputValues?: Map<string | number, string>,
): InBulkProcessableItem[] => {
  return dropdownOptions.map(({ value: id, label, metadata: prefilled }) => {
    const item: InBulkProcessableItem = { id, value: label };
    let metadata = prefilled ?? [];

    if (metadataOnRelationConfig?.enabled && metadataOnRelationConfig.key) {
      const { key } = metadataOnRelationConfig;
      const value = tagInputValues?.get(id);
      if (value !== undefined)
        metadata = [
          ...metadata.filter((entry) => entry?.key !== key),
          { key, value },
        ];
    }

    if (metadata.length > 0) item.metadata = metadata as typeof item.metadata;
    return item;
  });
};

// A pre-select value may be a plain id/label string or a full relation object
// ({ key, type, ... }) when the field is bound to relationValues — only the key
// may be used to resolve the entity, never the object itself.
export const toPreselectId = (value: unknown): string | undefined => {
  if (value == null) return undefined;
  if (typeof value === "object") return (value as { key?: string }).key;
  return value as string;
};

export const extractTagInputValuesFromRelations = (
  relations: BaseRelationValuesInput[],
  metadataKey: string,
): Map<string | number, string> => {
  const map = new Map<string | number, string>();
  for (const relation of relations) {
    const meta = relation.metadata?.find((m) => m?.key === metadataKey);
    if (meta?.value !== undefined && meta.value !== "") {
      map.set(relation.key!, String(meta.value));
    }
  }
  return map;
};
