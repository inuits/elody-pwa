import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent } from "vue";
import { useAuth } from "../useAuth";

const mocks = vi.hoisted(() => ({
  route: { meta: {} as { requiresAuth?: boolean } },
  auth: {
    user: undefined as Record<string, string> | undefined,
    logout: vi.fn(),
    redirectToLogin: vi.fn(),
  },
  query: vi.fn(),
  initApp: vi.fn(),
  closeAllModals: vi.fn(),
  displayErrorNotification: vi.fn(),
}));

vi.mock("vue-router", () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({}),
}));
vi.mock("@/main", () => ({
  apolloClient: { query: mocks.query },
  auth: mocks.auth,
}));
vi.mock("@/composables/useApp", () => ({
  useApp: () => ({ initApp: mocks.initApp }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ closeAllModals: mocks.closeAllModals }),
}));
vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displayErrorNotification: mocks.displayErrorNotification,
  }),
}));

const useAuthInComponent = () => {
  let result!: ReturnType<typeof useAuth>;
  mount(
    defineComponent({
      setup() {
        result = useAuth();
        return () => null;
      },
    }),
    { global: { provide: { config: { features: {} } } } },
  );
  return result;
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.query.mockResolvedValue({ data: {} });
  mocks.auth.user = undefined;
  mocks.route.meta = {};
  sessionStorage.clear();
  sessionStorage.setItem("/assets", '{"filters":"private"}');
  sessionStorage.setItem("active_tenant_id", "tenant:1");
});

const expectNothingLeftOfTheSession = () => {
  expect(sessionStorage.getItem("/assets")).toBeNull();
  expect(sessionStorage.getItem("active_tenant_id")).toBeFalsy();
  expect(mocks.closeAllModals).toHaveBeenCalled();
};

describe("useAuth - logging out", () => {
  it("leaves nothing of the session behind and restarts the app", async () => {
    await useAuthInComponent().performLogout();

    expectNothingLeftOfTheSession();
    expect(mocks.initApp).toHaveBeenCalled();
    expect(mocks.auth.redirectToLogin).not.toHaveBeenCalled();
    expect(mocks.displayErrorNotification).not.toHaveBeenCalled();
  });

  it("goes to the login page from a page that requires a login", async () => {
    mocks.route.meta = { requiresAuth: true };

    await useAuthInComponent().performLogout();

    expect(mocks.auth.redirectToLogin).toHaveBeenCalled();
  });

  it("clears the session's data and tells the user when the logout request fails", async () => {
    mocks.route.meta = { requiresAuth: true };
    mocks.auth.logout.mockRejectedValue(new Error("network"));

    await useAuthInComponent().performLogout();

    expectNothingLeftOfTheSession();
    expect(mocks.displayErrorNotification).toHaveBeenCalledTimes(1);
    expect(mocks.auth.redirectToLogin).not.toHaveBeenCalled();
  });
});

describe("useAuth - current user", () => {
  it("forgets the previous user when the user can no longer be fetched", async () => {
    mocks.query.mockResolvedValueOnce({ data: { getElodyUser: { id: "u1" } } });
    const { elodyUser } = useAuthInComponent();
    await flushPromises();
    expect(elodyUser.value).toEqual({ id: "u1" });

    mocks.query.mockRejectedValueOnce(new Error("401"));
    useAuthInComponent();
    await flushPromises();

    expect(elodyUser.value).toBeNull();
  });

  it.each([
    [{ name: "Full Name", given_name: "Given" }, "Full Name"],
    [{ given_name: "Given", email: "a@example.org" }, "Given"],
    [{ email: "a@example.org" }, "a@example.org"],
    [undefined, "unknown"],
  ])("names the user %j as %s", (user, name) => {
    mocks.auth.user = user as any;
    expect(useAuthInComponent().getUserName()).toBe(name);
  });
});
