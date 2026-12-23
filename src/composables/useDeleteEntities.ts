import { useMutation } from "@vue/apollo-composable";
import {
  Collection,
  BulkDeleteEntitiesDocument,
  type DeleteEntitiesInput,
  Entitytyping,
  type BulkDeleteEntitiesMutation,
} from "@/generated-types/queries";
import { type InBulkProcessableItem } from "@/composables/useBulkOperations";
import { apolloClient } from "@/main";
import { ref } from "vue";
import { useImport } from "./useImport";
import { useBaseNotification } from "@/composables/useBaseNotification";

const BLOCKED = 409;

const blockedReason = (error: any): string | undefined => {
  const graphQLError = error?.graphQLErrors?.[0];
  if (Number(graphQLError?.extensions?.statusCode) !== BLOCKED) return undefined;
  return graphQLError.message;
};

export const useDeleteEntities = () => {
  const { mutate } = useMutation<BulkDeleteEntitiesMutation>(
    BulkDeleteEntitiesDocument,
  );
  const { loadDocument } = useImport();
  const { displayErrorNotification } = useBaseNotification();

  const form = ref<any | undefined>(undefined);

  const getDeletionForm = async (queryDocument: any): Promise<void> => {
    const query = await loadDocument(queryDocument);
    const response = await apolloClient.query({
      query,
    });

    form.value = response.data.GetDynamicForm.formTab.formFields.field;
  };

  const deleteEntities = async (
    items: InBulkProcessableItem[] | { id: string; type: string }[],
    linkedEntitiesToRemove: { deleteEntities?: DeleteEntitiesInput } = {},
    skipItemsWithRelationDuringBulkDelete: string[] | undefined = undefined,
  ) => {
    if (items.length === 0) return;
    const types = [...new Set(items.map((item) => item.type))];

    if (types.length > 1) {
      console.error("Items should have the same type");
      return;
    }

    let path;
    if ((types as string[])[0].toLowerCase() === Entitytyping?.Job) {
      path = Collection.Jobs;
    } else if (
      (types as string[])[0].toLowerCase() === Entitytyping?.Mediafile
    ) {
      path = Collection.Mediafiles;
    } else {
      path = Collection.Entities;
    }

    let result;
    try {
      result = await mutate(
        {
          ids: items.map((item: { id: string }) => item.id),
          path,
          ...linkedEntitiesToRemove,
          skipItemsWithRelationDuringBulkDelete,
        },
        { context: { locallyHandledStatusCodes: [BLOCKED] } },
      );
    } catch (error) {
      const reason = blockedReason(error);
      if (reason === undefined) throw error;
      displayErrorNotification(
        "notifications.errors.entityDeleted.title",
        reason,
      );
      return false;
    }

    if (result?.data) return result.data.bulkDeleteEntities || true;
    return false;
  };

  return {
    form,
    deleteEntities,
    getDeletionForm,
  };
};
