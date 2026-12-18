import { ref, shallowRef, type Ref } from "vue";
import type { Entity } from "@/generated-types/queries";
import { getEntityPageRoute } from "@/helpers";
import {
  getListingCountCap,
  isCountCapped,
} from "@/composables/useResultCount";

export type NavigationPaging = {
  getPage: () => { skip: number; limit: number; total: number };
  fetchPage: (skip: number) => Promise<Entity[]>;
};

type Step = 1 | -1;

const navigationEntitiesRef = shallowRef<Ref<Entity[]> | undefined>();
let navigationListItemRouteName: string | undefined = undefined;
let navigationPaging: NavigationPaging | undefined = undefined;
let pageRequest: Promise<Entity | undefined> | undefined = undefined;

export const useEntityNavigation = () => {
  const setNavigationEntities = (
    entities: Ref<Entity[]> | undefined,
    listItemRouteName: string,
    paging?: NavigationPaging,
  ) => {
    navigationEntitiesRef.value = entities;
    navigationListItemRouteName = listItemRouteName;
    navigationPaging = paging;
  };

  const getEntities = (): Entity[] => navigationEntitiesRef.value?.value ?? [];

  const findIndexById = (id: string): number => {
    if (!navigationListItemRouteName) return -1;
    return getEntities().findIndex(
      (entity) =>
        getEntityPageRoute(entity, navigationListItemRouteName as string).params
          .id === id,
    );
  };

  const getPageInfo = () => {
    if (!navigationPaging)
      return { offset: 0, total: getEntities().length, capped: false };
    const { skip, limit, total } = navigationPaging.getPage();
    const capped = isCountCapped(total);
    return {
      offset: (skip - 1) * limit,
      total: capped ? getListingCountCap() : total,
      capped,
    };
  };

  const canStep = (currentId: string, step: Step): boolean => {
    const index = findIndexById(currentId);
    if (index === -1) return false;
    const target = index + step;
    if (target >= 0 && target < getEntities().length) return true;
    if (!navigationPaging) return false;
    const { offset, total } = getPageInfo();
    const globalTarget = offset + target;
    return globalTarget >= 0 && globalTarget < total;
  };

  const loadPage = async (step: Step): Promise<Entity | undefined> => {
    const { skip } = navigationPaging!.getPage();
    const results = await navigationPaging!.fetchPage(skip + step);
    if (!results.length) return undefined;
    navigationEntitiesRef.value = ref(results);
    return step === 1 ? results[0] : results[results.length - 1];
  };

  const step = async (
    currentId: string,
    step: Step,
  ): Promise<Entity | undefined> => {
    if (pageRequest) return undefined;
    if (!canStep(currentId, step)) return undefined;
    const target = findIndexById(currentId) + step;
    const entities = getEntities();
    if (target >= 0 && target < entities.length) return entities[target];
    pageRequest = loadPage(step);
    try {
      return await pageRequest;
    } finally {
      pageRequest = undefined;
    }
  };

  const getPosition = (
    currentId: string,
  ): { index: number; total: number | string } | undefined => {
    const index = findIndexById(currentId);
    if (index === -1) return undefined;
    const { offset, total, capped } = getPageInfo();
    return { index: offset + index + 1, total: capped ? `${total}+` : total };
  };

  const getNavigationRoute = (entity: Entity) =>
    getEntityPageRoute(entity, navigationListItemRouteName as string);

  const hasNavigationEntities = (): boolean => getEntities().length > 0;

  return {
    setNavigationEntities,
    canStep,
    step,
    getPosition,
    getNavigationRoute,
    hasNavigationEntities,
  };
};
