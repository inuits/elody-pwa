import { ref, watch } from "vue";

const STORAGE_KEY = "elody-preview-list-hidden";

export const previewListHidden = ref<boolean>(
  localStorage.getItem(STORAGE_KEY) === "true",
);

watch(previewListHidden, (hidden) =>
  localStorage.setItem(STORAGE_KEY, String(hidden)),
);
