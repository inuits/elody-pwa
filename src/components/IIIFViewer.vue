<template>
  <div
    class="relative w-full h-full"
    :class="{ 'IIIFViewer--selection': isSelecting }"
  >
    <div ref="OpenSeadragonToolbar" class="hidden" />

    <viewer-toolbar
      v-model:zoomIn="zoomInDiv"
      v-model:zoomOut="zoomOutDiv"
      v-model:fullPage="fullPageButtonDiv"
      v-model:home="homeDiv"
      v-model:rotate="rotateButton"
      :originalFilename="originalFilename"
      :mediafileId="mediafileId"
      :image-filename="imageFilename"
      :dimensions="dimensions"
      :enable-selection="enableSelection"
      :has-crop-data="!!cropSizes"
      :showing-cropped="isShowingCropped"
      :can-recrop="canRecrop"
      :is-recrop-modal="isRecropModal"
      :logo="logo"
      :floating="floatingTools"
      :zoom-level="zoomLevel"
      @toggle-selection="toggleSelection"
      @cancel-selection="undoLastSelection"
      @toggle-crop-view="$emit('toggle-crop-view')"
      @open-recrop-modal="$emit('open-recrop-modal')"
      @rotate="rotate"
      @reset="reset"
    >
      <template v-if="$slots.navigation" #navigation>
        <slot name="navigation" />
      </template>
    </viewer-toolbar>

    <div
      ref="OpenSeadragonDiv"
      class="w-full h-full z-0"
      data-testid="openseadragon-container"
    >
      <!-- inside the viewer element: OpenSeadragon's full page detaches the rest of the page -->
      <span role="status" class="sr-only">{{
        isFullPage ? t("media-viewer.fullscreen-on") : ""
      }}</span>
    </div>
    <div
      v-if="isLoading"
      data-testid="iiif-loading"
      class="absolute inset-0 flex items-center justify-center pointer-events-none"
    >
      <SpinnerLoader theme="accent" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import OpenSeadragon from "openseadragon";
import { ShapeNames } from "openseadragon-select-plugin";
import ViewerToolbar from "./ViewerToolbar.vue";
import SpinnerLoader from "@/components/SpinnerLoader.vue";
import { CropAreaCoordinates } from "@/composables/useMediafileCrop";

interface Selection {
  overlay: any;
}

const props = withDefaults(
  defineProps<{
    imageFilename: string;
    isPublic?: boolean;
    originalFilename?: string;
    mediafileId?: string;
    dimensions?: Record<string, any>;
    enableSelection?: boolean;
    cropSizes?: CropAreaCoordinates;
    showCropped?: boolean;
    canRecrop?: boolean;
    isRecropModal?: boolean;
    logo?: { src: string; href: string; alt?: string };
    floatingTools?: boolean;
  }>(),
  { showCropped: true },
);

const emit = defineEmits<{
  (e: "selectArea", size: CropAreaCoordinates, mediafileId: string): void;
  (e: "clear-selection"): void;
  (e: "toggle-crop-view"): void;
  (e: "open-recrop-modal"): void;
}>();

const isShowingCropped = computed(
  () => Boolean(props.cropSizes) && props.showCropped,
);

const OpenSeadragonDiv = ref<HTMLDivElement>();
const OpenSeadragonToolbar = ref<HTMLDivElement>();
const zoomInDiv = ref<string>();
const zoomOutDiv = ref<string>();
const fullPageButtonDiv = ref<string>();
const homeDiv = ref<string>();
const rotateButton = ref<HTMLButtonElement>();
const isFullPage = ref(false);

const { t } = useI18n();
const translateButtonTitles = () => {
  OpenSeadragon.setString("Tooltips.FullPage", t("media-viewer.fullscreen"));
  OpenSeadragon.setString("Tooltips.ZoomIn", t("media-viewer.zoom-in"));
  OpenSeadragon.setString("Tooltips.ZoomOut", t("media-viewer.zoom-out"));
  OpenSeadragon.setString("Tooltips.Home", t("entity.reset-viewer"));
  OpenSeadragon.setString("Tooltips.RotateRight", t("media-viewer.rotate"));
};

let viewer: OpenSeadragon.Viewer | null = null;
let selectionObj: any = null;

const isSelecting = ref(false);
const isLoading = ref(true);
const zoomLevel = ref<number>();
const selections = ref<Selection[]>([]);
const buildCropUrl = (filename: string, { x, y, w, h }: CropAreaCoordinates) =>
  `/api/iiif/3/${filename}/${x},${y},${w},${h}/${w},${h}/0/default.jpg`;

const initViewer = () => {
  if (viewer) {
    viewer.destroy();
    viewer = null;
  }
  selectionObj = null;
  selections.value = [];
  isSelecting.value = false;

  const dragonOption: OpenSeadragon.Options = {
    element: OpenSeadragonDiv.value!,
    prefixUrl: "/static/openseadragon/images/",
    toolbar: OpenSeadragonToolbar.value ?? undefined,
    tileSources: `/api/iiif/3/${props.imageFilename}/info.json`,
    maxZoomPixelRatio: 3,
  };

  if (zoomInDiv.value) dragonOption.zoomInButton = zoomInDiv.value;
  if (zoomOutDiv.value) dragonOption.zoomOutButton = zoomOutDiv.value;
  if (fullPageButtonDiv.value)
    dragonOption.fullPageButton = fullPageButtonDiv.value;
  if (homeDiv.value && !props.floatingTools)
    dragonOption.homeButton = homeDiv.value;
  if (rotateButton.value && !props.floatingTools) {
    dragonOption.showRotationControl = true;
    dragonOption.rotateRightButton = rotateButton.value;
  }

  if (isShowingCropped.value) {
    const url = buildCropUrl(props.imageFilename, props.cropSizes!);
    dragonOption.tileSources = { type: "image", url };
  }

  translateButtonTitles();
  viewer = OpenSeadragon(dragonOption);
  isLoading.value = true;
  zoomLevel.value = undefined;
  viewer.addHandler("tile-loaded", () => (isLoading.value = false));
  viewer.addHandler("open-failed", () => (isLoading.value = false));
  viewer.addHandler("zoom", (event) => {
    if (viewer && event.zoom !== undefined)
      zoomLevel.value = Math.round(
        viewer.viewport.viewportToImageZoom(event.zoom) * 100,
      );
  });
  isFullPage.value = false;
  viewer.addHandler("full-page", (event) => {
    isFullPage.value = event.fullPage;
  });
};

const toggleSelection = () => {
  if (!viewer) return;
  if (isSelecting.value) {
    selectionObj?.disable();
    isSelecting.value = false;
  } else {
    isSelecting.value = true;
    undoLastSelection();
    startSelection();
  }
};

const startSelection = () => {
  if (!viewer) return;
  if (selectionObj?.isEnabled) return;

  selectionObj = viewer.selection({
    onSelection: (rect: any) => {
      isSelecting.value = false;
      if (!rect.width || !rect.height) return;

      const selection: Selection = { overlay: null };

      if (viewer) {
        selection.overlay = viewer.addOverlay({
          x: rect.x + rect.width / 2,
          y: rect.y + rect.height / 2,
          width: rect.width,
          height: rect.height,
          className: "selection-overlay",
        });

        selections.value.push(selection);
        const size: CropAreaCoordinates = {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        };

        emit("selectArea", size, props.mediafileId!);
      }
    },
    keep: true,
  });

  viewer.initSelection();
  const selectionViewer = viewer;
  viewer.selectionHandler.frontCanvas.getCoordsFromMouseEvent = (event) => {
    const { left, top } = selectionViewer.element.getBoundingClientRect();
    return selectionViewer.viewport.viewerElementToImageCoordinates(
      new OpenSeadragon.Point(event.clientX - left, event.clientY - top),
    );
  };
  viewer.selectionHandler.frontCanvas.drawer.setDrawerShape(
    ShapeNames.RectShape,
  );
  selectionObj.enable();
};

const undoLastSelection = () => {
  if (selections.value.length === 0) return;

  viewer?.selectionHandler.clear();

  const lastSelection = selections.value.pop();
  if (lastSelection?.overlay && viewer) {
    viewer.removeOverlay(lastSelection.overlay);
  }
  emit("clear-selection");
};

const rotate = () =>
  viewer?.viewport.setRotation(viewer.viewport.getRotation() + 90);
const reset = () => viewer?.viewport.goHome();

onMounted(() => {
  if (props.imageFilename && props.imageFilename !== "[PROTECTED_CONTENT]") {
    initViewer();

    watch(
      [
        () => props.imageFilename,
        () => props.cropSizes,
        () => props.showCropped,
      ],
      ([imageFilename]) => {
        if (imageFilename && viewer) {
          try {
            initViewer();
          } catch (error) {
            console.error("Failed to initialize the image viewer", error);
          }
        }
      },
    );
  }
});
</script>

<style>
.IIIFViewer--selection .openseadragon-container {
  cursor: crosshair !important;
}
</style>
