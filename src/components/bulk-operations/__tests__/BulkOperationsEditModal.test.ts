import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, shallowMount, type VueWrapper } from "@vue/test-utils";
import { ModalStyle, RouteNames, TypeModals } from "@/generated-types/queries";
import { useBaseModal } from "@/composables/useBaseModal";
import { useBulkOperations } from "@/composables/useBulkOperations";
import BulkOperationsEditModal from "../BulkOperationsEditModal.vue";

const mocks = vi.hoisted(() => ({ build: vi.fn() }));

vi.mock("vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue")>();
  return {
    ...actual,
    inject: (key: any, ...rest: any[]) =>
      key === "config"
        ? { bulkSelectAllSizeLimit: 2 }
        : (actual.inject as any)(key, ...rest),
  };
});
vi.mock("@/composables/useBulkEditForm", () => ({
  useBulkEditForm: () => ({ buildMergedBulkEditForm: mocks.build }),
}));
vi.mock("@/composables/useThumbnailHelper", () => ({
  default: () => ({ getThumbnail: vi.fn() }),
}));
vi.mock("vue-router", () => ({ useRouter: () => ({}) }));

const context = RouteNames.Home;
const operations = useBulkOperations();
const mergedForm = (overrides: object = {}) => ({
  formFields: { title: { key: "title" } },
  unmatchedTypes: [],
  conflicts: [],
  ...overrides,
});

let wrapper: VueWrapper;
const open = async (
  items: { id: string; type?: string }[],
  formQueries = ["AssetForm", "SetForm"],
) => {
  operations.dequeueAllItemsForBulkProcessing(context);
  items.forEach((item) =>
    operations.enqueueItemForBulkProcessing(context, item),
  );
  useBaseModal().openModal(
    TypeModals.BulkOperationsEdit,
    ModalStyle.Center,
    undefined,
    undefined,
    false,
    context,
    { formQueries },
  );
  wrapper = shallowMount(BulkOperationsEditModal);
  await flushPromises();
};
const listedIds = () =>
  wrapper
    .findAllComponents({ name: "ListItem" })
    .map((item) => item.props("itemId"));
const form = () => wrapper.findComponent({ name: "DynamicForm" });

describe("BulkOperationsEditModal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.build.mockResolvedValue(mergedForm());
  });
  afterEach(() => {
    wrapper.unmount();
    useBaseModal().closeModal(TypeModals.BulkOperationsEdit);
  });

  it("builds the form for every type in the selection, also beyond the first page", async () => {
    await open([
      { id: "1", type: "asset" },
      { id: "2", type: "asset" },
      { id: "3", type: "set" },
    ]);

    expect(listedIds()).toEqual(["1", "2"]);
    expect(mocks.build.mock.calls).toEqual([
      [
        ["AssetForm", "SetForm"],
        ["asset", "set"],
      ],
    ]);
    expect(form().props("modalFormFields")).toEqual({
      title: { key: "title" },
    });
  });

  it("warns about types and fields that will not be changed", async () => {
    mocks.build.mockResolvedValue(
      mergedForm({
        unmatchedTypes: ["story"],
        conflicts: [{ key: "date", droppedTypes: ["set"] }],
      }),
    );
    await open([{ id: "1", type: "asset" }]);

    expect(wrapper.text()).toContain("bulk-edit-unmatched-types");
    expect(wrapper.text()).toContain("bulk-edit-field-conflict");
  });

  it("goes back to the first page when the last page empties", async () => {
    await open([
      { id: "1", type: "asset" },
      { id: "2", type: "asset" },
      { id: "3", type: "asset" },
    ]);
    const bar = wrapper.findComponent({ name: "LibraryBar" });
    await bar.vm.$emit("update:skip", 2);
    await flushPromises();
    expect(listedIds()).toEqual(["3"]);

    operations.dequeueItemForBulkProcessing(context, "3");
    await flushPromises();

    expect(listedIds()).toEqual(["1", "2"]);
  });

  it("offers no form when the client configured none", async () => {
    await open([{ id: "1", type: "asset" }], []);

    expect(mocks.build).not.toHaveBeenCalled();
    expect(form().exists()).toBe(false);
  });
});
