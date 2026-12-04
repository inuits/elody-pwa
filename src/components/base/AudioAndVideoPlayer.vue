<template>
  <div class="w-full h-full relative flex flex-col">
    <ViewerToolbar
      v-model:playback-rate="playbackRate"
      mode="av"
      :floating="true"
      :mediafile-id="props.source?.id"
      :original-filename="props.source?.intialValues?.original_filename"
    />
    <div class="flex-1 min-h-0" v-if="mediaType === 'Video'">
      <video
        ref="media"
        class="w-full h-full bg-surface"
        preload="auto"
        controls
        controlsList="nodownload"
      >
        <source :src="getFileUrl()" :type="mimetype" />
        Video not supported
      </video>
    </div>
    <div
      v-else
      class="flex-1 min-h-0 flex items-center justify-center bg-surface px-(--viewer-audio-inset)"
    >
      <div
        data-testid="audio-player"
        class="flex flex-col items-center gap-3 w-full max-w-(--viewer-audio-max-width)"
      >
        <unicon class="h-24 w-24 text-neutral-70" :name="Unicons.Music.name" />
        <p class="max-w-full truncate text-table text-text-body">
          {{ props.source?.intialValues?.original_filename }}
        </p>
        <audio ref="media" class="w-full" controls controlsList="nodownload">
          <source :src="getFileUrl()" :type="mimetype" />
          {{ $t("audio.no-support") }}
        </audio>
      </div>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import { Unicons } from "@/types";
import { ref, inject, watch } from "vue";
import ViewerToolbar from "@/components/ViewerToolbar.vue";

type AudioAndVideoPlayerMediaType = "Audio" | "Video";

const props = defineProps<{
  source?: any;
  mediaType: AudioAndVideoPlayerMediaType;
}>();

const { getValueOfMediafile } = useEntityMediafileSelector();

const mediafileViewerContext: any = inject("mediafileViewerContext", "");

const media = ref<HTMLMediaElement>();
const playbackRate = ref<number>(1);
watch([playbackRate, media], ([rate, element]) => {
  if (element) element.playbackRate = rate;
});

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
