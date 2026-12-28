// Stand-in for src/main.ts inside Storybook.
//
// Components import the live Apollo client, router and auth session from
// "@/main"; importing the real module would boot the whole application
// (OIDC redirect, app config fetch) as a side effect of rendering a story.
// The alias in .storybook/vite.config.ts points at this file instead.
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client/core";
import { createRouter, createWebHistory } from "vue-router";
import { createI18n } from "vue-i18n";
import en from "../../modules/baseGraphql/translations/en.json";
import nl from "../../modules/baseGraphql/translations/nl.json";

/**
 * Fixture-backed transport. Components that query on mount (filters, saved
 * searches) resolve against data their story registered instead of a network
 * that does not exist here; an unregistered operation resolves to empty data
 * rather than rejecting, so a story never hangs on a request.
 */
const queryFixtures: Record<string, unknown> = {};
export const registerQueryFixture = (
  operationName: string,
  data: unknown,
): void => {
  queryFixtures[operationName] = data;
};

export const PENDING_QUERY = Symbol("pending");

export const resetQueryFixtures = (): void => {
  Object.keys(queryFixtures).forEach((key) => delete queryFixtures[key]);
};

const fixtureLink = new ApolloLink(
  (operation) =>
    new Observable((observer) => {
      if (queryFixtures[operation.operationName] === PENDING_QUERY) return;
      if (!(operation.operationName in queryFixtures)) {
        // Silent empty answers are hard to debug; say what was asked.
        console.debug(
          `[storybook] unfixtured query "${operation.operationName}" answered {}`,
        );
      }
      const fixture = queryFixtures[operation.operationName];
      const data =
        typeof fixture === "function"
          ? fixture(operation.variables)
          : (fixture ?? {});
      if (data === PENDING_QUERY) return;
      observer.next({ data: data as Record<string, unknown> });
      observer.complete();
    }),
);

export const apolloClient = new ApolloClient({
  cache: new InMemoryCache(),
  link: fixtureLink,
});

export const router = createRouter({
  history: createWebHistory(),
  routes: [{ path: "/:pathMatch(.*)*", component: { template: "<div />" } }],
});

export const auth = {
  isAuthenticated: { value: true },
  user: { name: "Storybook User", email: "storybook@example.com" },
  logout: () => undefined,
  redirectToLogin: () => undefined,
};

export const bulkSelectAllSizeLimit = 999999;
// Stand-in tenant config: pill colours are declared per client, so a story
// showing a configured pill needs a group to look its colours up in.
export const formattersSettings = {
  pill: {
    draft: { background: "#E8EEF0", text: "#003A52" },
    published: { background: "#DAF1DC", text: "#15803d" },
    expired: { background: "#FDEBD7", text: "#B95000" },
    concept: { tone: "tone2" },
    approved: { tone: "tone1", icon: "Check" },
    work: { tone: "tone1", shape: "badge", letter: "W" },
    expression: { tone: "tone2", shape: "badge", letter: "E" },
    manifestation: { tone: "tone3", shape: "badge", letter: "M" },
    w: { tone: "tone1" },
    e: { tone: "tone2" },
    m: { tone: "tone3" },
    modified: { background: "#ecdada", text: "#ac1113" },
    added: { background: "#daecdd", text: "#0b8319" },
  },
};
export const typeUrlMapping = { mapping: {}, reverseMapping: {} };

// helpers.ts reaches for `i18n.global.t` outside a component, so this has to
// be a real instance rather than a placeholder. preview.ts installs this same
// one on the app, so a story and a helper translate through one catalogue.
//
// Stories render component chrome, not translated product copy: an unknown key
// renders as itself so a story never depends on the translation service. The
// catalogue is the @elody/base-graphql translation files the app is served from.
export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: "en",
  fallbackLocale: "en",
  messages: { ...en, ...nl },
  missingWarn: false,
  fallbackWarn: false,
  missing: (_locale, key) => key,
});
