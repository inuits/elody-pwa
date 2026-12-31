import { describe, expect, it, vi } from "vitest";
import {
  ApolloClient,
  HttpLink,
  InMemoryCache,
  gql,
} from "@apollo/client/core";

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ locale: { value: "nl" } }),
}));
vi.mock("@/composables/useStateManagement", () => ({
  useStateManagement: () => ({
    getStateForRoute: vi.fn(),
    updateStateForRoute: vi.fn(),
  }),
}));
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({
    loadDocument: vi.fn(
      async () => gql`
        query GetEntities($limit: Int) {
          Entities(limit: $limit) {
            count
            facets
            results {
              id
            }
          }
        }
      `,
    ),
  }),
}));

import { useBaseLibrary } from "../useBaseLibrary";

const respond = {
  data: {
    Entities: {
      __typename: "EntitiesResults",
      count: 1,
      facets: [],
      results: [{ __typename: "BaseEntity", id: "a" }],
    },
  },
};

const setup = () => {
  const fetch = vi.fn(
    (_uri: unknown, options: any) =>
      new Promise<Response>((resolve, reject) => {
        const abort = () => reject(new DOMException("Aborted", "AbortError"));
        if (options.signal?.aborted) return abort();
        options.signal?.addEventListener("abort", abort);
        setTimeout(() => resolve(new Response(JSON.stringify(respond))), 20);
      }),
  );
  const client = new ApolloClient({
    link: new HttpLink({
      uri: "http://localhost/graphql",
      fetch: fetch as any,
    }),
    cache: new InMemoryCache(),
  });
  return { fetch, library: useBaseLibrary(client) };
};

describe("useBaseLibrary – restarting a request with the same variables", () => {
  it.each([
    ["before the first one is sent", 0],
    ["after the first one is sent", 10],
  ])("still loads the results when restarted %s", async (_name, delay) => {
    const { fetch, library } = setup();
    const first = new AbortController();
    const firstDone = library.getEntities(undefined, first.signal);
    if (delay) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      expect(fetch).toHaveBeenCalledTimes(1);
    }
    first.abort();
    await library.getEntities(undefined, new AbortController().signal);
    await firstDone;
    expect(library.entities.value.map(({ id }) => id)).toEqual(["a"]);
    expect(library.entitiesLoading.value).toBe(false);
  });
});
