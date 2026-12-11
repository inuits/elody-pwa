import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, reactive, ref, type EffectScope } from "vue";

const route = reactive({
  params: { type: "work_word", id: "W-1" } as Record<string, string>,
  query: {} as Record<string, string>,
});
const replace = vi.fn((location: any) => {
  route.query = location.query;
});

vi.mock("vue-router", () => ({
  useRoute: () => route,
  useRouter: () => ({ replace }),
}));

import {
  COMMENT_THREAD_QUERY_PARAMETER,
  useCommentThreadDeepLink,
} from "../useCommentThreadDeepLink";

const scopes: EffectScope[] = [];

const setup = (options: {
  entityId?: string;
  threadIds?: string[];
  isLoading?: boolean;
}) => {
  const threadIds = ref(options.threadIds ?? ["CMT-1", "CMT-2"]);
  const isLoading = ref(options.isLoading ?? false);
  const openThread = vi.fn();
  const scope = effectScope();
  scopes.push(scope);
  scope.run(() =>
    useCommentThreadDeepLink(
      options.entityId ?? "W-1",
      threadIds,
      isLoading,
      openThread,
    ),
  );
  return { threadIds, isLoading, openThread, scope };
};

describe("useCommentThreadDeepLink", () => {
  beforeEach(() => {
    route.params = { type: "work_word", id: "W-1" };
    route.query = {};
    replace.mockClear();
  });

  afterEach(() => {
    scopes.splice(0).forEach((scope) => scope.stop());
  });

  it("uses commentThread as the query parameter", () => {
    expect(COMMENT_THREAD_QUERY_PARAMETER).toBe("commentThread");
  });

  it("opens the thread named in the url and removes it from the url", () => {
    route.query = { commentThread: "CMT-2", tab: "x" };

    const { openThread } = setup({});

    expect(openThread).toHaveBeenCalledExactlyOnceWith("CMT-2");
    expect(replace).toHaveBeenCalledWith({ query: { tab: "x" } });
  });

  it("waits for the threads to be loaded", async () => {
    route.query = { commentThread: "CMT-3" };
    const { openThread, isLoading, threadIds } = setup({
      isLoading: true,
      threadIds: [],
    });

    expect(openThread).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();

    threadIds.value = ["CMT-1", "CMT-3"];
    isLoading.value = false;
    await nextTick();

    expect(openThread).toHaveBeenCalledExactlyOnceWith("CMT-3");
  });

  it("only drops the parameter for a thread that is not on this entity", () => {
    route.query = { commentThread: "CMT-9" };

    const { openThread } = setup({});

    expect(openThread).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith({ query: {} });
  });

  it("leaves the url alone for comments of another entity on the page", () => {
    route.query = { commentThread: "CMT-1" };

    const { openThread } = setup({ entityId: "E-1" });

    expect(openThread).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("does nothing without the parameter", () => {
    const { openThread } = setup({});

    expect(openThread).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("opens the thread once, even when the threads reload", async () => {
    route.query = { commentThread: "CMT-1" };
    const { openThread, threadIds } = setup({});

    threadIds.value = ["CMT-1", "CMT-2", "CMT-4"];
    await nextTick();

    expect(openThread).toHaveBeenCalledOnce();
  });

  it("opens a thread linked while the page is already open", async () => {
    const { openThread } = setup({});

    route.query = { commentThread: "CMT-1" };
    await nextTick();

    expect(openThread).toHaveBeenCalledExactlyOnceWith("CMT-1");
  });
});
