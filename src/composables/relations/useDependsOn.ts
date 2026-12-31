import { shallowRef, watch } from "vue";
import { dequal as isEqual } from "dequal";
import {
  type BaseRelationValuesInput,
  EditStatus,
} from "@/generated-types/queries";
import { useFormHelper } from "@/composables/useFormHelper";

type Link = Pick<BaseRelationValuesInput, "key" | "editStatus">;

const chosenKeys = (links: Link[]): string[] =>
  links
    .filter(({ editStatus }) => editStatus !== EditStatus.Deleted)
    .map(({ key }) => key)
    .sort();

const savedRelation = shallowRef<{ formId: string; relationType: string }>();

export const announceSavedRelation = (formId: string, relationType: string) => {
  savedRelation.value = { formId, relationType };
};

export const useDependsOnSaved = (
  formId: () => string,
  relationType: () => string | undefined | null,
  onSaved: () => void,
) =>
  watch(savedRelation, (saved) => {
    if (saved?.formId === formId() && saved.relationType === relationType())
      onSaved();
  });

export const useDependsOn = (
  formId: () => string,
  relationType: () => string | undefined,
  { reload, clear }: { reload: () => void; clear: () => void },
) => {
  const { getForm } = useFormHelper();

  const links = (): Link[] | undefined => {
    const type = relationType();
    const relations = type
      ? getForm(formId())?.values.relationValues?.[type]
      : undefined;
    return Array.isArray(relations)
      ? relations.map(({ key, editStatus }) => ({ key, editStatus }))
      : undefined;
  };

  watch(links, (current, previous) => {
    if (isEqual(current, previous)) return;
    reload();
    if (!current || !previous) return;
    if (!isEqual(chosenKeys(current), chosenKeys(previous))) clear();
  });
};
