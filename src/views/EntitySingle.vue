<template>
  <div class="relative h-full">
    <div
      v-if="showSavingSpinner"
      class="absolute inset-0 flex justify-center items-center bg-background-normal/60 z-entity-single-spinner"
    >
      <spinner-loader theme="accent" />
    </div>
    <div
      v-if="!loading && entity"
      class="h-full w-full flex bg-background-normal z-2 overflow-y-auto pb-4"
    >
      <div class="relative h-full w-full">
        <entity-column
          v-if="columnList != 'no-values'"
          :entity="entity"
          :columnList="columnList"
          :identifiers="identifiers"
          :id="entity.id"
          :entity-type="entityType"
          @mutated-entity-updated="setMutatedEntity"
        />
      </div>
      <edit-modal :entityId="entity.id" />
      <DeleteModal></DeleteModal>
    </div>
    <div v-else class="min-h-[30vh] flex justify-center items-center">
      <spinner-loader theme="accent" />
    </div>
  </div>
</template>

<script lang="ts" setup>
import {
  GetEntitiesDocument,
  GetEntityByIdDocument,
  type ColumnList,
  type GetEntityByIdQueryVariables,
  type GetEntityByIdQuery,
  type BaseEntity,
  type MediaFileEntity,
  type Column,
  type EntityListElement,
  type SingleMediaFileElement,
  type Entity,
  TypeModals,
} from "@/generated-types/queries";
import EntityColumn from "@/components/EntityColumn.vue";
import { asString, mapUrlToEntityType } from "@/helpers";
import {
  reactive,
  ref,
  watch,
  inject,
  computed,
  provide,
  onUnmounted,
  shallowRef,
} from "vue";
import { auth } from "@/main";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import { useEditMode } from "@/composables/useEdit";
import { useFormHelper } from "@/composables/useFormHelper";
import { useI18n } from "vue-i18n";
import { useApolloClient, useQuery } from "@vue/apollo-composable";
import { useRoute, useRouter } from "vue-router";
import useEntitySingle from "@/composables/useEntitySingle";
import { useBreadcrumbs } from "@/composables/useBreadcrumbs";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import { useJobStatusPolling } from "@/composables/useJobStatusPolling";
import { useSeenItems } from "@/composables/useSeenItems";
import SpinnerLoader from "@/components/SpinnerLoader.vue";
import EditModal from "@/components/modals/EditModal.vue";
import DeleteModal from "@/components/modals/DeleteModal.vue";
import { useBaseModal } from "@/composables/useBaseModal";
import {
  cachedEntityLayout,
  entityPageDocuments,
  layoutIsCacheable,
  selectedOptionsByRelation,
  storeEntityLayout,
  type EntitySelectedOptions,
} from "@/entityLayoutCache";

const config: any = inject("config");
const router = useRouter();
const route = useRoute();
const { trackSeen, jobStatusPolling } = useEntityPageConfig();
const { markAsSeen } = useSeenItems();
const { getModalInfo } = useBaseModal();
const { locale } = useI18n();
const { determineBreadcrumbsForEntity } = useBreadcrumbs(config);

const {
  mediafileSelectionState,
  addMediafileSelectionStateContext,
  setEntityMediafiles,
} = useEntityMediafileSelector();
const mediafileViewerContexts = ref<string[]>([]);

const props = withDefaults(
  defineProps<{
    entityId?: string;
    entityType?: string;
    viewOnly: boolean;
  }>(),
  { viewOnly: false },
);

const id = computed(() => asString(props.entityId || route.params["id"]));
const showSavingSpinner = computed(
  () => useEditHelper.value.buttonClicked && useEditHelper.value.isSaving,
);
const useEditHelper = ref(useEditMode(id.value));
const identifiers = ref<string[]>([]);
const loading = ref<boolean>(true);
const { getEditableMetadataKeys } = useFormHelper();

const entityType = computed(() => {
  if (props.entityType) return props.entityType;
  const slug = String(route.params["type"]);
  return mapUrlToEntityType(slug) || slug;
});

const queryVariables = reactive<GetEntityByIdQueryVariables>({
  id: id.value,
  type: entityType.value,
  preferredLanguage: config.features.supportsMultilingualMetadataEditing
    ? locale.value
    : undefined,
});

watch(entityType, (value) => {
  queryVariables.type = value;
});

const layoutKey = () => ({
  tenant: sessionStorage.getItem("active_tenant_id") ?? "",
  user: auth.isAuthenticated.value
    ? String(auth.user?.sub ?? auth.user?.email ?? "user")
    : "anonymous",
  entityType: entityType.value,
});
const cachedLayout = ref(cachedEntityLayout(layoutKey()));
const entityDocuments = entityPageDocuments(
  GetEntityByIdDocument,
  GetEntitiesDocument,
);
const queryDocument = computed(() =>
  cachedLayout.value ? entityDocuments.lean : entityDocuments.entity,
);

const { resolveClient } = useApolloClient();
const entitySelectedOptions = shallowRef<EntitySelectedOptions>();
let recordArrived: (() => void) | undefined;
const fetchSelectedOptions = () => {
  const variables = { ...queryVariables };
  const arrived = new Promise<void>((resolve) => (recordArrived = resolve));
  entitySelectedOptions.value = {
    entityId: variables.id,
    byRelation: arrived
      .then(() =>
        resolveClient().query({
          query: entityDocuments.labels,
          variables: { ...variables, userUuid: "" },
          fetchPolicy: "no-cache",
        }),
      )
      .then(({ data }) => selectedOptionsByRelation(data))
      .catch(() => new Map()),
  };
};
const startSelectedOptions = () => {
  recordArrived?.();
  recordArrived = undefined;
};
fetchSelectedOptions();
provide("EntitySelectedOptions", entitySelectedOptions);

const { result, refetch, onError } = useQuery<GetEntityByIdQuery>(
  queryDocument,
  queryVariables,
  () => ({
    notifyOnNetworkStatusChange: true,
    fetchPolicy: "no-cache",
  }),
);

const columnList = ref<ColumnList | "no-values">("no-values");
const entity = ref<BaseEntity>();
useJobStatusPolling({
  enabled: jobStatusPolling,
  entityId: computed(() => entity.value?.id ?? id.value),
  entityType,
  onJobCompleted: () => refetch(queryVariables),
});

provide("ParentEntityProvider", entity);
provide("RefetchParentEntity", refetch);
useEntitySingle().setRefetch(refetch);

const setMutatedEntity = (mutatedEntity: Entity) => {
  entity.value = mutatedEntity;
};

const addContextToState = (context: string): void => {
  mediafileViewerContexts.value.push(context);
  addMediafileSelectionStateContext(context);
};

const getElementsFromColumns = (columns: Column[]): any[] => {
  const elementsForColumns = columns.map((column: Column) =>
    Object.values(column.elements).filter(
      (element: any) => typeof element !== "string",
    ),
  );
  return elementsForColumns.flat();
};

const determineContextsForMediafileViewer = () => {
  if (columnList.value === "no-values") return;
  const columns: Column[] = Object.values(columnList.value)
    .map((value) => {
      if (typeof value !== "string") return value;
    })
    .filter((column: Column) => !!column);
  const elements = getElementsFromColumns(columns);
  Object.values(elements).forEach(
    (element: EntityListElement | SingleMediaFileElement | any) => {
      if (element?.__typename === "SingleMediaFileElement") {
        addContextToState("SingleMediaFileElement");
        setEntityMediafiles("SingleMediaFileElement", [entity.value]);
      }
      if (element?.__typename === "EntityListElement") {
        addContextToState(element.customQueryFilters);
      }
      if (element?.__typename === "WindowElement") {
        Object.values(element).forEach((panel: any) => {
          if (
            typeof panel !== "string" &&
            panel?.__typename === "WindowElementPanel" &&
            panel?.entityListElement
          ) {
            addContextToState(panel.entityListElement.customQueryFilters);
          }
        });
      }
    },
  );
};

router.beforeEach(() => {
  if (useEditHelper.value.isEdit) useEditHelper.value.disableEdit();
});

// Another record loads only once the navigation is confirmed: a leave prompt
// further down (unsaved changes) can still cancel it.
watch(id, (newId) => {
  cachedLayout.value = cachedEntityLayout(layoutKey());
  queryVariables.id = newId;
  queryVariables.type = entityType.value;
  fetchSelectedOptions();
  columnList.value = "no-values";
  useEditHelper.value.disableEdit();
});

onError(startSelectedOptions);

watch(
  () => result.value,
  () => {
    const fetched = result.value?.Entity as BaseEntity | undefined;
    if (fetched) startSelectedOptions();
    if (
      !cachedLayout.value &&
      fetched?.entityView &&
      layoutIsCacheable(GetEntityByIdDocument, fetched.__typename ?? "")
    )
      storeEntityLayout(layoutKey(), fetched.entityView);
    entity.value = fetched && {
      ...fetched,
      entityView: fetched.entityView ?? (cachedLayout.value as ColumnList),
    };
    if (!entity.value || !entity.value.intialValues) return;
    if (
      trackSeen.value &&
      !getModalInfo(TypeModals.EntityDetailModal).open &&
      entity.value.id
    )
      markAsSeen(entity.value.id);
    useEditHelper.value = useEditMode(entity.value.id);
    useEntitySingle().setEntityUuid(entity.value.uuid || entity.value.id);
    useEntitySingle().setEntityType(entityType.value);
    if (!props.viewOnly) determineBreadcrumbsForEntity(entity.value);

    if (entity.value.intialValues?.identifiers)
      identifiers.value = entity.value.intialValues.identifiers;
    else identifiers.value = [entity.value.uuid, entity.value.id];

    columnList.value = entity.value.entityView;
    determineContextsForMediafileViewer();

    if (typeof columnList.value !== "string") {
      getEditableMetadataKeys(columnList.value, entity.value.uuid);
    }

    if (entity.value.type.toLowerCase() === "mediafile") {
      mediafileSelectionState.value[
        mediafileViewerContexts.value[0]
      ].mediafiles = [entity.value as MediaFileEntity];
      mediafileSelectionState.value[
        mediafileViewerContexts.value[0]
      ].selectedMediafile = entity.value as MediaFileEntity;
    }

    const { canUpdate, canDelete } = entity.value.intialValues;
    if (
      !props.viewOnly &&
      auth.isAuthenticated.value &&
      (canUpdate || canDelete)
    )
      useEditHelper.value.setPermittedEditMode({ canUpdate, canDelete });
    else useEditHelper.value.hideEditButton();

    loading.value = false;
  },
);

watch(
  () => locale.value,
  (newLocale: string) => {
    queryVariables.preferredLanguage = newLocale;
    refetch(queryVariables);
  },
);

onUnmounted(() => {
  useEditMode(id.value, "delete");
  useEntitySingle().setEntityUuid("");
});
</script>
