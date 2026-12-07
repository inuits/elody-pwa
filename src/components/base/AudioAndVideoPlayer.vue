<template>
  <div class="w-full h-full relative flex flex-col">
    <div
      v-if="mediaType === 'Video'"
      ref="stage"
      data-testid="video-stage"
      class="relative flex-1 min-h-0 bg-surface"
    >
      <video
        ref="media"
        class="w-full h-full"
        preload="auto"
        v-on="mediaListeners"
        @click="togglePlay"
      >
        <source :src="getFileUrl()" :type="mimetype" />
        Video not supported
      </video>
      <ViewerToolbar v-bind="toolbarProps" v-on="toolbarListeners" />
    </div>
    <div
      v-else
      class="relative flex-1 min-h-0 flex items-center justify-center bg-surface px-(--viewer-audio-inset)"
    >
      <div
        data-testid="audio-player"
        class="flex flex-col items-center gap-3 w-full max-w-(--viewer-audio-max-width)"
      >
        <unicon class="h-24 w-24 text-neutral-70" :name="Unicons.Music.name" />
        <p
          v-if="!hideFilename"
          class="max-w-full truncate text-table text-text-body"
        >
          {{ props.source?.intialValues?.original_filename }}
        </p>
        <audio ref="media" v-on="mediaListeners">
          <source :src="getFileUrl()" :type="mimetype" />
          {{ $t("audio.no-support") }}
        </audio>
      </div>
      <ViewerToolbar v-bind="toolbarProps" v-on="toolbarListeners" />
    </div>
  </div>
</template>
<script lang="ts" setup>
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import { Unicons } from "@/types";
import { computed, ref, inject, watch } from "vue";
import ViewerToolbar from "@/components/ViewerToolbar.vue";

type AudioAndVideoPlayerMediaType = "Audio" | "Video";

const props = defineProps<{
  source?: any;
  mediaType: AudioAndVideoPlayerMediaType;
  hideFilename?: boolean;
}>();

const { getValueOfMediafile } = useEntityMediafileSelector();

const mediafileViewerContext: any = inject("mediafileViewerContext", "");

const media = ref<HTMLMediaElement>();
const stage = ref<HTMLElement>();
const playbackRate = ref<number>(1);
const playing = ref<boolean>(false);
const muted = ref<boolean>(false);
const currentTime = ref<number>(0);
const duration = ref<number>(0);
watch([playbackRate, media], ([rate, element]) => {
  if (element) element.playbackRate = rate;
});

const togglePlay = () => {
  const element = media.value;
  if (!element) return;
  if (element.paused) element.play()?.catch(() => {});
  else element.pause();
};

const mediaListeners = {
  play: () => (playing.value = true),
  pause: () => (playing.value = false),
  ended: () => (playing.value = false),
  timeupdate: () => (currentTime.value = media.value?.currentTime ?? 0),
  loadedmetadata: () => (duration.value = media.value?.duration ?? 0),
  durationchange: () => (duration.value = media.value?.duration ?? 0),
  volumechange: () => (muted.value = media.value?.muted ?? false),
};

const toolbarProps = computed(() => ({
  mode: "av" as const,
  floating: true,
  mediafileId: props.source?.id,
  originalFilename: props.source?.intialValues?.original_filename,
  playbackRate: playbackRate.value,
  playing: playing.value,
  muted: muted.value,
  currentTime: currentTime.value,
  duration: duration.value,
  canFullscreen: props.mediaType === "Video",
  keepVisible: !playing.value,
}));

const toolbarListeners = {
  "update:playbackRate": (rate: number) => (playbackRate.value = rate),
  "toggle-play": togglePlay,
  "toggle-mute": () => {
    if (media.value) media.value.muted = !media.value.muted;
  },
  seek: (time: number) => {
    if (media.value) media.value.currentTime = time;
    currentTime.value = time;
  },
  fullscreen: () => stage.value?.requestFullscreen?.(),
};

const mimetype = ref<string>(
  getValueOfMediafile(mediafileViewerContext, "mimetype") || "no-type",
);

const getFileUrl = (): string => {
  const fileLocation: string | undefined = props.source.id;

  if (!fileLocation)
    throw Error(`No ${props.mediaType} id was found in mediafile`);

  if (props.mediaType === "Video") {
    mimetype.value = "video/mp4";
  } else {
    mimetype.value = "audio/mp3";
  }

  return `/api/mediafile/${fileLocation}`;
};
</script>
