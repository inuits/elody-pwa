import { ref, type Ref } from "vue";
import { ElodyServices } from "@/generated-types/queries";
import { useBaseNotification } from "@/composables/useBaseNotification";

const pwaVersion = ref<string>("");
const apolloGraphqlVersion = ref<string>("");
const UNKNOWN_VERSION = "no-version-found";
let lastNotifiedVersion = "";

const { displaySuccessNotification } = useBaseNotification();

export const useServiceVersionManager = (): {
  pwaVersion: Ref<string>;
  apolloGraphqlVersion: Ref<string>;
  setVersion: (
    newVersion: string,
    service: ElodyServices,
  ) => Record<ElodyServices, string>;
  getPwaVersion: () => Promise<string>;
  compareServiceVersions: () => void;
} => {
  const __setServiceVersionMapper: Record<
    ElodyServices,
    (version: string) => string
  > = {
    [ElodyServices.Pwa]: (version) => {
      pwaVersion.value = version;
      return pwaVersion.value;
    },
    [ElodyServices.ApolloGraphql]: (version) => {
      apolloGraphqlVersion.value = version;
      return apolloGraphqlVersion.value;
    },
  };

  const setVersion = (newVersion: string, service: ElodyServices) => {
    __setServiceVersionMapper[service](newVersion);
    compareServiceVersions();
    return { [service]: newVersion };
  };

  const getPwaVersion = async (): Promise<string> => {
    try {
      const response = await fetch("/pwa-version.json");
      if (!response.ok) {
        console.error("No pwa version json found");
      }
      const data = await response.json();
      return data["elody-pwa-version"];
    } catch (error) {
      console.error("There was a problem with the fetch operation:", error);
      return UNKNOWN_VERSION;
    }
  };

  const __showNewVersionAvailableToUser = () => {
    displaySuccessNotification(
      "notifications.default.new-version-available.title",
      "notifications.default.new-version-available.description",
      { group: "serviceVersionManager", duration: -1 },
    );
  };

  const compareServiceVersions = () => {
    const loadedVersion = pwaVersion.value;
    const deployedVersion = apolloGraphqlVersion.value;
    if (!loadedVersion || loadedVersion === UNKNOWN_VERSION) return;
    if (!deployedVersion || deployedVersion === loadedVersion) return;
    if (deployedVersion === lastNotifiedVersion) return;

    lastNotifiedVersion = deployedVersion;
    __showNewVersionAvailableToUser();
  };

  return {
    pwaVersion,
    apolloGraphqlVersion,
    setVersion,
    getPwaVersion,
    compareServiceVersions,
  };
};
