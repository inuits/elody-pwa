<template>
  <BaseLibrary
    :bulk-operations-context="route.name as Context"
    :search-input-type-on-drawer="SearchInputType.AdvancedInputType"
    :enable-bulk-operations="config.features.hasBulkOperations"
    :list-item-route-name="RouteNames.SingleEntity"
    :filter-type="entityType"
    :persist-expand-filters="true"
    :action-on-click="actionOnClick"
    :custom-pagination-limit-options="customPaginationLimitOptions"
  />
</template>

<script lang="ts" setup>
import { computed, inject, onMounted, provide } from "vue";
import type { Context } from "@/composables/useBulkOperations";
import BaseLibrary from "@/components/library/BaseLibrary.vue";
import {
  type ActionOnClick,
  RouteNames,
  SearchInputType,
} from "@/generated-types/queries";
import { useRoute } from "vue-router";
import {
  type BreadcrumbRoute,
  useBreadcrumbs,
} from "@/composables/useBreadcrumbs";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";

const route = useRoute();
const config = inject("config");
const { getRouteBreadcrumbsOfEntity, clearBreadcrumbPathAndAddOverviewPage } =
  useBreadcrumbs(config);
const { addMediafileSelectionStateContext } = useEntityMediafileSelector();

provide("mediafileViewerContext", "mediafilesContext");
addMediafileSelectionStateContext("mediafilesContext");

const actionOnClick = computed(
  () => route.meta.actionOnClick as ActionOnClick | undefined,
);
const customPaginationLimitOptions = computed(
  () => route.meta.customPaginationLimitOptions as string | undefined,
);
const entityType = computed<string | "not-set">(() =>
  route.meta.entityType ? (route.meta.entityType as string) : "not-set",
);

onMounted(() => {
  const routeBreadcrumbs =
    (route.meta.breadcrumbs as BreadcrumbRoute[] | undefined) ??
    getRouteBreadcrumbsOfEntity(entityType.value);
  const routeTitle: string =
    (routeBreadcrumbs[routeBreadcrumbs.length - 1].title as string) ??
    (routeBreadcrumbs[routeBreadcrumbs.length - 1].overviewPage as string);
  if (routeBreadcrumbs) clearBreadcrumbPathAndAddOverviewPage(routeTitle);
});
</script>
