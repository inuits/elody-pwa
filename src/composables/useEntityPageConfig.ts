import { computed } from "vue";
import { useRoute, useRouter, type RouteRecordNormalized } from "vue-router";
import { mapUrlToEntityType } from "@/helpers";
import type {
  ContextMenuActionRouteConfig,
  EntityButtonConfig,
  EntityConfig,
  SeenTracking,
  ToggleEntityButtonConfig,
} from "@/types/contextMenuRouteConfig";

export const seenTrackingOf = (
  config: EntityConfig | undefined,
): SeenTracking | undefined => {
  if (config?.trackSeen !== true) return undefined;
  return {
    activityKey: config.seenActivityKey,
    display: config.seenDisplay ?? "dimSeen",
    ttlDays: config.seenTtlDays,
  };
};

export const useEntityPageConfig = () => {
  const route = useRoute();
  const router = useRouter();

  const entityTypeFromOverviewRoute = (slug: string): string | undefined => {
    const overviewRoute = router
      ?.getRoutes?.()
      ?.find(
        (registeredRoute: RouteRecordNormalized) =>
          registeredRoute.meta?.entityType &&
          (registeredRoute.meta.slug === slug ||
            registeredRoute.path.split("/").filter(Boolean).pop() === slug),
      );
    return overviewRoute ? String(overviewRoute.meta.entityType) : undefined;
  };

  const entityConfig = computed<EntityConfig | undefined>(() => {
    const config = route.meta.entityPageConfig;
    if (!config) return undefined;
    const slug = String(route.params["type"] ?? "");
    const entityType =
      entityTypeFromOverviewRoute(slug) ||
      mapUrlToEntityType(slug) ||
      slug ||
      String(route.meta.entityType ?? "");
    if (!entityType) return undefined;
    return config[entityType] ?? config[entityType.toLowerCase()];
  });

  const actions = computed<ContextMenuActionRouteConfig[]>(
    () => entityConfig.value?.actions ?? [],
  );

  const hasEditMetadataButton = computed<boolean | undefined>(
    () => entityConfig.value?.hasEditMetadataButton,
  );

  // A view of several entities (the WEM overview) asks per entity type.
  const hasEditMetadataButtonForType = (entityType: string): boolean => {
    const config = route.meta.entityPageConfig;
    return (
      (config?.[entityType] ?? config?.[entityType.toLowerCase()])
        ?.hasEditMetadataButton === true
    );
  };

  const deleteButton = computed<
    EntityButtonConfig | ToggleEntityButtonConfig | false | undefined
  >(() => entityConfig.value?.deleteButton);

  const deleteLinkedMediafilesByDefault = computed<boolean>(
    () => entityConfig.value?.deleteLinkedMediafilesByDefault === true,
  );

  const trackSeen = computed<boolean>(
    () => entityConfig.value?.trackSeen === true,
  );

  const seenTracking = computed<SeenTracking | undefined>(() =>
    seenTrackingOf(entityConfig.value),
  );

  const seenTrackingForType = (entityType: string): SeenTracking | undefined =>
    seenTrackingOf(route.meta.entityPageConfig?.[entityType]);

  const jobStatusPolling = computed<boolean>(
    () => entityConfig.value?.jobStatusPolling === true,
  );

  const showNavigationArrows = computed<boolean>(
    () => entityConfig.value?.showNavigationArrows !== false,
  );
  
  const showHistoryButton = computed<boolean>(
    () => entityConfig.value?.showHistoryButton === true,
  );

  return {
    actions,
    hasEditMetadataButton,
    hasEditMetadataButtonForType,
    deleteButton,
    deleteLinkedMediafilesByDefault,
    trackSeen,
    seenTracking,
    seenTrackingForType,
    jobStatusPolling,
    showNavigationArrows,
    showHistoryButton,
  };
};
