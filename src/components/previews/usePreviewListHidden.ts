import { ref, watch } from "vue";

const persistedFlag = (storageKey: string) => {
  const flag = ref<boolean>(localStorage.getItem(storageKey) === "true");
  watch(flag, (value) => localStorage.setItem(storageKey, String(value)));
  return flag;
};

export const previewListHidden = persistedFlag("elody-preview-list-hidden");
export const previewInfoHidden = persistedFlag("elody-preview-info-hidden");
