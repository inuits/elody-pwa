<template>
  <div
    ref="toolbarRef"
    role="toolbar"
    @pointerenter="pointerOn = true"
    @pointerleave="pointerOn = false"
    @focusin="focusIn = true"
    @focusout="focusIn = false"
    :aria-label="$t('media-viewer.toolbar')"
    :class="
      floating
        ? [
            'bottom-(--viewer-float-offset)',
            'transition-opacity duration-(--transition-duration-ui) ease-(--ease-ui) motion-reduce:transition-none',
            { 'opacity-0 pointer-events-none': !shown },
            'absolute left-1/2 -translate-x-1/2 z-[5] flex items-center gap-1 p-(--viewer-float-padding) max-w-[calc(100%-2*var(--viewer-float-offset))] overflow-x-auto rounded-pill bg-background-light border border-border-subtle shadow-overlay',
          ]
        : 'absolute w-full bg-background-light z-[5] px-2 shadow-sm flex justify-between items-center gap-1 h-(--viewer-toolbar-height) max-md:bottom-0 max-md:overflow-x-auto'
    "
  >
    <div class="flex items-center gap-1">
      <a
        v-if="logo"
        :href="logo.href"
        target="_blank"
        rel="noopener noreferrer"
        class="mx-2 flex"
        data-testid="viewer-toolbar-logo"
      >
        <img :src="logo.src" :alt="logo.alt ?? ''" class="h-6" />
      </a>
      <template v-if="mode === 'av'">
        <BaseTooltip
          position="top"
          :tooltip-offset="8"
          :enable-auto-placement="false"
          :show-delay="0"
        >
          <template #activator="{ on, describedBy }">
            <div v-on="on" :aria-describedby="describedBy" class="flex">
              <button
                type="button"
                class="viewer-button"
                data-testid="viewer-play"
                :aria-label="$t(playKey)"
                @click="emit('toggle-play')"
              >
                <unicon
                  :name="playing ? Unicons.Pause.name : Unicons.Play.name"
                  height="20"
                />
              </button>
            </div>
          </template>
          <span>{{ $t(playKey) }}</span>
        </BaseTooltip>
        <span
          data-testid="viewer-time"
          class="px-1 text-table text-text-body whitespace-nowrap tabular-nums"
          >{{ timeLabel }}</span
        >
        <input
          type="range"
          class="viewer-seek"
          data-testid="viewer-seek"
          min="0"
          step="any"
          :max="duration"
          :value="currentTime"
          :aria-label="$t('media-viewer.seek')"
          :aria-valuetext="timeLabel"
          @input="
            emit('seek', Number(($event.target as HTMLInputElement).value))
          "
        />
        <BaseTooltip
          position="top"
          :tooltip-offset="8"
          :enable-auto-placement="false"
          :show-delay="0"
        >
          <template #activator="{ on, describedBy }">
            <div v-on="on" :aria-describedby="describedBy" class="flex">
              <button
                type="button"
                class="viewer-button"
                data-testid="viewer-mute"
                :aria-label="$t(muteKey)"
                :aria-pressed="muted"
                @click="emit('toggle-mute')"
              >
                <unicon
                  :name="muted ? 'volume-mute' : Unicons.AudioThumbnail.name"
                  height="20"
                />
              </button>
            </div>
          </template>
          <span>{{ $t(muteKey) }}</span>
        </BaseTooltip>
        <BaseTooltip
          position="top"
          :tooltip-offset="8"
          :enable-auto-placement="false"
          :show-delay="0"
        >
          <template #activator="{ on, describedBy }">
            <div v-on="on" :aria-describedby="describedBy" class="flex">
              <button
                type="button"
                class="viewer-button viewer-button--text tabular-nums"
                data-testid="viewer-speed"
                :aria-label="
                  $t('media-viewer.playback-speed', { rate: speedLabel })
                "
                @click="emit('update:playbackRate', nextPlaybackRate)"
              >
                {{ speedLabel }}
              </button>
            </div>
          </template>
          <span>{{
            $t("media-viewer.playback-speed", { rate: speedLabel })
          }}</span>
        </BaseTooltip>
      </template>
      <BaseTooltip
        v-if="mode !== 'av'"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              ref="zoomOutRef"
              type="button"
              class="viewer-button"
              :aria-label="$t('media-viewer.zoom-out')"
              @click="$emit('zoom-out')"
            >
              <unicon :name="Unicons.SearchMinus.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("media-viewer.zoom-out") }}</span>
      </BaseTooltip>
      <BaseTooltip
        v-if="floating && mode !== 'av' && zoomLevel !== undefined"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button viewer-button--text tabular-nums"
              data-testid="viewer-zoom-level"
              :aria-label="$t('entity.reset-viewer')"
              @click="emit('reset')"
            >
              {{ zoomLevel }}%
            </button>
          </div>
        </template>
        <span>{{ $t("entity.reset-viewer") }}</span>
      </BaseTooltip>
      <BaseTooltip
        v-if="mode !== 'av'"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              ref="zoomInRef"
              type="button"
              class="viewer-button"
              :aria-label="$t('media-viewer.zoom-in')"
              @click="$emit('zoom-in')"
            >
              <unicon :name="Unicons.SearchPlus.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("media-viewer.zoom-in") }}</span>
      </BaseTooltip>
      <BaseTooltip
        v-if="mode === 'image' && isInline(3)"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              ref="rotateRef"
              type="button"
              class="viewer-button"
              data-testid="viewer-rotate"
              :aria-label="$t('media-viewer.rotate')"
              @click="floating && emit('rotate')"
            >
              <unicon :name="Unicons.Redo.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("media-viewer.rotate") }}</span>
      </BaseTooltip>

      <BaseTooltip
        v-if="enableSelection"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              data-testid="draw-crop-selection"
              :aria-label="$t('tooltip.media-viewer.selection')"
              :disabled="!canCrop"
              @click="$emit('toggle-selection')"
            >
              <unicon :name="Unicons.Crop.name" height="20" />
            </button>
          </div>
        </template>
        <span>
          {{
            canCrop
              ? $t("tooltip.media-viewer.selection")
              : $t("tooltip.media-viewer.selection-disabled")
          }}
        </span>
      </BaseTooltip>

      <BaseTooltip
        v-if="enableSelection"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              data-testid="cancel-crop-selection"
              :aria-label="$t('tooltip.media-viewer.remove-selected-area')"
              :disabled="!canCrop"
              @click="$emit('cancel-selection')"
            >
              <unicon :name="Unicons.Cancel.name" height="20" />
            </button>
          </div>
        </template>
        <span>
          {{
            canCrop
              ? $t("tooltip.media-viewer.remove-selected-area")
              : $t("tooltip.media-viewer.selection-disabled")
          }}
        </span>
      </BaseTooltip>

      <BaseTooltip
        v-if="mediafileId && !downloadImageLoadingRef && isInline(2)"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              data-testid="viewer-download"
              :aria-label="$t('media-viewer.download')"
              @click="downloadImage"
            >
              <unicon :name="Unicons.Download.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("media-viewer.download") }}</span>
      </BaseTooltip>
      <spinner-loader
        v-else-if="downloadImageLoadingRef"
        class="mx-1"
        theme="accent"
        :dimensions="5"
      />

      <BaseTooltip
        v-if="canRecrop && isInline(2)"
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              data-testid="open-recrop-modal"
              :aria-label="$t('tooltip.media-viewer.recrop')"
              @click="$emit('open-recrop-modal')"
            >
              <unicon :name="Unicons.Crop.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("tooltip.media-viewer.recrop") }}</span>
      </BaseTooltip>

      <button
        v-if="hasCropData && !floating"
        type="button"
        class="viewer-button viewer-button--text"
        data-testid="toggle-crop-view"
        @click="$emit('toggle-crop-view')"
      >
        {{
          showingCropped
            ? $t("tooltip.media-viewer.show-original")
            : $t("tooltip.media-viewer.show-cropped")
        }}
      </button>
    </div>
    <div v-if="$slots.navigation && !floating" class="flex items-center">
      <slot name="navigation" />
    </div>
    <div
      v-if="mode === 'pdf' && pageCount > 1"
      class="flex items-center gap-1 text-table"
    >
      <BaseTooltip
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              :aria-label="$t('media-viewer.previous-page')"
              :disabled="page <= 1"
              @click="$emit('change-page', page - 1)"
            >
              <unicon :name="Unicons.AngleLeft.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("media-viewer.previous-page") }}</span>
      </BaseTooltip>
      <input
        type="number"
        class="viewer-page-input"
        min="1"
        :max="pageCount"
        :value="page"
        :aria-label="$t('pagination.page-number')"
        @change="changePage"
      />
      <span class="whitespace-nowrap text-neutral-700">/ {{ pageCount }}</span>
      <BaseTooltip
        position="top"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              :aria-label="$t('media-viewer.next-page')"
              :disabled="page >= pageCount"
              @click="$emit('change-page', page + 1)"
            >
              <unicon :name="Unicons.AngleRight.name" height="20" />
            </button>
          </div>
        </template>
        <span>{{ $t("media-viewer.next-page") }}</span>
      </BaseTooltip>
    </div>
    <div v-else-if="mode === 'image'" class="flex items-center gap-1">
      <BaseTooltip
        v-if="isInline(3)"
        position="top-end"
        :tooltip-offset="8"
        :enable-auto-placement="false"
        :show-delay="0"
      >
        <template #activator="{ on, describedBy }">
          <div v-on="on" :aria-describedby="describedBy" class="flex">
            <button
              type="button"
              class="viewer-button"
              data-testid="open-iiif-operations-modal"
              :aria-label="$t('iiif-operations-modal.title')"
              @click="openIiifOperationsModal"
            >
              <unicon :name="Unicons.ImageResizeLandscape.name" height="20" />
            </button>
          </div>
        </template>
        <span>
          {{ $t("iiif-operations-modal.title") }}
        </span>
      </BaseTooltip>
      <button
        v-if="!floating"
        ref="homeRef"
        type="button"
        class="viewer-button viewer-button--text"
      >
        {{ $t("entity.reset-viewer") }}
      </button>
    </div>
    <template v-if="moreItems.length">
      <button
        type="button"
        data-testid="viewer-more"
        class="viewer-button viewer-button--text gap-1"
        aria-haspopup="menu"
        :aria-expanded="isMenuOpen"
        @click.stop.prevent="toggleMenu"
        @keydown.down.prevent="openMenu"
      >
        {{ $t("media-viewer.more") }}
        <unicon
          :name="isMenuOpen ? Unicons.AngleUp.name : Unicons.AngleDown.name"
          height="16"
          aria-hidden="true"
        />
      </button>
      <BaseContextMenu :context-menu="menu.getContextMenu()">
        <BaseContextMenuItem
          v-for="item in moreItems"
          :key="item.labelKey"
          :icon="item.icon"
          :label="$t(item.labelKey)"
          @clicked="runFromMenu(item.run)"
        />
      </BaseContextMenu>
    </template>
    <BaseTooltip
      v-if="
        mode === 'image' || mode === 'pdf' || (mode === 'av' && canFullscreen)
      "
      position="top"
      :tooltip-offset="8"
      :enable-auto-placement="false"
      :show-delay="0"
    >
      <template #activator="{ on, describedBy }">
        <div v-on="on" :aria-describedby="describedBy" class="flex">
          <button
            ref="fullPageRef"
            type="button"
            class="viewer-button"
            :aria-label="$t('media-viewer.fullscreen')"
            @click="$emit('fullscreen')"
          >
            <unicon :name="Unicons.Desktop.name" height="20" />
          </button>
        </div>
      </template>
      <span>{{ $t("media-viewer.fullscreen") }}</span>
    </BaseTooltip>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onBeforeUnmount, onMounted, watch } from "vue";
import { Unicons } from "../types";
import { useBaseModal } from "@/composables/useBaseModal";
import { ModalStyle, TypeModals } from "@/generated-types/queries";
import BaseTooltip from "@/components/base/BaseTooltip.vue";
import SpinnerLoader from "@/components/SpinnerLoader.vue";
import BaseContextMenu from "@/components/base/BaseContextMenu.vue";
import BaseContextMenuItem from "@/components/base/BaseContextMenuItem.vue";
import { ContextMenuHandler } from "@/components/context-menu-actions/ContextMenuHandler";
import { useMediafileCrop } from "@/composables/useMediafileCrop";
import { useMediafileDownload } from "@/composables/useMediafileDownload";

const props = withDefaults(
  defineProps<{
    mode?: "image" | "pdf" | "text" | "av";
    page?: number;
    pageCount?: number;
    zoomIn?: HTMLDivElement | string | null;
    zoomOut?: HTMLDivElement | string | null;
    fullPage?: HTMLDivElement | string | null;
    home?: HTMLDivElement | string | null;
    rotate?: HTMLButtonElement | null;
    originalFilename?: string;
    mediafileId?: string;
    imageFilename?: string;
    dimensions?: Record<string, any>;
    enableSelection?: boolean;
    hasCropData?: boolean;
    showingCropped?: boolean;
    canRecrop?: boolean;
    isRecropModal?: boolean;
    logo?: { src: string; href: string; alt?: string };
    floating?: boolean;
    playbackRate?: number;
    zoomLevel?: number;
    playing?: boolean;
    muted?: boolean;
    currentTime?: number;
    duration?: number;
    canFullscreen?: boolean;
    keepVisible?: boolean;
  }>(),
  {
    mode: "image",
    page: 1,
    pageCount: 1,
    playbackRate: 1,
    currentTime: 0,
    duration: 0,
  },
);

const emit = defineEmits<{
  (event: "update:zoomIn", value: HTMLDivElement | undefined): void;
  (event: "update:zoomOut", value: HTMLDivElement | undefined): void;
  (event: "update:fullPage", value: HTMLDivElement | undefined): void;
  (event: "update:home", value: HTMLDivElement | undefined): void;
  (event: "update:rotate", value: HTMLButtonElement | undefined): void;
  (event: "toggle-selection"): void;
  (event: "cancel-selection"): void;
  (event: "toggle-crop-view"): void;
  (event: "open-recrop-modal"): void;
  (event: "fullscreen"): void;
  (event: "zoom-in"): void;
  (event: "zoom-out"): void;
  (event: "change-page", page: number): void;
  (event: "update:playbackRate", rate: number): void;
  (event: "rotate"): void;
  (event: "reset"): void;
  (event: "toggle-play"): void;
  (event: "toggle-mute"): void;
  (event: "seek", time: number): void;
}>();

const formatTime = (seconds: number): string => {
  const total = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours
    ? `${hours}:${pad(minutes)}:${pad(total % 60)}`
    : `${minutes}:${pad(total % 60)}`;
};
const timeLabel = computed(
  () => `${formatTime(props.currentTime)} / ${formatTime(props.duration)}`,
);
const playKey = computed(() =>
  props.playing ? "media-viewer.pause" : "media-viewer.play",
);
const muteKey = computed(() =>
  props.muted ? "media-viewer.unmute" : "media-viewer.mute",
);

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const speedLabel = computed(() => `${props.playbackRate}×`);
const nextPlaybackRate = computed(
  () =>
    PLAYBACK_RATES.find((rate) => rate > props.playbackRate) ??
    PLAYBACK_RATES[0],
);

const zoomInRef = ref<HTMLDivElement>();
const zoomOutRef = ref<HTMLDivElement>();
const fullPageRef = ref<HTMLDivElement>();
const homeRef = ref<HTMLDivElement>();
const rotateRef = ref<HTMLButtonElement>();

const { openModal } = useBaseModal();

const { isSelectable } = useMediafileCrop();
const canCrop = computed(() =>
  Boolean(
    props.isRecropModal ||
    (props.mediafileId &&
      isSelectable(props.mediafileId) &&
      props.enableSelection),
  ),
);

const { downloadMediafile, downloadLoading: downloadImageLoadingRef } =
  useMediafileDownload();

const toolbarRef = ref<HTMLElement>();
const viewerWidth = ref<number>();
let resizeObserver: ResizeObserver | undefined;
const TIER_WIDTHS_REM = { 2: 28, 3: 42 };
const tier = computed(() => {
  if (!props.floating || viewerWidth.value === undefined) return 3;
  const rem =
    parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  if (viewerWidth.value >= TIER_WIDTHS_REM[3] * rem) return 3;
  if (viewerWidth.value >= TIER_WIDTHS_REM[2] * rem) return 2;
  return 1;
});
const isInline = (priority: 2 | 3) => priority <= tier.value;

const moreItems = computed(() =>
  [
    {
      show: props.mode === "image",
      priority: 3 as const,
      labelKey: "media-viewer.rotate",
      icon: Unicons.Redo.name,
      run: () => emit("rotate"),
    },
    {
      show: props.mode === "image",
      priority: 3 as const,
      labelKey: "iiif-operations-modal.title",
      icon: Unicons.ImageResizeLandscape.name,
      run: () => openIiifOperationsModal(),
    },
    {
      show: Boolean(props.mediafileId),
      priority: 2 as const,
      labelKey: "media-viewer.download",
      icon: Unicons.Download.name,
      run: () => downloadImage(),
    },
    {
      show: Boolean(props.canRecrop),
      priority: 2 as const,
      labelKey: "tooltip.media-viewer.recrop",
      icon: Unicons.Crop.name,
      run: () => emit("open-recrop-modal"),
    },
  ].filter((item) => item.show && !isInline(item.priority)),
);

const menu = ref(new ContextMenuHandler());
const isMenuOpen = computed(
  () => menu.value.getContextMenu()?.isVisible ?? false,
);
const openMenu = (event: Event) =>
  menu.value.openContextMenu(
    { x: 0, y: 0 },
    event.currentTarget as HTMLElement,
  );
const toggleMenu = (event: Event) => {
  if (isMenuOpen.value) menu.value.closeContextMenu();
  else openMenu(event);
};
const runFromMenu = (run: () => void) => {
  menu.value.closeContextMenu();
  run();
};

const IDLE_DELAY = 3000;
const idle = ref(false);
const pointerOn = ref(false);
const focusIn = ref(false);
let idleTimer: ReturnType<typeof setTimeout> | undefined;
const wake = () => {
  idle.value = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (idle.value = true), IDLE_DELAY);
};
const shown = computed(
  () =>
    !idle.value ||
    pointerOn.value ||
    focusIn.value ||
    isMenuOpen.value ||
    props.keepVisible,
);
watch(
  () => props.mediafileId,
  () => props.floating && wake(),
);

let stage: HTMLElement | undefined;
onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  clearTimeout(idleTimer);
  stage?.removeEventListener("pointermove", wake, true);
  stage?.removeEventListener("pointerdown", wake, true);
});

onMounted(() => {
  const viewer = toolbarRef.value?.parentElement;
  if (props.floating && viewer) {
    stage = viewer;
    stage.addEventListener("pointermove", wake, true);
    stage.addEventListener("pointerdown", wake, true);
    wake();
  }
  if (props.floating && viewer && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(([entry]) => {
      viewerWidth.value = entry.contentRect.width;
    });
    resizeObserver.observe(viewer);
  }
  emit("update:zoomIn", zoomInRef.value);
  emit("update:zoomOut", zoomOutRef.value);
  emit("update:fullPage", fullPageRef.value);
  emit("update:home", homeRef.value);
  emit("update:rotate", rotateRef.value);
});

const changePage = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const page = Math.min(
    Math.max(1, Math.round(Number(input.value)) || props.page),
    props.pageCount,
  );
  input.value = String(page);
  emit("change-page", page);
};

const downloadImage = () => {
  downloadMediafile(props.mediafileId!, props.originalFilename);
};

const openIiifOperationsModal = () => {
  openModal(
    TypeModals.IiifOperationsModal,
    ModalStyle.Center,
    undefined,
    undefined,
    false,
    undefined,
    {
      fileName: props.imageFilename,
      originalFilename: props.originalFilename,
      dimensions: props.dimensions,
    },
  );
};
</script>

<style scoped>
.viewer-page-input {
  width: var(--viewer-page-input-width);
  height: var(--viewer-button-height);
  padding: 0;
  border: none;
  border-radius: var(--viewer-button-radius);
  background: var(--color-surface-muted);
  text-align: center;
  font-size: var(--text-table);
  appearance: textfield;
}
.viewer-page-input::-webkit-outer-spin-button,
.viewer-page-input::-webkit-inner-spin-button {
  appearance: none;
  margin: 0;
}
</style>
