import { computed, ref } from "vue";
import { Collection, EditStatus } from "@/generated-types/queries";
import { useFormHelper } from "@/composables/useFormHelper";
import {
  buildRelationsInput,
  type RelationValue,
  saveScope,
  validateRelations,
  validateScope,
} from "@/composables/useScopedSave";
import { useRelationLinks } from "./useRelationLinks";

type TableField = {
  key: string;
  hidden?: boolean | null;
  inputField?: { isMetadataField?: boolean | null } | null;
};

export type RelationSaveScope = {
  formId: () => string;
  relationType: () => string | undefined;
  linkMetadataKey?: () => string | undefined;
  tableFields?: () => TableField[] | undefined;
  rules: () => string | Record<string, unknown>;
  label: () => string;
  entity?: { id?: string; collection?: Collection };
};

export const useRelationSave = ({
  formId,
  relationType,
  linkMetadataKey,
  tableFields,
  rules,
  label,
  entity,
}: RelationSaveScope) => {
  const { getForm } = useFormHelper();
  const { links, replace, reset } = useRelationLinks(formId, relationType);
  const before = ref<any[]>([]);
  const startedEmpty = ref(false);

  const toStoredLinks = (
    relations: any[],
    existingKeys: Set<string> = new Set(),
  ): RelationValue[] =>
    relations
      .filter(
        (relation) =>
          relation?.key && relation.editStatus !== EditStatus.Deleted,
      )
      .map((relation) => {
        const metadata = (relation.metadata ?? [])
          .filter(Boolean)
          .map(({ key, value }: any) => ({ key, value }));
        const key = linkMetadataKey?.();
        if (
          key &&
          existingKeys.has(relation.key) &&
          !metadata.some((entry: any) => entry.key === key)
        )
          metadata.push({ key, value: "" });
        return {
          key: relation.key,
          type: relation.type ?? relationType(),
          ...(relation.value !== undefined ? { value: relation.value } : {}),
          metadata,
        };
      });

  const formInput = computed(() => {
    const existingKeys = new Set<string>(before.value.map((link) => link?.key));
    return buildRelationsInput(
      toStoredLinks(before.value, existingKeys),
      toStoredLinks(links(), existingKeys),
    );
  });
  const hasLinks = (): boolean => toStoredLinks(links()).length > 0;
  const isDirty = computed<boolean>(
    () =>
      formInput.value.relations.length > 0 &&
      (!startedEmpty.value || hasLinks()),
  );

  const changesLinks = (): boolean =>
    formInput.value.relations.some(({ editStatus }) =>
      [EditStatus.New, EditStatus.Deleted].includes(editStatus as EditStatus),
    );

  const start = () => {
    before.value = JSON.parse(JSON.stringify(links()));
    startedEmpty.value = false;
  };
  const cancel = () => reset(before.value);
  const startEmpty = () => {
    start();
    startedEmpty.value = true;
    replace([]);
  };

  const tableCellPaths = (fields: TableField[]): string[] => {
    const metadataKeys = fields
      .filter(({ inputField }) => inputField?.isMetadataField === true)
      .map(({ key }) => key);
    return links().flatMap((_, row) =>
      fields
        .filter(({ hidden }) => !hidden)
        .map(({ key, inputField }) => {
          const path = `relationValues.${relationType()}[${row}]`;
          return inputField?.isMetadataField
            ? `${path}.metadata[${metadataKeys.indexOf(key)}].value`
            : `${path}.key`;
        }),
    );
  };

  const validate = async (): Promise<{ valid: boolean; error?: string }> => {
    const form = getForm(formId());
    const fields = tableFields?.();
    if (fields && form) {
      const cells = await validateScope(
        (path) => form.validateField(path as any),
        tableCellPaths(fields),
      );
      if (!cells.valid)
        return { valid: false, error: Object.values(cells.errors)[0]?.[0] };
    }
    const { valid, errors } = await validateRelations({
      relations: links(),
      rules: rules(),
      label: label(),
      formValues: form?.values ?? {},
    });
    return { valid, error: errors[0] };
  };

  const save = async () => {
    const saved = await saveScope({
      entityId: entity?.id || formId(),
      collection: entity?.collection ?? Collection.Entities,
      formInput: formInput.value,
    });
    const stored = (saved as any)?.relationValues?.[relationType() ?? ""];
    reset(Array.isArray(stored) ? stored : toStoredLinks(links()));
    return saved;
  };

  return {
    isDirty,
    hasLinks,
    changesLinks,
    start,
    cancel,
    startEmpty,
    validate,
    save,
  };
};
