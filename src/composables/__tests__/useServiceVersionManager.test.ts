import { beforeEach, describe, expect, it, vi } from "vitest";
import { ElodyServices } from "@/generated-types/queries";
import { useServiceVersionManager } from "@/composables/useServiceVersionManager";

const { displaySuccessNotification } = vi.hoisted(() => ({
  displaySuccessNotification: vi.fn(),
}));

vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({ displaySuccessNotification }),
}));

const { setVersion, pwaVersion, apolloGraphqlVersion } =
  useServiceVersionManager();

const openTab = (version: string) => {
  setVersion(version, ElodyServices.ApolloGraphql);
  setVersion(version, ElodyServices.Pwa);
};

describe("useServiceVersionManager", () => {
  beforeEach(() => {
    pwaVersion.value = "";
    apolloGraphqlVersion.value = "";
    sessionStorage.clear();
    displaySuccessNotification.mockClear();
  });

  it("stays quiet when a new tab loads matching versions", () => {
    openTab("open-1");
    expect(displaySuccessNotification).not.toHaveBeenCalled();
  });

  it("stays quiet after the session storage is cleared", () => {
    openTab("clear-1");
    sessionStorage.clear();
    setVersion("clear-1", ElodyServices.ApolloGraphql);
    expect(displaySuccessNotification).not.toHaveBeenCalled();
  });

  it("notifies once per deployed version, not on every navigation", () => {
    openTab("deploy-1");
    setVersion("deploy-2", ElodyServices.ApolloGraphql);
    setVersion("deploy-2", ElodyServices.ApolloGraphql);
    expect(displaySuccessNotification).toHaveBeenCalledTimes(1);

    setVersion("deploy-3", ElodyServices.ApolloGraphql);
    expect(displaySuccessNotification).toHaveBeenCalledTimes(2);
  });

  it("stays quiet when the PWA version could not be read", () => {
    setVersion("unread-1", ElodyServices.ApolloGraphql);
    setVersion("no-version-found", ElodyServices.Pwa);
    expect(displaySuccessNotification).not.toHaveBeenCalled();
  });
});
