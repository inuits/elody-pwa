import { watch, type Ref } from "vue";
import { useRoute, useRouter } from "vue-router";

export const COMMENT_THREAD_QUERY_PARAMETER = "commentThread";

export const useCommentThreadDeepLink = (
  entityId: string,
  threadIds: Readonly<Ref<string[]>>,
  isLoading: Readonly<Ref<boolean>>,
  openThread: (threadId: string) => void,
): void => {
  const route = useRoute();
  const router = useRouter();
  let handled: string | undefined;

  const dropParameter = () => {
    const query = { ...route.query };
    delete query[COMMENT_THREAD_QUERY_PARAMETER];
    router.replace({ query });
  };

  watch(
    () =>
      [
        route.query[COMMENT_THREAD_QUERY_PARAMETER],
        isLoading.value,
        threadIds.value,
      ] as const,
    ([requested, loading, ids]) => {
      if (typeof requested !== "string" || !requested) {
        handled = undefined;
        return;
      }
      if (requested === handled) return;
      if (route.params.id !== entityId || loading) return;
      handled = requested;
      if (ids.includes(requested)) openThread(requested);
      dropParameter();
    },
    { immediate: true },
  );
};
