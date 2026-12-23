import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { defineComponent, nextTick, ref, type Ref } from "vue";
import { useCrossTabAuthSync } from "../useCrossTabAuthSync";

const mocks = vi.hoisted(() => ({
  auth: {} as { isAuthenticated: Ref<boolean>; verifyServerAuth: () => void },
  performLogout: vi.fn(),
  initApp: vi.fn(),
}));

vi.mock("@/main", () => ({ auth: mocks.auth, apolloClient: {} }));
vi.mock("@/composables/useAuth", () => ({
  useAuth: () => ({ performLogout: mocks.performLogout }),
}));
vi.mock("@/composables/useApp", () => ({
  useApp: () => ({ initApp: mocks.initApp }),
}));

class FakeChannel {
  static last: FakeChannel;
  onmessage: (event: { data: unknown }) => void = () => undefined;
  postMessage = vi.fn();
  close = vi.fn();
  constructor() {
    FakeChannel.last = this;
  }
}

let wrapper: VueWrapper;
const start = (isAuthenticated: boolean) => {
  mocks.auth.isAuthenticated = ref(isAuthenticated);
  mocks.auth.verifyServerAuth = vi.fn();
  wrapper = mount(
    defineComponent({
      setup() {
        useCrossTabAuthSync();
        return () => null;
      },
    }),
  );
  return FakeChannel.last;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("BroadcastChannel", FakeChannel);
});
afterEach(() => {
  wrapper.unmount();
  vi.unstubAllGlobals();
});

describe("useCrossTabAuthSync", () => {
  it("logs this tab out when another tab logged out", () => {
    start(true).onmessage({ data: { action: "logout" } });

    expect(mocks.performLogout).toHaveBeenCalledTimes(1);
  });

  it("tells the other tabs and cleans up when this tab's session ends", async () => {
    const channel = start(true);

    mocks.auth.isAuthenticated.value = false;
    await nextTick();

    expect(channel.postMessage).toHaveBeenLastCalledWith({ action: "logout" });
    expect(mocks.performLogout).toHaveBeenCalledTimes(1);
  });

  it("does not log out a visitor who never logged in", () => {
    start(false);

    expect(mocks.performLogout).not.toHaveBeenCalled();
  });

  it.each([
    [false, 1],
    [true, 0],
  ])(
    "after a login elsewhere, a tab with isAuthenticated %s restarts %i times",
    (isAuthenticated, times) => {
      start(isAuthenticated).onmessage({ data: { action: "login" } });

      expect(mocks.auth.verifyServerAuth).toHaveBeenCalledTimes(times);
      expect(mocks.initApp).toHaveBeenCalledTimes(times);
    },
  );

  it("stops listening when the app unmounts", () => {
    const channel = start(true);

    wrapper.unmount();

    expect(channel.close).toHaveBeenCalled();
  });
});
