<template>
  <!-- Catalogue RecordStepper: "‹ 2 of 5 ›", the record's place in the list it was opened from. -->
  <span
    v-if="visible"
    role="group"
    :aria-label="t('entity-navigation.position-label')"
    class="inline-flex items-center gap-0.5 rounded-pill bg-surface-muted p-(--stepper-pad)"
  >
    <BaseTooltip position="bottom-start" :tooltip-offset="4">
      <template #activator="{ on, describedBy }">
        <BaseButtonNew
          v-on="on"
          :aria-describedby="describedBy"
          data-cy="entity-navigation-previous"
          class="!size-(--stepper-button-size) !p-0 !rounded-pill"
          button-style="ghost"
          :icon="DamsIcons.AngleLeft"
          :aria-label="t('entity-navigation.open-previous')"
          :disabled="loading || !canGoPrevious"
          @click="navigate(-1)"
        />
      </template>
      <span>{{ t("entity-navigation.open-previous") }}</span>
    </BaseTooltip>
    <span
      data-cy="entity-navigation-position"
      role="status"
      class="px-1.5 text-label font-bold text-text-muted whitespace-nowrap"
    >
      {{ position ? t("entity-navigation.position", position) : "" }}
    </span>
    <BaseTooltip position="bottom-end" :tooltip-offset="4">
      <template #activator="{ on, describedBy }">
        <BaseButtonNew
          v-on="on"
          :aria-describedby="describedBy"
          data-cy="entity-navigation-next"
          class="!size-(--stepper-button-size) !p-0 !rounded-pill"
          button-style="ghost"
          :icon="DamsIcons.AngleRight"
          :aria-label="t('entity-navigation.open-next')"
          :disabled="loading || !canGoNext"
          @click="navigate(1)"
        />
      </template>
      <span>{{ t("entity-navigation.open-next") }}</span>
    </BaseTooltip>
  </span>
</template>

<script lang="ts" setup>
import { computed, inject, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import BaseTooltip from "@/components/base/BaseTooltip.vue";
import { DamsIcons } from "@/generated-types/queries";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import { useEntityNavigation } from "@/composables/useEntityNavigation";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const { showNavigationArrows } = useEntityPageConfig();
const {
  canStep,
  step,
  getPosition,
  getNavigationRoute,
  hasNavigationEntities,
} = useEntityNavigation();

const entityId = computed(() => String(route.params["id"] ?? ""));

const isSingleEntityPage = computed(
  () => route.name === "SingleEntity" || route.name === "SingleMediafile",
);

const canGoPrevious = computed(
  () => isSingleEntityPage.value && canStep(entityId.value, -1),
);

const canGoNext = computed(
  () => isSingleEntityPage.value && canStep(entityId.value, 1),
);

const loading = ref(false);

const position = computed(() =>
  isSingleEntityPage.value ? getPosition(entityId.value) : undefined,
);

const ownsRouteState: boolean = inject("OwnsRouteState", true);

const visible = computed(
  () =>
    ownsRouteState &&
    isSingleEntityPage.value &&
    showNavigationArrows.value &&
    hasNavigationEntities(),
);

const navigate = async (direction: 1 | -1) => {
  if (loading.value) return;
  loading.value = true;
  try {
    const entity = await step(entityId.value, direction);
    if (entity) await router.push(getNavigationRoute(entity));
  } finally {
    loading.value = false;
  }
};

// Alt + ← / → steps, except where the keys move the caret in a field.
const onKeydown = (event: KeyboardEvent) => {
  if (!visible.value || !event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest?.("input, textarea, select, [contenteditable]")) return;
  if (event.key === "ArrowLeft") navigate(-1);
  else if (event.key === "ArrowRight") navigate(1);
};

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<style scoped></style>
