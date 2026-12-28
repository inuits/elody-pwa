<template>
  <div class="h-[62vh]">
    <MediaViewerNew
      :mediafiles="entities"
      :loading="entitiesLoading"
      crop-mediafile-coordinates-key=""
    />
  </div>
</template>

<script lang="ts" setup>
import type { Entity } from "@/generated-types/queries";
import MediaViewerNew from "@/components/base/MediaViewerNew.vue";

defineProps<{
  entities: Entity[];
  entitiesLoading: boolean;
}>();
</script>

<style></style>
