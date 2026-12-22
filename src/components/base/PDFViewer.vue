<template>
  <div
    ref="root"
    class="relative w-full h-full flex flex-col"
    :class="{
      'animated-pulse bg-blue-default10': loading,
      'bg-white-background': !loading,
    }"
  >
    <div v-if="loading" class="h-full w-full flex justify-center items-center">
      <spinner-loader theme="accent" />
    </div>

    <ViewerToolbar
      v-show="!loading"
      mode="pdf"
      :floating="true"
      :page="pageNum"
      :page-count="numPages"
      :mediafile-id="props.source?.id"
      :original-filename="props.source?.intialValues?.original_filename"
      :zoom-level="Math.round(scale * 100)"
      @zoom-in="zoomIn"
      @zoom-out="zoomOut"
      @reset="resetZoom"
      @fullscreen="toggleFullscreen"
      @change-page="onChangePage"
    />
    <span role="status" class="sr-only">{{
      isFullscreen ? t("media-viewer.fullscreen-on") : ""
    }}</span>

    <div
      v-if="!loading"
      ref="spaceForPage"
      :class="[
        'h-full w-full flex justify-center w-full overflow-scroll relative',
        decentralizeFromTop ? '' : 'items-center',
        { 'opacity-0': loading },
      ]"
    >
      <div
        id="viewerContainer"
        ref="pageContainer"
        :class="[
          'absolute w-full flex pb-(--viewer-float-clearance)',
          decentralizeFromLeft ? `` : 'justify-center',
        ]"
      >
        <div>
          <div v-if="error" class="p-4 text-sm text-red-700 bg-red-100 rounded">
            {{ error }}
          </div>

          <div v-else class="relative border-2 m-10">
            <canvas id="viewer" class="pdfViewer block" ref="canvas"></canvas>
            <component
              :is="link.url ? 'a' : 'button'"
              v-for="(link, index) in links"
              :key="index"
              data-pdf-link
              class="absolute cursor-pointer"
              :style="link.style"
              v-bind="
                link.url
                  ? {
                      href: link.url,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      'aria-label': link.url,
                    }
                  : {
                      type: 'button',
                      'aria-label': goToPageLabel(link.page),
                    }
              "
              @click="link.page && onChangePage(link.page)"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { Ref } from "vue";
import { nextTick, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import * as pdfjsLibImport from "pdfjs-dist";

import ViewerToolbar from "@/components/ViewerToolbar.vue";
import SpinnerLoader from "@/components/SpinnerLoader.vue";
import { CacheStrategy, useGetMediafile } from "@/composables/useGetMediafile";

const pdfjsLib: typeof import("pdfjs-dist") = pdfjsLibImport;

type SourceType = {
  initialValues?: {
    original_file_location?: string;
    original_filename?: string;
  };
  [k: string]: any;
};

const props = defineProps<{
  source: SourceType | null;
}>();

const loading = ref<boolean>(true);
const pageNum = ref<number>(1);
const numPages = ref<number>(0);
let pdfDoc: any = null;
const pageRendering = ref<boolean>(false);
const pageNumPending: Ref<number | null> = ref(null);
const scale = ref<number>(1);
const url = ref<string>("");
const canvas = ref<HTMLCanvasElement | null>(null);
const spaceForPage = ref<HTMLElement | null>(null);
const pageContainer = ref<HTMLElement | null>(null);
const ctx = ref<CanvasRenderingContext2D | null>(null);
const decentralizeFromLeft = ref<boolean>(false);
const decentralizeFromTop = ref<boolean>(false);
const error = ref<string | null>(null);

type PdfLink = {
  url?: string;
  page?: number;
  style: Record<string, string>;
};
const links = ref<PdfLink[]>([]);

const { getMediafile } = useGetMediafile();
const { t, te } = useI18n();
const goToPageLabel = (page?: number): string =>
  te("media-viewer.go-to-page")
    ? t("media-viewer.go-to-page", { page })
    : `Go to page ${page}`;

async function resolveLinkPage(dest: unknown): Promise<number | undefined> {
  try {
    const explicit =
      typeof dest === "string" ? await pdfDoc.getDestination(dest) : dest;
    if (!Array.isArray(explicit) || !explicit[0]) return undefined;
    return (await pdfDoc.getPageIndex(explicit[0])) + 1;
  } catch (e) {
    console.error(e);
    return undefined;
  }
}

async function loadLinks(page: any, viewport: any): Promise<PdfLink[]> {
  const annotations = await page.getAnnotations();
  const resolved = await Promise.all(
    annotations
      .filter((annotation: any) => annotation.subtype === "Link")
      .map(async (annotation: any): Promise<PdfLink | null> => {
        const url = annotation.url as string | undefined;
        const linkPage = url
          ? undefined
          : await resolveLinkPage(annotation.dest);
        if (!url && !linkPage) return null;
        const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(
          annotation.rect,
        );
        return {
          url,
          page: linkPage,
          style: {
            left: `${Math.min(x1, x2)}px`,
            top: `${Math.min(y1, y2)}px`,
            width: `${Math.abs(x2 - x1)}px`,
            height: `${Math.abs(y2 - y1)}px`,
          },
        };
      }),
  );
  return resolved.filter((link): link is PdfLink => link !== null);
}

const root = ref<HTMLElement | null>(null);
const isFullscreen = ref(false);
const onFullscreenChange = (): void => {
  isFullscreen.value = document.fullscreenElement === root.value;
};
document.addEventListener("fullscreenchange", onFullscreenChange);
const toggleFullscreen = (): void => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void root.value?.requestFullscreen();
};

let currentObjectUrl: string | null = null;
let currentRenderTask: any = null;
let resizeObserver: ResizeObserver | null = null;

/* ---------- PDFJS worker hint (works with many bundlers) ---------- */
try {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
} catch (e) {
  console.error(e);
}

/* ---------- Utility: determine decentralization ---------- */
const determineDecentralization = (): void => {
  if (!spaceForPage.value || !canvas.value || !pageContainer.value) return;
  try {
    decentralizeFromLeft.value =
      spaceForPage.value.clientWidth < (canvas.value?.clientWidth ?? 0);
    decentralizeFromTop.value =
      spaceForPage.value.offsetHeight <
      (pageContainer.value?.offsetHeight ?? 0);
  } catch (e) {
    decentralizeFromLeft.value = false;
    decentralizeFromTop.value = false;
    console.error(e);
  }
};

/* ---------- Render single page ---------- */
async function renderPage(num: number): Promise<void> {
  if (!canvas.value) return;
  if (!pdfDoc) return;

  pageRendering.value = true;
  try {
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale: scale.value });

    canvas.value.width = Math.ceil(viewport.width);
    canvas.value.height = Math.ceil(viewport.height);

    if (!ctx.value) {
      const c = canvas.value.getContext("2d");
      if (!c) throw new Error("Failed to get 2D canvas context");
      ctx.value = c;
    }

    const renderContext = {
      canvasContext: ctx.value,
      viewport,
    };

    determineDecentralization();

    if (currentRenderTask && typeof currentRenderTask.cancel === "function") {
      try {
        currentRenderTask.cancel();
      } catch (err) {
        console.error(err);
      }
    }

    currentRenderTask = page.render(renderContext);

    links.value = [];
    await currentRenderTask.promise;
    links.value = await loadLinks(page, viewport);

    pageRendering.value = false;

    if (pageNumPending.value !== null && pageNumPending.value !== undefined) {
      const next = pageNumPending.value;
      pageNumPending.value = null;
      await renderPage(next);
    }
  } catch (err: any) {
    pageRendering.value = false;
    console.error("renderPage error:", err);
    error.value = err instanceof Error ? err.message : String(err);
  }
}

function queueRenderPage(num: number): void {
  if (pageRendering.value) {
    pageNumPending.value = num;
  } else {
    void renderPage(num);
  }
}

/* ---------- Pagination handler used by toolbar ---------- */
function onChangePage(payload: any): void {
  const requested =
    typeof payload === "number" ? payload : Number(payload?.num ?? payload);
  if (!Number.isFinite(requested)) return;
  const clamped = Math.min(
    Math.max(1, requested),
    Math.max(1, numPages.value || 1),
  );
  pageNum.value = clamped;
  queueRenderPage(clamped);
}

/* ---------- Zoom handling (clamped) ---------- */
const MIN_SCALE = 0.2;
const MAX_SCALE = 4;
function zoomIn(): void {
  scale.value = Math.min(MAX_SCALE, +(scale.value + 0.2).toFixed(2));
  queueRenderPage(pageNum.value);
}
function zoomOut(): void {
  scale.value = Math.max(MIN_SCALE, +(scale.value - 0.2).toFixed(2));
  queueRenderPage(pageNum.value);
}
function resetZoom(): void {
  scale.value = 1;
  queueRenderPage(pageNum.value);
}

/* ---------- Initial render flow ---------- */
async function initialRender(): Promise<void> {
  loading.value = true;
  error.value = null;

  if (currentObjectUrl) {
    try {
      URL.revokeObjectURL(currentObjectUrl);
    } catch (e) {
      console.error(e);
    }
    currentObjectUrl = null;
  }
  if (currentRenderTask && typeof currentRenderTask.cancel === "function") {
    try {
      currentRenderTask.cancel();
    } catch (e) {
      console.error(e);
    }
  }
  pdfDoc = null;
  numPages.value = 0;
  pageNum.value = 1;

  if (!props.source) {
    error.value = "Resource not found";
    loading.value = false;
    return;
  }

  try {
    const filePath = props.source.id;
    if (!filePath) {
      error.value = "Mediafile has no 'id', unable to locate source file";
      loading.value = false;
      return;
    }
    url.value = `/api/mediafile/${filePath}`;
    const response = await getMediafile(
      url.value,
      undefined,
      CacheStrategy.noCache,
    );
    if (!response || !response.ok) {
      throw new Error("Failed to fetch PDF");
    }

    const pdfBlob = await response.blob();
    const pdfUrl = URL.createObjectURL(pdfBlob);
    currentObjectUrl = pdfUrl;

    pageNum.value = 1;
    scale.value = 1;

    // load doc
    // pdfjs getDocument accepts url string or object; using url works
    const loadingTask = pdfjsLib.getDocument(pdfUrl);
    pdfDoc = await loadingTask.promise;

    numPages.value = pdfDoc?.numPages ?? 0;

    // ensure canvas context after DOM update
    await nextTick();
    if (canvas.value) {
      ctx.value = canvas.value.getContext("2d");
    }

    await nextTick();
    loading.value = false;
    await nextTick();

    await renderPage(pageNum.value);

    // setup resize observer to recompute decentralization
    if (!resizeObserver && spaceForPage.value) {
      resizeObserver = new ResizeObserver(() => determineDecentralization());
      resizeObserver.observe(spaceForPage.value);
      if (pageContainer.value) resizeObserver.observe(pageContainer.value);
    }

    loading.value = false;
  } catch (err: any) {
    console.error("PDF load failed:", err);
    error.value = err instanceof Error ? err.message : String(err);
    loading.value = false;
  }
}

watch(
  () => props.source,
  () => {
    void initialRender();
  },
  { immediate: true },
);

onUnmounted(() => {
  document.removeEventListener("fullscreenchange", onFullscreenChange);
  if (currentRenderTask && typeof currentRenderTask.cancel === "function") {
    try {
      currentRenderTask.cancel();
    } catch (e) {
      console.error(e);
    }
  }

  if (currentObjectUrl) {
    try {
      URL.revokeObjectURL(currentObjectUrl);
    } catch (e) {
      console.error(e);
    }
    currentObjectUrl = null;
  }

  if (pdfDoc && typeof pdfDoc.destroy === "function") {
    try {
      pdfDoc.destroy();
    } catch (e) {
      console.error(e);
    }
  }

  if (resizeObserver) {
    try {
      resizeObserver.disconnect();
    } catch (e) {
      console.error(e);
    }
    resizeObserver = null;
  }
});
</script>

<style>
.h-screen-86 {
  height: 86vh;
}

.textLayer {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
  opacity: 0.2;
  line-height: 1;
}
</style>
