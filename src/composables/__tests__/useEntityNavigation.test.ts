import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import {
  useEntityNavigation,
  type NavigationPaging,
} from "@/composables/useEntityNavigation";
import type { Entity } from "@/generated-types/queries";

vi.mock("@/helpers", () => ({
  getEntityPageRoute: (entity: any, listItemRouteName: string) => ({
    name: listItemRouteName,
    params: { id: entity.id, type: entity.type },
  }),
}));

const makeEntity = (id: string, type = "asset") =>
  ({ id, type }) as unknown as Entity;

const makeEntities = (...ids: string[]) => ids.map((id) => makeEntity(id));

const makePaging = (
  page: { skip: number; limit: number; total: number },
  pages: Record<number, Entity[]> = {},
) => {
  const state = { ...page };
  const fetchPage = vi.fn(async (skip: number) => {
    const results = pages[skip] ?? [];
    if (results.length) state.skip = skip;
    return results;
  });
  const paging: NavigationPaging = { getPage: () => state, fetchPage };
  return { paging, fetchPage, state };
};

describe("useEntityNavigation", () => {
  beforeEach(() => {
    const { setNavigationEntities } = useEntityNavigation();
    setNavigationEntities(undefined, "");
  });

  it("has no navigation entities before any list is cached", () => {
    const { hasNavigationEntities } = useEntityNavigation();

    expect(hasNavigationEntities()).toBe(false);
  });

  it("reports navigation entities once a list is cached", () => {
    const { setNavigationEntities, hasNavigationEntities } =
      useEntityNavigation();

    setNavigationEntities(ref([makeEntity("1")]), "SingleEntity");

    expect(hasNavigationEntities()).toBe(true);
  });

  it("cannot step when no list is cached", () => {
    const { canStep } = useEntityNavigation();

    expect(canStep("1", -1)).toBe(false);
    expect(canStep("1", 1)).toBe(false);
  });

  it("steps to the next entity on the same page", async () => {
    const { setNavigationEntities, step } = useEntityNavigation();
    setNavigationEntities(ref(makeEntities("1", "2", "3")), "SingleEntity");

    expect(await step("1", 1)).toEqual(makeEntity("2"));
  });

  it("steps to the previous entity on the same page", async () => {
    const { setNavigationEntities, step } = useEntityNavigation();
    setNavigationEntities(ref(makeEntities("1", "2", "3")), "SingleEntity");

    expect(await step("2", -1)).toEqual(makeEntity("1"));
  });

  it("cannot step past either end of a list without paging", () => {
    const { setNavigationEntities, canStep } = useEntityNavigation();
    setNavigationEntities(ref(makeEntities("1", "2")), "SingleEntity");

    expect(canStep("1", -1)).toBe(false);
    expect(canStep("2", 1)).toBe(false);
  });

  it("cannot step from an id that is not in the cached list", () => {
    const { setNavigationEntities, canStep } = useEntityNavigation();
    setNavigationEntities(ref(makeEntities("1", "2")), "SingleEntity");

    expect(canStep("unknown", 1)).toBe(false);
    expect(canStep("unknown", -1)).toBe(false);
  });

  it("reflects live updates to the underlying entities ref", async () => {
    const { setNavigationEntities, step } = useEntityNavigation();
    const entities = ref(makeEntities("1", "2"));
    setNavigationEntities(entities, "SingleEntity");

    entities.value = makeEntities("1", "2", "3");

    expect(await step("2", 1)).toEqual(makeEntity("3"));
  });

  it("builds a navigation route for an entity using the cached list item route name", () => {
    const { setNavigationEntities, getNavigationRoute } = useEntityNavigation();
    setNavigationEntities(ref([]), "SingleEntity");

    expect(getNavigationRoute(makeEntity("5"))).toEqual({
      name: "SingleEntity",
      params: { id: "5", type: "asset" },
    });
  });

  it("gives the current entity's 1-based position in the cached list", () => {
    const { setNavigationEntities, getPosition } = useEntityNavigation();
    setNavigationEntities(ref(makeEntities("1", "2", "3")), "SingleEntity");

    expect(getPosition("2")).toEqual({ index: 2, total: 3 });
    expect(getPosition("9")).toBeUndefined();
  });

  describe("with paging", () => {
    it("gives the position within the whole result set", () => {
      const { setNavigationEntities, getPosition } = useEntityNavigation();
      const { paging } = makePaging({ skip: 2, limit: 2, total: 5 });
      setNavigationEntities(
        ref(makeEntities("3", "4")),
        "SingleEntity",
        paging,
      );

      expect(getPosition("4")).toEqual({ index: 4, total: 5 });
    });

    it("shows a capped total with a plus", () => {
      const { setNavigationEntities, getPosition } = useEntityNavigation();
      const { paging } = makePaging({ skip: 1, limit: 2, total: 1001 });
      setNavigationEntities(
        ref(makeEntities("1", "2")),
        "SingleEntity",
        paging,
      );

      expect(getPosition("1")).toEqual({ index: 1, total: "1000+" });
    });

    it("can step forward from the last entity of a page when more results exist", () => {
      const { setNavigationEntities, canStep } = useEntityNavigation();
      const { paging } = makePaging({ skip: 1, limit: 2, total: 3 });
      setNavigationEntities(
        ref(makeEntities("1", "2")),
        "SingleEntity",
        paging,
      );

      expect(canStep("2", 1)).toBe(true);
    });

    it("cannot step forward from the last entity of the last page", () => {
      const { setNavigationEntities, canStep } = useEntityNavigation();
      const { paging } = makePaging({ skip: 2, limit: 2, total: 3 });
      setNavigationEntities(ref(makeEntities("3")), "SingleEntity", paging);

      expect(canStep("3", 1)).toBe(false);
    });

    it("can step back from the first entity of a later page", () => {
      const { setNavigationEntities, canStep } = useEntityNavigation();
      const { paging } = makePaging({ skip: 2, limit: 2, total: 3 });
      setNavigationEntities(ref(makeEntities("3")), "SingleEntity", paging);

      expect(canStep("3", -1)).toBe(true);
    });

    it("loads the next page and returns its first entity", async () => {
      const { setNavigationEntities, step, getPosition } =
        useEntityNavigation();
      const { paging, fetchPage } = makePaging(
        { skip: 1, limit: 2, total: 3 },
        { 2: makeEntities("3") },
      );
      setNavigationEntities(
        ref(makeEntities("1", "2")),
        "SingleEntity",
        paging,
      );

      expect(await step("2", 1)).toEqual(makeEntity("3"));
      expect(fetchPage).toHaveBeenCalledWith(2);
      expect(getPosition("3")).toEqual({ index: 3, total: 3 });
    });

    it("loads the previous page and returns its last entity", async () => {
      const { setNavigationEntities, step, getPosition } =
        useEntityNavigation();
      const { paging, fetchPage } = makePaging(
        { skip: 2, limit: 2, total: 3 },
        { 1: makeEntities("1", "2") },
      );
      setNavigationEntities(ref(makeEntities("3")), "SingleEntity", paging);

      expect(await step("3", -1)).toEqual(makeEntity("2"));
      expect(fetchPage).toHaveBeenCalledWith(1);
      expect(getPosition("2")).toEqual({ index: 2, total: 3 });
    });

    it("stays on the current page when the fetched page is empty", async () => {
      const { setNavigationEntities, step, getPosition } =
        useEntityNavigation();
      const { paging } = makePaging({ skip: 1, limit: 2, total: 3 });
      setNavigationEntities(
        ref(makeEntities("1", "2")),
        "SingleEntity",
        paging,
      );

      expect(await step("2", 1)).toBeUndefined();
      expect(getPosition("2")).toEqual({ index: 2, total: 3 });
    });

    it("fetches a page only once when stepping twice at the same time", async () => {
      const { setNavigationEntities, step } = useEntityNavigation();
      const { paging, fetchPage } = makePaging(
        { skip: 1, limit: 2, total: 3 },
        { 2: makeEntities("3") },
      );
      setNavigationEntities(
        ref(makeEntities("1", "2")),
        "SingleEntity",
        paging,
      );

      await Promise.all([step("2", 1), step("2", 1)]);

      expect(fetchPage).toHaveBeenCalledTimes(1);
    });
  });
});
