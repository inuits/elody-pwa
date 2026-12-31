import type { ApolloClient } from "@apollo/client/core";
import type { RouteLocationNormalizedLoaded } from "vue-router";
import { dequal as isEqual } from "dequal";
import { SearchInputType } from "@/generated-types/queries";
import {
  Entitytyping,
  type AdvancedFilterInput,
  type Entity,
  type GetEntitiesQueryVariables,
  GetEntityByIdDocument,
  type GetEntityByIdQueryVariables,
  BaseLibraryModes,
} from "@/generated-types/queries";
import { useEditMode } from "@/composables/useEdit";
import { asString } from "@/helpers";
import type { PanelLibraryData } from "@/generated-types/queries";
import {
  ref,
  shallowRef,
  shallowReactive,
  watch,
  inject,
  onScopeDispose,
  type Ref,
} from "vue";
import { useStateManagement } from "@/composables/useStateManagement";
import { useI18n } from "vue-i18n";
import { isAbortError } from "@/helpers";
import { useImport } from "@/composables/useImport";
import { sortEntitiesByIntialValue } from "@/utils/sortEntitiesByIntialValue";

const isForbidden = (error: any): boolean =>
  (error?.graphQLErrors ?? []).some(
    (graphQLError: any) =>
      Number(
        graphQLError.extensions?.response?.status ||
          graphQLError.extensions?.statusCode,
      ) === 403,
  );

const registeredLibraryData = shallowReactive<
  Record<string, { count: Ref<number>; fetchSequence: Ref<number> }>
>({});

export const getLibraryDataValue = (
  config: PanelLibraryData | null | undefined,
): number | undefined => {
  if (config?.dataKey !== "count") return undefined;
  const library = registeredLibraryData[config.queryName];
  if (!library || library.fetchSequence.value === 0) return undefined;
  return library.count.value;
};

export const registerLibraryDataCount = (
  key: string,
  count: number,
): (() => void) => {
  if (registeredLibraryData[key]) return () => {};
  const entry = { count: ref(count), fetchSequence: ref(1) };
  registeredLibraryData[key] = entry;
  return () => {
    if (registeredLibraryData[key] === entry)
      delete registeredLibraryData[key];
  };
};

export const useBaseLibrary = (
  apolloClient: ApolloClient<any>,
  shouldUseStateForRoute: boolean = true,
  baseLibraryMode: BaseLibraryModes = BaseLibraryModes.NormalBaseLibrary,
  libraryDataKey?: string,
) => {
  let entityType: Entitytyping = Entitytyping.BaseEntity;
  let _route: RouteLocationNormalizedLoaded | undefined;
  const config: any = inject("config");
  const entities = shallowRef<Entity[]>([]);
  let localSortKey: string | undefined;
  const facets = shallowRef<any>([]);
  const placeholderEntities = shallowRef<Entity[]>([]);
  const placeholderEntitiesAmount = ref<number>(0);
  const entitiesLoading = ref<boolean>(false);
  const accessDenied = ref<boolean>(false);
  const loadFailed = ref<boolean>(false);
  const isSearchLibrary = ref<boolean>(false);
  const parentEntityId = ref<string>();
  const manipulateQuery = ref<boolean>(false);
  const manipulationQuery = ref<object>();
  const promiseQueue = ref<((entityType: Entitytyping) => Promise<void>)[]>([]);
  const totalEntityCount = ref<number>(0);
  const fetchSequence = ref<number>(0);
  const exactTotalCount = ref<number | null>(null);
  const exactCountLoading = ref<boolean>(false);
  let listingGeneration = 0;
  const { locale } = useI18n();
  const { getStateForRoute, updateStateForRoute } = useStateManagement();

  const getDefaultQueryVariables = (): GetEntitiesQueryVariables => ({
    type: Entitytyping.BaseEntity,
    limit: 20,
    skip: 1,
    searchValue: {
      value: "",
      isAsc: undefined,
      key: "title",
      order_by: "",
    },
    advancedSearchValue: [],
    advancedFilterInputs: [],
    searchInputType: SearchInputType.AdvancedInputType,
    userUuid: "", // TODO: refactor needed
    preferredLanguage: config.features.supportsMultilingualMetadataEditing
      ? locale.value
      : undefined,
  });
  let queryVariables: GetEntitiesQueryVariables = getDefaultQueryVariables();
  let hasPendingFetch = false;
  let pendingFetchRoute: RouteLocationNormalizedLoaded | undefined;
  let requestInFlight:
    | { controller: AbortController; variables: GetEntitiesQueryVariables }
    | undefined;
  let loadedList:
    | { path?: string; variables: GetEntitiesQueryVariables }
    | undefined;

  const setManipulationOfQuery = (
    manipulate: boolean,
    manipulation: object,
  ) => {
    manipulateQuery.value = manipulate;
    manipulationQuery.value = manipulation;
  };

  const setParentEntityIdentifiers = (identifiers: string[]) => {
    queryVariables.userUuid = identifiers[0];
  };

  const setLocalSortKey = (key: string | undefined) => {
    localSortKey = key || undefined;
  };

  const setParentEntityId = (identifier: string | undefined) => {
    parentEntityId.value = identifier;
  };

  const setIsSearchLibrary = (searchLibrary: boolean): void => {
    isSearchLibrary.value = searchLibrary;
  };

  const setEntityType = (type: Entitytyping): void => {
    entityType = type;
    queryVariables.type = type;
    updateSearchValue();
  };

  const setLocale = async (locale: string) => {
    queryVariables.preferredLanguage = locale;
    if (shouldUseStateForRoute) updateStateForRoute(_route, { queryVariables });
    return true;
  };

  const updateSearchValue = () => {
    const state = getStateForRoute(_route);
    queryVariables.searchValue = {
      value: "",
      isAsc: undefined,
      key: "title",
      order_by: "",
      ...(state?.queryVariables?.searchValue || {}),
    };
  };

  const setsearchInputType = (searchInputType: SearchInputType): void => {
    queryVariables.searchInputType = searchInputType;
  };

  const setAdvancedFilters = async (
    filters: AdvancedFilterInput[],
    stateSaved: boolean = false,
    forceFetch: boolean = false,
    route?: RouteLocationNormalizedLoaded,
  ): Promise<void> => {
    if (route) {
      const useEditHelper = useEditMode(asString(route.params.id));
      if (
        filters === queryVariables.advancedFilterInputs &&
        !useEditHelper.isSaved.value
      )
        return;
      _route = route;
      const storedState = getStateForRoute(_route, true);
      if (storedState?.queryVariables) {
        queryVariables.searchValue = {
          ...queryVariables.searchValue,
          ...(storedState.queryVariables.searchValue || {}),
        };
      }
      queryVariables.skip = storedState?.queryVariables?.skip || 1;
    }

    queryVariables.advancedFilterInputs = [];
    queryVariables.advancedFilterInputs = filters;
    if (stateSaved) queryVariables.skip = 1;

    if (shouldUseStateForRoute) updateStateForRoute(_route, { queryVariables });
    if (forceFetch && _route !== undefined) {
      cancelOutdatedRequest();
      await getEntities(_route);
    }
  };

  const cancelOutdatedRequest = () => {
    if (!requestInFlight) return;
    const currentVariables = snapshotVariables(
      getStoredQueryVariables(_route) ?? queryVariables,
    );
    if (isEqual(requestInFlight.variables, currentVariables)) return;
    requestInFlight.controller.abort();
    requestInFlight = undefined;
    entitiesLoading.value = false;
  };

  const setSkip = async (
    skip: number,
    forceFetch: boolean = false,
  ): Promise<void> => {
    queryVariables.skip = skip;
    if (shouldUseStateForRoute) updateStateForRoute(_route, { queryVariables });
    if (forceFetch && _route !== undefined) await getEntities(_route);
  };

  const setLimit = async (
    limit: number,
    forceFetch: boolean = false,
  ): Promise<void> => {
    queryVariables.limit = limit;
    if (shouldUseStateForRoute) updateStateForRoute(_route, { queryVariables });
    if (forceFetch && _route !== undefined) await getEntities(_route);
  };

  const setSortKey = async (
    sortKey: string,
    forceFetch: boolean = false,
  ): Promise<void> => {
    queryVariables.searchValue = {
      ...queryVariables.searchValue,
      order_by: sortKey,
    };

    if (shouldUseStateForRoute)
      updateStateForRoute(_route, { queryVariables: { ...queryVariables } });
    if (forceFetch && _route !== undefined) await getEntities(_route);
  };

  const setSortOrder = async (
    isAsc: boolean,
    forceFetch: boolean = false,
  ): Promise<void> => {
    queryVariables.searchValue.isAsc = isAsc;

    if (shouldUseStateForRoute) updateStateForRoute(_route, { queryVariables });
    if (forceFetch && _route !== undefined) await getEntities(_route);
  };

  const enqueuePromise = (
    promise: (entityType: Entitytyping) => Promise<void>,
  ) => {
    // Dedupe by reference identity, not by `promise.name`: minification mangles
    // function names and can collapse distinct promises (e.g. advancedFilters)
    // onto the same short name, which made them get wrongly skipped here.
    if (promise && !promiseQueue.value.includes(promise))
      promiseQueue.value.push(promise);
  };

  const fetchAllPromises = async () => {
    const promises = [...promiseQueue.value];
    const results = await Promise.allSettled(
      promises.map((promise) => promise(entityType)),
    );
    while (promiseQueue.value.length > 0) promiseQueue.value.shift();
    results.forEach((result) => {
      if (result.status === "rejected")
        console.error("Failed to load list setup:", result.reason);
    });
    return promises.filter((_, index) => results[index].status === "rejected");
  };

  const determineEntitiesQuery = async (
    route: RouteLocationNormalizedLoaded,
    manipulationQueryDocument: string | undefined,
  ): Promise<any> => {
    if (manipulationQueryDocument) return manipulationQueryDocument;
    const { loadDocument } = useImport();
    if (isSearchLibrary.value) return await loadDocument("GetEntities");
    try {
      const query = route!.meta!.queries!.getEntities;
      return await loadDocument(query);
    } catch {
      return await loadDocument("GetEntities");
    }
  };

  const getStoredQueryVariables = (
    route: RouteLocationNormalizedLoaded | undefined,
  ): GetEntitiesQueryVariables | undefined =>
    (shouldUseStateForRoute &&
      route?.name !== "SingleEntity" &&
      getStateForRoute(route)?.queryVariables) ||
    undefined;

  const snapshotVariables = (variables: GetEntitiesQueryVariables) =>
    JSON.parse(JSON.stringify(variables));

  const getEntities = async (
    route: RouteLocationNormalizedLoaded | undefined,
    signal?: AbortSignal,
    limitForEntityPicker?: number,
  ): Promise<Entity[] | void> => {
    if (entitiesLoading.value && !signal) {
      if (!limitForEntityPicker) {
        hasPendingFetch = true;
        pendingFetchRoute = route;
      }
      return;
    }
    entitiesLoading.value = true;
    listingGeneration += 1;
    const generation = listingGeneration;
    const controller = new AbortController();
    signal?.addEventListener("abort", () => controller.abort());
    exactTotalCount.value = null;
    exactCountLoading.value = false;

    const failedPromises = await fetchAllPromises();

    _route = route;
    let variables = getStoredQueryVariables(_route);
    if (variables) queryVariables = variables;
    else if (shouldUseStateForRoute)
      updateStateForRoute(_route, { queryVariables });
    if (!variables) variables = queryVariables;
    if (limitForEntityPicker)
      variables = {
        ...snapshotVariables(variables),
        limit: limitForEntityPicker,
      };
    let sentVariables: GetEntitiesQueryVariables | undefined;

    try {
      const entitiesQuery = await determineEntitiesQuery(
        _route,
        manipulationQuery.value?.document,
      );
      controller.signal.throwIfAborted();
      sentVariables = snapshotVariables(variables);
      requestInFlight = { controller, variables: sentVariables };
      const result = await apolloClient.query({
        query: entitiesQuery,
        variables,
        fetchPolicy: "no-cache",
        notifyOnNetworkStatusChange: true,
        context: {
          headers: { "X-Parent-Entity-Id": parentEntityId.value ?? "" },
          locallyHandledStatusCodes: parentEntityId.value ? [403] : [],
          fetchOptions: {
            signal: controller.signal,
          },
        },
      });

      const fetchedEntities =
        result.data.Entities || result.data.EntitiesHistory;
      if (limitForEntityPicker) return fetchedEntities;

      accessDenied.value = false;
      loadFailed.value = false;
      totalEntityCount.value = fetchedEntities?.count || 0;
      facets.value = fetchedEntities.facets || [];
      loadedList = { path: _route?.path, variables: sentVariables };
      fetchSequence.value += 1;
      const fetchedResults = (fetchedEntities?.results ?? []) as Entity[];
      const results = localSortKey
        ? sortEntitiesByIntialValue(fetchedResults, localSortKey)
        : (fetchedEntities?.results as Entity[]);
      if (!isEqual(entities.value, results)) {
        entities.value = results;
      }
      if (shouldUseStateForRoute) {
        updateStateForRoute(_route, {
          entityCountOnPage: fetchedEntities.results.length,
          totalEntityCount: fetchedEntities.count,
        });
      }
    } catch (error: any) {
      if (parentEntityId.value && isForbidden(error)) {
        accessDenied.value = true;
        loadFailed.value = false;
        entities.value = [];
        totalEntityCount.value = 0;
      } else if (!isAbortError(error)) {
        console.error("Failed to get entities:", error);
        if (generation === listingGeneration && !limitForEntityPicker) {
          loadFailed.value = true;
          failedPromises.forEach(enqueuePromise);
          // Rows of another page, filter or route don't belong under this list.
          // The total stays: dropping it sends the pager back to page 1.
          const isSameList = isEqual(loadedList, {
            path: _route?.path,
            variables: sentVariables,
          });
          if (!isSameList) entities.value = [];
        }
      }
    } finally {
      if (requestInFlight?.controller === controller) requestInFlight = undefined;
      if (generation === listingGeneration) entitiesLoading.value = false;
    }

    if (hasPendingFetch && !controller.signal.aborted) {
      hasPendingFetch = false;
      const nextRoute = pendingFetchRoute ?? route;
      pendingFetchRoute = undefined;
      const pendingVariables = snapshotVariables(
        getStoredQueryVariables(nextRoute) ?? queryVariables,
      );
      if (!sentVariables || !isEqual(sentVariables, pendingVariables))
        await getEntities(nextRoute);
    }
  };

  const getQueryVariables = (): GetEntitiesQueryVariables =>
    snapshotVariables(getStoredQueryVariables(_route) ?? queryVariables);

  const fetchEntitiesWithVariables = async (
    variables: GetEntitiesQueryVariables,
    route: RouteLocationNormalizedLoaded = _route!,
  ): Promise<{ results: Entity[]; count: number }> => {
    const entitiesQuery = await determineEntitiesQuery(
      route,
      manipulationQuery.value?.document,
    );
    const result = await apolloClient.query({
      query: entitiesQuery,
      variables,
      fetchPolicy: "no-cache",
      context: {
        headers: { "X-Parent-Entity-Id": parentEntityId.value ?? "" },
      },
    });
    const fetchedEntities =
      result.data.Entities || result.data.EntitiesHistory;
    return {
      results: (fetchedEntities?.results ?? []) as Entity[],
      count: fetchedEntities?.count ?? 0,
    };
  };

  const revealExactCount = async (): Promise<void> => {
    const { loadDocument } = useImport();
    const variables = getStoredQueryVariables(_route) ?? queryVariables;
    const generation = listingGeneration;

    exactCountLoading.value = true;
    try {
      const result = await apolloClient.query({
        query: await loadDocument("GetEntitiesCount"),
        variables: { ...variables, exactCount: true, limit: 1 },
        fetchPolicy: "no-cache",
      });
      if (generation !== listingGeneration) return;
      exactTotalCount.value = result.data?.Entities?.count ?? null;
    } catch (error: any) {
      console.error("Failed to fetch exact count:", error);
    } finally {
      if (generation === listingGeneration) exactCountLoading.value = false;
    }
  };

  const getEntityById = async (
    entityType: Entitytyping,
    id: string,
  ): Promise<void> => {
    const variables: GetEntityByIdQueryVariables = {
      id: id,
      type: entityType,
    };
    await apolloClient
      .query({
        query: GetEntityByIdDocument,
        variables: variables,
        fetchPolicy: "no-cache",
        notifyOnNetworkStatusChange: true,
      })
      .then((result) => {
        const entity = result.data.Entity;
        entities.value.push(entity);
        entitiesLoading.value = false;
      })
      .catch(() => {
        entities.value = [];
        entitiesLoading.value = false;
      });
  };

  watch(
    () => entitiesLoading.value,
    () => {
      if (entitiesLoading.value) {
        let placeholderAmount = 20;
        const { limit } = queryVariables;
        if (limit && limit > 0) placeholderAmount = limit;
        if (baseLibraryMode === BaseLibraryModes.BasicBaseLibrary) {
          placeholderAmount = 1;
          const entityCountOnPage = getStateForRoute(_route)?.entityCountOnPage;
          if (entityCountOnPage !== undefined)
            placeholderAmount = entityCountOnPage;
        }
        placeholderEntitiesAmount.value =
          placeholderAmount > 20 ? 20 : placeholderAmount;
      } else {
        placeholderEntitiesAmount.value = 1;
      }
    },
  );

  if (libraryDataKey) {
    registeredLibraryData[libraryDataKey] = {
      count: totalEntityCount,
      fetchSequence,
    };
    onScopeDispose(() => delete registeredLibraryData[libraryDataKey]);
  }

  const resetQueryVariablesForNewPath = () => {
    const state = getStateForRoute(_route, true);
    const newVariables = Object.assign(
      getDefaultQueryVariables(),
      state?.queryVariables || {},
    );
    queryVariables = newVariables;
  };

  return {
    enqueuePromise,
    entities,
    facets,
    placeholderEntities,
    placeholderEntitiesAmount,
    entitiesLoading,
    accessDenied,
    loadFailed,
    fetchAllPromises,
    getEntities,
    getEntityById,
    getQueryVariables,
    fetchEntitiesWithVariables,
    manipulationQuery,
    setAdvancedFilters,
    setEntityType,
    setIsSearchLibrary,
    setLimit,
    setManipulationOfQuery,
    setParentEntityIdentifiers,
    setParentEntityId,
    setLocalSortKey,
    setsearchInputType,
    setSkip,
    setSortKey,
    setSortOrder,
    setLocale,
    resetQueryVariablesForNewPath,
    totalEntityCount,
    fetchSequence,
    exactTotalCount,
    exactCountLoading,
    revealExactCount,
  };
};
