import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reactive, ref } from "vue";
import {
  GetEntityByIdDocument,
  GetMergeEvaluationsDocument,
  GetMergePreviewDocument,
  MergeEntitiesDocument,
  MergeEvaluationStatus,
  TypeModals,
} from "@/generated-types/queries";
import MergeDiffTable from "@/components/merge/MergeDiffTable.vue";
import BulkOperationsMergeModal from "../BulkOperationsMergeModal.vue";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  mutate: vi.fn(),
  closeModal: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  dequeueAll: vi.fn(),
  goToEntityPage: vi.fn(),
  callback: vi.fn(),
  startBlocking: vi.fn(),
  stopBlocking: vi.fn(),
  modal: { value: {} as any },
  items: { value: [] as any[] },
}));

vi.mock("@/main", () => ({
  apolloClient: { query: mocks.query, mutate: mocks.mutate },
}));
vi.mock("vue-router", () => ({ useRouter: () => ({}) }));
vi.mock("@/helpers", () => ({
  getEntityTitle: (entity: any) => entity.intialValues.title,
  goToEntityPage: mocks.goToEntityPage,
  getRouterLinkForEntityDetailPage: () => "/",
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({
    closeModal: mocks.closeModal,
    getModalInfo: () => mocks.modal.value,
  }),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displaySuccessNotification: mocks.success,
    displayErrorNotification: mocks.error,
  }),
}));
vi.mock("@/composables/useBulkOperations", () => ({
  useBulkOperations: () => ({
    getEnqueuedItems: () => mocks.items.value,
    dequeueAllItemsForBulkProcessing: mocks.dequeueAll,
  }),
}));
vi.mock("@/composables/useModalActions", () => ({
  useModalActions: () => ({ getCallbackFunctions: () => [mocks.callback] }),
}));
vi.mock("@/composables/useBlockingLoader", () => ({
  useBlockingLoader: () => ({
    startBlocking: mocks.startBlocking,
    stopBlocking: mocks.stopBlocking,
  }),
}));

const field = (key: string) => ({
  __typename: "PanelMetaData",
  key,
  label: key,
});
const entityView = {
  title: field("title"),
  date: field("date"),
  note: field("note"),
};
let entities: Record<string, any>;
let answers: Map<unknown, (variables: any) => unknown>;

const evaluation = (id: string, status: MergeEvaluationStatus) => ({
  id,
  status,
  score: status === MergeEvaluationStatus.Valid ? 1 : 0,
  immutableFields: [{ key: "title", identityValue: id }],
});

const mountModal = async () => {
  const wrapper = mount(BulkOperationsMergeModal, {
    global: {
      stubs: {
        MergeDiffTable: true,
        SpinnerLoader: true,
      },
    },
  });
  await flushPromises();
  return wrapper;
};
type Wrapper = Awaited<ReturnType<typeof mountModal>>;

const buttons = (wrapper: Wrapper) =>
  wrapper.findAllComponents({ name: "BaseButtonNew" });
const confirm = async (wrapper: Wrapper) => {
  await buttons(wrapper)[0].find("button").trigger("click");
  await flushPromises();
};
const choose = async (wrapper: Wrapper, choices: Record<string, string>) => {
  wrapper.findComponent(MergeDiffTable).vm.$emit("update:choices", choices);
  await flushPromises();
};
const keep = async (wrapper: Wrapper, index: number) => {
  await wrapper.find(`[data-testid="survivor-${index}"]`).trigger("change");
  await flushPromises();
};
const sent = () => mocks.mutate.mock.calls[0][0].variables;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mutate.mockResolvedValue({ data: { mergeEntities: { id: "A" } } });
  mocks.modal.value = reactive({ open: true, context: "assets" });
  mocks.items.value = ref([
    { id: "A", type: "asset" },
    { id: "B", type: "asset" },
  ]).value;
  entities = {
    A: { title: "Title A", date: "1950", note: "Only on A" },
    B: { title: "Title B", date: "1950", note: "" },
  };
  answers = new Map<unknown, (variables: any) => unknown>([
    [
      GetEntityByIdDocument,
      ({ id }) => ({
        Entity: entities[id] && {
          id,
          entityView,
          intialValues: entities[id],
        },
      }),
    ],
    [
      GetMergePreviewDocument,
      () => ({ mergePreview: { inboundReferenceCount: 0 } }),
    ],
    [GetMergeEvaluationsDocument, () => ({ mergeEvaluations: [] })],
  ]);
  mocks.query.mockImplementation(async ({ query, variables }) => ({
    data: await answers.get(query)!(variables),
  }));
});

describe("what a merge sends", () => {
  it("keeps the first record and its own values unless the user chooses otherwise", async () => {
    await confirm(await mountModal());

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(mocks.mutate.mock.calls[0][0].mutation).toBe(MergeEntitiesDocument);
    expect(sent()).toMatchObject({ survivorId: "A", victimId: "B" });
    expect(sent().formInput).toEqual({
      metadata: [
        { key: "title", value: "Title A" },
        { key: "note", value: "Only on A" },
      ],
      relations: [],
    });
  });

  it("takes only the chosen values from the record that goes away", async () => {
    const wrapper = await mountModal();
    await choose(wrapper, { title: "right" });
    await confirm(wrapper);

    expect(sent().formInput.metadata).toEqual([
      { key: "title", value: "Title B" },
      { key: "note", value: "Only on A" },
    ]);
  });

  it("swaps both records and forgets earlier choices when the other one is kept", async () => {
    const wrapper = await mountModal();
    await choose(wrapper, { title: "right" });
    await keep(wrapper, 1);
    await confirm(wrapper);

    expect(sent()).toMatchObject({ survivorId: "B", victimId: "A" });
    expect(sent().formInput.metadata).toEqual([
      { key: "title", value: "Title B" },
      { key: "note", value: "" },
    ]);
  });

  it("merges once when the button is pressed twice", async () => {
    let finish: (result: unknown) => void = () => {};
    mocks.mutate.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const wrapper = await mountModal();
    await confirm(wrapper);
    await confirm(wrapper);
    finish({ data: {} });
    await flushPromises();

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });
});

describe("after a merge", () => {
  it("opens the record that remains and clears the selection", async () => {
    const wrapper = await mountModal();
    await keep(wrapper, 1);
    await confirm(wrapper);

    expect(mocks.goToEntityPage.mock.calls[0][0].id).toBe("B");
    expect(mocks.dequeueAll).toHaveBeenCalledWith("assets");
    expect(mocks.callback).toHaveBeenCalledTimes(1);
    expect(mocks.closeModal).toHaveBeenCalledWith(
      TypeModals.BulkOperationsMerge,
    );
    expect(mocks.success).toHaveBeenCalledTimes(1);
  });

  it("keeps the window, choices and selection when it fails, and can be retried", async () => {
    mocks.mutate.mockRejectedValueOnce(new Error("500"));
    const wrapper = await mountModal();
    await choose(wrapper, { title: "right" });
    await confirm(wrapper);

    expect(mocks.error).toHaveBeenCalledTimes(1);
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.closeModal).not.toHaveBeenCalled();
    expect(mocks.dequeueAll).not.toHaveBeenCalled();
    expect(mocks.goToEntityPage).not.toHaveBeenCalled();
    expect(mocks.stopBlocking).toHaveBeenCalledTimes(1);

    await confirm(wrapper);
    expect(mocks.mutate.mock.calls[1][0].variables.formInput.metadata).toEqual(
      mocks.mutate.mock.calls[0][0].variables.formInput.metadata,
    );
    expect(mocks.success).toHaveBeenCalledTimes(1);
  });
});

describe("when the records can't be compared", () => {
  it.each([
    ["fails to load", () => Promise.reject(new Error("timeout"))],
    [
      "comes back empty",
      ({ id }: any) => ({
        Entity:
          id === "A" ? { id, entityView, intialValues: entities.A } : null,
      }),
    ],
  ])("closes with an error when a record %s", async (_case, answer) => {
    answers.set(GetEntityByIdDocument, answer);

    await mountModal();

    expect(mocks.error).toHaveBeenCalledTimes(1);
    expect(mocks.closeModal).toHaveBeenCalledWith(
      TypeModals.BulkOperationsMerge,
    );
  });

  it("can't be confirmed while the records are loading", async () => {
    answers.set(GetEntityByIdDocument, () => new Promise(() => {}));
    const wrapper = await mountModal();
    await confirm(wrapper);

    expect(mocks.mutate).not.toHaveBeenCalled();
  });
});

describe("with a recommended record", () => {
  beforeEach(() => {
    mocks.modal.value.survivorSuggestion = {
      strategy: "identifierIntegrity",
      autoSelect: true,
      requireRecommendedSurvivor: true,
    };
    answers.set(GetMergeEvaluationsDocument, () => ({
      mergeEvaluations: [
        evaluation("A", MergeEvaluationStatus.Invalid),
        evaluation("B", MergeEvaluationStatus.Valid),
      ],
    }));
  });

  it("keeps the recommended one and never sends a locked field", async () => {
    const wrapper = await mountModal();
    await choose(wrapper, { title: "right", note: "right" });
    await confirm(wrapper);

    expect(sent()).toMatchObject({ survivorId: "B", victimId: "A" });
    expect(sent().formInput.metadata).toEqual([
      { key: "note", value: "Only on A" },
    ]);
  });

  it("refuses to merge into the other one when the recommendation is required", async () => {
    const wrapper = await mountModal();
    await keep(wrapper, 0);
    await confirm(wrapper);

    expect(wrapper.find('[data-testid="blocked-reason"]').exists()).toBe(true);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
});

describe("the number of references that will move", () => {
  it("belongs to the record that goes away, also when answers arrive out of order", async () => {
    const pending: Record<string, (count: number) => void> = {};
    answers.set(
      GetMergePreviewDocument,
      ({ id }) =>
        new Promise((resolve) => {
          pending[id] = (count) =>
            resolve({ mergePreview: { inboundReferenceCount: count } });
        }),
    );
    const wrapper = await mountModal();
    await keep(wrapper, 1);
    pending.A(7);
    await flushPromises();
    pending.B(0);
    await flushPromises();

    expect(wrapper.text()).toContain("inbound-references");
  });
});
