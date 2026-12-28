import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  type NormalizedCacheObject,
  createHttpLink,
  from,
} from "@apollo/client/core";
import { createPersistedQueryLink } from "@apollo/client/link/persisted-queries";
import { sha256 } from "crypto-hash";
import "./assets/main.css";
import "@/composables/useColorScheme";
import App from "./App.vue";
import Maintenance from "@/views/errorViews/Maintenance.vue";
import Unicon from "vue-unicons";
import {
  uniArrowUpRight,
  uniDesktop,
  uniExclamationCircle,
  uniLeftIndentAlt,
  uniLinkBroken,
  uniMoon,
  uniRightIndentAlt,
  uniSun,
  uniVolumeMute,
} from "vue-unicons/dist/icons";
import { addComponentToRoutes } from "./views/router";
import { createApp } from "vue";
import { createHead } from "@unhead/vue/client";
import { takePostLoginRoute } from "@/postLoginRoute";
import { createRouter, createWebHistory, type Router } from "vue-router";
import { DefaultApolloClient } from "@vue/apollo-composable";
import {
  getApplicationDetails,
  getFormattersSettings,
  setupI18n,
  graphqlErrorInterceptor,
} from "@/helpers";
import { OpenIdConnectClient } from "@elody/session-vue-3-oidc-library";
import { setListingCountCap } from "@/composables/useResultCount";
import { Unicons } from "./types";
import { addRouterNavigationGuards } from "./routerNavigationGuards";
import Notifications from "@kyvg/vue3-notification";
import { type I18n } from "vue-i18n";

import { setContext } from "@apollo/client/link/context";
import { useServiceVersionManager } from "@/composables/useServiceVersionManager";
import {
  ElodyServices,
  GetEntitiesDocument,
  GetEntityByIdDocument,
} from "@/generated-types/queries";
import { useInputValidation } from "@/composables/useInputValidation";
import { applyClientTheme } from "@/utils/clientTheme";
import { initUiScale } from "@/composables/useUiScale";
import { useApp } from "@/composables/useApp";
import {
  aliasAsKeyTransform,
  panelMetadataTypePolicies,
} from "@/aliasAsKeyTransform";
import { allowedMatchersTransform } from "@/allowedMatchersTransform";
import {
  identifyInBrowserTracing,
  initBrowserTracing,
} from "@/tracing/browserTracing";
import { getSessionId } from "@/observability/sessionId";
import { createSessionLink } from "@/observability/sessionLink";
import { createConfigCacheLink } from "@/configCacheLink";
import { warmUpLink, warmUpQueries } from "@/warmUpQuery";
import { entityPageDocuments } from "@/entityLayoutCache";
import {
  createUsageLink,
  identifyUser,
  initUsageAnalytics,
  libraryOf,
} from "@/analytics/usageAnalytics";

export let auth: typeof OpenIdConnectClient | null;
export let apolloClient: ApolloClient<NormalizedCacheObject>;
export let i18n: I18n<any>;
export let bulkSelectAllSizeLimit: number = 999999;
export let formattersSettings: any = {};
export let router: Router;
export let typeUrlMapping:
  | {
      mapping: { [type: string]: string };
      reverseMapping: { [type: string]: string };
    }
  | undefined;

const applyCustomization = (rulesObject: any) => {
  if (rulesObject.applicationTitle)
    document.title = rulesObject.applicationTitle;
  // Client theming: the deployment's colour tokens from the app config.
  applyClientTheme(rulesObject.theme);
};

const sessionStorageIfAllowed = () => {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
};

const start = async (): Promise<void> => {
  Unicon.add([
    ...Object.values(Unicons),
    uniArrowUpRight,
    uniDesktop,
    uniLeftIndentAlt,
    uniRightIndentAlt,
    uniLinkBroken,
    uniExclamationCircle,
    uniMoon,
    uniSun,
    uniVolumeMute,
  ]);

  const { setVersion, getPwaVersion } = useServiceVersionManager();
  const authCode = new URLSearchParams(window.location.search).get("code");
  const isNewAuth = auth == null;
  const earlyAuth = auth ?? new OpenIdConnectClient({});
  const serverAuthVerified = authCode
    ? undefined
    : earlyAuth.verifyServerAuth();
  const [applicationDetails, pwaVersion] = await Promise.all([
    getApplicationDetails(),
    getPwaVersion(),
  ]);
  const { translations, version, urlMapping } = applicationDetails;
  let { config } = applicationDetails;
  // one id per tab, shared by the traces, the usage events and the error reports
  const sessionId = getSessionId();
  const knownPwaVersion =
    pwaVersion && pwaVersion !== "no-version-found" ? pwaVersion : undefined;
  await initBrowserTracing(config, undefined, sessionId, knownPwaVersion);
  i18n = setupI18n(translations, config.customization.applicationLocale);

  typeUrlMapping = urlMapping;

  const { initializeInputValidation } = useInputValidation();

  setVersion(version["apollo-graphql-version"], ElodyServices.ApolloGraphql);
  setVersion(pwaVersion, ElodyServices.Pwa);
  initializeInputValidation(translations);

  if (config.customization) applyCustomization(config.customization);

  // Before login and Apollo: the backend may be down during maintenance.
  if (config.maintenanceMode) {
    createApp(Maintenance, {
      applicationTitle: config.customization.applicationTitle,
    })
      .use(i18n)
      .mount("#app");
    return;
  }

  auth = earlyAuth;
  if (isNewAuth) Object.assign(auth.config, config.oidc);

  const head = createHead();
  router = createRouter({
    routes: addComponentToRoutes(config.routerConfig),
    history: createWebHistory(import.meta.env.BASE_URL),
  });

  auth.changeRedirectRoute(window.location.origin + window.location.pathname);

  auth.authCode = authCode;

  let postLoginRoute: string | undefined;
  if (authCode) {
    await auth.processAuthCode(authCode);
    if (!config.allowAnonymousUsers && !auth.isAuthenticated.value)
      await auth.redirectToLogin();
    else if (auth.isAuthenticated.value) postLoginRoute = takePostLoginRoute();
    config = (await getApplicationDetails()).config;
  } else {
    await serverAuthVerified;
  }

  const usageAnalyticsStarted = initUsageAnalytics(
    config,
    sessionId,
    undefined,
    knownPwaVersion,
  );

  bulkSelectAllSizeLimit = config.bulkSelectAllSizeLimit;

  // Keep the frontend cap in sync with collection-api's LISTING_COUNT_CAP so
  // capped totals render as "<cap>+" instead of the raw `cap + 1` sentinel.
  setListingCountCap(config.listingCountCap || 0);

  const apqLink = createPersistedQueryLink({
    sha256,
    useGETForHashedQueries: false,
  });

  const httpLink = createHttpLink({
    uri: config.graphQlLink || "/api/graphql",
    headers: { "Apollo-Require-Preflight": "true" },
  });

  const authLink = setContext((_, { headers }) => {
    const tenantId = sessionStorage.getItem("active_tenant_id");

    return {
      headers: {
        ...headers,
        "X-Tenant-ID": tenantId || "",
      },
    };
  });

  const authCheckLink = new ApolloLink((operation, forward) => {
    return forward(operation).map((response) => {
      const authStatus = response.extensions?.authStatus;

      if (authStatus === "UNAUTHENTICATED" && auth?.isAuthenticated.value) {
        auth.logout();
        if (!config.allowAnonymousUsers) auth.redirectToLogin();
      }

      return response;
    });
  });

  apolloClient = new ApolloClient({
    link: from([
      graphqlErrorInterceptor,
      authCheckLink,
      authLink,
      // with tracing on, the backend's spans name the tab's session too
      ...(config.browserTracing ? [createSessionLink(sessionId)] : []),
      createUsageLink(),
      createConfigCacheLink({
        storage: sessionStorageIfAllowed(),
        scope: () =>
          [
            pwaVersion,
            version["apollo-graphql-version"],
            auth.isAuthenticated.value
              ? String(auth.user?.sub ?? auth.user?.email ?? "user")
              : "anonymous",
          ].join("|"),
      }),
      apqLink,
      warmUpLink,
      httpLink,
    ]),
    cache: new InMemoryCache({ typePolicies: panelMetadataTypePolicies }),
    documentTransform: aliasAsKeyTransform.concat(allowedMatchersTransform),
  });

  const formattersLoaded = getFormattersSettings().then((settings) => {
    formattersSettings = settings;
  });
  router.beforeEach(() => formattersLoaded);

  await useApp().initApp(auth, config, apolloClient);

  addRouterNavigationGuards(router, config);

  initUiScale();

  const app = createApp(App)
    .use(i18n)
    .use(Unicon as any, {
      fill: "currentColor",
    })
    .use(Notifications)
    .use(router)
    .use(auth)
    .use(head)
    .provide("config", config)
    .provide(DefaultApolloClient, apolloClient);

  // the user by pseudonym only: in the usage events and in the traces, errors
  // and replays (with their library), never by name or e-mail address
  const user = auth.isAuthenticated.value ? auth.user : undefined;
  await usageAnalyticsStarted;
  const pseudonym = await identifyUser(user);
  if (pseudonym)
    identifyInBrowserTracing({ pseudonym, library: libraryOf(user?.email) });

  app.mount("#app");
  const { entity, labels } = entityPageDocuments(
    GetEntityByIdDocument,
    GetEntitiesDocument,
  );
  warmUpQueries(
    apolloClient,
    [entity, labels].filter((document) => !!document),
  );
  if (postLoginRoute) router.replace(postLoginRoute);
};
start();
