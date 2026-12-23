import { flushPromises, shallowMount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import DeleteModal from "../DeleteModal.vue";

const callback = vi.fn();
const modalInfo = {
  open: true,
  deleteQueryOptions: {} as Record<string, unknown>,
};

const mocks = vi.hoisted(() => ({
  config: { features: {} as Record<string, boolean> },
}));

vi.mock("vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue")>();
  return { ...actual, inject: () => mocks.config };
});
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/main", () => ({ apolloClient: {} }));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ closeModal: vi.fn(), getModalInfo: () => modalInfo }),
}));
vi.mock("@/composables/useBulkOperations", () => ({
  BulkOperationsContextEnum: {},
  useBulkOperations: () => ({
    getEnqueuedItems: () => [],
    dequeueAllItemsForBulkProcessing: vi.fn(),
  }),
}));
vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => ({ disableEdit: vi.fn() }),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({ displaySuccessNotification: vi.fn() }),
}));
vi.mock("@/composables/usePageInfo", () => ({
  usePageInfo: () => ({
    pageInfo: ref({}),
    previousPageInfo: ref({}),
    cleanupPreviousPageInfoById: vi.fn(),
  }),
}));
vi.mock("@/composables/useTenant", () => ({
  default: () => ({ getTenants: vi.fn() }),
}));
vi.mock("@/composables/useModalActions", () => ({
  useModalActions: () => ({
    getParentId: () => "asset-1",
    getCallbackFunctions: () => [callback],
    setCallbackFunctions: vi.fn(),
    getInformationForDelete: () => ({ title: "Klarinet" }),
  }),
}));
vi.mock("@/composables/useDeleteEntities", () => ({
  useDeleteEntities: () => ({ deleteEntities: vi.fn() }),
}));
vi.mock("@/composables/useAsyncAction", () => ({
  useAsyncAction: () => ({
    isBusy: ref(false),
    run: (action: () => Promise<void>) => action(),
  }),
}));
vi.mock("@/components/EntityPickerComponent.vue", () => ({
  default: {
    name: "EntityPickerComponent",
    emits: ["entitiesUpdated"],
    template: "<div />",
  },
}));

const mountModal = async ({
  optedIn = true,
  types = ["mediafile"],
  linkedCount = 22,
  listLoaded = true,
} = {}) => {
  modalInfo.deleteQueryOptions = {
    deleteEntityLabel: "asset",
    deleteRelationsLabel: "mediafiles",
    customQueryDeleteRelations: "GetAssetDeleteQuery",
    customQueryEntityTypes: types,
  };
  mocks.config.features = { deleteLinkedMediafilesByDefault: optedIn };
  const wrapper = shallowMount(DeleteModal, {
    global: {
      renderStubDefaultSlot: true,
    },
  });
  if (listLoaded)
    wrapper
      .findComponent({ name: "EntityPickerComponent" })
      .vm.$emit("entitiesUpdated", linkedCount);
  await flushPromises();
  return wrapper;
};

const checkbox = (wrapper: Awaited<ReturnType<typeof mountModal>>) =>
  wrapper.findComponent({ name: "BaseInputCheckbox" });

const confirm = async (wrapper: Awaited<ReturnType<typeof mountModal>>) => {
  wrapper.findComponent({ name: "InlineConfirmButtons" }).vm.$emit("confirm");
  await flushPromises();
};

describe("DeleteModal linked mediafiles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deletes the linked mediafiles by default when the client opted in", async () => {
    const wrapper = await mountModal();
    expect(checkbox(wrapper).props("modelValue")).toBe(true);
    await confirm(wrapper);
    expect(callback).toHaveBeenCalledWith(true);
  });

  it("keeps the linked mediafiles when the user unchecks the option", async () => {
    const wrapper = await mountModal();
    checkbox(wrapper).vm.$emit("update:modelValue", false);
    await confirm(wrapper);
    expect(callback).toHaveBeenCalledWith(false);
  });

  it.each([
    ["the client did not opt in", { optedIn: false }],
    [
      "the related entities are not only mediafiles",
      { types: ["asset", "mediafile"] },
    ],
    ["no linked mediafiles were listed", { linkedCount: 0 }],
  ])("never deletes mediafiles when %s", async (_, options) => {
    const wrapper = await mountModal(options);
    await confirm(wrapper);
    expect(callback).toHaveBeenCalledWith(false);
  });

  it("offers no option when the client did not opt in", async () => {
    const wrapper = await mountModal({ optedIn: false });
    expect(checkbox(wrapper).exists()).toBe(false);
  });

  it.each([
    ["blocks confirming until the list has loaded", { listLoaded: false }, true],
    ["allows confirming once the list has loaded", {}, false],
    ["allows confirming when the list is empty", { linkedCount: 0 }, false],
    [
      "never blocks a client that did not opt in",
      { optedIn: false, listLoaded: false },
      false,
    ],
  ])("%s", async (_, options, disabled) => {
    const wrapper = await mountModal(options);
    expect(
      wrapper
        .findComponent({ name: "InlineConfirmButtons" })
        .props("confirmDisabled"),
    ).toBe(disabled);
  });
});
