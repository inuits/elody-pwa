import { computed, inject, onMounted, ref, type Ref, watch } from "vue";
import { trackBulkOperation } from "@/analytics/usageAnalytics";
import { useUsageSurface } from "@/analytics/usageSurface";
import { useRoute, useRouter } from "vue-router";

import {
  type PaginationStore,
  PaginationStoreKey,
} from "@/components/library/usePaginationStore";
import { useBaseModal } from "@/composables/useBaseModal";
import { callEntityEndpoint } from "@/composables/endpointAction";
import {
  type Context,
  type InBulkProcessableItem,
  useBulkOperations,
} from "@/composables/useBulkOperations";
import { determineSelectionConstraintViolation } from "@/composables/useSelectionConstraints";
import { useBaseNotification } from "@/composables/useBaseNotification";
import { useEditMode } from "@/composables/useEdit";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import useEntitySingle from "@/composables/useEntitySingle";
import { useSeenItems } from "@/composables/useSeenItems";
import { useExportXlsx } from "@/composables/useExportXlsx";
import { useFormHelper } from "@/composables/useFormHelper";
import { useImport } from "@/composables/useImport";
import { useConfirmModal } from "@/composables/useConfirmModal";
import { useI18n } from "vue-i18n";
import { useModalActions } from "@/composables/useModalActions";
import useEntityPickerModal from "@/composables/useEntityPickerModal";
import { useStateManagement } from "@/composables/useStateManagement";
import {
  ActionContextEntitiesSelectionType,
  ActionContextViewModeTypes,
  ActionType,
  BulkNavigationPages,
  type BulkOperationModal,
  BulkOperationTypes,
  type DropdownOption,
  type EndpointInformation,
  EndpointResponseActions,
  Entitytyping,
  ModalStyle,
  RouteNames,
  TypeModals,
  type Entity,
} from "@/generated-types/queries";
import {
  downloadFile,
  getValueForPanelMetadata,
  goToEntityPage,
  goToEntityPageById,
} from "@/helpers";
import { apolloClient } from "@/main";

export interface BulkOperationsActionsBarProps {
  context: Context;
  useExtendedBulkOperations: boolean;
  showButton?: boolean;
  confirmSelectionButton?: boolean;
  entityType: Entitytyping;
  customBulkOperations?: string | undefined;
  refetchEntities: () => any;
  enableSelection?: boolean;
  parentEntityId?: string | undefined;
  relationType: string;
  skipItemsWithRelationDuringBulkDelete?: string[];
  excludePagination: boolean;
  showPagination?: boolean;
  isLoading?: boolean;
}

export interface BulkOperationsActionsBarEmits {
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
  (event: "startReorder"): void;
  (
    event: "initializeEntityPickerComponent",
    enableCropMode: boolean,
    keyToSaveCropCoordinates: string,
    customQueryEntityPickerList?: string,
    customQueryEntityPickerListFilters?: string,
  ): void;
}

const seenBulkOperationTypes: string[] = [
  BulkOperationTypes.MarkAsSeen,
  BulkOperationTypes.MarkAsUnseen,
];

export const useBulkOperationsActionsBar = (
  props: BulkOperationsActionsBarProps,
  emit: BulkOperationsActionsBarEmits,
  parentEntity: Entity | undefined,
) => {
  const refetchParentEntity: any = inject("RefetchParentEntity");
  const libraryEntities = inject<Ref<Entity[]>>("libraryEntities");
  const paginationStore: PaginationStore = inject(PaginationStoreKey);
  const route = useRoute();
  const router = useRouter();
  const { getStateForRoute } = useStateManagement();
  const { loadDocument } = useImport();

  const {
    getEnqueuedItemCount,
    getEnqueuedItems,
    dequeueAllItemsForBulkProcessing,
  } = useBulkOperations();

  const {
    initializeGeneralProperties,
    initializePropertiesForDownload,
    initializePropertiesForBulkUpdateMetadata,
    initializePropertiesForCreateEntity,
    initializePropertiesForBulkDeleteRelations,
    initializePropertiesForBulkDeleteEntities,
    setCallbackFunctions,
    setLibraryEntities,
    resetAllProperties,
    extractActionArguments,
  } = useModalActions();

  const { setReplaceExistingRelations, setSelectionLimit } =
    useEntityPickerModal();

  const { openModal, getModalInfo, closeAllModals } = useBaseModal();
  const usageSurface = useUsageSurface();
  const { confirm } = useConfirmModal();
  const { t } = useI18n();
  const { trackSeen } = useEntityPageConfig();
  const { markManyAsSeen, unmarkManyAsSeen } = useSeenItems();
  const { exportEntitiesToXlsx } = useExportXlsx();
  const {
    displaySuccessNotification,
    displayErrorNotification,
    displayPersistentNotification,
    closeNotification,
  } = useBaseNotification();

  const subDropdownOptions = ref<DropdownOption[]>([]);
  const refetchEnabled = ref<boolean>(false);
  const availableBulkOperations = ref<DropdownOption[]>([]);

  const bulkOperations = computed<DropdownOption[]>({
    get: () =>
      availableBulkOperations.value.filter(
        (operation: DropdownOption) =>
          (trackSeen.value ||
            !seenBulkOperationTypes.includes(String(operation.value))) &&
          (operation.value !== BulkOperationTypes.ChangeOrder ||
            !!props.relationType),
      ),
    set: (operations: DropdownOption[]) => {
      availableBulkOperations.value = operations;
    },
  });
  const selectedBulkOperation = ref<DropdownOption>();
  const bulkOperationsPromiseIsResolved = ref<boolean>(
    !props.customBulkOperations,
  );
  const entityType = computed(() => props.entityType || route.meta.entityType);

  // Is there an action that acts on a selection? Create never does; an
  // action without a context does.
  const hasBulkOperationsWithItemsSelection = computed<boolean>(
    () =>
      bulkOperations.value?.some(
        (item: DropdownOption) =>
          item.value !== BulkOperationTypes.CreateEntity &&
          (!item.actionContext ||
            item.actionContext.entitiesSelectionType ===
              ActionContextEntitiesSelectionType.SomeSelected),
      ) ?? false,
  );

  const itemsSelected = computed<boolean>(
    () => getEnqueuedItemCount(props.context) > 0,
  );

  const fetchBulkOperations = async (): Promise<void> => {
    try {
      const variables = {
        entityType: entityType.value,
      };
      const context = {
        headers: { "X-Parent-Entity-Id": props.parentEntityId ?? "" },
      };
      const result = await apolloClient.query({
        query: await determineBulkOperationsQuery(),
        variables,
        context,
        fetchPolicy: "no-cache",
        notifyOnNetworkStatusChange: true,
      });

      if (!result.data || !("BulkOperations" in result.data)) return;
      bulkOperations.value =
        result.data?.BulkOperations?.bulkOperationOptions?.options || [];
    } catch {
      emit("setBulkOperationsAvailable", false);
    }
  };

  const getRefetchCallbacks = () => {
    return [refetchParentEntity, props.refetchEntities].filter(Boolean);
  };

  const getCurrentEntityId = (): string => {
    const entityId = useEntitySingle().getEntityUuid() || route.params.id;
    return Array.isArray(entityId) ? entityId[0] : entityId;
  };

  const getModalContextForOperation = (operationType: string) => {
    return operationType === BulkOperationTypes.ExportCsvOfMediafilesFromAsset
      ? RouteNames?.Mediafiles
      : props.context;
  };

  const determineModalStyle = (operationType: string) => {
    if (operationType === BulkOperationTypes.CreateEntity)
      return ModalStyle.Center;
    return operationType === BulkOperationTypes.DeleteEntities
      ? ModalStyle.Center
      : ModalStyle.CenterWide;
  };

  const initializeDownloadOperation = () => {
    initializePropertiesForDownload(
      getEnqueuedItems(props.context),
      props.context,
    );
  };

  const initializeBulkUpdateMetadataOperation = () => {
    initializePropertiesForBulkUpdateMetadata(getEnqueuedItems(props.context));
    setCallbackFunctions(getRefetchCallbacks());
  };

  const initializeAddRelationOperation = (
    bulkOperationModalConfig: BulkOperationModal,
  ) => {
    setLibraryEntities(libraryEntities);
    setReplaceExistingRelations(
      bulkOperationModalConfig.replaceExistingRelations || false,
    );
    setSelectionLimit(bulkOperationModalConfig.selectionLimit || 0);
    emit(
      "initializeEntityPickerComponent",
      bulkOperationModalConfig.enableImageCrop || false,
      bulkOperationModalConfig.keyToSaveCropCoordinates || "",
      bulkOperationModalConfig.customQueryEntityPickerList || undefined,
      bulkOperationModalConfig.customQueryEntityPickerListFilters || undefined,
    );
    if (
      bulkOperationModalConfig.pageToNavigateToAfterCreation ===
      BulkNavigationPages.DetailPage
    ) {
      setCallbackFunctions(undefined);
    }
  };

  const initializeCreateEntityOperation = (
    bulkOperationModalConfig: BulkOperationModal,
  ) => {
    initializePropertiesForCreateEntity();
    if (
      bulkOperationModalConfig.pageToNavigateToAfterCreation ===
      BulkNavigationPages.DetailPage
    ) {
      setCallbackFunctions(undefined);
    }
  };

  const initializeReorderEntitiesOperation = () => {
    setCallbackFunctions(getRefetchCallbacks());
  };

  const initializeDeleteEntitiesOperation = (
    bulkOperationModalConfig: BulkOperationModal,
  ) => {
    const skipItems =
      bulkOperationModalConfig?.skipItemsWithRelationDuringBulkDelete?.filter(
        (item): item is string => item != null,
      ) || [];
    initializePropertiesForBulkDeleteEntities(skipItems);
    setCallbackFunctions(getRefetchCallbacks());
  };

  const initializeDeleteRelationsOperation = () => {
    initializePropertiesForBulkDeleteRelations(props.relationType);
    setLibraryEntities(libraryEntities);
  };

  const initializeBulkMutationOperation = (
    bulkOperationModalConfig: BulkOperationModal,
  ) => {
    void confirm({
      title: t("confirm.bulk-mutation.title"),
      message: t("confirm.bulk-mutation.message"),
      confirmLabel: t("confirm.bulk-mutation.confirm"),
      cancelLabel: t("confirm.bulk-mutation.cancel"),
    }).then(async (choice) => {
      if (choice !== "confirm") return;
      const mutationQuery = bulkOperationModalConfig.formQueries?.[0];
      if (!mutationQuery) return;
      const selectedItems: InBulkProcessableItem[] = getEnqueuedItems(
        props.context,
      );
      const document = await loadDocument(mutationQuery);
      await Promise.all(
        selectedItems.map((item) =>
          apolloClient.mutate({
            mutation: document,
            variables: { id: item.id },
          }),
        ),
      );
      dequeueAllItemsForBulkProcessing(props.context);
      closeAllModals();
      for (const cb of getRefetchCallbacks()) cb?.();
    });
    setCallbackFunctions(getRefetchCallbacks());
  };

  const downloadOperationEndpointResponse = async (
    endpointInformation: EndpointInformation,
  ) => {
    const notificationId = Date.now();
    displayPersistentNotification(
      notificationId,
      "bulk-operations.xlsx-export.in-progress-title",
      "bulk-operations.xlsx-export.in-progress-description",
      "warn",
    );
    try {
      const response = await callEntityEndpoint(
        endpointInformation.endpointName ?? "",
        endpointInformation.method,
        props.parentEntityId ?? "",
      );
      const filename =
        response.headers
          .get("content-disposition")
          ?.match(/filename="?([^";]+)"?/)?.[1] ?? "export";
      downloadFile(filename, await response.blob());
      displaySuccessNotification(
        "bulk-operations.xlsx-export.success-title",
        "bulk-operations.export-file-downloaded",
      );
    } catch {
      displayErrorNotification("bulk-operations.xlsx-export.error.title", "");
    } finally {
      closeNotification(notificationId);
    }
  };

  const buildEndpointBody = (
    variables: (string | null)[] | null | undefined,
  ): Record<string, unknown> | undefined => {
    if (!variables?.length) return undefined;

    const state = getStateForRoute(route);
    const searchValue = state?.queryVariables?.searchValue;
    const candidates: Record<string, () => unknown> = {
      ids: () =>
        getEnqueuedItems(props.context).map(
          (item: InBulkProcessableItem) => item.id,
        ),
      type: () => entityType.value,
      order_by: () => searchValue?.order_by,
      asc: () => searchValue?.isAsc,
      limit: () => state?.totalEntityCount,
    };

    const body: Record<string, unknown> = {};
    for (const variable of variables) {
      if (!variable || !(variable in candidates)) continue;
      const value = candidates[variable]();
      if (value !== undefined) body[variable] = value;
    }
    return Object.keys(body).length ? body : undefined;
  };

  const callOperationEndpoint = async (
    endpointInformation: EndpointInformation,
  ) => {
    if (
      endpointInformation.responseAction ===
      EndpointResponseActions.DownloadResponse
    )
      return downloadOperationEndpointResponse(endpointInformation);

    const body = buildEndpointBody(endpointInformation.variables);
    try {
      const response = await callEntityEndpoint(
        endpointInformation.endpointName ?? "",
        endpointInformation.method,
        props.parentEntityId ?? "",
        body,
      );
      const jobId = await response.json().then(
        (data) => data?.job_id,
        () => undefined,
      );
      if (jobId)
        goToEntityPageById(
          jobId,
          { type: "job", __typename: "job" },
          RouteNames.SingleEntity,
          router,
        );
      displaySuccessNotification(
        t("notifications.success.action-started.title"),
        t("notifications.success.action-started.description"),
      );
    } catch {
      displayErrorNotification(
        t("notifications.errors.validation-error.title"),
        "",
      );
    }
  };

  const createDownloadWithoutModal = async () => {
    selectedBulkOperation.value = undefined;
    const parentIntialValues =
      useFormHelper().getForm(props.parentEntityId)?.values?.intialValues ?? {};
    const { relations, ...variables } = extractActionArguments(
      ActionType.Download,
    );
    const result = await apolloClient.query({
      query: await loadDocument("GetDownloadItemsInZip"),
      variables: {
        ...variables,
        basicCsv: false,
        downloadEntity: {
          type: Entitytyping.Download,
          metadata: [
            {
              key: "title",
              value: t("bulk-operations.download-title", parentIntialValues),
            },
            { key: "status", value: "Queued" },
          ],
          relations,
        },
      },
    });
    dequeueAllItemsForBulkProcessing(props.context);
    displaySuccessNotification(
      t("notifications.success.downloadEntityCreated.title"),
      t("notifications.success.downloadEntityCreated.description"),
    );
    goToEntityPage(
      result.data.DownloadItemsInZip,
      RouteNames.SingleEntity,
      router,
    );
  };

  const handleSeenOperation = (operationType: string) => {
    const selectedItemIds = getEnqueuedItems(props.context)
      .map((item: InBulkProcessableItem) => item.id)
      .filter(Boolean);
    if (selectedItemIds.length === 0) return;

    const marksAsSeen = operationType === BulkOperationTypes.MarkAsSeen;
    const translationKey = marksAsSeen ? "mark-as-seen" : "mark-as-unseen";

    void confirm({
      title: t(`confirm.${translationKey}.title`),
      message: t(`confirm.${translationKey}.message`, [selectedItemIds.length]),
      confirmLabel: t(`confirm.${translationKey}.confirm`),
      cancelLabel: t(`confirm.${translationKey}.cancel`),
    }).then((choice) => {
      selectedBulkOperation.value = undefined;
      if (choice !== "confirm") return;
      if (marksAsSeen) markManyAsSeen(selectedItemIds);
      else unmarkManyAsSeen(selectedItemIds);

      dequeueAllItemsForBulkProcessing(props.context);
      displaySuccessNotification(
        t(`notifications.success.${translationKey}.title`),
        t(`notifications.success.${translationKey}.description`, [
          selectedItemIds.length,
        ]),
      );
    });
  };

  const executeOperationSpecificInitialization = (
    operationType: string,
    bulkOperationModalConfig: BulkOperationModal,
  ) => {
    const operationInitializers: Record<string, () => void> = {
      [BulkOperationTypes.DownloadMediafiles]: initializeDownloadOperation,
      [BulkOperationTypes.DownloadMediafilesDirectly]:
        initializeDownloadOperation,
      [BulkOperationTypes.AddRelation]: () =>
        initializeAddRelationOperation(bulkOperationModalConfig),
      [BulkOperationTypes.CreateEntity]: () =>
        initializeCreateEntityOperation(bulkOperationModalConfig),
      [BulkOperationTypes.ReorderEntities]: initializeReorderEntitiesOperation,
      [BulkOperationTypes.DeleteEntities]: () =>
        initializeDeleteEntitiesOperation(bulkOperationModalConfig),
      [BulkOperationTypes.DeleteRelations]: initializeDeleteRelationsOperation,
      [BulkOperationTypes.BulkUpdateMetadata]:
        initializeBulkUpdateMetadataOperation,
    };

    const initializerFunction = operationInitializers[operationType];
    if (initializerFunction) {
      initializerFunction();
    } else if (
      bulkOperationModalConfig.typeModal === TypeModals.Confirm &&
      bulkOperationModalConfig.formQueries?.length
    ) {
      initializeBulkMutationOperation(bulkOperationModalConfig);
    }
  };

  const customBulkOperationsPromise = async () => {
    if (!props.customBulkOperations) {
      throw new Error("Custom bulk operations document is not provided");
    }

    const query = await loadDocument(props.customBulkOperations);
    const variables = getBulkOperationsVariablesFromParentIntialValues(query);
    return apolloClient
      .query({
        query: query,
        variables,
        context: {
          headers: { "X-Parent-Entity-Id": props.parentEntityId ?? "" },
        },
        fetchPolicy: "no-cache",
        notifyOnNetworkStatusChange: true,
      })
      .then((result) => {
        const bulkOperationsResult =
          result.data?.CustomBulkOperations.bulkOperationOptions;
        bulkOperations.value = bulkOperationsResult?.options || [];
        bulkOperationsPromiseIsResolved.value = true;
      });
  };

  const setSelectedSkipFromState = () => {
    const state = getStateForRoute(route, true);
    const skip = state?.queryVariables?.skip || 1;
    paginationStore?.setPage(skip);
  };

  const clearSubDropdownOptions = () => {
    subDropdownOptions.value = [];
  };

  const handleSelectedBulkOperation = () => {
    if (!selectedBulkOperation.value) {
      return;
    }

    const bulkOperationModalConfig =
      selectedBulkOperation.value.bulkOperationModal;
    const operationType = selectedBulkOperation.value.value;
    trackBulkOperation(
      operationType,
      getEnqueuedItemCount(props.context),
      entityType.value,
      usageSurface(),
    );

    if (operationType === BulkOperationTypes.OpenDropdown) {
      subDropdownOptions.value = selectedBulkOperation.value?.subOptions.map(
        (dropdownOption) => {
          dropdownOption.active = determineActiveState(
            dropdownOption,
            props.parentEntityId,
            itemsSelected.value,
          );
          return dropdownOption;
        },
      );
    }

    if (operationType && seenBulkOperationTypes.includes(operationType)) {
      handleSeenOperation(operationType);
      return;
    }

    if (operationType === BulkOperationTypes.ChangeOrder) {
      emit("startReorder");
      return;
    }

    if (operationType === BulkOperationTypes.ExportXlsx) {
      exportEntitiesToXlsx(entityType.value);
      return;
    }

    const endpointInformation = selectedBulkOperation.value.endpointInformation;
    if (endpointInformation) {
      selectedBulkOperation.value = undefined;
      callOperationEndpoint(endpointInformation);
      return;
    }

    if (!bulkOperationModalConfig || !operationType) {
      return;
    }

    closeAllModals();

    initializeGeneralProperties(
      getCurrentEntityId(),
      bulkOperationModalConfig.formRelationType || "",
      route.meta.type as any,
      getRefetchCallbacks(),
      operationType,
    );

    executeOperationSpecificInitialization(
      operationType,
      bulkOperationModalConfig,
    );

    if (operationType === BulkOperationTypes.DownloadMediafilesDirectly) {
      createDownloadWithoutModal().catch(() => undefined);
      return;
    }

    openModal(
      bulkOperationModalConfig.typeModal,
      determineModalStyle(operationType),
      bulkOperationModalConfig.formQueries?.[0] || undefined,
      undefined,
      bulkOperationModalConfig.askForCloseConfirmation || undefined,
      getModalContextForOperation(operationType),
      {
        parentEntity: parentEntity,
        formQueries: bulkOperationModalConfig.formQueries || undefined,
        survivorSuggestion:
          bulkOperationModalConfig.survivorSuggestion || undefined,
        title: selectedBulkOperation.value.label
          ? t(selectedBulkOperation.value.label, [
              t(`entity-translations.${entityType.value?.toLowerCase()}`, 2),
            ])
          : undefined,
      },
    );
  };

  const determineBulkOperationsQuery = async (): Promise<string> => {
    try {
      const query = route!.meta!.queries!.getBulkOperations;
      return await loadDocument(query);
    } catch {
      return await loadDocument("GetBulkOperations");
    }
  };

  const getBulkOperationsVariablesFromParentIntialValues = (
    query: any,
  ): object => {
    const variableDefinitions = query?.definitions[0].variableDefinitions;
    if (!variableDefinitions) return {};

    const variables: any = {};
    const form = useFormHelper().getForm(props.parentEntityId);

    const variableKeys = query?.definitions[0].variableDefinitions.map(
      (variableDef: any) => {
        const variable = variableDef?.variable?.name?.value;
        if (variable) return variable;
      },
    );

    for (const variableKey of variableKeys) {
      const variable = form?.values?.intialValues[variableKey];
      if (variable) variables[variableKey] = variable;
    }
    return variables;
  };

  watch(
    () =>
      getModalInfo(TypeModals.DynamicForm).open ||
      getModalInfo(TypeModals.BulkOperations).open ||
      getModalInfo(TypeModals.BulkOperationsEdit).open,
    (isBulkOperationModalOpen: boolean | undefined) => {
      if (!isBulkOperationModalOpen) {
        selectedBulkOperation.value = undefined;
      }
    },
  );

  watch(
    () => entityType.value,
    async () => {
      await fetchBulkOperations();
    },
  );

  watch(
    () =>
      [
        getModalInfo(TypeModals.DynamicForm).open,
        getModalInfo(TypeModals.BulkOperations).open,
        getModalInfo(TypeModals.BulkOperationsDeleteEntities).open,
        getModalInfo(TypeModals.BulkOperationsEdit).open,
      ].some((isOpen) => isOpen),
    (isAnyModalOpen) => {
      if (!isAnyModalOpen) {
        resetAllProperties();
      }
    },
  );

  watch(
    () => props.customBulkOperations,
    () => {
      if (
        !props.customBulkOperations ||
        bulkOperationsPromiseIsResolved.value
      ) {
        return;
      }
      emit("customBulkOperationsPromise", customBulkOperationsPromise);
      emit("applyCustomBulkOperations");
    },
    { immediate: true },
  );

  watch(
    () => hasBulkOperationsWithItemsSelection.value,
    (hasBulkOperations: boolean) => {
      if (props.confirmSelectionButton) return;
      emit("setBulkOperationsAvailable", hasBulkOperations);
    },
    { immediate: true },
  );

  watch(
    () => props.isLoading,
    (currentState: boolean | undefined) => {
      if (currentState) return;
      setSelectedSkipFromState();
    },
  );

  onMounted(async () => {
    if (!props.excludePagination && props.showPagination) {
      setSelectedSkipFromState();
    }
    if (entityType.value && !props.customBulkOperations) {
      refetchEnabled.value = true;
    }

    if (refetchEnabled.value) await fetchBulkOperations();
  });

  return {
    bulkOperations,
    selectedBulkOperation,
    bulkOperationsPromiseIsResolved,
    entityType,
    hasBulkOperationsWithItemsSelection,
    itemsSelected,
    subDropdownOptions,
    clearSubDropdownOptions,
    handleSelectedBulkOperation,
    getEnqueuedItemCount,
    getEnqueuedItems,
    dequeueAllItemsForBulkProcessing,
    executeOperationSpecificInitialization,
    determineModalStyle,
    getModalContextForOperation,
    getCurrentEntityId,
    getRefetchCallbacks,
  };
};

export type UseBulkOperationsActionsBar = ReturnType<
  typeof useBulkOperationsActionsBar
>;

export const determineActiveState = (
  item: DropdownOption,
  parentEntityId: string | undefined,
  itemsSelected: boolean,
  selectedItems: InBulkProcessableItem[] = [],
) => {
  const useEditHelper = useEditMode(parentEntityId);

  if (!item.actionContext) return true;

  if (determineSelectionConstraintViolation(item.actionContext, selectedItems))
    return false;

  let metadataConditionAccepts = true;
  if (item.actionContext.matchMetadataValue) {
    item.actionContext.matchMetadataValue.forEach((condition) => {
      const result = getValueForPanelMetadata(
        condition.matchKey,
        parentEntityId,
        undefined,
      );
      if (result !== undefined && result.toString() != condition.matchValue)
        metadataConditionAccepts = false;
    });
  }

  let viewMode = true,
    numberOfEntities = true;

  const activeViewMode = item.actionContext.activeViewMode;
  if (activeViewMode)
    viewMode = useEditHelper.isEdit
      ? activeViewMode.includes(ActionContextViewModeTypes.EditMode)
      : activeViewMode.includes(ActionContextViewModeTypes.ReadMode);

  const entitiesSelectionType = item.actionContext.entitiesSelectionType;
  if (entitiesSelectionType)
    numberOfEntities = itemsSelected
      ? entitiesSelectionType ===
        ActionContextEntitiesSelectionType.SomeSelected
      : entitiesSelectionType ===
        ActionContextEntitiesSelectionType.NoneSelected;

  const isActive = viewMode && numberOfEntities;
  return isActive && metadataConditionAccepts;
};
