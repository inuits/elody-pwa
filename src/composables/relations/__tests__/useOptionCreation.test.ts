import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOptionCreation } from "../useOptionCreation";

const io = vi.hoisted(() => ({ createEntity: vi.fn(), confirm: vi.fn() }));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@/composables/useManageEntities", () => ({
  useManageEntities: () => ({ createEntity: io.createEntity }),
}));
vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({ confirm: io.confirm }),
}));

const setup = () =>
  useOptionCreation(() => ({ entityType: "genre", labelKey: "name" }));

describe("useOptionCreation", () => {
  beforeEach(() => vi.resetAllMocks());

  it("is creating until the entity exists", async () => {
    io.createEntity.mockResolvedValue({ uuid: "GEN-1" });
    const { isCreating, createOption } = setup();

    const creating = createOption("Thriller");

    expect(isCreating.value).toBe(true);
    expect(await creating).toEqual({ value: "GEN-1", label: "Thriller" });
    expect(isCreating.value).toBe(false);
  });

  it("stops creating and passes the error on when it fails", async () => {
    io.createEntity.mockRejectedValue(new Error("create failed"));
    const { isCreating, createOption } = setup();

    await expect(createOption("Thriller")).rejects.toThrow("create failed");
    expect(isCreating.value).toBe(false);
  });

  it.each([
    ["confirm", true],
    ["cancel", false],
  ])("reads the answer %s as %s", async (answer, expected) => {
    io.confirm.mockResolvedValue(answer);
    expect(await setup().confirmCreation("Thriller")).toBe(expected);
  });
});
