import {
  type BaseRelationValuesInput,
  type DropdownOption,
  EditStatus,
  type Entitytyping,
  GetEntityByIdDocument,
} from "@/generated-types/queries";
import { toPreselectId } from "@/components/library/view-modes/mapDropdownOptionsToBulkProcessableItem";
import { getEntityTitle, looksLikeEntityId, toArray } from "@/helpers";
import { apolloClient } from "@/main";
import type { RelationQuery } from "./useRelationQuery";

type LinkMetadata = BaseRelationValuesInput["metadata"];
export type PrefilledOption = DropdownOption & { metadata?: LinkMetadata };

export const useAutoSelect = (
  query: Pick<RelationQuery, "load" | "options">,
  lookup: Pick<RelationQuery, "search" | "options">,
  entityType: () => string | undefined,
) => {
  const findById = async (id: string): Promise<DropdownOption | undefined> => {
    const type = entityType() as Entitytyping | undefined;
    if (!type || !looksLikeEntityId(id)) return undefined;
    try {
      const { data } = await apolloClient.query({
        query: GetEntityByIdDocument,
        variables: { id, type },
        fetchPolicy: "no-cache",
      });
      return data?.Entity
        ? { label: getEntityTitle(data.Entity), value: id }
        : undefined;
    } catch {
      return undefined;
    }
  };

  const findByLabel = async (
    label: string,
  ): Promise<DropdownOption | undefined> => {
    await lookup.search(label);
    const matches = lookup.options.value.filter(
      (option) => String(option.label).toLowerCase() === label.toLowerCase(),
    );
    return matches.length === 1 ? matches[0] : undefined;
  };

  const loadSelection = async (
    prefilled: () => unknown,
  ): Promise<PrefilledOption[]> => {
    await query.load();
    const options = query.options.value;
    const found = toArray(prefilled()).flatMap((entry): PrefilledOption[] => {
      const value = toPreselectId(entry);
      const { editStatus, metadata } = (entry ?? {}) as BaseRelationValuesInput;
      if (!value || editStatus === EditStatus.Deleted) return [];
      const label =
        options.find((option) => option.value === value)?.label ?? value;
      return [{ label, value, metadata }];
    });
    if (found.length > 0) return found;
    return options.length === 1 ? [...options] : [];
  };

  const resolveSelection = async (
    selection: PrefilledOption[],
    current: () => PrefilledOption[],
  ): Promise<PrefilledOption[]> => {
    const entities = new Map<string, DropdownOption>();
    for (const { value } of selection) {
      if (query.options.value.some((option) => option.value === value))
        continue;
      const found = (await findById(value)) ?? (await findByLabel(value));
      if (found) entities.set(value, found);
    }
    const resolved = new Map<string, PrefilledOption>();
    for (const option of current()) {
      const next = { ...option, ...entities.get(option.value) };
      const metadata = resolved.get(next.value)?.metadata ?? option.metadata;
      resolved.set(next.value, { ...next, metadata });
    }
    return [...resolved.values()];
  };

  return { loadSelection, resolveSelection };
};
