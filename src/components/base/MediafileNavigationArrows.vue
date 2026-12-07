<template>
  <div
    :class="
      edges
        ? 'absolute inset-x-(--viewer-float-offset) top-1/2 -translate-y-1/2 z-[5] flex justify-between pointer-events-none'
        : 'flex items-center gap-2'
    "
  >
    <button
      class="pointer-events-auto"
      :class="edgeButtonClasses"
      type="button"
      data-testid="nav-prev-mediafile"
      :aria-label="$t('media-viewer.previous-file')"
      :title="$t('media-viewer.previous-file')"
      @click="$emit('previous')"
    >
      <unicon
        :name="edges ? Unicons.AngleLeft.name : Unicons.ArrowCircleLeft.name"
        height="20"
        class="text-neutral-700 cursor-pointer"
      />
    </button>
    <button
      class="pointer-events-auto"
      :class="edgeButtonClasses"
      type="button"
      data-testid="nav-next-mediafile"
      :aria-label="$t('media-viewer.next-file')"
      :title="$t('media-viewer.next-file')"
      @click="$emit('next')"
    >
      <unicon
        :name="edges ? Unicons.AngleRight.name : Unicons.ArrowCircleRight.name"
        height="20"
        class="text-neutral-700 cursor-pointer"
      />
    </button>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { Unicons } from "@/types";

const props = defineProps<{ edges?: boolean }>();

const edgeButtonClasses = computed(() =>
  props.edges
    ? "flex items-center justify-center size-(--viewer-edge-arrow-size) rounded-full bg-background-light border border-border-subtle shadow-overlay"
    : undefined,
);

defineEmits<{
  (event: "previous"): void;
  (event: "next"): void;
}>();
</script>
