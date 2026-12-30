import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, shallowMount, type VueWrapper } from "@vue/test-utils";
import {
  ActionType,
  BulkEditModes,
  ModalStyle,
  RouteNames,
  TypeModals,
  UploadFlow,
} from "@/generated-types/queries";
import DynamicForm from "../DynamicForm.vue";
import { useFormHelper } from "@/composables/useFormHelper";
import { useBaseModal } from "@/composables/useBaseModal";
import { useModalActions } from "@/composables/useModalActions";
import { useBulkOperations } from "@/composables/useBulkOperations";
import { useEditMode } from "@/composables/useEdit";
import useUpload from "@/composables/upload/useUpload";
import useEntitySingle from "@/composables/useEntitySingle";

const mocks = vi.hoisted(() => ({
  config: {
    features: {},
    api: { storageApiUrl: "http://storage.test" },
  } as any,
  mutate: vi.fn(),
  query: vi.fn(),
  bulkEdit: vi.fn(),
  bulkUpdateWithJson: vi.fn(),
  confirm: vi.fn(),
  goToEntityPage: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}));

vi.mock("vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue")>();
  return {
    ...actual,
    inject: (key: any, ...rest: any[]) =>
      key === "config" ? mocks.config : (actual.inject as any)(key, ...rest),
  };
});
vi.mock("vue-router", () => ({
  useRoute: () => ({ meta: {}, params: {}, query: {}, path: "/" }),
  useRouter: () => ({}),
}));
vi.mock("@/main", () => ({
  apolloClient: { mutate: mocks.mutate, query: mocks.query },
  auth: { isAuthenticated: { value: true } },
  router: {},
  bulkSelectAllSizeLimit: 999999,
}));
vi.mock("@vue/apollo-composable", async () => {
  const { BulkEditEntitiesDocument, BulkUpdateEntitiesWithJsonDocument } =
    await import("@/generated-types/queries");
  return {
    useMutation: (document: unknown) => ({
      mutate:
        document === BulkEditEntitiesDocument
          ? mocks.bulkEdit
          : document === BulkUpdateEntitiesWithJsonDocument
            ? mocks.bulkUpdateWithJson
            : vi.fn(),
    }),
    useQuery: vi.fn(),
  };
});
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: async (name: string) => name }),
}));
vi.mock("@/composables/upload/postWithProgress", () => ({
  postWithProgress: (url: string, body: FormData) =>
    global.fetch(url, { method: "POST", body }),
}));
vi.mock("@/composables/useTenant", () => ({
  default: () => ({
    getTenants: vi.fn(),
    selectedTenant: { value: "tenant:1" },
    selectedTenantName: { value: "" },
  }),
}));
vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({ confirm: mocks.confirm }),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displaySuccessNotification: mocks.success,
    displayWarningNotification: mocks.warning,
    displayErrorNotification: mocks.error,
  }),
}));
vi.mock(import("@/helpers"), async (importOriginal) => ({
  ...(await importOriginal()),
  goToEntityPage: mocks.goToEntityPage,
  getTranslatedMessage: ((key: string) => key) as any,
}));

const FORM = "CreateAssetForm";
const field = (key: string) => ({
  __typename: "PanelMetaData",
  key,
  label: key,
  inputField: { __typename: "InputField", type: "text" },
});
const action = (actionType: ActionType) => ({
  __typename: "FormAction",
  label: "submit",
  actionType,
  actionQuery: "CreateEntity",
  creationType: "asset",
});

let wrapper: VueWrapper;
const mountForm = async (formFields: object, props: object = {}) => {
  mocks.query.mockResolvedValue({
    data: {
      GetDynamicForm: {
        __typename: "Form",
        formTab: { __typename: "FormTab", formFields },
      },
    },
  });
  wrapper = shallowMount(DynamicForm, {
    props: { dynamicFormQuery: FORM, router: {} as any, ...props },
  });
  await flushPromises();
  return wrapper;
};
const fillIn = async (values: Record<string, unknown>) => {
  const form = useFormHelper().getForm(FORM)!;
  Object.entries(values).forEach(([key, value]) =>
    form.setFieldValue(`intialValues.${key}`, value),
  );
  await flushPromises();
};
const pressSubmit = () =>
  wrapper.findComponent({ name: "BaseButtonNew" }).vm.$emit("click");
const isDimmed = () => wrapper.find(".opacity-20").exists();

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.config.features = {};
  useModalActions().resetAllProperties();
  useEditMode(undefined, "delete");
});
afterEach(() => {
  wrapper?.unmount();
  useFormHelper().deleteForms();
  useBaseModal().closeAllModals();
  useUpload(mocks.config).resetUpload(true);
  useUpload(mocks.config).files.value = [];
  vi.useRealTimers();
});

describe("DynamicForm - create an entity", () => {
  const fields = { title: field("title"), submit: action(ActionType.Submit) };

  it("sends what the user filled in, leaving empty fields out", async () => {
    await mountForm(fields);
    await fillIn({ title: "Sheep", description: "" });
    mocks.mutate.mockResolvedValue({
      data: { CreateEntity: { id: "1", type: "asset" } },
    });

    pressSubmit();
    await vi.waitFor(() => expect(mocks.success).toHaveBeenCalledTimes(1));

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(mocks.mutate.mock.calls[0][0].variables.entity).toEqual({
      type: "asset",
      metadata: [{ key: "title", value: "Sheep" }],
      relations: [],
    });
    await vi.waitFor(() =>
      expect(mocks.goToEntityPage.mock.calls[0][0]).toMatchObject({ id: "1" }),
    );
  });

  it("creates one entity when the button is pressed twice", async () => {
    await mountForm(fields);
    mocks.mutate.mockReturnValue(new Promise(() => undefined));

    pressSubmit();
    pressSubmit();
    await flushPromises();

    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });

  it("sends nothing while a field is invalid", async () => {
    await mountForm(fields);
    const validate = vi
      .spyOn(useFormHelper().getForm(FORM)!, "validate")
      .mockResolvedValue({ valid: false } as any);

    pressSubmit();
    await flushPromises();

    expect(validate).toHaveBeenCalled();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("shows why it failed, keeps the values and can be submitted again", async () => {
    await mountForm(fields);
    await fillIn({ title: "Sheep" });
    mocks.mutate.mockRejectedValueOnce(new Error("Title already exists"));

    pressSubmit();
    await flushPromises();

    expect(wrapper.text()).toContain("Title already exists");
    expect(isDimmed()).toBe(false);
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.goToEntityPage).not.toHaveBeenCalled();

    mocks.mutate.mockResolvedValueOnce({
      data: { CreateEntity: { id: "1", type: "asset" } },
    });
    pressSubmit();
    await flushPromises();

    expect(mocks.mutate).toHaveBeenCalledTimes(2);
    expect(mocks.mutate.mock.calls[1][0].variables.entity.metadata).toEqual([
      { key: "title", value: "Sheep" },
    ]);
  });
});

describe("DynamicForm - save with extra metadata (saved searches)", () => {
  it("stays usable after a failed save", async () => {
    useModalActions().initializePropertiesForSavedSearch([
      { key: "definition", value: "{}" },
    ]);
    await mountForm({ submit: action(ActionType.SubmitWithExtraMetadata) });
    mocks.mutate.mockRejectedValue(new Error("network"));

    pressSubmit();
    await flushPromises();

    expect(mocks.error).toHaveBeenCalledTimes(1);
    expect(isDimmed()).toBe(false);
  });
});

describe("DynamicForm - create an entity with files", () => {
  const image = () =>
    Object.assign(new File(["x"], "1.jpg", { type: "image/jpeg" }), {
      previewTemplate: document.createElement("div"),
    }) as any;

  const mountWithFile = async () => {
    await mountForm({
      upload: {
        __typename: "UploadContainer",
        uploadFlow: UploadFlow.OptionalMediafiles,
        uploadField: { __typename: "UploadField", inputField: {} },
      },
      submit: action(ActionType.SubmitWithUpload),
    });
    const upload = useUpload(mocks.config);
    upload.initializeUpload({
      uploadFlow: UploadFlow.OptionalMediafiles,
    } as any);
    await upload.addFileToUpload(image(), false);
    mocks.mutate.mockResolvedValue({
      data: { CreateEntity: { id: "asset-1", type: "asset" } },
    });
    await flushPromises();
  };
  const pressUpload = async () => {
    wrapper
      .findComponent({ name: "DynamicFormUploadButton" })
      .vm.$emit("clickUploadButton");
    await flushPromises();
  };

  it("uploads the file to the entity it just created", async () => {
    const urls: string[] = [];
    global.fetch = vi.fn(async (url: string) => {
      urls.push(url);
      return new Response(
        url.startsWith("/api")
          ? '"http://internal/upload-with-ticket/1.jpg?ticket_id=T"'
          : "",
      );
    }) as any;
    await mountWithFile();

    await pressUpload();
    await vi.waitFor(() =>
      expect(mocks.goToEntityPage.mock.calls[0][0]).toMatchObject({
        id: "asset-1",
      }),
    );

    expect(urls).toEqual([
      "/api/upload/single?entityId=asset-1&hasRelation=true&filename=1.jpg",
      "http://storage.test/upload-with-ticket/1.jpg?ticket_id=T",
    ]);
    expect(useEntitySingle().getEntityUuid()).toBe("asset-1");
  });

  it("shows why the upload failed and does not create the entity again on retry", async () => {
    global.fetch = vi.fn(async (url: string) =>
      url.startsWith("/api")
        ? new Response('"http://internal/upload-with-ticket/1.jpg?ticket_id=T"')
        : new Response("Storage is full", { status: 507 }),
    ) as any;
    await mountWithFile();

    await pressUpload();

    await vi.waitFor(() => expect(wrapper.text()).toContain("Storage is full"));
    expect(mocks.goToEntityPage).not.toHaveBeenCalled();

    await pressUpload();
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });
});

describe("DynamicForm - bulk edit", () => {
  const context = RouteNames.Home;
  const fields = {
    title: field("title"),
    submit: action(ActionType.BulkUpdateMetadata),
  };
  const selection = () =>
    useBulkOperations()
      .getEnqueuedItems(context)
      .map((item) => item.id);
  const refetchListing = vi.fn();

  const mountBulkEdit = async (
    items: { id: string; type?: string }[],
    formFields: Record<string, any> = fields,
  ) => {
    const { enqueueItemForBulkProcessing, dequeueAllItemsForBulkProcessing } =
      useBulkOperations();
    dequeueAllItemsForBulkProcessing(context);
    items.forEach((item) => enqueueItemForBulkProcessing(context, item));
    useModalActions().setCallbackFunctions([refetchListing]);
    useBaseModal().openModal(
      TypeModals.BulkOperationsEdit,
      ModalStyle.Center,
      undefined,
      undefined,
      false,
      context,
    );
    await mountForm(formFields, { modalFormFields: formFields });
  };
  const isModalOpen = () =>
    useBaseModal().getModalInfo(TypeModals.BulkOperationsEdit).open;

  it("changes only the selected entities, after confirmation", async () => {
    await mountBulkEdit([
      { id: "1", type: "asset" },
      { id: "2", type: "asset" },
    ]);
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("confirm");
    mocks.bulkUpdateWithJson.mockResolvedValue({
      data: { bulkUpdateEntitiesWithJson: { succeededIds: ["1", "2"] } },
    });

    pressSubmit();
    await flushPromises();

    const metadata = [{ key: "title", value: "Sheep" }];
    expect(mocks.bulkUpdateWithJson.mock.calls).toEqual([
      [
        {
          documents: [
            { id: "1", identifiers: ["1"], type: "asset", metadata },
            { id: "2", identifiers: ["2"], type: "asset", metadata },
          ],
        },
      ],
    ]);
    expect(mocks.bulkEdit).not.toHaveBeenCalled();
    expect(selection()).toEqual([]);
    expect(isModalOpen()).toBe(false);
    expect(refetchListing).toHaveBeenCalledTimes(1);
  });

  it("changes nothing when the user cancels the confirmation", async () => {
    await mountBulkEdit([{ id: "1", type: "asset" }]);
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("cancel");

    pressSubmit();
    await flushPromises();

    expect(mocks.confirm).toHaveBeenCalledTimes(1);
    expect(mocks.bulkUpdateWithJson).not.toHaveBeenCalled();
    expect(mocks.bulkEdit).not.toHaveBeenCalled();
    expect(selection()).toEqual(["1"]);
  });

  it("changes nothing when no field was edited", async () => {
    await mountBulkEdit([{ id: "1", type: "asset" }]);

    pressSubmit();
    await flushPromises();

    expect(mocks.warning).toHaveBeenCalledTimes(1);
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.bulkUpdateWithJson).not.toHaveBeenCalled();
  });

  it("changes nothing when the type of a selected entity is unknown", async () => {
    await mountBulkEdit([{ id: "1", type: "asset" }, { id: "2" }]);
    await fillIn({ title: "Sheep" });

    pressSubmit();
    await flushPromises();

    expect(mocks.error).toHaveBeenCalledTimes(1);
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.bulkUpdateWithJson).not.toHaveBeenCalled();
  });

  it("keeps only the failed entities selected and the form open for a retry", async () => {
    await mountBulkEdit([
      { id: "1", type: "asset" },
      { id: "2", type: "asset" },
    ]);
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("confirm");
    mocks.bulkUpdateWithJson.mockResolvedValue({
      data: {
        bulkUpdateEntitiesWithJson: { succeededIds: ["1"], failedIds: ["2"] },
      },
    });

    pressSubmit();
    await flushPromises();

    expect(selection()).toEqual(["2"]);
    expect(isModalOpen()).toBe(true);
    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(mocks.error).toHaveBeenCalledTimes(1);
  });

  const refuseJson = () =>
    mocks.bulkUpdateWithJson.mockResolvedValue({
      data: { bulkUpdateEntitiesWithJson: { succeededIds: [], failedIds: [] } },
    });
  const succeedPerEntity = () =>
    mocks.bulkEdit.mockImplementation(async ({ ids }) => ({
      data: { bulkEditEntities: { succeededIds: ids, failedIds: [] } },
    }));

  it("saves through the per-entity route when the client has no json route", async () => {
    await mountBulkEdit([
      { id: "1", type: "asset" },
      { id: "2", type: "set" },
    ]);
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("confirm");
    refuseJson();
    succeedPerEntity();

    pressSubmit();
    await flushPromises();

    const change = {
      metadata: [{ key: "title", value: "Sheep" }],
      relationsToAdd: [],
      relationsToRemove: [],
      relationsToReplace: [],
      collection: "entities",
    };
    expect(mocks.bulkEdit.mock.calls).toEqual([
      [{ ids: ["1"], ...change }],
      [{ ids: ["2"], ...change }],
    ]);
    expect(selection()).toEqual([]);
    expect(isModalOpen()).toBe(false);
  });

  it("leaves entities alone whose type does not have the edited field", async () => {
    await mountBulkEdit(
      [
        { id: "1", type: "asset" },
        { id: "2", type: "set" },
      ],
      {
        title: { ...field("title"), onlyForEntityTypes: ["asset"] },
        submit: action(ActionType.BulkUpdateMetadata),
      },
    );
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("confirm");
    refuseJson();
    succeedPerEntity();

    pressSubmit();
    await flushPromises();

    expect(mocks.bulkEdit.mock.calls.map(([{ ids }]) => ids)).toEqual([["1"]]);
    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(mocks.warning).toHaveBeenCalledTimes(1);
  });

  it("keeps what was saved apart from what was not when a later request breaks", async () => {
    await mountBulkEdit([
      { id: "1", type: "asset" },
      { id: "2", type: "set" },
      { id: "3", type: "story" },
    ]);
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("confirm");
    refuseJson();
    mocks.bulkEdit.mockImplementation(async ({ ids }) => {
      if (ids.includes("2")) throw new Error("Failed to fetch");
      return { data: { bulkEditEntities: { succeededIds: ids } } };
    });

    pressSubmit();
    await flushPromises();

    expect(selection()).toEqual(["2"]);
    expect(isModalOpen()).toBe(true);
    expect(refetchListing).toHaveBeenCalledTimes(1);
    expect(mocks.success).toHaveBeenCalledTimes(1);
    expect(mocks.error).toHaveBeenCalledTimes(1);
  });

  it("does not send the change a second way when the json request breaks", async () => {
    await mountBulkEdit([{ id: "1", type: "asset" }]);
    await fillIn({ title: "Sheep" });
    mocks.confirm.mockResolvedValue("confirm");
    mocks.bulkUpdateWithJson.mockRejectedValue(new Error("Failed to fetch"));

    pressSubmit();
    await flushPromises();

    expect(mocks.bulkEdit).not.toHaveBeenCalled();
    expect(selection()).toEqual(["1"]);
    expect(isModalOpen()).toBe(true);
    expect(mocks.success).not.toHaveBeenCalled();
  });

  describe("relations", () => {
    const relation = { key: "tag-1", type: "hasTag", editStatus: "new" };
    const submitRelation = async (mode: BulkEditModes) => {
      await mountBulkEdit([{ id: "1", type: "asset" }]);
      const { getForm, setBulkEditRelationMode } = useFormHelper();
      getForm(FORM)!.setFieldValue("relationValues.hasTag", [relation]);
      setBulkEditRelationMode(FORM, mode);
      mocks.confirm.mockResolvedValue("confirm");
      refuseJson();
      succeedPerEntity();
      await flushPromises();
      pressSubmit();
      await flushPromises();
      expect(mocks.bulkEdit).toHaveBeenCalledTimes(1);
      const [{ relationsToAdd, relationsToRemove, relationsToReplace }] =
        mocks.bulkEdit.mock.calls[0];
      const keys = (relations: { key: string }[]) =>
        relations.map(({ key }) => key);
      return {
        add: keys(relationsToAdd),
        remove: keys(relationsToRemove),
        replace: keys(relationsToReplace),
      };
    };

    it.each([
      [BulkEditModes.Add, { add: ["tag-1"], remove: [], replace: [] }],
      [BulkEditModes.Remove, { add: [], remove: ["tag-1"], replace: [] }],
      [BulkEditModes.Replace, { add: [], remove: [], replace: ["tag-1"] }],
    ])("only does what the chosen mode %s says", async (mode, expected) => {
      expect(await submitRelation(mode)).toEqual(expected);
    });
  });
});
