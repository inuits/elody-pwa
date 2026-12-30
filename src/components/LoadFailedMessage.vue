<template>
  <div
    role="alert"
    data-cy="load-failed"
    class="flex flex-col items-center gap-2 p-4 text-text-body"
  >
    <p>{{ label("search.load-failed", "The results could not be loaded") }}</p>
    <div>
      <BaseButtonNew
        :label="label('search.retry', 'Try again')"
        @click="emit('retry')"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from "vue-i18n";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";

const emit = defineEmits<{ (event: "retry"): void }>();

const { t, te } = useI18n();
const label = (key: string, fallback: string): string =>
  te(key) ? t(key) : fallback;
</script>
