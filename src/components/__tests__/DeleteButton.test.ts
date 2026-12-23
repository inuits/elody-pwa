import { describe, it, expect, vi } from "vitest";
import { shallowMount, flushPromises } from "@vue/test-utils";
import { ref } from "vue";

const confirm = vi.fn().mockResolvedValue("cancel");
const deleteEntities = vi.fn();
const displaySuccessNotification = vi.fn();
const push = vi.fn();
const openModal = vi.fn();
const initializeGeneralProperties = vi.fn();
const modalDeleteQueryOptions = ref<object | undefined>(undefined);

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string, args?: unknown) => (Array.isArray(args) ? `${key}:${JSON.stringify(args)}` : key),
    te: (key: string) => key === "entity-translations.manifestation_music",
  }),
}));
vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { type: "manifestation_music", id: "m1" }, meta: {} }),
  useRouter: () => ({ push }),
}));
vi.mock("@/main", () => ({ apolloClient: {} }));
vi.mock("@/helpers", () => ({
  getTitleOrNameFromEntity: () => "manifest1",
  mapUrlToEntityType: (slug: string) => slug,
}));
vi.mock("@/composables/useEdit", () => ({ useEditMode: () => ({ editMode: "edit-delete" }) }));
vi.mock("@/composables/usePageInfo", () => ({
  usePageInfo: () => ({ pageInfo: ref({}), previousPageInfo: ref({}), cleanupPreviousPageInfoById: vi.fn() }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ closeModal: vi.fn(), openModal, deleteQueryOptions: modalDeleteQueryOptions }),
}));
vi.mock("@/composables/useBulkOperations", () => ({ useBulkOperations: () => ({ dequeueItemForBulkProcessing: vi.fn() }) }));
vi.mock("@/composables/useTenant", () => ({ default: () => ({ getTenants: vi.fn() }) }));
vi.mock("@/composables/useModalActions", () => ({
  useModalActions: () => ({ initializeGeneralProperties, initializePropertiesForDeletion: vi.fn() }),
}));
vi.mock("@/composables/useConfirmModal", () => ({ useConfirmModal: () => ({ confirm }) }));
vi.mock("@/composables/useDeleteEntities", () => ({ useDeleteEntities: () => ({ deleteEntities }) }));
vi.mock("@/composables/useFormHelper", () => ({ useFormHelper: () => ({ getForm: () => ({ values: { uuid: "m1" } }) }) }));
vi.mock("@/composables/useBaseNotification", () => ({ useBaseNotification: () => ({ displaySuccessNotification }) }));
vi.mock("@/composables/useEntitySingle", () => ({ default: () => ({ getEntityUuid: () => "m1" }) }));
vi.mock("@/composables/useBreadcrumbs", () => ({ useBreadcrumbs: () => ({ previousRoute: ref({}) }) }));
vi.mock("@/composables/useAsyncAction", () => ({ useAsyncAction: () => ({ isBusy: ref(false), run: (action: () => Promise<void>) => action() }) }));

import DeleteButton from "@/components/DeleteButton.vue";

// modal.md: "Delete permanently?"; the body names the record and its type in
// words, never the internal type key
describe("DeleteButton confirm", () => {
  it("names the record and its translated type, not the raw type key", async () => {
    const wrapper = shallowMount(DeleteButton, {
      global: { provide: { config: {}, entityFormData: { id: "m1" } } },
    });
    await wrapper.findComponent({ name: "BaseButtonNew" }).vm.$emit("click");
    await flushPromises();
    expect(confirm).toHaveBeenCalledWith({
      title: "confirm.delete-entity.title",
      message: `confirm.delete-entity.message-named:${JSON.stringify(["'manifest1' (entity-translations.manifestation_music)"])}`,
      confirmLabel: "confirm.delete-entity.confirm",
      cancelLabel: "confirm.delete-entity.cancel",
    });
  });
});

describe("DeleteButton delete", () => {
  it("stays on the page without a success message when the delete was blocked", async () => {
    confirm.mockResolvedValueOnce("confirm");
    deleteEntities.mockResolvedValueOnce(false);
    const wrapper = shallowMount(DeleteButton, {
      global: { provide: { config: {}, entityFormData: { id: "m1" } } },
    });

    await wrapper.findComponent({ name: "BaseButtonNew" }).vm.$emit("click");
    await flushPromises();

    expect(deleteEntities).toHaveBeenCalled();
    expect(displaySuccessNotification).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "sends the delete modal's mediafile choice (%s) in the shape the mutation expects",
    async (deleteMediafiles) => {
      modalDeleteQueryOptions.value = { deleteEntityLabel: "asset" };
      deleteEntities.mockResolvedValueOnce(false);
      const wrapper = shallowMount(DeleteButton, {
        global: { provide: { config: {}, entityFormData: { id: "m1" } } },
      });

      await wrapper.findComponent({ name: "BaseButtonNew" }).vm.$emit("click");
      await flushPromises();
      const [deleteEntity] = initializeGeneralProperties.mock.lastCall![3];
      await deleteEntity(deleteMediafiles);
      modalDeleteQueryOptions.value = undefined;

      expect(deleteEntities).toHaveBeenLastCalledWith(
        [{ id: "m1", type: "manifestation_music" }],
        { deleteEntities: { deleteMediafiles } },
      );
    },
  );
});
