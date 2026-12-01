import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, ref } from "vue";
import {
  createMemoryHistory,
  createRouter,
  onBeforeRouteUpdate,
  RouterView,
} from "vue-router";

const mocks = vi.hoisted(() => ({
  variables: undefined as any,
  loaded: undefined as any,
  allowLeave: true,
  determineBreadcrumbsForEntity: vi.fn(),
  labelsQuery: vi.fn(() => Promise.resolve({ data: {} })),
  fetchCount: undefined as any,
  document: undefined as any,
  onError: undefined as any,
  typename: "Work",
}));

vi.mock("@vue/apollo-composable", async () => {
  const { computed, ref } = await import("vue");
  mocks.loaded = ref(false);
  mocks.fetchCount = ref(0);
  return {
    useQuery: (document: unknown, variables: any) => {
      mocks.variables = variables;
      mocks.document = document;
      return {
        result: computed(
          () =>
            mocks.loaded.value && {
              Entity: {
                __typename: mocks.typename,
                id: variables.id,
                type: "work",
                intialValues: { canUpdate: true },
                entityView: {},
                fetchCount: mocks.fetchCount.value,
              },
            },
        ),
        refetch: vi.fn(() => {
          mocks.fetchCount.value++;
          return Promise.resolve({ data: { Entity: { id: variables.id } } });
        }),
        onError: (callback: () => void) => (mocks.onError = callback),
      };
    },
    useApolloClient: () => ({
      resolveClient: () => ({
        query: mocks.labelsQuery,
      }),
    }),
  };
});
vi.mock("@/entityLayoutCache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/entityLayoutCache")>()),
  entityPageDocuments: () => ({
    entity: { name: "entity" },
    lean: { name: "lean" },
    labels: { name: "labels" },
  }),
}));
vi.mock("@/main", async () => {
  const { ref } = await import("vue");
  return {
    auth: { isAuthenticated: ref(true) },
    apolloClient: undefined,
    typeUrlMapping: { mapping: {}, reverseMapping: {} },
  };
});
vi.mock("vue-i18n", async () => {
  const { ref } = await import("vue");
  return { useI18n: () => ({ t: (key: string) => key, locale: ref("en") }) };
});
vi.mock("@/composables/useBreadcrumbs", () => ({
  useBreadcrumbs: () => ({
    determineBreadcrumbsForEntity: mocks.determineBreadcrumbsForEntity,
  }),
}));
vi.mock("@/composables/useEntityMediafileSelector", () => ({
  useEntityMediafileSelector: () => ({
    mediafileSelectionState: ref({}),
    addMediafileSelectionStateContext: vi.fn(),
    setEntityMediafiles: vi.fn(),
  }),
}));
vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({ getEditableMetadataKeys: vi.fn() }),
}));
vi.mock("@/composables/useEntityPageConfig", () => ({
  useEntityPageConfig: () => ({
    trackSeen: ref(false),
    jobStatusPolling: ref(false),
    showNavigationArrows: ref(false),
  }),
}));
vi.mock("@/composables/useJobStatusPolling", () => ({
  useJobStatusPolling: vi.fn(),
}));
vi.mock("@/composables/useSeenItems", () => ({
  useSeenItems: () => ({ markAsSeen: vi.fn() }),
}));
vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({
    getModalInfo: () => ({ open: false }),
    changeCloseConfirmation: vi.fn(),
  }),
}));

import EntitySingle from "@/views/EntitySingle.vue";
import useEntitySingle from "@/composables/useEntitySingle";

// Stands in for the entity form, whose update guard asks about unsaved
// changes and can cancel the navigation.
const FormWithLeavePrompt = defineComponent({
  name: "EntityColumn",
  setup() {
    onBeforeRouteUpdate(() => mocks.allowLeave);
    return () => h("div");
  },
});

const mountPage = async (loaded = true) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/:type/:id", name: "SingleEntity", component: EntitySingle },
    ],
  });
  router.push("/works/W-1");
  await router.isReady();
  mount(defineComponent({ render: () => h(RouterView) }), {
    global: {
      plugins: [router],
      provide: { config: { features: {} } },
      stubs: {
        EntityColumn: FormWithLeavePrompt,
        SpinnerLoader: true,
        EditModal: true,
        DeleteModal: true,
      },
    },
  });
  mocks.loaded.value = loaded;
  await flushPromises();
  return router;
};

describe("EntitySingle — moving to another record", () => {
  beforeEach(() => {
    mocks.allowLeave = true;
    mocks.loaded.value = false;
    mocks.determineBreadcrumbsForEntity.mockClear();
    mocks.labelsQuery.mockClear();
    mocks.fetchCount.value = 0;
    mocks.typename = "Work";
  });

  // The page loads the other record only once the navigation is confirmed:
  // cancelling the leave prompt keeps this record and its breadcrumbs.
  it("keeps the record when the leave prompt cancels the navigation", async () => {
    const router = await mountPage();
    mocks.determineBreadcrumbsForEntity.mockClear();
    mocks.allowLeave = false;
    await router.push("/works/W-2");
    await flushPromises();
    expect(router.currentRoute.value.params.id).toBe("W-1");
    expect(mocks.variables.id).toBe("W-1");
    expect(mocks.determineBreadcrumbsForEntity).not.toHaveBeenCalled();
  });

  it("asks for the relation labels only once the record has arrived", async () => {
    mocks.labelsQuery.mockClear();
    await mountPage(false);
    expect(mocks.labelsQuery).not.toHaveBeenCalled();
    mocks.loaded.value = true;
    await flushPromises();
    expect(mocks.labelsQuery).toHaveBeenCalledTimes(1);
    expect(mocks.labelsQuery.mock.calls[0][0].variables.id).toBe("W-1");
  });

  it("asks for the relation labels again when the record is fetched again, so a save shows the new relations", async () => {
    await mountPage();
    expect(mocks.labelsQuery).toHaveBeenCalledTimes(1);
    useEntitySingle().getRefetch()!();
    await flushPromises();
    expect(mocks.labelsQuery).toHaveBeenCalledTimes(2);
  });

  it("does not ask for the relation labels when the record fails to load", async () => {
    await mountPage(false);
    mocks.onError();
    await flushPromises();
    expect(mocks.labelsQuery).not.toHaveBeenCalled();
  });

  it("loads the other record once the navigation goes through", async () => {
    const router = await mountPage();
    await router.push("/works/W-2");
    await flushPromises();
    expect(mocks.variables.id).toBe("W-2");
  });
});
