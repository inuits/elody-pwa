import { dequal as isEqual } from "dequal";
import {
  type BaseRelationValuesInput,
  EditStatus,
} from "@/generated-types/queries";
import type { InBulkProcessableItem } from "@/composables/useBulkOperations";

type LinkMetadata = BaseRelationValuesInput["metadata"];

const mergeMetadata = (
  current: any[] | null | undefined,
  updates: any[] | null | undefined,
): LinkMetadata => {
  if (!updates?.length) return (current ?? undefined) as LinkMetadata;
  const merged = (current ?? []).map((entry) => {
    const update = updates.find(({ key }) => key === entry.key);
    return update && update.value !== entry.value
      ? { ...entry, value: update.value }
      : entry;
  });
  const added = updates.filter(
    ({ key, value }) =>
      value !== "" && !merged.some((entry) => entry.key === key),
  );
  return [...merged, ...added] as LinkMetadata;
};

export const toNewLink = (
  item: InBulkProcessableItem,
  relationType: string,
): BaseRelationValuesInput => ({
  key: item.id,
  type: relationType,
  editStatus: EditStatus.New,
  value: item.value,
  metadata: mergeMetadata(undefined, item.metadata),
});

export const replaceLinks = (
  links: BaseRelationValuesInput[],
  items: InBulkProcessableItem[],
  relationType: string,
  removableIds?: string[],
): BaseRelationValuesInput[] => {
  const itemsById = new Map(items.map((item) => [item.id, item]));

  const existing = links.map((link) => {
    const item = itemsById.get(link.key);
    if (!item) {
      const canRemove = !removableIds || removableIds.includes(link.key);
      return canRemove ? { ...link, editStatus: EditStatus.Deleted } : link;
    }
    const metadata = mergeMetadata(link.metadata, item.metadata);
    if (
      link.editStatus === EditStatus.Deleted ||
      link.editStatus === EditStatus.New
    )
      return { ...link, metadata, editStatus: EditStatus.New };
    return isEqual(metadata ?? [], link.metadata ?? [])
      ? link
      : { ...link, metadata, editStatus: EditStatus.Changed };
  });

  const existingIds = new Set(links.map(({ key }) => key));
  const added = items
    .filter(({ id }) => !existingIds.has(id))
    .map((item) => toNewLink(item, relationType));

  const isDeleted = ({ editStatus }: BaseRelationValuesInput) =>
    editStatus === EditStatus.Deleted;
  return [
    ...existing.filter((link) => !isDeleted(link)),
    ...added,
    ...existing.filter(isDeleted),
  ];
};
