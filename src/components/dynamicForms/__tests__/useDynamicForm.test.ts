import { beforeEach, describe, expect, it, vi } from "vitest";
import { OcrType } from "@/generated-types/queries";
import { useDynamicForm } from "../useDynamicForm";

const apollo = vi.hoisted(() => ({ query: vi.fn(), mutate: vi.fn() }));

vi.mock("@/main", () => ({ apolloClient: apollo }));
vi.mock("@/composables/useTenant", () => ({
  default: () => ({ selectedTenant: { value: "tenant:1" } }),
}));

const document = "DOCUMENT";
const form = useDynamicForm();

beforeEach(() => {
  vi.resetAllMocks();
  form.resetDynamicForm();
  form.isPerformingAction.value = false;
  form.dynamicFormLoaded.value = false;
});

describe("useDynamicForm - loading a form", () => {
  it("is loaded only once the form definition arrived", async () => {
    let answer: (result: unknown) => void = () => undefined;
    apollo.query.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const loading = form.getDynamicForm(document);
    expect(form.dynamicFormLoaded.value).toBe(false);

    answer({ data: { GetDynamicForm: { label: "asset" } } });
    await loading;
    expect(form.dynamicFormLoaded.value).toBe(true);
    expect(form.getDynamicFormTabs()).toEqual({
      GetDynamicForm: { label: "asset" },
    });
  });

  it("keeps the other tabs when one tab loads or resets", async () => {
    apollo.query
      .mockResolvedValueOnce({ data: { label: "first" } })
      .mockResolvedValueOnce({ data: { label: "second" } });
    await form.getDynamicForm(document, "first");
    await form.getDynamicForm(document, "second");

    form.resetDynamicForm("first");

    expect(form.getDynamicFormTabs("first")).toBeUndefined();
    expect(form.getDynamicFormTabs("second")).toEqual({ label: "second" });
  });

  it("stops loading without a form when the query fails", async () => {
    apollo.query.mockRejectedValue(new Error("network"));

    await form.getDynamicForm(document);

    expect(form.dynamicFormLoaded.value).toBe(true);
    expect(form.getDynamicFormTabs()).toBeUndefined();
  });
});

describe("useDynamicForm - submitting", () => {
  it("creates the entity in the selected tenant and is busy meanwhile", async () => {
    let answer: (result: unknown) => void = () => undefined;
    apollo.mutate.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const entity = { type: "asset" } as any;

    const submitting = form.performSubmitAction(document, entity);
    expect(form.isPerformingAction.value).toBe(true);

    answer({ data: { CreateEntity: { id: "1" } } });
    expect(await submitting).toEqual({ data: { CreateEntity: { id: "1" } } });
    expect(form.isPerformingAction.value).toBe(false);
    expect(apollo.mutate).toHaveBeenCalledWith({
      mutation: document,
      variables: { entity, tenantId: "tenant:1" },
    });
  });

  it("is no longer busy after a failed submit, and still reports the failure", async () => {
    apollo.mutate.mockRejectedValue(new Error("network"));

    await expect(form.performSubmitAction(document, {} as any)).rejects.toThrow(
      "network",
    );

    expect(form.isPerformingAction.value).toBe(false);
  });
});

describe("useDynamicForm - OCR", () => {
  it.each([
    [OcrType.Pdf, [OcrType.Alto, OcrType.Pdf]],
    [OcrType.Alto, [OcrType.Alto]],
  ])("asks for the operations %s needs", async (type, operation) => {
    await form.performOcrAction(document, "asset-1", {
      intialValues: { ocr_type: type, ocr_language: "nld" },
    });

    expect(apollo.query.mock.calls[0][0].variables).toEqual({
      assetId: "asset-1",
      operation,
      language: "nld",
    });
  });
});
