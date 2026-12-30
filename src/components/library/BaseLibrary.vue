<template>
  <div class="h-full">
    <div v-if="selectInputFieldType">
      <base-input-autocomplete
        autocomplete-style="defaultWithBorder"
        :options="entityDropdownOptions"
        :select-type="selectInputFieldType"
        :model-value="selectedDropdownOptions"
        @update:model-value="
          (value) => {
            replaceRelationsFromSameType(
              mapDropdownOptionsToBulkProcessableItem([...value]),
              relationType as string,
            );
            selectedDropdownOptions = [...value];
          }
        "
      />
    </div>
    <div
      v-else
      v-show="!reordering"
      class="@container grid grid-cols-[30%_70%] grid-rows-[auto_1fr_0px] gap-y-[0.5vh] w-full h-full"
      :class="wrapperClasses"
    >
      <div
        class="z-header top-0 pb-2"
        :class="[
          // level with the results panel's top
          { 'pt-(--page-pad-top)': !onWhiteSurface },
          // closed, the rail opens from the band's Filters button (F1)
          { hidden: !enableAdvancedFilters || !railOpen },
          { 'row-span-1': !railOpen },
          { 'row-span-2': railOpen },
          { sticky: hasStickyBars },
        ]"
      >
        <!-- pane layout: the filters move into the results panel's pane -->
        <Teleport
          defer
          :to="filtersPaneBody || 'body'"
          :disabled="!filtersPaneBody"
        >
          <FiltersBase
            v-show="enableAdvancedFilters"
            :simple-search-active="!!simpleSearchTerm"
            :expandFilters="expandFilters"
            :toggle-target="filtersToggleTarget"
            :in-pane="filtersInPane"
            :manipulation-query="manipulationQuery"
            :parent-entity-identifiers="parentEntityIdentifiers"
            :route="route"
            :set-advanced-filters="setAdvancedFilters"
            :additional-default-filters-enabled="
              additionalDefaultFiltersEnabled
            "
            :enable-save-search-filters="enableSaveSearchFilters"
            :entity-type="entityType as Entitytyping"
            :should-use-state-for-route="ownsRouteState"
            :filters-need-context="filtersNeedContext"
            :predefined-filters="filters"
            :on-register-api="handleRegisterAPI"
            @filter-matcher-mapping-promise="
              (promise) => (filterMatcherMappingPromise = promise)
            "
            @advanced-filters-promise="
              (promise) => (advancedFiltersPromise = promise)
            "
            @apply-filters="
              async (
                filters: AdvancedFilterInput[],
                stateSaved: boolean = false,
                force: boolean = true,
              ) => {
                if (simpleSearchTerm) simpleSearchTerm = '';
                await setAdvancedFilters(filters, stateSaved, force, route);
              }
            "
            @expand-filters="
              async () => {
                if (simpleSearchTerm) {
                  expandFilters = true;
                  await handleSetSimpleSearch('');
                } else {
                  expandFilters = !expandFilters;
                }
              }
            "
          />
        </Teleport>
      </div>
      <div
        data-cy="results-panel"
        class="row-span-2 flex min-h-0"
        :class="resultsPanelClasses"
      >
        <FiltersPane
          v-if="filtersInPane"
          :open="isFiltersPanelExpanded"
          :pane-id="filtersPaneId"
          @close="expandFilters = false"
        />
        <div class="flex flex-col flex-1 min-w-0 min-h-0">
          <!-- List header (templates/elody-list-screen): one accent-light band
             with count, pager, view modes, page size, sort and the selection
             bar's actions; it wraps when narrow. -->
          <div
            v-if="showCurrentEntityFlow"
            data-cy="list-header"
            class="h-fit flex flex-wrap items-center gap-2 [--vs-font-size:var(--text-ui)]"
            :class="[
              hasResultsBand
                ? 'p-(--list-band-pad) bg-surface-panel-header border-b border-border-panel'
                : 'pb-2',
              // beside an open filters pane only the outer corner is round
              hasResultsBand
                ? filtersInPane && isFiltersPanelExpanded
                  ? 'rounded-tr-card'
                  : 'rounded-t-card'
                : '',
              { 'sticky top-0 z-header': hasStickyBars },
            ]"
          >
            <!-- FiltersBase teleports its Filters button here -->
            <span
              v-if="filtersBandSpot"
              :data-filters-toggle="filtersToggleId"
              class="contents"
            />
            <ResultCountChip
              v-if="showCountChip && !compactMetaRow && !panelCount"
              :count="totalEntityCount"
              :exact-count="exactTotalCount"
              :exact-count-loading="exactCountLoading"
              @reveal-exact-count="revealExactCount"
            />
            <BasePagination
              v-if="showListPager && isCompact"
              data-test="list-pager"
              class="shrink-0 order-last basis-full"
            />
            <!-- small screen: the bar's controls join the band's own rows -->
            <div
              v-if="showLibraryBar"
              :class="isCompact ? 'contents' : 'min-w-0 ml-auto'"
            >
              <LibraryBar
                :route="route"
                :set-sort-key="setSortKey"
                :set-sort-order="setSortOrder"
                :show-group-by="displayTable"
                :set-group-by="(config) => (chosenGroupBy = config)"
                :simple-search-value="simpleSearchTerm"
                :set-simple-search="
                  isSearchLibrary ||
                  baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary
                    ? undefined
                    : handleSetSimpleSearch
                "
                @sort-options-promise="
                  (promise) => (sortOptionsPromise = promise)
                "
              >
                <PageSizeSelect
                  v-if="showPageSize && isCompact"
                  class="shrink-0"
                  :set-limit="setPaginationLimit"
                  :selected-pagination-limit-option="
                    paginationStore.limit.value
                  "
                  :total="totalEntityCount"
                  :custom-pagination-limit-options="customPaginationLimitOptions"
                  @pagination-limit-options-promise="
                    (promise) => (paginationLimitOptionsPromise = promise)
                  "
                />
              </LibraryBar>
            </div>
            <!-- the view switch ends the band, away from the Filters button -->
            <div
              v-if="showViewSwitch"
              :class="[
                'flex items-center gap-2',
                { 'ml-auto': !showLibraryBar },
              ]"
            >
              <BaseToggleGroup
                :toggles="toggles"
                @selected="
                  (toggle) => {
                    savePreferredViewMode(toggle.viewMode);
                    trackViewMode(toggle.viewMode, entityType);
                  }
                "
              />
            </div>
            <!-- In a detail panel the bar's add pills land here. -->
            <span
              v-if="insidePanel"
              :data-list-actions="listActionsId"
              :class="[
                'flex items-center gap-2',
                { 'ml-auto': !showLibraryBar && !showViewSwitch },
              ]"
            />
          </div>
          <!-- small screen: select-all, count or selection, and the bar's
             actions in one meta row; the column headers are gone -->
          <div
            :data-cy="compactMetaRow ? 'list-meta-row' : undefined"
            :class="
              compactMetaRow
                ? [
                    // wraps on a phone: the actions bar drops below the count
                    'flex flex-wrap items-center gap-2 min-h-(--touch-target-min) px-(--list-band-pad) border-b border-border-subtle',
                    { 'bg-accent-wash': selectedCount > 0 },
                  ]
                : gridSelectPage && enableSelection
                  ? 'flex flex-wrap items-center gap-(--selection-bar-gap) py-2 px-(--list-band-pad) border-b border-border-subtle'
                  : 'contents'
            "
          >
            <BaseInputCheckbox
              v-if="(compactMetaRow || gridSelectPage) && enableSelection"
              size="compact"
              :class="{ 'text-ui text-text-body': gridSelectPage }"
              :label="gridSelectPage ? t('bulk-operations.select-page') : ''"
              :indeterminate="pageIsPartlySelected"
              :model-value="pageIsSelected"
              :item="{ id: 'select-page' }"
              :bulk-operations-context="undefined"
              :ignore-bulk-operations="true"
              :aria-label="t('bulk-operations.select-page')"
              @update:model-value="
                (selected: boolean) =>
                  selected ? bulkSelect() : clearPageSelection()
              "
            />
            <ResultCountChip
              v-if="showCountChip && compactMetaRow && selectedCount === 0"
              :count="totalEntityCount"
              :exact-count="exactTotalCount"
              :exact-count-loading="exactCountLoading"
              @reveal-exact-count="revealExactCount"
            />
            <BulkOperationsActionsBar
              v-if="
                enableBulkOperations &&
                baseLibraryMode === BaseLibraryModes.NormalBaseLibrary
              "
              :class="
                compactMetaRow
                  ? 'flex-1 justify-end'
                  : gridSelectPage && enableSelection
                    ? ''
                    : [
                        'py-2 border-b border-border-subtle',
                        { 'px-(--list-band-pad)': hasResultsBand },
                      ]
              "
              :list-header-target="
                insidePanel
                  ? `[data-list-actions=&quot;${listActionsId}&quot;]`
                  : undefined
              "
              :create-in-page-header="
                ownsRouteState &&
                !isSearchLibrary &&
                props.parentEntityIdentifiers.length === 0
              "
              :context="bulkOperationsContext"
              :use-extended-bulk-operations="!isSearchLibrary"
              :show-button="showButton"
              :confirm-selection-button="confirmSelectionButton"
              :relation-type="relationType"
              :entity-type="entityType as Entitytyping"
              :custom-bulk-operations="customBulkOperations"
              :refetch-entities="refetchEntities"
              :enable-selection="enableSelection"
              :parent-entity-id="props.parentEntityIdentifiers[0]"
              :selected-pagination-limit-option="paginationStore.limit.value"
              :total-items="totalEntityCount || NaN"
              :show-pagination="
                !displayMap && !displayPipeline && !isTableGrouped
              "
              :is-loading="isInitialLoading"
              :page-item-ids="
                (predefinedEntities ?? entities).map((entity) => entity.uuid)
              "
              @custom-bulk-operations-promise="
                (promise) => (customBulkOperationsPromise = promise)
              "
              @confirm-selection="
                (selection) => emit('confirmSelection', selection)
              "
              @set-bulk-operations-available="
                (value: boolean) => (hasBulkOperations = value)
              "
              @start-reorder="reordering = true"
              @apply-custom-bulk-operations="
                async () => await applyCustomBulkOperations()
              "
              @initialize-entity-picker-component="
                (
                  cropState: boolean,
                  keyToSaveCropCoordinates: string,
                  customQueryEntityPickerList?: string,
                  customQueryEntityPickerListFilters?: string,
                ) =>
                  initializeEntityPickerComponent(
                    cropState,
                    keyToSaveCropCoordinates,
                    customQueryEntityPickerList,
                    customQueryEntityPickerListFilters,
                  )
              "
              @refetch="async () => await refetchEntities()"
            />
          </div>
          <LoadFailedMessage
            v-if="loadFailed && !entitiesLoading && !awaitingFirstFetch"
            @retry="refetchEntities()"
          />
          <div
            v-else-if="
              entities?.length === 0 && !entitiesLoading && !awaitingFirstFetch
            "
            :class="[
              {
                'text-center my-2':
                  baseLibraryMode !== BaseLibraryModes.BasicBaseLibrary,
              },
              { 'col-span-1 pl-[1%]': railOpen },
              { 'col-span-2': !railOpen },
            ]"
          >
            <div v-if="baseLibraryMode === BaseLibraryModes.BasicBaseLibrary">
              -
            </div>
            <div v-else-if="accessDenied">
              {{ t("error-pages.access-denied.title") }}
            </div>
            <div v-else>
              <div>{{ noResultTranslations.noResult }}</div>
              <div class="text-sm">
                {{ noResultTranslations.searchTip }}
              </div>
              <div
                v-if="actionsOnResult?.type === ActionsOnResultTypes.NoResult"
                class="flex justify-center my-2"
              >
                <ActionMenuGroup
                  v-if="
                    bulkOperations !== undefined && auth.isAuthenticated.value
                  "
                  v-model="selectedBulkOperation"
                  @update:modelValue="handleSelectedBulkOperation"
                  :options="actionsOnResult.options"
                  :entity-type="entityType"
                  :parent-entity-id="id"
                  :sub-dropdown-options="subDropdownOptions"
                  :clear-sub-dropdown-options="clearSubDropdownOptions"
                />
              </div>
            </div>
          </div>
          <div
            v-if="entities?.length !== 0 || relations?.length !== 0"
            class="flex-1 min-h-0 overflow-y-auto"
            :class="{
              'max-h-(--panel-list-max-height)':
                insidePanel && !isSearchLibrary,
            }"
            data-cy="base-library-grid-container"
            @click="isSearchLibrary ? closeModal(TypeModals.Search) : undefined"
          >
            <ListItemSkeleton
              v-show="
                entitiesLoadingWithoutData && !displayMap && !displayPipeline
              "
              :amount="placeholderEntitiesAmount"
            />
            <ViewModesList
              v-if="!displayMap"
              @preview-open-change="(open: boolean) => (listPreviewOpen = open)"
              :compact="!!displayGrid && gridCompact"
              v-show="
                showViewModesList &&
                !isInitialLoading &&
                (!entitiesLoading || !!entities?.length)
              "
              :entities="entities as Entity[]"
              :placeholder-entities="placeholderEntities as Entity[]"
              :entities-loading="entitiesLoading"
              :bulk-operations-context="bulkOperationsContext"
              :list-item-route-name="listItemRouteName"
              :disable-previews="disableNewEntityPreviews"
              :action-on-click="actionOnClick"
              :parent-entity-identifiers="parentEntityIdentifiers"
              :parent-entity-type="parentEntityType"
              :ids-of-non-selectable-entities="idsOfNonSelectableEntities"
              :highlighted-entity-ids="highlightedEntityIds"
              :highlight-label="highlightLabel"
              :relation-type="relationType"
              :enable-selection="enableSelection"
              :base-library-mode="baseLibraryMode"
              :entity-list-elements="entityListElements"
              :allowed-actions-on-relations="allowedActionsOnRelations"
              :mode="displayGrid ? 'grid' : 'list'"
              :config="
                configPerViewMode[
                  displayList
                    ? ViewModes.ViewModesList
                    : (displayGrid ?? ViewModes.ViewModesGrid)
                ]
              "
              :config-per-view-mode="configPerViewMode"
              :expandFilters="isFiltersPanelExpanded"
              :refetch-entities="refetchEntities"
              :entity-type="entityType"
              :show-current-entity-flow="showCurrentEntityFlow"
              @add-refetch-function-to-edit-state="syncEditStateCallbacks"
              @toggle-page-selection="
                (selected: boolean) =>
                  selected ? bulkSelect() : clearPageSelection()
              "
              :cropMediafileCoordinatesKey="cropMediafileCoordinatesKey"
              :open-preview-by-default="openPreviewByDefault"
              :primaryMediafileId="primaryMediafileId"
              :primaryThumbnailId="primaryThumbnailId"
            />
            <ViewModesTable
              v-if="!displayMap"
              @preview-open-change="(open: boolean) => (listPreviewOpen = open)"
              v-show="
                displayTable &&
                !isInitialLoading &&
                (!entitiesLoading || !!entities?.length)
              "
              :entities="
                (isTableGrouped
                  ? groupedEntities.entities.value
                  : entities) as Entity[]
              "
              :groups="
                isTableGrouped ? groupedEntities.groups.value : undefined
              "
              :has-more-groups="
                isTableGrouped && groupedEntities.hasMoreGroups.value
              "
              :groups-loading="groupedEntities.loading.value"
              @load-more-in-group="groupedEntities.loadMoreInGroup"
              @load-more-groups="groupedEntities.loadMoreGroups"
              :entities-loading="entitiesLoading"
              :bulk-operations-context="bulkOperationsContext"
              :list-item-route-name="listItemRouteName"
              :action-on-click="actionOnClick"
              :parent-entity-identifiers="parentEntityIdentifiers"
              :parent-entity-type="parentEntityType"
              :ids-of-non-selectable-entities="idsOfNonSelectableEntities"
              :relation-type="relationType"
              :enable-selection="enableSelection"
              :base-library-mode="baseLibraryMode"
              :allowed-actions-on-relations="allowedActionsOnRelations"
              :entity-type="entityType"
              :show-current-entity-flow="showCurrentEntityFlow"
              :config-per-view-mode="configPerViewMode"
              :refetch-entities="refetchEntities"
              :cropMediafileCoordinatesKey="cropMediafileCoordinatesKey"
              :open-preview-by-default="openPreviewByDefault"
              :page-is-selected="pageIsSelected"
              @toggle-page-selection="
                (selected: boolean) =>
                  selected ? bulkSelect() : clearPageSelection()
              "
            />
            <ViewModesMedia
              v-if="viewModesIncludeViewModesMedia && displayPreview"
              :entities="entities as Entity[]"
              :entities-loading="entitiesLoading"
              :config="configPerViewMode[ViewModes.ViewModesMedia]"
            />
            <ViewModesPipeline
              v-if="displayPipeline"
              :entities="entities as Entity[]"
              :entities-loading="entitiesLoading"
              :bulk-operations-context="bulkOperationsContext"
              :list-item-route-name="listItemRouteName"
              :action-on-click="actionOnClick"
              :parent-entity-identifiers="parentEntityIdentifiers"
              :relation-type="relationType"
              :enable-selection="enableSelection"
              :base-library-mode="baseLibraryMode"
              :allowed-actions-on-relations="allowedActionsOnRelations"
              :config="configPerViewMode[ViewModes.ViewModesPipeline]"
              :refetch-entities="refetchEntities"
              :set-pagination-limit="setPaginationLimit"
            />
            <ViewModesMap
              v-if="displayMap"
              :map-type="
                getBasicMapProperties(configPerViewMode[ViewModes.ViewModesMap])
                  .mapType
              "
              :entities="entities as Entity[]"
              :entities-loading="entitiesLoading"
              :config="configPerViewMode[ViewModes.ViewModesMap]"
              :filters-base-api="filtersBaseAPI"
              :entityTypeAsCenterPoint="entityTypeAsCenterPoint"
              :centerCoordinatesKey="centerCoordinatesKey"
              :setPaginationLimit="setPaginationLimit"
              :setAdvancedFilters="setAdvancedFilters"
            />
          </div>
          <div
            v-if="!isCompact && (showListPager || showPageSize)"
            data-cy="list-footer"
            class="sticky bottom-0 z-header flex flex-wrap items-center justify-end gap-2 p-(--list-band-pad) border-t border-border-subtle bg-surface rounded-b-card not-has-[>:not([style*='display:_none'])]:hidden"
          >
            <PageSizeSelect
              v-if="showPageSize"
              v-show="!listPreviewOpen"
              class="shrink-0"
              :set-limit="setPaginationLimit"
              :selected-pagination-limit-option="paginationStore.limit.value"
              :total="totalEntityCount"
              :custom-pagination-limit-options="customPaginationLimitOptions"
              @pagination-limit-options-promise="
                (promise) => (paginationLimitOptionsPromise = promise)
              "
            />
            <BasePagination
              v-if="showListPager"
              data-test="list-pager"
              class="shrink-0"
              :compact="listPreviewOpen"
            />
          </div>
        </div>
      </div>
    </div>
    <EntityReorder
      v-if="
        reordering && props.parentEntityIdentifiers[0] && props.relationType
      "
      :parent-id="props.parentEntityIdentifiers[0]"
      :return-type="entityType"
      :relation-type="props.relationType"
      :page-size="paginationStore.limit.value"
      :fetch-entities="fetchAllEntities"
      @close="closeReorder"
    />
  </div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from "vue";
import ActionMenuGroup from "@/components/ActionMenuGroup.vue";
import BaseInputAutocomplete from "@/components/base/BaseInputAutocomplete.vue";
import BaseToggleGroup from "@/components/base/BaseToggleGroup.vue";
import ListItemSkeleton from "@/components/base/skeletons/ListItemSkeleton.vue";
import BulkOperationsActionsBar from "@/components/bulk-operations/BulkOperationsActionsBar.vue";
import BasePagination from "@/components/base/BasePagination.vue";
import PageSizeSelect from "@/components/library/PageSizeSelect.vue";
import EntityReorder from "@/components/library/entity-reorder/EntityReorder.vue";
import type { FiltersBaseAPI } from "@/components/filters/FiltersBase.vue";
import { buildSimpleSearchFilters } from "@/components/library/buildSimpleSearchFilters";
import FiltersBase from "@/components/filters/FiltersBase.vue";
import LoadFailedMessage from "@/components/LoadFailedMessage.vue";
import LibraryBar from "@/components/library/LibraryBar.vue";
import ResultCountChip from "@/components/library/ResultCountChip.vue";
import type { PanelCount } from "@/composables/useResultCount";
import BaseInputCheckbox from "@/components/base/BaseInputCheckbox.vue";
import { isCompact } from "@/composables/useNavMenu";
import FiltersPane from "@/components/filters/FiltersPane.vue";
import { filtersLayout } from "@/components/filters/filtersLayout";
import { useBaseLibrary } from "@/components/library/useBaseLibrary";
import ViewModesList from "@/components/library/view-modes/ViewModesList.vue";
const ViewModesMap = defineAsyncComponent(() => import("@/components/library/view-modes/ViewModesMap.vue"));
import ViewModesPipeline from "@/components/library/view-modes/ViewModesPipeline.vue";
import ViewModesMedia from "@/components/library/view-modes/ViewModesMedia.vue";
import ViewModesTable from "@/components/library/view-modes/ViewModesTable.vue";
import { useGroupedEntities } from "@/components/library/view-modes/composables/useGroupedEntities";
import { UploadStatus } from "@/composables/upload/types";
import useUpload from "@/composables/upload/useUpload";
import { useBaseModal } from "@/composables/useBaseModal";
import { trackSearch, trackViewMode } from "@/analytics/usageAnalytics";
import {
  breadcrumbPathFinished,
  breadcrumbRoutes,
  useBreadcrumbs,
} from "@/composables/useBreadcrumbs";
import {
  BulkOperationsContextEnum,
  type Context,
  type InBulkProcessableItem,
  useBulkOperations,
} from "@/composables/useBulkOperations";
import {
  type BulkOperationsActionsBarEmits,
  type BulkOperationsActionsBarProps,
  useBulkOperationsActionsBar,
} from "@/composables/useBulkOperationsActionsBar";
import { useEditMode } from "@/composables/useEdit";
import useEntityPickerModal from "@/composables/useEntityPickerModal";
import useEntitySingle from "@/composables/useEntitySingle";
import { useEntityNavigation } from "@/composables/useEntityNavigation";
import { useFormHelper } from "@/composables/useFormHelper";
import {
  saveRelatedEntityData,
  toParentRelation,
} from "@/composables/useUpdateRelation";
import { getBasicMapProperties } from "@/utils/mapProperties";
import { useStateManagement } from "@/composables/useStateManagement";
import { useViewModes } from "@/composables/useViewModes";
import {
  ActionOnClick,
  ActionsOnResult,
  ActionsOnResultTypes,
  type AdvancedFilterInput,
  type BaseEntity,
  BaseLibraryModes,
  type BaseRelationValuesInput,
  DamsIcons,
  DeepRelationsFetchStrategy,
  type DropdownOption,
  type Entity,
  type EntityListElement,
  type EntitySubelement,
  Entitytyping,
  type FetchDeepRelations,
  type RelationActions,
  SearchInputType,
  TypeModals,
  ViewModes,
  type ViewModesWithConfig,
  type GroupByConfig,
  GetRelationLabelsForIdsDocument,
  KeyAsLabelOrigin,
  type GetRelationLabelsForIdsQuery,
  type GetRelationLabelsForIdsQueryVariables,
} from "@/generated-types/queries";
import { formatTeaserMetadata, getEntityTitle } from "@/helpers";
import { deepToRaw } from "@/utils/deepToRaw";
import { auth } from "@/main";
import type { ApolloClient } from "@apollo/client/core";
import { DefaultApolloClient } from "@vue/apollo-composable";
import {
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  provide,
  ref,
  useId,
  watch,
  watchEffect,
  type Ref,
} from "vue";
import { useI18n } from "vue-i18n";
import {
  useRoute,
  useRouter,
  type RouteLocationNormalizedLoaded,
} from "vue-router";
import {
  createPaginationStore,
  PaginationStoreKey,
} from "./usePaginationStore";

export type BaseLibraryProps = {
  bulkOperationsContext: Context | undefined;
  listItemRouteName: string;
  predefinedEntities?: Entity[];
  searchInputTypeOnDrawer?: SearchInputType;
  enablePreview?: boolean;
  enableAdvancedFilters?: boolean;
  enableBulkOperations?: boolean;
  selectionEnabled?: boolean;
  entityType?: Entitytyping;
  filterType?: string;
  parentEntityIdentifiers?: string[];
  showButton?: boolean;
  confirmSelectionButton?: boolean;
  actionOnClick?: ActionOnClick;
  disableNewEntityPreviews?: boolean;
  idsOfNonSelectableEntities?: string[];
  highlightedEntityIds?: string[];
  highlightLabel?: string;
  relationType?: string;
  hasStickyBars?: boolean;
  filters?: AdvancedFilterInput[];
  isSearchLibrary?: boolean;
  forceListView?: boolean;
  useOtherQuery?: object;
  selectInputFieldType?: "multi" | "single";
  selectInputFieldValue?: string[];
  baseLibraryMode?: BaseLibraryModes;
  disableLibraryBar?: boolean;
  entityListElements?: EntityListElement[];
  allowedActionsOnRelations?: RelationActions[];
  customBulkOperations?: string | undefined;
  enableSaveSearchFilters?: boolean;
  shouldUseStateForRoute?: boolean;
  customQueryEntityPickerList?: string;
  customQueryEntityPickerListFilters?: string;
  fetchDeepRelations?: FetchDeepRelations;
  parentEntityType?: Entitytyping;
  filtersNeedContext?: EntitySubelement[];
  ignoreFetchingData?: boolean;
  id: string;
  entityTypeAsCenterPoint?: string;
  centerCoordinatesKey?: string;
  cropMediafileCoordinatesKey?: string;
  openPreviewByDefault?: boolean;
  actionsOnResult?: ActionsOnResult;
  addEntitiesToForms?: boolean;
  localSortKey?: string;
  customPaginationLimitOptions?: string;
  saveViewPreferences?: boolean;
  persistExpandFilters?: boolean;
  forceShowFilters?: boolean;
  libraryDataKey?: string;
};

const props = withDefaults(defineProps<BaseLibraryProps>(), {
  predefinedEntities: undefined,
  searchInputTypeOnDrawer: SearchInputType.AdvancedInputType,
  enablePreview: false,
  enableAdvancedFilters: true,
  enableBulkOperations: true,
  selectionEnabled: true,
  filterType: undefined,
  parentEntityIdentifiers: () => [],
  showButton: true,
  confirmSelectionButton: false,
  actionOnClick: ActionOnClick.Navigate,
  disableNewEntityPreviews: false,
  idsOfNonSelectableEntities: () => [],
  highlightedEntityIds: () => [],
  highlightLabel: undefined,
  hasStickyBars: true,
  filters: () => [],
  isSearchLibrary: false,
  forceListView: false,
  useOtherQuery: undefined,
  isMultiSelectInputField: false,
  baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
  disableLibraryBar: false,
  entityListElements: undefined,
  allowedActionsOnRelations: () => [],
  customBulkOperations: undefined,
  enableSaveSearchFilters: true,
  shouldUseStateForRoute: true,
  filtersNeedContext: undefined,
  ignoreFetchingData: false,
  centerCoordinatesKey: "",
  cropMediafileCoordinatesKey: "",
  openPreviewByDefault: undefined,
  addEntitiesToForms: false,
  localSortKey: undefined,
  customPaginationLimitOptions: undefined,
  saveViewPreferences: true,
  forceShowFilters: false,
});

const emit = defineEmits<{
  (event: "entitiesUpdated", numberOfEntities: number): void;
  (event: "selectPage"): void;
  (event: "selectAll"): void;
  (event: "confirmSelection", selectedItems: InBulkProcessableItem[]): void;
  (
    event: "setBulkOperationsAvailable",
    isBulkOperationsAvailable: boolean,
  ): void;
  (event: "refetch"): void;
  (
    event: "customBulkOperationsPromise",
    bulkOperationsPromise: () => Promise<void>,
  ): void;
  (event: "applyCustomBulkOperations"): void;
  (
    event: "initializeEntityPickerComponent",
    enableCropMode: boolean,
    keyToSaveCropCoordinates: string,
    customQueryEntityPickerList?: string,
    customQueryEntityPickerListFilters?: string,
  ): void;
}>();

const config: any = inject("config");
const apolloClient = inject(DefaultApolloClient);
const isPreviewElement: boolean = inject("IsPreviewElement", false);
const ancestorOwnsRouteState: boolean = inject("OwnsRouteState", true);
const ownsRouteState: boolean =
  props.shouldUseStateForRoute && ancestorOwnsRouteState;
const showCurrentPreviewFlow: boolean = inject("showCurrentPreviewFlow", true);
const parentEntity: Entity = inject("ParentEntityProvider", undefined);
const { getEntityUuid } = useEntitySingle();
const route = useRoute();
const router = useRouter();
const { t, locale } = useI18n();
const { getStateForRoute, updateStateForRoute } = useStateManagement();
const { iterateOverBreadcrumbs } = useBreadcrumbs(config);
const useEditHelper = useEditMode(getEntityUuid());

const abortController = ref<AbortController | null>(null);
const filtersBaseAPI = ref<FiltersBaseAPI | undefined>(undefined);
const hasBulkOperations = ref<boolean>(true);
const isInitialLoading = ref<boolean>(true);
const reordering = ref<boolean>(false);
const refetchParentEntity = inject<(() => Promise<unknown>) | undefined>(
  "RefetchParentEntity",
  undefined,
);
const simpleSearchTerm = ref<string>("");
const simpleSearchKeys = computed<string[]>(
  () => (route.meta as any)?.simpleSearch?.keys ?? [],
);
const simpleSearchRelationKeys = computed<string[]>(
  () =>
    (route.meta as any)?.simpleSearch?.relationKeys ??
    config?.features?.simpleSearch?.relationKeys ??
    [],
);
const isFiltersPanelExpanded = computed<boolean>(
  () => expandFilters.value && !simpleSearchTerm.value,
);

const showCurrentEntityFlow = computed(() => {
  if (!isPreviewElement) return true;
  return showCurrentPreviewFlow !== undefined ? showCurrentPreviewFlow : true;
});
const isEntityPickerContext = computed(() => {
  return (
    props.bulkOperationsContext ===
      BulkOperationsContextEnum.EntityElementListEntityPickerModal ||
    props.bulkOperationsContext ===
      BulkOperationsContextEnum.EntityElementMediaEntityPickerModal
  );
});
const enableSelection = computed<boolean>(() => {
  if (props.isSearchLibrary || !props.selectionEnabled) return false;
  const wantsSelectionWithoutBulkToolbar = !props.enableBulkOperations;
  if (wantsSelectionWithoutBulkToolbar || isEntityPickerContext.value)
    return true;
  return config.features.hasBulkSelect && hasBulkOperations.value;
});
const isPickerLibrary = computed(() => {
  return (
    isEntityPickerContext.value ||
    props.bulkOperationsContext ===
      BulkOperationsContextEnum.GuidedFlowStepPicker
  );
});

// A pipeline layout has no place inside a picker — selection is the task
// there — so the mode is stripped before the toggles are built.
const viewModesForContext = (viewModes: string[]): string[] =>
  isPickerLibrary.value
    ? viewModes.filter((vm) => vm !== ViewModes.ViewModesPipeline)
    : viewModes;

const additionalDefaultFiltersEnabled = computed(() => {
  return (
    props.enableAdvancedFilters &&
    manipulationQuery.value?.filtersDocument &&
    !isPickerLibrary.value
  );
});

const awaitingFirstFetch = computed(
  () =>
    isInitialLoading.value &&
    !props.ignoreFetchingData &&
    !props.predefinedEntities,
);

const entitiesLoadingWithoutData = computed(
  () =>
    awaitingFirstFetch.value ||
    (entitiesLoading.value &&
      (isInitialLoading.value || !entities.value?.length)),
);

const syncTotalCountWithOptimisticChange = (
  newEntities: Entity[],
  oldEntities: Entity[],
  newCount: number,
  oldCount: number,
) => {
  const entityDelta = newEntities.length - (oldEntities?.length ?? 0);
  const isOptimisticChange = newCount === oldCount && entityDelta !== 0;
  if (isOptimisticChange)
    totalEntityCount.value = Math.max(0, newCount + entityDelta);
};

const primaryMediafileId = computed(() => {
  return parentEntity?.value?.intialValues?.primary_mediafile_id;
});

const primaryThumbnailId = computed(() => {
  return parentEntity?.value?.intialValues?.primary_thumbnail_id;
});

const wrapperClasses = computed(() => {
  const classes: (string | Record<string, boolean>)[] = [];
  const mode = props.baseLibraryMode;

  if (compactPreview) classes.push("-mx-2");
  else if (mode !== BaseLibraryModes.BasicBaseLibrary) {
    // ui_kits ListScreen: the page padding on a list page of its own
    // a white surface (guided-flow picker step) is padded by its host
    if (!onWhiteSurface)
      classes.push(
        props.parentEntityIdentifiers.length > 0
          ? "px-3 @max-2xl/wrapper-content:px-0"
          : "px-(--page-pad-x)",
      );
  }
  // Page background only on the list's own page; inside a panel or on a
  // white surface (a guided-flow picker step) it's white.
  if (!insidePanel && !onWhiteSurface) classes.push("bg-background-normal");

  return classes;
});

const handleRegisterAPI = (api: FiltersBaseAPI) => {
  filtersBaseAPI.value = api;
};

const setPaginationLimit = (limit: number, forceFetch: boolean = false) => {
  paginationStore.setLimit(limit);
  setLimit(limit, forceFetch);
};

const {
  enqueuePromise,
  entities,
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
  setLocale,
  setSortKey,
  setSortOrder,
  resetQueryVariablesForNewPath,
  totalEntityCount,
  fetchSequence,
  exactTotalCount,
  exactCountLoading,
  revealExactCount,
} = useBaseLibrary(
  apolloClient as ApolloClient<any>,
  ownsRouteState,
  props.baseLibraryMode,
  props.libraryDataKey,
);

const paginationStore = createPaginationStore();

// The list's filter reads the parent's relations, so the parent goes first
const closeReorder = async (saved: boolean) => {
  reordering.value = false;
  if (!saved) return;
  await refetchParentEntity?.();
  await refetchEntities();
};

const fetchAllEntities = async (limit: number) =>
  (await fetchEntitiesWithVariables({ ...getQueryVariables(), skip: 1, limit }))
    .results;

provide(PaginationStoreKey, paginationStore);
provide("libraryEntities", entities);

// Entity detail pages render their own nested BaseLibrary instances for
// related entities (e.g. a "Mediafiles" tab). Those live under a route that
// already has an "id" param, unlike the actual overview/list page, so this
// check keeps the navigation cache from being overwritten by them.
const isOverviewRoute = !route.params["id"];

if (
  isOverviewRoute &&
  !isPreviewElement &&
  ownsRouteState &&
  !props.isSearchLibrary
) {
  // `route` follows the user onto the detail page, so keep the overview's own.
  const overviewRoute = {
    path: route.path,
    name: route.name,
    meta: route.meta,
  } as RouteLocationNormalizedLoaded;
  const overviewVariables = () =>
    getStateForRoute(overviewRoute)?.queryVariables ?? getQueryVariables();
  useEntityNavigation().setNavigationEntities(
    entities,
    props.listItemRouteName,
    {
      getPage: () => ({
        skip: overviewVariables().skip ?? 1,
        limit: overviewVariables().limit ?? 20,
        total: exactTotalCount.value ?? totalEntityCount.value,
      }),
      fetchPage: async (skip) => {
        const variables = { ...overviewVariables(), skip };
        const { results } = await fetchEntitiesWithVariables(
          variables,
          overviewRoute,
        );
        if (results.length)
          updateStateForRoute(overviewRoute, { queryVariables: variables });
        return results;
      },
    },
  );
}

const handleSetSimpleSearch = async (value: string) => {
  simpleSearchTerm.value = value;
  trackSearch(value, { scope: "library", entity_type: entityType.value });
  const searchFilters: AdvancedFilterInput[] = value
    ? [
        ...(filtersBaseAPI.value?.getHiddenFiltersForApi() ?? []),
        ...buildSimpleSearchFilters({
          searchTerm: value,
          keys: simpleSearchKeys.value,
          relationKeys: simpleSearchRelationKeys.value,
          filterDefinitions: filtersBaseAPI.value?.getFilterDefinitions() ?? [],
          translate: t,
        }),
      ]
    : (filtersBaseAPI.value?.getNormalizedFiltersForApi() ?? []);
  await setAdvancedFilters(searchFilters, false, true, route);
};

const {
  bulkOperations,
  selectedBulkOperation,
  subDropdownOptions,
  clearSubDropdownOptions,
  handleSelectedBulkOperation,
} = useBulkOperationsActionsBar(
  props as BulkOperationsActionsBarProps,
  emit as BulkOperationsActionsBarEmits,
);

let filterMatcherMappingPromise: (entityType: Entitytyping) => Promise<void>;
let advancedFiltersPromise: (entityType: Entitytyping) => Promise<void>;
let paginationLimitOptionsPromise: (entityType: Entitytyping) => Promise<void>;
let sortOptionsPromise: (entityType: Entitytyping) => Promise<void>;
let customBulkOperationsPromise: () => Promise<void>;

const {
  enqueueItemForBulkProcessing,
  dequeueItemForBulkProcessing,
  triggerBulkSelectionEvent,
  getEnqueuedItemCount,
  isEnqueued,
} = useBulkOperations();
const { closeModal } = useBaseModal();
const { replaceRelationsFromSameType, getForm, createForm, deleteForm } =
  useFormHelper();
const { uploadStatus } = useUpload(config);
const {
  setAcceptedTypes,
  setEntityUuid,
  setEntityId,
  setRelationType,
  setCustomGetEntitiesQuery,
  setCustomGetEntitiesFiltersQuery,
  setParentEntityType,
  setRefetchEntitiesFunction,
  setCropMode,
  setCropCoordinatesKey,
  setActionsOnResult,
} = useEntityPickerModal();

const {
  displayList,
  displayGrid,
  gridCompact,
  displayTable,
  displayPreview,
  displayMap,
  displayPipeline,
  expandFilters,
  toggles,
  configPerViewMode,
  viewModesIncludeViewModesMedia,
  showViewModesList,
  determineViewModes,
  getUserPreferredViewModeConfiguration,
  savePreferredViewMode,
  resetToListView,
} = useViewModes({
  entities,
  enablePreview: props.enablePreview,
  enableAdvancedFilters: props.enableAdvancedFilters,
  entitiesLoading,
  route,
  baseLibraryMode: props.baseLibraryMode,
  persistPreferences: props.saveViewPreferences !== false,
  forceListView: props.forceListView,
  persistExpandFilters: props.persistExpandFilters,
});

const chosenGroupBy = ref<GroupByConfig | null>(null);
const tableGroupBy = computed<GroupByConfig | undefined>(
  () => chosenGroupBy.value ?? undefined,
);
const groupedEntities = useGroupedEntities({
  fetchEntities: fetchEntitiesWithVariables,
  getBaseVariables: getQueryVariables,
  resolveLabels: async (ids, types, metadataKey) => {
    const result = await (apolloClient as ApolloClient<any>).query<
      GetRelationLabelsForIdsQuery,
      GetRelationLabelsForIdsQueryVariables
    >({
      query: GetRelationLabelsForIdsDocument,
      variables: {
        ids,
        types,
        keyAsLabel: metadataKey
          ? { origin: KeyAsLabelOrigin.Metadata, key: metadataKey }
          : undefined,
      },
      fetchPolicy: "no-cache",
    });
    return result.data?.RelationLabelsForIds ?? [];
  },
});
const isTableGrouped = computed(
  () => displayTable.value && tableGroupBy.value !== undefined,
);
watch([fetchSequence, isTableGrouped, tableGroupBy], () => {
  if (isTableGrouped.value) groupedEntities.load(tableGroupBy.value!);
  else groupedEntities.reset();
});

const compactMetaRow = computed(
  () => isCompact.value && hasResultsBand.value && showCurrentEntityFlow.value,
);
const showCountChip = computed(
  () =>
    !props.disableLibraryBar &&
    !isInitialLoading.value &&
    !(loadFailed.value && !entities.value.length) &&
    (props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary ||
      props.baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary),
);
const listPreviewOpen = ref<boolean>(false);
const showListPager = computed(
  () =>
    !props.predefinedEntities &&
    !displayMap.value &&
    !displayPipeline.value &&
    !isTableGrouped.value &&
    paginationStore.totalPages.value > 1,
);
const insidePanel: boolean = inject("InsidePanel", false);
const panelCount: Ref<PanelCount | undefined> | undefined = inject(
  "PanelCount",
  undefined,
);
if (panelCount) {
  watchEffect(() => {
    panelCount.value = showCountChip.value
      ? {
          count: totalEntityCount.value,
          exactCount: exactTotalCount.value,
          exactCountLoading: exactCountLoading.value,
          reveal: revealExactCount,
        }
      : undefined;
  });
  onBeforeUnmount(() => (panelCount.value = undefined));
}
const compactPreview: boolean = inject("CompactPreview", false);
const onWhiteSurface: boolean = inject("OnWhiteSurface", false);
const listActionsId = useId();
const filtersToggleId = useId();
const filtersBandSpot = computed(() =>
  props.enableAdvancedFilters && showCurrentEntityFlow.value
    ? `[data-filters-toggle="${filtersToggleId}"]`
    : undefined,
);
// user, 2026-10-30: the filters open as a pane inside the results panel
// (lists with a results band); the separate rail stays behind a switch
const filtersPaneId = useId();
const layout = filtersLayout();
const resultsPanelClasses = computed<string[]>(() => {
  // ui_kits/clients: band, selection row and list in one white panel
  const bandStyles = {
    none: [],
    onPage: [
      "bg-surface border border-border-panel rounded-card self-start",
      "mt-(--page-pad-top) max-h-[calc(100%-var(--page-pad-top))]",
    ],
    onWhiteSurface: ["bg-surface border border-border-panel rounded-card h-full"],
  };
  const railStyles = {
    open: ["col-span-1", hasResultsBand.value ? "ml-(--gutter-panels)" : "pl-[1%]"],
    closed: ["col-span-2"],
  };

  let band = bandStyles.none;
  if (hasResultsBand.value)
    band = onWhiteSurface ? bandStyles.onWhiteSurface : bandStyles.onPage;
  const rail = railOpen.value ? railStyles.open : railStyles.closed;

  return [filtersInPane.value ? "flex-row" : "flex-col", ...band, ...rail];
});
const filtersInPane = computed(
  () => layout === "pane" && !!filtersBandSpot.value && hasResultsBand.value,
);
const filtersPaneBody = computed(() =>
  filtersInPane.value
    ? `[data-filters-pane-body="${filtersPaneId}"]`
    : undefined,
);
const filtersToggleTarget = computed(() =>
  filtersInPane.value && isFiltersPanelExpanded.value
    ? `[data-filters-pane-head="${filtersPaneId}"]`
    : filtersBandSpot.value,
);
const railOpen = computed(
  () => isFiltersPanelExpanded.value && !filtersInPane.value,
);
const hasResultsBand = computed(
  () =>
    !props.disableLibraryBar &&
    !insidePanel &&
    (props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary ||
      props.baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary),
);
const showLibraryBar = computed(
  () =>
    !props.disableLibraryBar &&
    !props.predefinedEntities &&
    (props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary ||
      props.baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary),
);
const showViewSwitch = computed(
  () =>
    !props.disableLibraryBar &&
    toggles.value.length > 1 &&
    props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary,
);
// Slotted into the library bar, between search and sort: it registers the
// pagination-limit promise the first fetch waits for.
const showPageSize = computed(
  () =>
    !props.disableLibraryBar &&
    showCurrentEntityFlow.value &&
    !props.predefinedEntities &&
    (props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary ||
      props.baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary),
);

const noResultTranslations = computed(() => ({
  noResult: props.enableAdvancedFilters
    ? t("search.noresult")
    : t("search.noresult-nofilters"),
  searchTip: props.enableAdvancedFilters
    ? displayMap.value
      ? t("search.tipMap")
      : t("search.tip")
    : "",
}));
const lastProcessedEntityType = ref<Entitytyping | null>(null);
const formIdsAddedToState = new Set<string>();

const entityType = computed(() =>
  props.entityType
    ? props.entityType
    : route.meta.entityType
      ? (route.meta.entityType as Entitytyping)
      : ("BaseEntity" as Entitytyping),
);

const relations = computed<BaseRelationValuesInput[]>(
  () =>
    getForm(props.parentEntityIdentifiers[0])?.values?.relationValues
      ?.relations,
);

const entityDropdownOptions = computed<DropdownOption[]>(() => {
  return entities.value.map((entity: BaseEntity) => {
    return {
      icon: DamsIcons.NoIcon,
      label: getEntityTitle(entity),
      value: entity.id,
    };
  });
});

const isDeepRelationWithBreadcrumbInfo = computed(
  () =>
    props.fetchDeepRelations?.deepRelationsFetchStrategy ===
    DeepRelationsFetchStrategy.UseExistingBreadcrumbsInfo,
);
const isDeepRelationUsingMethods = computed(
  () =>
    props.fetchDeepRelations?.deepRelationsFetchStrategy ===
    DeepRelationsFetchStrategy.UseMethodsAndFetch,
);

const selectedDropdownOptions = ref<DropdownOption[]>([]);

const getSelectedOptions = () => {
  const selectedOptions: DropdownOption[] = [];
  if (!props.selectInputFieldValue || !entityDropdownOptions.value)
    return selectedOptions;
  props.selectInputFieldValue.forEach((item: string) => {
    const valueOption: DropdownOption | undefined =
      entityDropdownOptions.value.find(
        (option: DropdownOption) => option.label === item,
      );
    if (!valueOption) return;
    selectedOptions.push(valueOption);
  });
  return selectedOptions;
};

const mapDropdownOptionsToBulkProcessableItem = (
  dropdownOptions: DropdownOption[],
): InBulkProcessableItem[] => {
  const inBulkProcessableItems: InBulkProcessableItem[] = [];
  dropdownOptions.forEach((dropdownOption: DropdownOption) => {
    inBulkProcessableItems.push({
      id: dropdownOption.value,
      value: dropdownOption.label,
    });
  });
  return inBulkProcessableItems;
};

const useOtherQuery = computed(() => props.useOtherQuery !== undefined);

setParentEntityId(props.parentEntityIdentifiers?.[0]);
setLocalSortKey(props.localSortKey);

if (useOtherQuery.value) {
  setManipulationOfQuery(true, props.useOtherQuery);
  setParentEntityIdentifiers(props.parentEntityIdentifiers || []);
}

const isSelectable = (entity: Entity) =>
  !props.idsOfNonSelectableEntities.includes(entity.id) &&
  !props.idsOfNonSelectableEntities.includes(entity.uuid);

const bulkSelect = (items = entities.value) => {
  if (props.predefinedEntities) items = props.predefinedEntities;
  for (const entity of items) {
    if (isSelectable(entity)) {
      enqueueItemForBulkProcessing(props.bulkOperationsContext, {
        id: entity.uuid,
        teaserMetadata: formatTeaserMetadata(
          entity.teaserMetadata,
          entity.intialValues,
        ),
        relationValues: entity.relationValues,
        type: entity.type,
      });
    }
  }
  triggerBulkSelectionEvent(props.bulkOperationsContext);
};

const selectedCount = computed(() =>
  getEnqueuedItemCount(props.bulkOperationsContext),
);
const selectablePage = computed(() =>
  (props.predefinedEntities ?? entities.value ?? []).filter(isSelectable),
);
const isOnPageSelected = (entity: Entity) =>
  isEnqueued(props.bulkOperationsContext, entity.uuid) ||
  isEnqueued(props.bulkOperationsContext, entity.id);
const pageIsSelected = computed(
  () =>
    selectablePage.value.length > 0 &&
    selectablePage.value.every(isOnPageSelected),
);
const pageIsPartlySelected = computed(
  () => !pageIsSelected.value && selectablePage.value.some(isOnPageSelected),
);
const gridSelectPage = computed(
  () =>
    !!displayGrid.value &&
    !isCompact.value &&
    props.baseLibraryMode === BaseLibraryModes.NormalBaseLibrary,
);

// The header's select-all, unticked. Rows enqueue by id, bulkSelect by uuid.
const clearPageSelection = () => {
  for (const entity of props.predefinedEntities ?? entities.value) {
    dequeueItemForBulkProcessing(props.bulkOperationsContext, entity.uuid);
    dequeueItemForBulkProcessing(props.bulkOperationsContext, entity.id);
  }
  // Row checkboxes re-read the store on this event, as after bulkSelect.
  triggerBulkSelectionEvent(props.bulkOperationsContext);
};

const refetchEntities = async (
  limitForEntityPicker = undefined,
): Promise<Entity[] | void> => {
  if (props.predefinedEntities) return;
  return await getEntities(
    route,
    new AbortController().signal,
    limitForEntityPicker,
  );
};

const initializeBaseLibrary = async () => {
  setIsSearchLibrary(props.isSearchLibrary || false);
  if (props.ignoreFetchingData) return;
  if (!props.predefinedEntities) {
    isInitialLoading.value = true;
    try {
      if (props.filters.length > 0) {
        setAdvancedFilters(props.filters, false, false, route);
      }
      setEntityType(
        (props.filterType as Entitytyping) ||
          props.entityType ||
          Entitytyping.BaseEntity,
      );
      setsearchInputType(
        props.searchInputTypeOnDrawer || SearchInputType.AdvancedInputType,
      );
      enqueuePromise(filterMatcherMappingPromise);
      enqueuePromise(advancedFiltersPromise);
      enqueuePromise(paginationLimitOptionsPromise);
      enqueuePromise(sortOptionsPromise);
      await getEntities(route);
      isInitialLoading.value = false;
    } catch {
      isInitialLoading.value = false;
    }
  }
};

const initializeDeepRelations = async () => {
  setEntityType(
    (props.filterType as Entitytyping) ||
      props.entityType ||
      Entitytyping.BaseEntity,
  );

  if (isDeepRelationWithBreadcrumbInfo.value && breadcrumbPathFinished.value) {
    const positionOfRelation =
      breadcrumbRoutes.value.length -
      props.fetchDeepRelations.amountOfRecursions;
    const breadcrumbEntity = breadcrumbRoutes.value[positionOfRelation];
    if (
      !breadcrumbEntity ||
      breadcrumbEntity.type !== props.fetchDeepRelations.entityType
    )
      return;
    await getEntityById(breadcrumbEntity.type, breadcrumbEntity.id);
  } else if (isDeepRelationUsingMethods.value) {
    const routeConfig = props.fetchDeepRelations.routeConfig;
    let parentId = props.parentEntityIdentifiers[0];
    let entity: Entity = parentEntity?.value;
    for (const index in routeConfig) {
      const entityResult = await iterateOverBreadcrumbs(
        parentId,
        [routeConfig[index]],
        false,
        entity,
      );
      if (!entityResult) break;
      parentId = entityResult.id;
      entity = entityResult;
    }

    if (
      entity &&
      props.fetchDeepRelations.entityTypes.some(
        (entityType) => entityType === entity.type,
      )
    )
      entities.value = [entity];
  }

  enqueuePromise(paginationLimitOptionsPromise);
  enqueuePromise(sortOptionsPromise);
  await fetchAllPromises();
  isInitialLoading.value = false;
};

const applyCustomBulkOperations = async () => {
  if (!props.customBulkOperations) return;
  await customBulkOperationsPromise?.();
};

const initializeEntityPickerComponent = (
  enableCropMode: boolean,
  keyToSaveCropCoordinates: string,
  customQueryEntityPickerListOverride?: string,
  customQueryEntityPickerListFiltersOverride?: string,
) => {
  setAcceptedTypes([props.entityType] as Entitytyping[]);
  setEntityUuid(props.parentEntityIdentifiers[0]);
  setEntityId(props.id);
  setParentEntityType(props.parentEntityType || route.meta.entityType);
  setRefetchEntitiesFunction(refetchEntities);
  setRelationType(props.relationType);
  setCustomGetEntitiesQuery(
    customQueryEntityPickerListOverride || props.customQueryEntityPickerList,
  );
  setCustomGetEntitiesFiltersQuery(
    customQueryEntityPickerListFiltersOverride ||
      props.customQueryEntityPickerListFilters,
  );
  setCropMode(enableCropMode);
  setCropCoordinatesKey(keyToSaveCropCoordinates);
  setActionsOnResult(props.actionsOnResult);
};

const syncEditStateCallbacks = (): void => {
  if (props.predefinedEntities || props.fetchDeepRelations) return;
  const functionName = props.useOtherQuery?.name ?? "refetchEntities";
  useEditHelper.addRefetchFunction(
    functionName + "_" + props.entityType,
    refetchEntities,
  );
  const entityId = getEntityUuid();
  if (!entityId) return;
  const ownerId = props.parentEntityIdentifiers?.[0];
  // Unique per list: a duplicate name replaces the earlier list's callback.
  const callbackName = `saveRelatedEntityData-${props.useOtherQuery?.name ?? "default"}-${props.relationType ?? ""}-${ownerId ?? ""}`;
  useEditHelper.addMutationCallback(callbackName, () =>
    saveRelatedEntityData(
      entityId,
      entities.value ?? [],
      toParentRelation(props.relationType, ownerId, props.parentEntityType),
    ),
  );
};

const deepRelationsInitialized = ref<boolean>(false);
const hasRestoredViewModesAfterFetch = ref<boolean>(false);

onMounted(async () => {
  // FiltersBase sits in a deferred Teleport, which mounts after this hook even
  // when disabled; its filter promises must be in before the first fetch
  await nextTick();
  lastProcessedEntityType.value = entityType.value;
  if (props.fetchDeepRelations) {
    await initializeDeepRelations();
    deepRelationsInitialized.value = true;
  } else await initializeBaseLibrary();
  getUserPreferredViewModeConfiguration();
  syncEditStateCallbacks();
  window.addEventListener("beforeunload", resetMapPaginationLimit);
  if (props.isSearchLibrary) paginationStore.setPage(1);
  if (props.forceShowFilters) expandFilters.value = true;
});

watch(
  () => parentEntity?.value?.relationValues,
  async () => {
    if (props.fetchDeepRelations && deepRelationsInitialized.value)
      await initializeDeepRelations();
  },
  { deep: true },
);

watch(
  () => useEditHelper.isEdit,
  (isEdit) => {
    if (isEdit) syncEditStateCallbacks();
  },
);

onUnmounted(() => {
  window.removeEventListener("beforeunload", resetMapPaginationLimit);
  formIdsAddedToState.forEach((id) => deleteForm(id));
  formIdsAddedToState.clear();
  isMounted.value = false;
});

const resetMapPaginationLimit = () => {
  if (displayMap.value || displayPipeline.value) setPaginationLimit(0);
};

const isMounted = ref<boolean>(true);

watch(
  () => route.path,
  async () => {
    // `route` updates before the outgoing page unmounts, so this also fires in
    // libraries that are about to disappear — they would refetch with filters
    // whose entity context is already gone (the backend rejects those: missing
    // `value`) and double the traffic of every navigation. After one tick the
    // render flush has swapped <router-view>, so a library that is still
    // mounted is one the new route actually reuses.
    await nextTick();
    if (!isMounted.value) return;

    if (
      !props.predefinedEntities &&
      router.currentRoute.value.name !== "SingleEntity"
    ) {
      try {
        if (abortController.value) abortController.value?.abort();
        const newAbortController = new AbortController();
        abortController.value = newAbortController;
        isInitialLoading.value = true;
        resetQueryVariablesForNewPath();
        setsearchInputType(SearchInputType.AdvancedInputType);
        setEntityType(entityType.value);
        enqueuePromise(advancedFiltersPromise);
        enqueuePromise(paginationLimitOptionsPromise);
        enqueuePromise(sortOptionsPromise);
        resetPaginationAndView();
        const state = getStateForRoute(route, true);
        setSkip(state?.queryVariables?.skip || 1);
        await getEntities(route, newAbortController.signal);
        isInitialLoading.value = false;
      } catch {
        isInitialLoading.value = false;
        abortController.value = null;
      }
    }
  },
);

const resetPaginationAndView = () => {
  const limitFromState = getStateForRoute(route)?.queryVariables?.limit;
  paginationStore.setLimit(limitFromState || 20);
  resetToListView();
  hasRestoredViewModesAfterFetch.value = false;
};

watch(
  () => props.predefinedEntities,
  () => {
    if (props.predefinedEntities && props.predefinedEntities.length > 0) {
      entities.value = [...props.predefinedEntities];
      totalEntityCount.value = props.predefinedEntities.length;
      const viewModes: any[] =
        props.predefinedEntities[0].allowedViewModes.viewModes.map(
          (viewModeWithConfig: ViewModesWithConfig) =>
            viewModeWithConfig.viewMode,
        );
      determineViewModes(viewModesForContext(viewModes));
      isInitialLoading.value = false;
    }
  },
  { immediate: true },
);

watch(
  () => props.filters,
  async () => {
    if (abortController.value) abortController.value.abort();
    const newAbortController = new AbortController();
    abortController.value = newAbortController;
    setAdvancedFilters(props.filters);
    await getEntities(route, newAbortController.signal);
  },
);

watch(
  [() => entities.value, totalEntityCount, fetchSequence],
  (
    [newEntities, newCount, newFetchSequence],
    [oldEntities, oldCount, oldFetchSequence],
  ) => {
    const wasFetch = newFetchSequence !== oldFetchSequence;
    const rowsWereDropped = loadFailed.value && !newEntities.length;
    if (!wasFetch && !rowsWereDropped)
      syncTotalCountWithOptimisticChange(
        newEntities as Entity[],
        oldEntities as Entity[],
        newCount as number,
        oldCount as number,
      );
    emit("entitiesUpdated", (newEntities as Entity[]).length);
    paginationStore.updateTotalAmount(totalEntityCount.value);
    if (props.selectInputFieldType) {
      selectedDropdownOptions.value = getSelectedOptions();
    }

    const hasValidData = newEntities?.[0]?.allowedViewModes;
    const typeChanged = entityType.value !== lastProcessedEntityType.value;

    if (typeChanged && hasValidData) {
      const viewModes = newEntities[0].allowedViewModes.viewModes.map(
        (vm) => vm.viewMode,
      );
      determineViewModes(viewModesForContext(viewModes));
      getUserPreferredViewModeConfiguration(viewModesForContext(viewModes));
      lastProcessedEntityType.value = entityType.value;
      hasRestoredViewModesAfterFetch.value = true;
    }

    if (typeChanged && !hasValidData) {
      determineViewModes([]);
      lastProcessedEntityType.value = entityType.value;
      hasRestoredViewModesAfterFetch.value = false;
    }
    if (props.addEntitiesToForms) {
      for (const entity of newEntities) {
        if (!getForm(entity.id)) formIdsAddedToState.add(entity.id);
        createForm(entity.id, {
          intialValues: structuredClone(deepToRaw(entity.intialValues)),
          relationValues: structuredClone(deepToRaw(entity.relationValues)),
          relationMetadata: {},
          relatedEntityData: { metadata: {}, relations: {} },
          uuid: entity.uuid,
        });
      }
    }
  },
);

watch(exactTotalCount, (exactCount) => {
  paginationStore.updateExactAmount(exactCount);
});

watch(entitiesLoading, (loading, wasLoading) => {
  if (loading || !wasLoading || hasRestoredViewModesAfterFetch.value) return;
  const firstEntity = (entities.value as Entity[])?.[0];
  if (!firstEntity?.allowedViewModes) return;
  const viewModes: string[] =
    firstEntity.allowedViewModes.viewModes?.map(
      (vm: ViewModesWithConfig) => vm.viewMode,
    ) ?? [];
  determineViewModes(viewModesForContext(viewModes));
  getUserPreferredViewModeConfiguration(viewModesForContext(viewModes));
  lastProcessedEntityType.value = entityType.value;
  hasRestoredViewModesAfterFetch.value = true;
});

watch(
  () => uploadStatus.value,
  async () => {
    if (uploadStatus.value === UploadStatus.Finished) {
      console.log("Upload finished, refetching entities...", props);
      await refetchEntities();
    }
  },
);

watch(
  () => breadcrumbPathFinished.value,
  () => {
    if (breadcrumbPathFinished.value && isDeepRelationWithBreadcrumbInfo.value)
      initializeDeepRelations();
  },
);

watch(
  () => locale.value,
  (newValue: string) => {
    if (!config.features.multilanguage?.supportsMultilingualMetadataEditing)
      return;
    setLocale(newValue);
    refetchEntities();
  },
);

watch(
  () => paginationStore.skip.value,
  (newVal) => {
    setSkip(newVal, true);
  },
);

watch(
  () => paginationStore.limit.value,
  (newVal) => {
    setLimit(newVal, true);
  },
  { deep: true },
);

defineExpose({ entities, isInitialLoading });
</script>
