import { describe, it, expect, vi, beforeEach } from "vitest";
import { nextTick } from "vue";

// useBaseLibrary calls these at setup time; mock them so the composable can be
// instantiated outside of a component.
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ locale: { value: "nl" } }),
}));
vi.mock("@/composables/useStateManagement", () => ({
  useStateManagement: () => ({
    getStateForRoute: vi.fn(),
    updateStateForRoute: vi.fn(),
  }),
}));
// Avoid the real dynamic import of generated-types/queries.ts — it's slow and
// irrelevant since apolloClient.query is mocked directly in these tests.
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({
    loadDocument: vi.fn().mockResolvedValue(undefined),
  }),
}));

import { useBaseLibrary } from "../useBaseLibrary";
import useEntitySingle from "@/composables/useEntitySingle";

const mockApolloClient = {} as any;

// Force a specific function.name to simulate what esbuild minification does:
// distinct functions can end up sharing the same short mangled name.
const withName = (name: string, fn: (...args: any[]) => Promise<void>) => {
  Object.defineProperty(fn, "name", { value: name });
  return fn as (entityType: any) => Promise<void>;
};

describe("useBaseLibrary – enqueuePromise dedupe", () => {
  it("enqueues two DISTINCT promises even when they share the same function.name", async () => {
    const { enqueuePromise, fetchAllPromises } = useBaseLibrary(mockApolloClient);

    let ranA = 0;
    let ranB = 0;
    const promiseA = withName("N", async () => {
      ranA++;
    });
    const promiseB = withName("N", async () => {
      ranB++;
    });

    enqueuePromise(promiseA);
    enqueuePromise(promiseB);
    await fetchAllPromises();

    // Before the fix promiseB was skipped as a "duplicate" because it shared the
    // minified name "N" with promiseA, so the second fetch (e.g. advancedFilters)
    // never ran.
    expect(ranA).toBe(1);
    expect(ranB).toBe(1);
  });

  it("does NOT enqueue the exact same promise reference twice", async () => {
    const { enqueuePromise, fetchAllPromises } = useBaseLibrary(mockApolloClient);

    let ran = 0;
    const promise = withName("X", async () => {
      ran++;
    });

    enqueuePromise(promise);
    enqueuePromise(promise);
    await fetchAllPromises();

    expect(ran).toBe(1);
  });
});

describe("useBaseLibrary – getEntities count reconciliation", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;

  const mockQueryResult = (entities: any[], count: number) => ({
    data: {
      Entities: { results: entities, count, facets: [] },
    },
  });

  it("reconciles totalEntityCount with the backend response even when the returned results are deep-equal to the current entities", async () => {
    const sameEntity = { id: "a" };
    const apolloClient = {
      query: vi.fn().mockResolvedValue(mockQueryResult([sameEntity], 30)),
    } as any;
    const { entities, totalEntityCount, getEntities } =
      useBaseLibrary(apolloClient);

    await getEntities(mockRoute);
    expect(totalEntityCount.value).toBe(30);

    // Simulate a stale/inflated count (e.g. from a mis-fired optimistic
    // adjustment) while entities itself already matches the backend response.
    totalEntityCount.value = 40;
    entities.value = [sameEntity];

    await getEntities(mockRoute);

    expect(totalEntityCount.value).toBe(30);
  });

  it("exposes a fetchSequence counter that increments each time a response is applied", async () => {
    const apolloClient = {
      query: vi.fn().mockResolvedValue(mockQueryResult([{ id: "a" }], 30)),
    } as any;
    const { getEntities, fetchSequence } = useBaseLibrary(apolloClient);

    expect(fetchSequence.value).toBe(0);
    await getEntities(mockRoute);
    expect(fetchSequence.value).toBe(1);
    await getEntities(mockRoute);
    expect(fetchSequence.value).toBe(2);
  });
});

describe("useBaseLibrary – parent entity header", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;
  const mockQueryResult = (results: any[]) => ({
    data: { Entities: { results, count: results.length, facets: [] } },
  });

  it("names the entity this listing hangs off so the graphql layer can resolve its relations' permissions", async () => {
    const query = vi.fn().mockResolvedValue(mockQueryResult([{ id: "a" }]));
    const { getEntities, setParentEntityId } = useBaseLibrary({ query } as any);
    setParentEntityId("PROD-1");

    await getEntities(mockRoute);

    expect(query.mock.calls[0][0].context.headers).toEqual({
      "X-Parent-Entity-Id": "PROD-1",
    });
  });

  it("sends an empty parent for a listing with no parent, whatever entity was last opened", async () => {
    // The globally remembered "entity currently open" is not cleared by every
    // navigation, so a top-level listing must not inherit it.
    useEntitySingle().setEntityUuid("STALE-1");
    const query = vi.fn().mockResolvedValue(mockQueryResult([{ id: "a" }]));
    const { getEntities, setParentEntityId } = useBaseLibrary({ query } as any);
    setParentEntityId(undefined);

    await getEntities(mockRoute);

    expect(query.mock.calls[0][0].context.headers).toEqual({
      "X-Parent-Entity-Id": "",
    });
  });
});

describe("useBaseLibrary – exact count on demand", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;

  const listingResult = (results: any[], count: number) => ({
    data: { Entities: { results, count, facets: [] } },
  });
  const exactCountResult = (count: number) => ({
    data: { Entities: { count } },
  });

  it("revealExactCount fetches the exact total without disturbing listing state", async () => {
    const apolloClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce(listingResult([{ id: "a" }], 1001)) // capped listing
        .mockResolvedValueOnce(exactCountResult(30000)), // reveal
    } as any;
    const {
      getEntities,
      revealExactCount,
      exactTotalCount,
      totalEntityCount,
      entities,
      fetchSequence,
    } = useBaseLibrary(apolloClient);

    await getEntities(mockRoute);
    expect(totalEntityCount.value).toBe(1001);
    expect(exactTotalCount.value).toBeNull();
    const seqAfterFetch = fetchSequence.value;
    const entitiesAfterFetch = entities.value;

    await revealExactCount();

    expect(exactTotalCount.value).toBe(30000);
    // The listing state must be untouched: the exact count is display-only and
    // never feeds pagination or the optimistic-count path.
    expect(totalEntityCount.value).toBe(1001);
    expect(fetchSequence.value).toBe(seqAfterFetch);
    expect(entities.value).toBe(entitiesAfterFetch);
  });

  it("passes exactCount: true to the count query", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce(listingResult([{ id: "a" }], 1001))
      .mockResolvedValueOnce(exactCountResult(30000));
    const apolloClient = { query } as any;
    const { getEntities, revealExactCount } = useBaseLibrary(apolloClient);

    await getEntities(mockRoute);
    await revealExactCount();

    expect(query.mock.calls[1][0].variables.exactCount).toBe(true);
  });

  it("resets exactTotalCount on the next normal fetch", async () => {
    const apolloClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce(listingResult([{ id: "a" }], 1001))
        .mockResolvedValueOnce(exactCountResult(30000))
        .mockResolvedValueOnce(listingResult([{ id: "a" }], 1001)),
    } as any;
    const { getEntities, revealExactCount, exactTotalCount } =
      useBaseLibrary(apolloClient);

    await getEntities(mockRoute);
    await revealExactCount();
    expect(exactTotalCount.value).toBe(30000);

    await getEntities(mockRoute);
    expect(exactTotalCount.value).toBeNull();
  });

  it("discards a reveal response that resolves after the listing has already moved on", async () => {
    let resolveReveal: (value: unknown) => void;
    const revealPromise = new Promise((resolve) => {
      resolveReveal = resolve;
    });
    const apolloClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce(listingResult([{ id: "a" }], 1001)) // initial capped listing
        .mockReturnValueOnce(revealPromise) // reveal, left pending
        .mockResolvedValueOnce(listingResult([{ id: "b" }], 1001)), // listing changes mid-flight
    } as any;
    const { getEntities, revealExactCount, exactTotalCount, exactCountLoading } =
      useBaseLibrary(apolloClient);

    await getEntities(mockRoute);
    const reveal = revealExactCount();
    expect(exactCountLoading.value).toBe(true);

    // Filters change while the reveal request is still in flight.
    await getEntities(mockRoute);
    expect(exactTotalCount.value).toBeNull();
    expect(exactCountLoading.value).toBe(false);

    // The stale reveal response now arrives.
    resolveReveal!(exactCountResult(30000));
    await reveal;

    // It must not resurrect an exact total for a listing that's no longer current.
    expect(exactTotalCount.value).toBeNull();
    expect(exactCountLoading.value).toBe(false);
  });
});

describe("useBaseLibrary – coalesced fetches", () => {
  const mockRoute = { name: "TestRoute", meta: {}, params: {} } as any;
  const listingResult = (results: any[]) => ({
    data: { Entities: { results, count: results.length, facets: [] } },
  });
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("does not replay a coalesced fetch whose changes the in-flight request already carried", async () => {
    const query = vi.fn().mockResolvedValue(listingResult([{ id: "a" }]));
    const library = useBaseLibrary({ query } as any);
    const filters = [{ key: "title", value: "x" }] as any;

    library.enqueuePromise(async () => {
      await library.setAdvancedFilters(filters, false, true, mockRoute);
    });
    await library.getEntities(mockRoute);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0].variables.advancedFilterInputs).toEqual(
      filters,
    );
  });

  it("replays a coalesced fetch whose change landed after the request went out", async () => {
    let resolveFirst: (value: unknown) => void;
    const firstResponse = new Promise((resolve) => (resolveFirst = resolve));
    const query = vi
      .fn()
      .mockReturnValueOnce(firstResponse)
      .mockResolvedValueOnce(listingResult([{ id: "b" }]));
    const library = useBaseLibrary({ query } as any);

    const fetch = library.getEntities(mockRoute);
    await tick();
    library.setSkip(2, true);
    resolveFirst!(listingResult([{ id: "a" }]));
    await fetch;

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0].variables.skip).toBe(2);
  });
});

describe("useBaseLibrary – access denied", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;
  const forbidden = Object.assign(new Error("Forbidden"), {
    graphQLErrors: [{ extensions: { statusCode: 403 } }],
  });

  it("leaves a 403 on an overview library to the global error handler", async () => {
    const query = vi.fn().mockRejectedValue(forbidden);
    const { getEntities, accessDenied } = useBaseLibrary({ query } as any);

    await getEntities(mockRoute);

    expect(query.mock.calls[0][0].context.locallyHandledStatusCodes).toEqual(
      [],
    );
    expect(accessDenied.value).toBe(false);
  });

  it("handles a 403 on a related-entities library itself instead of leaving it to the global error handler", async () => {
    const query = vi.fn().mockRejectedValue(forbidden);
    const { getEntities, accessDenied, entities, setParentEntityId } =
      useBaseLibrary({ query } as any);
    setParentEntityId("parent");

    await getEntities(mockRoute);

    expect(query.mock.calls[0][0].context.locallyHandledStatusCodes).toEqual([
      403,
    ]);
    expect(accessDenied.value).toBe(true);
    expect(entities.value).toEqual([]);
  });

  it("clears the denial once a later fetch succeeds", async () => {
    const query = vi
      .fn()
      .mockRejectedValueOnce(forbidden)
      .mockResolvedValue({
        data: { Entities: { results: [{ id: "a" }], count: 1, facets: [] } },
      });
    const { getEntities, accessDenied, setParentEntityId } = useBaseLibrary({
      query,
    } as any);
    setParentEntityId("parent");

    await getEntities(mockRoute);
    await getEntities(mockRoute);

    expect(accessDenied.value).toBe(false);
  });
});

describe("useBaseLibrary – fetching with custom variables", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;

  it("returns the current query variables as an independent copy", async () => {
    const apolloClient = {
      query: vi.fn().mockResolvedValue({
        data: { Entities: { results: [], count: 0, facets: [] } },
      }),
    } as any;
    const { getEntities, getQueryVariables, setSortKey } =
      useBaseLibrary(apolloClient);
    await getEntities(mockRoute);
    await setSortKey("properties.status.value");

    const variables = getQueryVariables();
    variables.searchValue.order_by = "changed";

    expect(getQueryVariables().searchValue.order_by).toBe(
      "properties.status.value",
    );
  });

  it("queries with the given variables without touching the library state", async () => {
    const apolloClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          data: { Entities: { results: [{ id: "a" }], count: 1, facets: [] } },
        })
        .mockResolvedValueOnce({
          data: {
            Entities: {
              results: [{ id: "x" }, { id: "y" }],
              count: 7,
              facets: [],
            },
          },
        }),
    } as any;
    const { entities, totalEntityCount, getEntities, fetchEntitiesWithVariables } =
      useBaseLibrary(apolloClient);
    await getEntities(mockRoute);

    const result = await fetchEntitiesWithVariables({ limit: 50 } as any);

    expect(result).toEqual({ results: [{ id: "x" }, { id: "y" }], count: 7 });
    expect(apolloClient.query.mock.calls[1][0]).toMatchObject({
      variables: { limit: 50 },
      fetchPolicy: "no-cache",
    });
    expect(entities.value).toEqual([{ id: "a" }]);
    expect(totalEntityCount.value).toBe(1);
  });
});

describe("useBaseLibrary – entity picker limit", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;

  it("queries with the picker limit without keeping it for the next listing fetch", async () => {
    const apolloClient = {
      query: vi.fn().mockResolvedValue({
        data: { Entities: { results: [{ id: "a" }], count: 1, facets: [] } },
      }),
    } as any;
    const { getEntities, getQueryVariables } = useBaseLibrary(apolloClient);
    await getEntities(mockRoute);
    const listingLimit = apolloClient.query.mock.calls[0][0].variables.limit;

    await getEntities(mockRoute, undefined, -1);
    await getEntities(mockRoute);

    expect(apolloClient.query.mock.calls[1][0].variables.limit).toBe(-1);
    expect(apolloClient.query.mock.calls[2][0].variables.limit).toBe(
      listingLimit,
    );
    expect(getQueryVariables().limit).toBe(listingLimit);
  });
});

describe("useBaseLibrary – superseded requests", () => {
  const mockRoute = { name: "TestRoute", meta: {}, params: {} } as any;
  const listingResult = (results: any[]) => ({
    data: { Entities: { results, count: results.length, facets: [] } },
  });
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const responseUntilAborted = (options: any) =>
    new Promise((_resolve, reject) =>
      options.context.fetchOptions.signal.addEventListener("abort", () =>
        reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
      ),
    );
  const sentSignal = (query: any, call: number) =>
    query.mock.calls[call][0].context.fetchOptions.signal as AbortSignal;

  it("cancels a running request once the filters change", async () => {
    const query = vi
      .fn()
      .mockImplementationOnce(responseUntilAborted)
      .mockResolvedValueOnce(listingResult([{ id: "filtered" }]));
    const library = useBaseLibrary({ query } as any);
    const filters = [{ key: "title", value: "x" }] as any;

    const firstFetch = library.getEntities(mockRoute);
    await tick();
    await library.setAdvancedFilters(filters, false, true, mockRoute);
    await firstFetch;

    expect(sentSignal(query, 0).aborted).toBe(true);
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[1][0].variables.advancedFilterInputs).toEqual(filters);
    expect(library.entities.value).toEqual([{ id: "filtered" }]);
    expect(library.entitiesLoading.value).toBe(false);
  });

  it("keeps loading while the replacement request is still running", async () => {
    let resolveReplacement: (value: unknown) => void;
    const query = vi
      .fn()
      .mockImplementationOnce(responseUntilAborted)
      .mockReturnValueOnce(new Promise((resolve) => (resolveReplacement = resolve)));
    const library = useBaseLibrary({ query } as any);

    const firstFetch = library.getEntities(mockRoute);
    await tick();
    const replacement = library.setAdvancedFilters(
      [{ key: "title", value: "x" }] as any,
      false,
      true,
      mockRoute,
    );
    await firstFetch;
    await tick();

    expect(library.entitiesLoading.value).toBe(true);
    resolveReplacement!(listingResult([]));
    await replacement;
    expect(library.entitiesLoading.value).toBe(false);
  });

  it("does not cancel a running request that already carries the same filters", async () => {
    let resolveFirst: (value: unknown) => void;
    const query = vi
      .fn()
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)));
    const library = useBaseLibrary({ query } as any);
    const filters = [{ key: "title", value: "x" }] as any;
    await library.setAdvancedFilters(filters, false, false, mockRoute);

    const firstFetch = library.getEntities(mockRoute);
    await tick();
    const sameFilters = library.setAdvancedFilters(
      [{ key: "title", value: "x" }] as any,
      false,
      true,
      mockRoute,
    );
    resolveFirst!(listingResult([{ id: "a" }]));
    await Promise.all([firstFetch, sameFilters]);

    expect(sentSignal(query, 0).aborted).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe("useBaseLibrary – failing setup queries", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;
  const failingSetup = async () => {
    throw new Error("Response not successful: Received status code 502");
  };

  it("still loads the entities when one of the list's setup queries fails", async () => {
    const apolloClient = {
      query: vi.fn().mockResolvedValue({
        data: { Entities: { results: [{ id: "a" }], count: 1, facets: [] } },
      }),
    } as any;
    const { entities, entitiesLoading, enqueuePromise, getEntities } =
      useBaseLibrary(apolloClient);

    enqueuePromise(failingSetup);
    await getEntities(mockRoute);

    expect(entities.value).toEqual([{ id: "a" }]);
    expect(entitiesLoading.value).toBe(false);
  });
});

describe("useBaseLibrary – fetchAllPromises", () => {
  it("finishes when one of the queued setup queries fails", async () => {
    const { enqueuePromise, fetchAllPromises } =
      useBaseLibrary(mockApolloClient);
    let ran = 0;
    enqueuePromise(async () => {
      throw new Error("502");
    });
    enqueuePromise(async () => {
      ran++;
    });

    await expect(fetchAllPromises()).resolves.toHaveLength(1);
    expect(ran).toBe(1);
  });
});

describe("useBaseLibrary – local sort key", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;
  const result = (entities: any[]) => ({
    data: {
      Entities: { results: entities, count: entities.length, facets: [] },
    },
  });
  const withValue = (id: string, value: string) => ({
    id,
    intialValues: { volume_number_label: value },
  });

  it("sorts the fetched entities on the configured intial value", async () => {
    const apolloClient = {
      query: vi
        .fn()
        .mockResolvedValue(
          result([
            withValue("c", "3a"),
            withValue("x", ""),
            withValue("a", "1b"),
          ]),
        ),
    } as any;
    const { entities, getEntities, setLocalSortKey } =
      useBaseLibrary(apolloClient);

    setLocalSortKey("volume_number_label");
    await getEntities(mockRoute);

    expect(entities.value.map((entity) => entity.id)).toEqual(["a", "c", "x"]);
  });

  it("keeps the backend order without a local sort key", async () => {
    const apolloClient = {
      query: vi
        .fn()
        .mockResolvedValue(
          result([withValue("c", "3a"), withValue("a", "1b")]),
        ),
    } as any;
    const { entities, getEntities } = useBaseLibrary(apolloClient);

    await getEntities(mockRoute);

    expect(entities.value.map((entity) => entity.id)).toEqual(["c", "a"]);
  });
});

describe("useBaseLibrary – loading placeholders", () => {
  const mockRoute = { name: "TestRoute", meta: {} } as any;

  it("shows the default amount of placeholders while loading all results", async () => {
    const apolloClient = {
      query: vi.fn().mockResolvedValue({
        data: { Entities: { results: [], count: 0, facets: [] } },
      }),
    } as any;
    const { getEntities, setLimit, placeholderEntitiesAmount } =
      useBaseLibrary(apolloClient);
    await setLimit(-1);

    const fetching = getEntities(mockRoute);
    await nextTick();

    expect(placeholderEntitiesAmount.value).toBe(20);
    await fetching;
  });
});

describe("useBaseLibrary – failing and empty responses", () => {
  const route = { name: "TestRoute", meta: {} } as any;
  const answer = (Entities: unknown) => ({ data: { Entities } });

  it("shows an empty list when the backend returns no results", async () => {
    const query = vi
      .fn()
      .mockResolvedValue(answer({ results: [], count: 0, facets: null }));
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);

    expect(library.entities.value).toEqual([]);
    expect(library.totalEntityCount.value).toBe(0);
    expect(library.entitiesLoading.value).toBe(false);
  });

  it.each([
    ["the request fails", () => Promise.reject(new Error("network"))],
    ["the backend answers without a list", async () => answer(null)],
  ])("stops loading and can fetch again after %s", async (_case, failure) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const query = vi
      .fn()
      .mockImplementationOnce(failure)
      .mockResolvedValue(answer({ results: [{ id: "a" }], count: 1 }));
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);
    expect(library.entitiesLoading.value).toBe(false);

    await library.getEntities(route);
    expect(library.entities.value).toEqual([{ id: "a" }]);
  });

  it("does not report a request the app itself cancelled", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    consoleError.mockClear();
    const query = vi
      .fn()
      .mockRejectedValue(new DOMException("Aborted", "AbortError"));
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);

    expect(consoleError).not.toHaveBeenCalled();
    expect(library.entitiesLoading.value).toBe(false);
  });
});

describe("useBaseLibrary – telling a failed load from an empty list", () => {
  const route = { name: "TestRoute", path: "/assets", meta: {} } as any;
  const loaded = {
    data: { Entities: { results: [{ id: "a" }], count: 60, facets: [] } },
  };
  const networkError = new Error("network");

  beforeEach(() => {
    window.sessionStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("reports a failed load and clears it once a later fetch succeeds", async () => {
    const query = vi
      .fn()
      .mockRejectedValueOnce(networkError)
      .mockResolvedValue(loaded);
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);
    expect(library.loadFailed.value).toBe(true);

    await library.getEntities(route);
    expect(library.loadFailed.value).toBe(false);
  });

  it("does not report a request the app itself cancelled", async () => {
    const query = vi
      .fn()
      .mockRejectedValue(new DOMException("Aborted", "AbortError"));
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);

    expect(library.loadFailed.value).toBe(false);
  });

  it("keeps the rows when refreshing the same list fails", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce(loaded)
      .mockRejectedValue(networkError);
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);
    await library.getEntities(route);

    expect(library.loadFailed.value).toBe(true);
    expect(library.entities.value).toEqual([{ id: "a" }]);
  });

  it("drops the rows of the previous page when the next one fails, but keeps the total for the pager", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce(loaded)
      .mockRejectedValue(networkError);
    const library = useBaseLibrary({ query } as any);

    await library.getEntities(route);
    await library.setSkip(2, true);

    expect(library.entities.value).toEqual([]);
    expect(library.totalEntityCount.value).toBe(60);
  });

  it("runs the setup steps that failed along with the list again on the next fetch", async () => {
    const setup = vi.fn().mockRejectedValueOnce(networkError).mockResolvedValue(undefined);
    const query = vi
      .fn()
      .mockRejectedValueOnce(networkError)
      .mockResolvedValue(loaded);
    const library = useBaseLibrary({ query } as any);
    library.enqueuePromise(setup);

    await library.getEntities(route);
    await library.getEntities(route);
    await library.getEntities(route);

    expect(setup).toHaveBeenCalledTimes(2);
  });
});

describe("useBaseLibrary – single entity", () => {
  it("holds the entity it was asked for", async () => {
    const query = vi.fn().mockResolvedValue({ data: { Entity: { id: "a" } } });
    const library = useBaseLibrary({ query } as any);

    await library.getEntityById("asset" as any, "a");

    expect(query.mock.calls[0][0].variables).toEqual({
      id: "a",
      type: "asset",
    });
    expect(library.entities.value).toEqual([{ id: "a" }]);
  });

  it("is empty and no longer loading when the entity can't be fetched", async () => {
    const library = useBaseLibrary({
      query: vi.fn().mockRejectedValue(new Error("403")),
    } as any);
    library.entities.value = [{ id: "previous" }] as any;
    library.entitiesLoading.value = true;

    await library.getEntityById("asset" as any, "a");

    expect(library.entities.value).toEqual([]);
    expect(library.entitiesLoading.value).toBe(false);
  });
});
