<template>
  <div
    data-cy="entity-element-wrapper"
    class="@container/entity-element"
    :class="{ 'bg-surface border border-border-panel rounded-card': !compact }"
  >
    <h4
      v-if="compact"
      data-cy="entity-element-wrapper-block-title"
      class="m-0 mb-2 text-table font-bold text-text-body"
    >
      {{ previewLabel ? previewLabel : t(label) }}
    </h4>
    <!-- panel-and-block-shells.md: PanelShell — white card, accent-light
         header band; the gold section-header fill is not for panels. -->
    <div
      v-if="
        (baseLibraryMode === BaseLibraryModes.NormalBaseLibrary ||
          baseLibraryMode === BaseLibraryModes.BasicBaseLibraryWithBorder ||
          baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary) &&
        headerStyle !== 'none' &&
        !compact
      "
      data-cy="entity-element-wrapper-header"
      :class="[
        'flex items-center justify-between relative p-(--panel-header-pad) bg-surface-panel-header',
        isCollapsed
          ? 'rounded-card'
          : 'rounded-t-card border-b border-border-panel',
        { 'cursor-pointer': !isPreviewElement },
      ]"
      @click.self="emit('toggleElementCollapse', entityId, label)"
    >
      <div class="flex items-center gap-2">
        <h3
          data-cy="entity-element-wrapper-title"
          class="m-0 text-(length:--text-panel-title) font-black text-text-panel-header"
          :class="[
            {
              'text-center absolute left-1/2 transform -translate-x-1/2':
                baseLibraryMode === BaseLibraryModes.PreviewBaseLibrary,
            },
          ]"
        >
          {{ previewLabel ? previewLabel : t(label) }}
        </h3>
        <!-- the list inside hands its result count to the panel -->
        <ResultCountChip
          v-if="panelCount"
          :count="panelCount.count"
          :exact-count="panelCount.exactCount"
          :exact-count-loading="panelCount.exactCountLoading"
          number-only
          @reveal-exact-count="panelCount.reveal()"
        />
        <ResultCountChip
          v-else-if="isCollapsed && collapsedCount !== undefined"
          :count="collapsedCount"
          number-only
        />
        <slot name="actions"></slot>
      </div>
      <button
        v-if="!isPreviewElement"
        type="button"
        data-cy="entity-element-wrapper-toggle"
        class="flex text-text-panel-header"
        :aria-expanded="!isCollapsed"
        :aria-label="previewLabel ? previewLabel : t(label)"
        @click="emit('toggleElementCollapse', entityId, label)"
      >
        <unicon
          :name="isCollapsed ? Unicons.AngleDown.name : Unicons.AngleUp.name"
          aria-hidden="true"
        />
      </button>
    </div>
    <transition name="collapse">
      <div v-if="!useVshowInsteadOfVif && !isCollapsed">
        <div
          data-cy="entity-element-wrapper-content"
          class="h-full min-h-0 @container/wrapper-content"
          :class="{
            'p-(--panel-body-pad) @max-2xl/entity-element:p-(--panel-body-pad-narrow) @max-md/entity-element:p-2':
              !compact,
          }"
        >
          <slot name="content"></slot>
        </div>
      </div>
    </transition>
    <transition name="collapse">
      <div v-if="useVshowInsteadOfVif" v-show="!isCollapsed">
        <div
          data-cy="entity-element-wrapper-content"
          class="h-full min-h-0 @container/wrapper-content"
          :class="{
            'p-(--panel-body-pad) @max-2xl/entity-element:p-(--panel-body-pad-narrow) @max-md/entity-element:p-2':
              !compact,
          }"
        >
          <slot name="content"></slot>
        </div>
      </div>
    </transition>
  </div>
</template>

<script lang="ts" setup>
import { Unicons } from "@/types";
import { useI18n } from "vue-i18n";
import { BaseLibraryModes } from "@/generated-types/queries";
import { inject, provide, ref } from "vue";
import ResultCountChip from "@/components/library/ResultCountChip.vue";
import type { PanelCount } from "@/composables/useResultCount";

// Lists and viewers inside know they sit in a panel (no chrome of their own).
provide("InsidePanel", true);
const panelCount = ref<PanelCount>();
provide("PanelCount", panelCount);

withDefaults(
  defineProps<{
    label: string;
    entityId: string;
    isCollapsed: boolean;
    baseLibraryMode?: BaseLibraryModes;
    useVshowInsteadOfVif?: boolean;
    collapsedCount?: number;
    previewLabel?: string;
    headerStyle?: "normal" | "none";
  }>(),
  {
    baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    useVshowInsteadOfVif: false,
    collapsedCount: undefined,
    previewLabel: undefined,
    headerStyle: "normal",
  },
);

const emit = defineEmits<{
  (
    event: "toggleElementCollapse",
    entityId: string,
    elementLabel: string,
  ): void;
}>();

const isPreviewElement: boolean = inject("IsPreviewElement", false);
const compact: boolean = inject("CompactPreview", false);

const { t } = useI18n();
</script>

<style scoped>
/* Animate the real layout height so collapsing is as smooth as expanding.
   overflow is only hidden while animating, otherwise dropdowns inside the
   content get clipped. */
.collapse-enter-active,
.collapse-leave-active {
  display: grid;
  grid-template-rows: 1fr;
  overflow: hidden;
  transition: grid-template-rows 200ms ease-out;
}

.collapse-enter-from,
.collapse-leave-to {
  grid-template-rows: 0fr;
}
</style>
