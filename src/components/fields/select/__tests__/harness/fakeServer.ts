import { dequal as isEqual } from "dequal";
import { ref, shallowRef } from "vue";

export type FakeEntity = {
  id: string;
  uuid: string;
  type: string;
  intialValues: Record<string, unknown>;
};

export type OptionsRequest = {
  entityType?: string;
  filters: any[];
  sortKey?: string;
  sortAsc?: boolean;
  signal?: AbortSignal;
  limit: number;
};

export const entity = (
  id: string,
  type: string,
  intialValues: Record<string, unknown> | string,
): FakeEntity => ({
  id,
  uuid: id,
  type,
  intialValues:
    typeof intialValues === "string" ? { title: intialValues } : intialValues,
});

const titleOf = (e: FakeEntity) =>
  String(e.intialValues.title ?? e.intialValues.name ?? e.id);

const asList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [value];

const isTypeFilter = (f: any) =>
  f.type === "type" ||
  (f.type === "selection" &&
    asList(f.key).some((k) => String(k).split("|").pop() === "type"));

const keys = (f: any) => asList(f.key).map(String);
const isReverseRelationFilter = (f: any) =>
  keys(f).some((k) => /relations\.[^.]+\.key$/.test(k));
const isIdFilter = (f: any) =>
  !isTypeFilter(f) &&
  !isReverseRelationFilter(f) &&
  (f.type === "id" || keys(f).some((k) => /(^|\|)(identifiers|id)$/.test(k)));

const defaultRespond = (request: OptionsRequest): FakeEntity[] => {
  const typeValues = request.filters
    .filter(isTypeFilter)
    .flatMap((f) => asList(f.value)) as string[];
  const types = typeValues.length
    ? typeValues
    : request.entityType
      ? [request.entityType]
      : [];
  const idFilters = request.filters.filter(isIdFilter);
  const ids = idFilters.flatMap((f) => asList(f.value)) as string[];
  const parents = request.filters
    .filter(isReverseRelationFilter)
    .flatMap((f) => asList(f.value)) as string[];
  const linked = parents.flatMap((p) => server.linked[p] ?? []);
  const terms = request.filters
    .filter(
      (f) =>
        f.type === "text" &&
        f.value &&
        f.value !== "*" &&
        keys(f).some((k) => /(title|name)\.value$/.test(k)),
    )
    .map((f) => String(f.value).toLowerCase());

  return server.entities.filter(
    (e) =>
      (!types.length || types.includes(e.type)) &&
      (!idFilters.length || ids.includes(e.id)) &&
      (!parents.length || linked.includes(e.id)) &&
      terms.every((t) => titleOf(e).toLowerCase().includes(t)),
  );
};

type Pending = { release: () => void };

export const server = {
  entities: [] as FakeEntity[],
  linked: {} as Record<string, string[]>,
  requests: [] as OptionsRequest[],
  respond: defaultRespond as (request: OptionsRequest) => FakeEntity[],
  fail: false,
  hold: false,
  pending: [] as Pending[],
  reset() {
    server.entities = [];
    server.linked = {};
    server.requests = [];
    server.respond = defaultRespond;
    server.fail = false;
    server.hold = false;
    server.pending = [];
  },
  releaseAll() {
    const pending = server.pending.splice(0);
    pending.forEach((p) => p.release());
  },
  async drain() {
    for (let i = 0; i < 10 && server.pending.length; i++) {
      server.releaseAll();
      await new Promise((r) => setTimeout(r, 0));
    }
  },
  last(): OptionsRequest | undefined {
    return server.requests[server.requests.length - 1];
  },
};

export const useFakeBaseLibrary = () => {
  const entities = shallowRef<FakeEntity[]>([]);
  const state: {
    filters: any[];
    entityType?: string;
    sortKey?: string;
    sortAsc?: boolean;
    limit: number;
  } = { filters: [], limit: 20 };

  const loading = ref(false);
  let queued = false;

  const getEntities = async (
    _route?: unknown,
    signal?: AbortSignal,
  ): Promise<void> => {
    if (loading.value && !signal) {
      queued = true;
      return;
    }
    loading.value = true;
    try {
      await fetchOnce(signal);
    } finally {
      loading.value = false;
    }
    if (queued && !signal?.aborted) {
      queued = false;
      await getEntities(_route);
    }
  };

  const fetchOnce = async (signal?: AbortSignal) => {
    const request: OptionsRequest = {
      entityType: state.entityType,
      filters: JSON.parse(JSON.stringify(state.filters ?? [])),
      sortKey: state.sortKey,
      sortAsc: state.sortAsc,
      signal,
      limit: state.limit,
    };
    server.requests.push(request);
    if (server.hold)
      await new Promise<void>((release) => server.pending.push({ release }));
    else await Promise.resolve();
    if (signal?.aborted) return;
    if (server.fail) throw new Error("options request failed");
    const results = server.respond(request).slice(0, request.limit);
    if (!isEqual(entities.value, results)) entities.value = results;
  };

  const known = {
    entities,
    totalEntityCount: ref(0),
    entitiesLoading: loading,
    getEntities,
    setAdvancedFilters: (filters: any[]) => (state.filters = filters),
    setEntityType: (type: string) => {
      state.entityType = type;
      state.sortKey = undefined;
    },
    setSortKey: (key: string) => (state.sortKey = key),
    setSortOrder: (asc: boolean) => (state.sortAsc = asc),
    setLimit: async (limit: number) => {
      state.limit = limit;
    },
    setIsSearchLibrary: () => undefined,
    setsearchInputType: () => undefined,
  };
  return new Proxy(known as Record<string, unknown>, {
    get: (target, key: string) =>
      key in target ? target[key] : () => undefined,
  });
};
