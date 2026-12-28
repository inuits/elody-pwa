import { shallowMount, flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import {
  Collection,
  ContextMenuElodyActionEnum,
} from "@/generated-types/queries";
import { useBulkOperations } from "@/composables/useBulkOperations";
import { useEditMode } from "@/composables/useEdit";
import BaseContextMenuItem from "@/components/base/BaseContextMenuItem.vue";
import ElodyAction from "../ElodyAction.vue";

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  confirm: vi.fn(),
  deleteRelations: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/main", () => ({
  bulkSelectAllSizeLimit: 100,
  typeUrlMapping: { reverseMapping: {} },
}));
vi.mock("@vue/apollo-composable", () => ({
  DefaultApolloClient: Symbol("client"),
  useMutation: () => ({ mutate: mocks.mutate }),
}));
vi.mock("@/helpers", () => ({
  getChildrenOfHomeRoutes: () => [
    { meta: { entityType: "asset", type: "entities" } },
  ],
}));
vi.mock("@/types", () => ({ Unicons: { Trash: { name: "Trash" } } }));
vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({ confirm: mocks.confirm }),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displaySuccessNotification: mocks.success,
    displayErrorNotification: mocks.error,
  }),
}));
vi.mock("@/composables/useDeleteRelations", () => ({
  useDeleteRelations: () => ({
    deleteRelations: mocks.deleteRelations,
    submit: vi.fn(),
  }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ openModal: vi.fn() }),
}));
vi.mock("@/composables/useModalActions", () => ({
  useModalActions: () => ({
    initializeGeneralProperties: vi.fn(),
    setLibraryEntities: vi.fn(),
    setCallbackFunctions: vi.fn(),
  }),
}));
vi.mock("@/composables/useShareLink", () => ({
  useShareLink: () => ({ createShareLink: vi.fn() }),
}));
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: vi.fn() }),
}));

const context = "assets" as any;
const bulk = useBulkOperations();
const refetchEntities = vi.fn();
const refetchParent = vi.fn();
let parentCount = 0;
let parentId: string;

const mountAction = (
  action: ContextMenuElodyActionEnum,
  { props = {}, libraryEntities = [] as any[], provide = {} } = {},
) =>
  shallowMount(ElodyAction, {
    props: {
      label: "delete",
      icon: "Trash",
      action,
      entityType: "asset" as any,
      entityId: "A-1",
      parentEntityId: parentId,
      relation: "no-relation-found",
      bulkOperationsContext: context,
      refetchEntities,
      ...props,
    },
    global: {
      provide: {
        entityFormData: {
          id: parentId,
          collection: Collection.Entities,
          type: "asset",
        },
        RefetchParentEntity: refetchParent,
        libraryEntities: ref(libraryEntities),
        ...provide,
      },
      mocks: { $t: (key: string) => key },
    },
  });

const click = async (wrapper: ReturnType<typeof mountAction>) => {
  wrapper.findComponent(BaseContextMenuItem).vm.$emit("clicked");
  await flushPromises();
};

const selectedIds = () => bulk.getEnqueuedItems(context).map(({ id }) => id);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.confirm.mockResolvedValue("confirm");
  mocks.mutate.mockResolvedValue({ data: { deleteData: "ok" } });
  parentId = `parent-${++parentCount}`;
  for (const id of ["A-1", "A-2"])
    bulk.enqueueItemForBulkProcessing(context, { id, type: "asset" } as any);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  bulk.dequeueAllItemsForBulkProcessing(context);
  vi.restoreAllMocks();
});

describe("deleting an entity from its row menu", () => {
  const { DeleteEntity } = ContextMenuElodyActionEnum;

  it.each(["cancel", "secondary"])(
    "deletes nothing when the user answers %s",
    async (choice) => {
      mocks.confirm.mockResolvedValue(choice);

      await click(mountAction(DeleteEntity));

      expect(mocks.mutate).not.toHaveBeenCalled();
      expect(selectedIds()).toEqual(["A-1", "A-2"]);
    },
  );

  it.each([
    ["asset", "entities"],
    ["Mediafile", Collection.Mediafiles],
  ])(
    "deletes only this %s, from its own collection, and keeps its files",
    async (entityType, path) => {
      await click(mountAction(DeleteEntity, { props: { entityType } }));

      expect(mocks.mutate.mock.calls).toEqual([
        [{ id: "A-1", path, deleteMediafiles: false }],
      ]);
      expect(refetchEntities).toHaveBeenCalledTimes(1);
      expect(mocks.success).toHaveBeenCalledTimes(1);
      expect(mocks.error).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["no known relation", "no-relation-found"],
    ["no relation at all", undefined],
    ["a relation", { idx: 0, relation: { key: "A-1", type: "hasAsset" } }],
  ])(
    "takes a deleted row with %s out of the bulk selection",
    async (_case, relation) => {
      await click(mountAction(DeleteEntity, { props: { relation } as any }));

      expect(mocks.mutate).toHaveBeenCalledTimes(1);
      expect(selectedIds()).toEqual(["A-2"]);
    },
  );

  it("reports a refused delete as an error and keeps the row selected", async () => {
    mocks.mutate.mockRejectedValue(new Error("403"));

    await click(
      mountAction(DeleteEntity, {
        props: {
          relation: { idx: 0, relation: { key: "A-1", type: "hasAsset" } },
        } as any,
      }),
    );

    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(
      "notifications.errors.entityDeleted.title",
      "notifications.errors.entityDeleted.description",
    );
    expect(selectedIds()).toEqual(["A-1", "A-2"]);
  });

  it("doesn't call a delete failed when only the list refresh fails", async () => {
    refetchEntities.mockRejectedValue(new Error("timeout"));

    await click(mountAction(DeleteEntity));

    expect(mocks.success).toHaveBeenCalledWith(
      "notifications.success.entityDeleted.title",
      "notifications.success.entityDeleted.description",
    );
    expect(mocks.error).not.toHaveBeenCalled();
  });
});

describe("deleting a relation from the row menu", () => {
  const { DeleteRelation } = ContextMenuElodyActionEnum;

  it("deletes nothing until the user has confirmed", async () => {
    let answer: (choice: string) => void = () => {};
    mocks.confirm.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    await click(
      mountAction(DeleteRelation, {
        props: {
          relation: { idx: 0, relation: { key: "A-1", type: "hasAsset" } },
        } as any,
      }),
    );

    expect(mocks.confirm).toHaveBeenCalledTimes(1);
    expect(mocks.deleteRelations).not.toHaveBeenCalled();
    expect(selectedIds()).toEqual(["A-1", "A-2"]);

    answer("confirm");
    await flushPromises();

    expect(mocks.deleteRelations).toHaveBeenCalledTimes(1);
  });

  it("leaves the link, the selection and the lists alone when the user cancels", async () => {
    mocks.confirm.mockResolvedValue("cancel");

    await click(
      mountAction(DeleteRelation, {
        props: {
          relation: { idx: 0, relation: { key: "A-1", type: "hasAsset" } },
        } as any,
      }),
    );

    expect(mocks.deleteRelations).not.toHaveBeenCalled();
    expect(selectedIds()).toEqual(["A-1", "A-2"]);
    expect(refetchParent).not.toHaveBeenCalled();
    expect(refetchEntities).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it("deletes the relation the parent holds and refreshes both sides", async () => {
    const relation = { key: "A-1", type: "hasAsset" };

    await click(
      mountAction(DeleteRelation, {
        props: { relation: { idx: 0, relation } } as any,
      }),
    );

    expect(mocks.deleteRelations).toHaveBeenCalledWith(
      parentId,
      "hasAsset",
      [relation],
      context,
      true,
      "A-1",
    );
    expect(refetchParent).toHaveBeenCalledTimes(1);
    expect(refetchEntities).toHaveBeenCalledTimes(1);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("finds the relation on the other entity, ignoring links to other parents", async () => {
    await click(
      mountAction(DeleteRelation, {
        libraryEntities: [
          {
            id: "A-1",
            relationValues: {
              isPartOf: [{ key: "someone-else" }],
              belongsTo: [{ key: parentId }],
            },
          },
        ],
      }),
    );

    expect(mocks.deleteRelations).toHaveBeenCalledWith(
      parentId,
      "belongsTo",
      [{ key: "A-1" }],
      context,
      true,
      "A-1",
    );
  });

  it.each([
    ["the row has no relation values", [{ id: "A-1" }]],
    ["no relation points to the parent", [{ id: "A-1", relationValues: {} }]],
    ["the row is gone", []],
  ])("deletes nothing and says so when %s", async (_case, libraryEntities) => {
    await click(mountAction(DeleteRelation, { libraryEntities }));

    expect(mocks.deleteRelations).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledTimes(1);
  });

  it("refreshes the list after a failure, so the row that still exists comes back", async () => {
    mocks.deleteRelations.mockRejectedValue(new Error("409"));

    await click(
      mountAction(DeleteRelation, {
        props: {
          relation: { idx: 0, relation: { key: "A-1", type: "hasAsset" } },
        } as any,
      }),
    );

    expect(refetchParent).toHaveBeenCalledTimes(1);
    expect(refetchEntities).toHaveBeenCalledTimes(1);
    expect(mocks.error).toHaveBeenCalledTimes(1);
  });
});

describe("while the page is being edited", () => {
  const isDisabled = (action: ContextMenuElodyActionEnum) =>
    mountAction(action).findComponent(BaseContextMenuItem).props("disable");

  it.each([
    [ContextMenuElodyActionEnum.DeleteEntity, true],
    [ContextMenuElodyActionEnum.DeleteRelation, true],
    [ContextMenuElodyActionEnum.Share, false],
  ])("%s is disabled: %s", (action, expected) => {
    useEditMode(parentId);
    expect(isDisabled(action)).toBe(false);
    useEditMode(parentId).enableEdit();
    expect(isDisabled(action)).toBe(expected);
  });

  it("also blocks deleting when the menu created the edit state itself", async () => {
    const wrapper = mountAction(ContextMenuElodyActionEnum.DeleteEntity);
    useEditMode(parentId).enableEdit();
    await flushPromises();

    expect(wrapper.findComponent(BaseContextMenuItem).props("disable")).toBe(
      true,
    );
  });
});
