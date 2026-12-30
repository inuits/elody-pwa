<template>
  <div
    class="relative w-full rounded-md overflow-hidden"
    :aria-busy="busy"
  >
    <progress class="block h-4 w-full" max="100" :value="progress">
      {{ t("actions.progress-bar.percentage", [Math.round(progress)]) }}
    </progress>
    <div
      v-if="busy"
      class="busy-segment absolute inset-y-0 rounded-md motion-reduce:hidden"
    ></div>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from "vue-i18n";

withDefaults(defineProps<{ progress: number; busy?: boolean }>(), {
  busy: false,
});

const { t } = useI18n();
</script>

<style scoped>
progress {
  -webkit-appearance: none;
  appearance: none;
  background-color: var(--color-surface-sunken);
}

progress::-webkit-progress-bar {
  background-color: var(--color-surface-sunken);
}

progress::-webkit-progress-value {
  background-color: var(--color-commit);
}

progress::-moz-progress-bar {
  background-color: var(--color-commit);
}

.busy-segment {
  width: var(--progress-bar-segment-width);
  background-color: var(--progress-bar-segment-color);
  animation: slide var(--progress-bar-busy-duration) ease-in-out infinite
    alternate;
}

@keyframes slide {
  from {
    left: 0;
  }
  to {
    left: calc(100% - var(--progress-bar-segment-width));
  }
}
</style>
