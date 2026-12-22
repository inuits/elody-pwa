import type { DamsIcons, Entitytyping } from "@/generated-types/queries";
import type { TranslationEntry } from "@/composables/useMultilingualField";
import {
  type AdvancedFilterInput,
  AdvancedFilterTypes,
  type Entity,
  GetEntitiesDocument,
  type GetEntitiesQueryVariables,
  SearchInputType,
} from "@/generated-types/queries";
import { apolloClient } from "@/main";
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import {
  getChildrenOfHomeRoutes,
  getTitleOrNameFromEntity,
  getMappedSlug,
  extractValueFromObject,
  getTranslatedMessage,
} from "@/helpers";
import { currentLocale } from "@/helpers";

export interface BaseRoute {
  id: string;
  overviewPage: string;
}

export interface VisitedRoute extends BaseRoute {
  routeName: string;
  icon?: DamsIcons;
  path?: string;
}
export interface BreadcrumbRoute extends BaseRoute {
  title: string | TranslationEntry[];
  type: string;
  routeName?: string;
}
export type RouteBreadcrumbConfig = {
  current?: boolean;
  entity?: boolean;
  routeName?: string;
  pillLabel?: string;
  title?: string | { type?: string; key?: string };
  overviewPage?: string;
  entityType?: string;
  relation?: string;
};

export type RootRoute = {
  rootId: string;
  rootRouteIds: string[];
  rootTypes: string[];
  rootTitle: string | TranslationEntry[];
  typePillLabel: any;
};

const rootRoute = ref<RootRoute>({});
const breadcrumbRoutes = ref<BreadcrumbRoute[]>([]);
const breadcrumbPathFinished = ref<boolean>(false);

const useBreadcrumbs = (config: any) => {
  const homeRoutes = getChildrenOfHomeRoutes(config);
  const previousRoute = computed<BreadcrumbRoute | undefined>(
    () => breadcrumbRoutes.value[breadcrumbRoutes.value.length - 1],
  );

  const getRouteBreadcrumbsOfEntity = (
    entitytype: Entitytyping | string,
  ): any => {
    const entityRoute = homeRoutes.filter(
      (item: any) =>
        item.meta.entityType?.toLowerCase() === entitytype.toLowerCase() ||
        item.meta.slug?.toLowerCase() === entitytype.toLowerCase(),
    )[0];
    if (!entityRoute) return;
    return entityRoute.meta.breadcrumbs;
  };

  const iterateOverBreadcrumbs = async (
    parentId: string[],
    routeBreadcrumbs: any,
    modifyBreadcrumbRoutesArray: boolean,
    entity: Entity | undefined = undefined,
  ) => {
    let entities: Entity[] = [];
    for (const index in routeBreadcrumbs) {
      if (routeBreadcrumbs[index].overviewPage && modifyBreadcrumbRoutesArray) {
        addOverviewPageToBreadcrumb(routeBreadcrumbs);
        break;
      }
      const entityType = routeBreadcrumbs[index].entityType;
      const relation = routeBreadcrumbs[index].relation;
      const key = routeBreadcrumbs[index].key;
      entities = await fetchRelationsBasedOnEntityType(
        createFilters(parentId, entityType, relation, key, entity),
      );
      if (entities.length > 0 && modifyBreadcrumbRoutesArray) {
        const idOfParent = entities[0].id;
        if (
          idOfParent === getRootRouteId() ||
          breadcrumbRoutes.value.filter((item) => item.id === idOfParent)
            .length > 0
        ) {
          addOverviewPageToBreadcrumb(routeBreadcrumbs);
          entities = undefined;
        } else
          breadcrumbRoutes.value.unshift({
            id: idOfParent,
            type: entityType,
            title: getTitleOrNameFromEntity(entities[0]),
          });
        break;
      }
    }
    return entities ? entities[0] : undefined;
  };

  const addOverviewPageToBreadcrumb = (routeBreadcrumbs: any) => {
    const routeBreadcrumbsWithOverviewPage =
      routeBreadcrumbs[routeBreadcrumbs.length - 1];
    breadcrumbRoutes.value.unshift({
      title:
        routeBreadcrumbsWithOverviewPage.title ??
        routeBreadcrumbsWithOverviewPage.overviewPage,
      overviewPage: routeBreadcrumbsWithOverviewPage.overviewPage,
    });
    breadcrumbPathFinished.value = true;
  };

  const addTitleToBreadcrumb = (title: string) => {
    breadcrumbRoutes.value[0].title = title;
  };

  const determineBreadcrumbsForEntity = async (
    entity: Entity,
  ): Promise<void> => {
    clearBreadcrumbPath();
    setRootRoute(
      entity.id,
      getTitleOrNameFromEntity(entity),
      entity.intialValues?.typePillLabel,
      entity,
    );
    let current: Entity | undefined = entity;
    do {
      const routeBreadcrumbs = getRouteBreadcrumbsOfEntity(
        getMappedSlug(current),
      );
      if (!routeBreadcrumbs) break;
      current = await iterateOverBreadcrumbs(
        [current.id],
        routeBreadcrumbs,
        true,
        current,
      );
    } while (current);
  };

  const findEntityByType = (
    entities: Entity[],
    type: string,
  ): Entity | undefined => {
    const wanted = type.toLowerCase();
    return (
      entities.find((entity) => entity.type?.toLowerCase() === wanted) ??
      entities.find((entity) => entity.type?.toLowerCase().startsWith(wanted))
    );
  };

  const setCurrentCrumbFromRouteConfig = (
    currentConfig: RouteBreadcrumbConfig | undefined,
    primaryEntity: Entity,
    relatedEntities: Entity[],
  ) => {
    const configuredTitle = currentConfig?.title;
    const titleEntity =
      (typeof configuredTitle === "object" &&
        configuredTitle?.type &&
        findEntityByType(relatedEntities, configuredTitle.type)) ||
      primaryEntity;
    const title =
      typeof configuredTitle === "string"
        ? configuredTitle
        : (configuredTitle?.key &&
            (titleEntity as any)?.intialValues?.[configuredTitle.key]) ||
          getTitleOrNameFromEntity(primaryEntity);

    const pill = currentConfig?.pillLabel
      ? {
          formatter: "pill",
          label: getTranslatedMessage(currentConfig.pillLabel),
          translationKey: getTranslatedMessage(currentConfig.pillLabel),
        }
      : typeof configuredTitle === "string"
        ? undefined
        : primaryEntity.intialValues?.typePillLabel;

    setRootRoute(primaryEntity.id, title, pill, primaryEntity);
  };

  const determineBreadcrumbsFromRouteConfig = async (
    breadcrumbsConfig: RouteBreadcrumbConfig[],
    primaryEntity: Entity,
    relatedEntities: Entity[] = [primaryEntity],
  ): Promise<void> => {
    clearBreadcrumbPath();
    setCurrentCrumbFromRouteConfig(
      breadcrumbsConfig.find((entry) => entry?.current),
      primaryEntity,
      relatedEntities,
    );
    const entityConfig = breadcrumbsConfig.find((entry) => entry?.entity);

    let routeBreadcrumbs: any = breadcrumbsConfig.filter(
      (entry) => !entry?.current && !entry?.entity,
    );
    if (!routeBreadcrumbs.length && entityConfig)
      routeBreadcrumbs = getRouteBreadcrumbsOfEntity(
        getMappedSlug(primaryEntity),
      );

    let parentEntity: Entity | undefined = primaryEntity;
    while (routeBreadcrumbs?.length && parentEntity) {
      parentEntity = await iterateOverBreadcrumbs(
        [parentEntity.id],
        routeBreadcrumbs,
        true,
        parentEntity,
      );
      if (!parentEntity) break;
      routeBreadcrumbs = getRouteBreadcrumbsOfEntity(
        getMappedSlug(parentEntity),
      );
    }

    if (!entityConfig) return;
    breadcrumbRoutes.value = [
      ...breadcrumbRoutes.value.map((crumb) =>
        crumb.id ? { ...crumb, routeName: entityConfig.routeName } : crumb,
      ),
      {
        id: primaryEntity.id,
        type: primaryEntity.type,
        title: getTitleOrNameFromEntity(primaryEntity),
        routeName: entityConfig.routeName,
      } as BreadcrumbRoute,
    ];
  };

  const getFullBreadcrumbPath = (): BreadcrumbRoute[] => {
    return breadcrumbRoutes.value;
  };

  const clearBreadcrumbPath = (): void => {
    breadcrumbRoutes.value = [];
    breadcrumbPathFinished.value = false;
  };

  const clearBreadcrumbPathAndAddOverviewPage = (title: string): void => {
    setRootRoute(undefined, title);
    clearBreadcrumbPath();
  };

  const setRootRoute = (
    id: string,
    title: string,
    typePillLabel: any = undefined,
    entity: Entity | undefined = undefined,
  ): void => {
    rootRoute.value.rootId = id;
    rootRoute.value.rootRouteIds = [
      id,
      entity?.uuid,
      entity?.intialValues?.slug,
    ].filter(Boolean) as string[];
    rootRoute.value.rootTypes = [entity?.type, entity?.__typename].filter(
      Boolean,
    ) as string[];
    rootRoute.value.rootTitle = title;
    rootRoute.value.typePillLabel = typePillLabel;
  };

  const getRootRouteId = (): string => {
    return rootRoute.value.rootId;
  };

  const createFilters = (
    parentId: string[],
    entityTypes: Entitytyping | Entitytyping[],
    relation: string | undefined,
    key?: string | undefined,
    entity?: Entity | undefined,
  ) => {
    const advancedFilters: AdvancedFilterInput[] = [];
    if (!Array.isArray(entityTypes))
      advancedFilters.push({
        match_exact: true,
        type: AdvancedFilterTypes.Type,
        value: entityTypes,
      });
    else
      advancedFilters.push({
        match_exact: true,
        type: AdvancedFilterTypes.Selection,
        key: "type",
        value: entityTypes,
      });

    const extractedIds = entity
      ? extractValueFromObject(entity, relation)
      : undefined;

    const relationFitler: AdvancedFilterInput = {
      type: AdvancedFilterTypes.Selection,
      key: key,
      value: extractedIds || parentId,
      match_exact: true,
    };

    advancedFilters.push(relationFitler);

    const queryVariables: GetEntitiesQueryVariables = {
      type: Array.isArray(entityTypes) ? entityTypes[0] : entityTypes,
      limit: 20,
      skip: 1,
      searchValue: {
        value: "",
        isAsc: false,
        key: "title",
        order_by: "date_updated",
      },
      searchInputType: SearchInputType.AdvancedInputType,
      advancedSearchValue: [],
      advancedFilterInputs: advancedFilters,
      preferredLanguage: config.features.supportsMultilingualMetadataEditing
        ? currentLocale.value
        : undefined,
    };
    return queryVariables;
  };

  const fetchRelationsBasedOnEntityType = async (
    queryVariables: GetEntitiesQueryVariables,
  ) => {
    let entities: Entity[] = [];
    await apolloClient
      .query({
        query: GetEntitiesDocument,
        variables: queryVariables,
        fetchPolicy: "no-cache",
        notifyOnNetworkStatusChange: true,
      })
      .then((result) => {
        const fetchedEntities = result.data.Entities;
        entities = fetchedEntities?.results as Entity[];
      })
      .catch(() => {
        entities = [];
      });
    return entities;
  };

  // afterEach also runs for a cancelled navigation (a leave prompt): the page
  // stays, and so do its breadcrumbs.
  useRouter()?.afterEach((to, _from, failure) => {
    if (failure) return;
    const isDetailPage = !!to.params["id"];
    if (isDetailPage || !to.meta.breadcrumbs) return;
    const breadcrumbs = to.meta.breadcrumbs as BreadcrumbRoute[];
    const overviewPage = breadcrumbs[breadcrumbs.length - 1];
    clearBreadcrumbPathAndAddOverviewPage(
      overviewPage.title ?? (overviewPage.overviewPage as string),
    );
  });

  return {
    addTitleToBreadcrumb,
    clearBreadcrumbPath,
    clearBreadcrumbPathAndAddOverviewPage,
    determineBreadcrumbsForEntity,
    determineBreadcrumbsFromRouteConfig,
    getFullBreadcrumbPath,
    getRouteBreadcrumbsOfEntity,
    setRootRoute,
    previousRoute,
    iterateOverBreadcrumbs,
    createFilters,
    addOverviewPageToBreadcrumb,
  };
};

export { useBreadcrumbs, breadcrumbRoutes, rootRoute, breadcrumbPathFinished };
