import { enableAutoUnmount, mount, flushPromises } from "@vue/test-utils";
import { afterEach, describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import BulkOperationsDeleteEntities from "../BulkOperationsDeleteEntities.vue";

const deleteEntities = vi.fn();
const displaySuccessNotification = vi.fn();
const closeModal = vi.fn();
const dequeueAllItemsForBulkProcessing = vi.fn();
const formQuery = ref<string | undefined>(undefined);
const form = ref<object | undefined>(undefined);

const mocks = vi.hoisted(() => ({
  config: { features: {} as Record<string, boolean> },
}));

vi.mock("vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue")>();
  return { ...actual, inject: () => mocks.config };
});
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/main", () => ({ router: {} }));
vi.mock("@/helpers", () => ({ goToEntityPageById: vi.fn() }));
vi.mock("@/composables/useBreadcrumbs", () => ({
  rootRoute: ref({ rootTitle: "functions" }),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displaySuccessNotification,
    displayErrorNotification: vi.fn(),
  }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({
    closeModal,
    getModalInfo: () => ({ open: true, context: "functions", formQuery: formQuery.value }),
  }),
}));
vi.mock("@/composables/useBulkOperations", () => ({
  useBulkOperations: () => ({
    dequeueAllItemsForBulkProcessing,
    getEnqueuedItems: () => [{ id: "FN-1", type: "function" }],
  }),
}));
vi.mock("@/composables/useModalActions", () => ({
  useModalActions: () => ({
    getCallbackFunctions: () => [],
    getInformationForBulkDeleteEntities: () => undefined,
  }),
}));
vi.mock("@/composables/useDeleteEntities", () => ({
  useDeleteEntities: () => ({
    deleteEntities,
    getDeletionForm: vi.fn(),
    form,
  }),
}));
vi.mock("@/composables/useAsyncAction", () => ({
  useAsyncAction: () => ({
    isBusy: ref(false),
    run: (action: () => Promise<void>) => action(),
  }),
}));

const confirmDelete = async (features = {}) => {
  mocks.config.features = features;
  const wrapper = mount(BulkOperationsDeleteEntities, {
    global: { stubs: { SpinnerLoader: true, BaseInputCheckbox: true } },
  });
  await flushPromises();
  await wrapper.findAllComponents({ name: "BaseButtonNew" })[0].vm.$emit("click");
  await flushPromises();
};

enableAutoUnmount(afterEach);

describe("BulkOperationsDeleteEntities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    formQuery.value = undefined;
  });

  it("claims no success when the delete was blocked", async () => {
    deleteEntities.mockResolvedValue(false);

    await confirmDelete();

    expect(displaySuccessNotification).not.toHaveBeenCalled();
    expect(dequeueAllItemsForBulkProcessing).not.toHaveBeenCalled();
    expect(closeModal).toHaveBeenCalled();
  });

  it("reports success when a delete job was started", async () => {
    deleteEntities.mockResolvedValue("job-1");

    await confirmDelete();

    expect(displaySuccessNotification).toHaveBeenCalled();
    expect(dequeueAllItemsForBulkProcessing).toHaveBeenCalled();
  });

  it.each([
    [{ deleteLinkedMediafilesByDefault: true }, true],
    [{}, false],
  ])(
    "preselects the linked mediafiles only when the client opted in (%o)",
    async (features, deleteMediafiles) => {
      formQuery.value = "GetBulkRemovingAssetsForm";
      form.value = {
        label: "label",
        inputField: {
          options: [{ label: "mediafiles", value: "deleteMediafiles" }],
        },
      };
      deleteEntities.mockResolvedValue(false);

      await confirmDelete(features);

      expect(deleteEntities.mock.lastCall![1]).toEqual({
        deleteEntities: { deleteMediafiles },
      });
    },
  );

  it.each([
    [{ deleteLinkedMediafilesByDefault: true }, true],
    [{}, false],
  ])(
    "blocks confirming while the options load only when the client opted in (%o)",
    async (features, disabled) => {
      formQuery.value = "GetBulkRemovingAssetsForm";
      form.value = undefined;
      mocks.config.features = features;

      const wrapper = mount(BulkOperationsDeleteEntities, {
        global: { stubs: { SpinnerLoader: true, BaseInputCheckbox: true } },
      });
      await flushPromises();

      expect(
        wrapper.findAllComponents({ name: "BaseButtonNew" })[0].props("disabled"),
      ).toBe(disabled);
    },
  );
});
