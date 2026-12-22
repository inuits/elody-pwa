import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { shallowMount } from "@vue/test-utils";
import {
  breadcrumbRoutes,
  rootRoute,
  useBreadcrumbs,
} from "@/composables/useBreadcrumbs";
import {
  AdvancedFilterTypes,
  Entitytyping,
  RouteNames,
  SearchInputType,
} from "@/generated-types/queries";
import BreadCrumbs from "@/components/BreadCrumbs.vue";
import type { TranslationEntry } from "@/composables/useMultilingualField";

const mocks = vi.hoisted(() => ({
  locale: { value: "en" },
  push: vi.fn(),
  replace: vi.fn(),
  apolloQuery: vi.fn(),
  afterEach: vi.fn(),
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: mocks.locale,
  }),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({
    beforeEach: vi.fn(),
    afterEach: mocks.afterEach,
    push: mocks.push,
    replace: mocks.replace,
    resolve: () => ({ href: "/resolved" }),
  }),
}));

vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => ({ isEdit: false, discard: vi.fn(), save: vi.fn() }),
}));

vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({ discardEditForForm: vi.fn() }),
}));

vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ closeModal: vi.fn() }),
}));

vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({ confirm: vi.fn().mockResolvedValue("cancel") }),
}));

vi.mock("@/main", () => ({
  typeUrlMapping: { mapping: {}, reverseMapping: {} },
  apolloClient: { query: mocks.apolloQuery },
  i18n: { global: { t: (key: string) => key, locale: "en" } },
}));

const config = {
  features: {
    supportsMultilingualMetadataEditing: false,
    routerConfig: [],
  },
};

describe("useBreadcrumbs", () => {
  it("Should have correct filters when creating them", async () => {
    const id = "test_id";
    const entityType = Entitytyping.BaseEntity;
    const key = ["elody:1|relations.hasBaseEntity.key"];

    const createFiltersSpy = vi.spyOn(useBreadcrumbs(config), "createFilters");
    const createdFilters = createFiltersSpy(id, entityType, undefined, key);

    expect(createFiltersSpy).toHaveBeenCalledTimes(1);
    expect(createFiltersSpy).toHaveBeenCalledWith(
      id,
      entityType,
      undefined,
      key,
    );
    expect(createFiltersSpy).toHaveReturned();
    expect(createdFilters).toEqual({
      type: "BaseEntity",
      limit: 20,
      skip: 1,
      searchValue: {
        value: "",
        isAsc: false,
        key: "title",
        order_by: "date_updated",
      },
      searchInputType: SearchInputType.AdvancedInputType,
      advancedSearchValue: [],
      advancedFilterInputs: [
        {
          match_exact: true,
          type: AdvancedFilterTypes.Type,
          value: entityType,
        },
        {
          match_exact: true,
          type: AdvancedFilterTypes.Selection,
          key: [`elody:1|relations.hasBaseEntity.key`],
          value: "test_id",
        },
      ],
    });
  });

  it("Should have a root route title when clearing breadcrumb path and adding overview page", async () => {
    const title = "this_is_an_overviewpage test";

    expect(breadcrumbRoutes.value).toEqual([]);
    breadcrumbRoutes.value = [
      {
        title: "SingleEntity",
        overviewPage: "SingleEntity",
      },
    ];
    expect(breadcrumbRoutes.value).toEqual([
      {
        title: "SingleEntity",
        overviewPage: "SingleEntity",
      },
    ]);

    const clearBreadcrumbPathAndAddOverviewPageSpy = vi.spyOn(
      useBreadcrumbs(config),
      "clearBreadcrumbPathAndAddOverviewPage",
    );
    clearBreadcrumbPathAndAddOverviewPageSpy(title);

    expect(clearBreadcrumbPathAndAddOverviewPageSpy).toHaveBeenCalledTimes(1);
    expect(clearBreadcrumbPathAndAddOverviewPageSpy).toHaveBeenCalledWith(
      "this_is_an_overviewpage test",
    );
    expect(clearBreadcrumbPathAndAddOverviewPageSpy).toHaveReturned();
    expect(breadcrumbRoutes.value).toEqual([]);
    expect(rootRoute.value.rootId).toEqual(undefined);
    expect(rootRoute.value.rootTitle).toEqual("this_is_an_overviewpage test");
  });

  it("Should have an overviewPage in the breadcrumbroutes after adding them", async () => {
    expect(breadcrumbRoutes.value).toEqual([]);

    const breadcrumbs = [
      {
        relation: "hasAsset",
        entityType: Entitytyping.Set,
      },
      {
        relation: "isCreatorFor",
        entityType: Entitytyping.Creator,
      },
      {
        relation: "hasAsset",
        entityType: Entitytyping.AssetPart,
      },
      {
        relation: "isInstitutionFor",
        entityType: Entitytyping.Institution,
      },
      {
        overviewPage: RouteNames.SingleEntity,
      },
    ];

    const addOverviewPageToBreadcrumbSpy = vi.spyOn(
      useBreadcrumbs(config),
      "addOverviewPageToBreadcrumb",
    );
    addOverviewPageToBreadcrumbSpy(breadcrumbs);

    expect(addOverviewPageToBreadcrumbSpy).toHaveBeenCalledTimes(1);
    expect(addOverviewPageToBreadcrumbSpy).toHaveBeenCalledWith(breadcrumbs);
    expect(addOverviewPageToBreadcrumbSpy).toHaveReturned();
    expect(breadcrumbRoutes.value).toEqual([
      {
        title: "SingleEntity",
        overviewPage: "SingleEntity",
      },
    ]);
  });

  it("Should store a TranslationEntry array as rootTitle via setRootRoute", () => {
    const translations: TranslationEntry[] = [
      { key: "title", value: "English title", lang: "en" },
      { key: "title", value: "Nederlandse titel", lang: "nl" },
    ];

    useBreadcrumbs(config).setRootRoute("root-id", translations as any);

    expect(rootRoute.value.rootTitle).toEqual(translations);
  });

  it("Should get correct breadcrumbs based on config", async () => {
    const config = {
      routerConfig: [
        {
          path: "/",
          name: "Home",
          component: {
            _custom: {
              type: "component-definition",
              display: "HomeWrapper",
              tooltip: "Component definition",
              file: "/app/inuits-dams-pwa/src/views/HomeWrapper.vue",
            },
          },
          meta: {
            title: "Home",
            type: "entities",
            requiresAuth: true,
            entityType: "archivalCollection",
            breadcrumbs: [
              {
                overviewPage: "ArchivalCollections",
              },
            ],
          },
          children: [
            {
              path: ":type/:id",
              name: "SingleEntity",
              component: {
                _custom: {
                  type: "component-definition",
                  display: "SingleEntity",
                  tooltip: "Component definition",
                  file: "/app/inuits-dams-pwa/src/views/SingleEntity.vue",
                },
              },
              meta: {
                title: "Single Entity",
                requiresAuth: true,
              },
            },
            {
              path: "documents",
              name: "Documents",
              component: {
                _custom: {
                  type: "component-definition",
                  display: "Home",
                  tooltip: "Component definition",
                  file: "/app/inuits-dams-pwa/src/views/Home.vue",
                },
              },
              meta: {
                title: "navigation.documents",
                requiresAuth: true,
                type: "entities",
                entityType: "document",
                breadcrumbs: [
                  {
                    relation: "hasDocument",
                    entityType: "collectionPart",
                  },
                  {
                    relation: "hasDocument",
                    entityType: "set",
                  },
                  {
                    relation: "isContentDocumentTypeFor",
                    entityType: "contentDocumentType",
                  },
                  {
                    relation: "isFormalDocumentTypeFor",
                    entityType: "formalDocumentType",
                  },
                  {
                    overviewPage: "Documents",
                  },
                ],
              },
            },
          ],
        },
        {},
        {},
      ],
    };

    const getRouteBreadcrumbsOfEntitySpy = vi.spyOn(
      useBreadcrumbs(config),
      "getRouteBreadcrumbsOfEntity",
    );
    const routeBreadcrumbs = getRouteBreadcrumbsOfEntitySpy("document");

    expect(getRouteBreadcrumbsOfEntitySpy).toHaveBeenCalledTimes(1);
    expect(getRouteBreadcrumbsOfEntitySpy).toHaveReturned();
    expect(routeBreadcrumbs).toEqual([
      {
        relation: "hasDocument",
        entityType: "collectionPart",
      },
      {
        relation: "hasDocument",
        entityType: "set",
      },
      {
        relation: "isContentDocumentTypeFor",
        entityType: "contentDocumentType",
      },
      {
        relation: "isFormalDocumentTypeFor",
        entityType: "formalDocumentType",
      },
      {
        overviewPage: "Documents",
      },
    ]);
  });
});

describe("useBreadcrumbs after a navigation", () => {
  const toOverview = {
    params: {},
    meta: { breadcrumbs: [{ overviewPage: "Works", title: "Werken" }] },
  };
  const afterNavigation = () => {
    useBreadcrumbs({});
    return mocks.afterEach.mock.calls.at(-1)![0];
  };

  beforeEach(() => {
    breadcrumbRoutes.value = [
      { id: "", overviewPage: "Works", title: "Werken", type: "" },
    ];
    rootRoute.value = { rootId: "W-1", rootTitle: "music work" } as any;
  });

  it("resets the path to the overview page it arrived on", () => {
    afterNavigation()(toOverview, {}, undefined);
    expect(breadcrumbRoutes.value).toEqual([]);
    expect(rootRoute.value.rootTitle).toBe("Werken");
  });

  // A leave prompt (unsaved changes) can cancel the navigation; the page and
  // its breadcrumbs stay as they were.
  it("keeps the path when the navigation was cancelled", () => {
    afterNavigation()(toOverview, {}, { type: 4 });
    expect(breadcrumbRoutes.value).toHaveLength(1);
    expect(rootRoute.value.rootTitle).toBe("music work");
  });
});

describe("useBreadcrumbs determineBreadcrumbsForEntity", () => {
  const breadcrumbConfig = {
    routerConfig: [{ name: RouteNames.Home, children: [] }],
  };

  beforeEach(() => {
    rootRoute.value = {} as any;
    breadcrumbRoutes.value = [];
  });

  it("clears any previous breadcrumb path and sets the root route from the given entity", async () => {
    breadcrumbRoutes.value = [
      { id: "stale", type: "stale", title: "Stale", overviewPage: "" } as any,
    ];

    const entity = {
      id: "entity-1",
      type: "someType",
      intialValues: { title: "Entity One", typePillLabel: "Some Type" },
    } as any;

    await useBreadcrumbs(breadcrumbConfig).determineBreadcrumbsForEntity(
      entity,
    );

    expect(breadcrumbRoutes.value).toEqual([]);
    expect(rootRoute.value.rootId).toBe("entity-1");
    expect(rootRoute.value.rootTitle).toBe("Entity One");
    expect(rootRoute.value.typePillLabel).toBe("Some Type");
  });

  it("remembers every id and type the entity's page can be reached by", async () => {
    const entity = {
      id: "entity-1",
      uuid: "uuid-1",
      type: "person",
      __typename: "Person",
      intialValues: { title: "Entity One", slug: "P-001" },
    } as any;

    await useBreadcrumbs(breadcrumbConfig).determineBreadcrumbsForEntity(
      entity,
    );

    expect(rootRoute.value.rootRouteIds).toEqual([
      "entity-1",
      "uuid-1",
      "P-001",
    ]);
    expect(rootRoute.value.rootTypes).toEqual(["person", "Person"]);
  });

  it("stops without adding any breadcrumb when the entity's type has no configured breadcrumbs route", async () => {
    const entity = {
      id: "entity-2",
      type: "unconfiguredType",
      intialValues: { title: "Entity Two" },
    } as any;

    await useBreadcrumbs(breadcrumbConfig).determineBreadcrumbsForEntity(
      entity,
    );

    expect(breadcrumbRoutes.value).toEqual([]);
  });
});

describe("useBreadcrumbs determineBreadcrumbsFromRouteConfig", () => {
  const routeConfig = {
    features: { supportsMultilingualMetadataEditing: false },
    routerConfig: [
      {
        name: RouteNames.Home,
        children: [
          {
            name: "Works",
            meta: {
              entityType: "work",
              breadcrumbs: [
                { entityType: "collection", relation: "isIn" },
                { overviewPage: "Works" },
              ],
            },
          },
        ],
      },
    ],
  };

  const entity = {
    id: "W-1",
    type: "work",
    intialValues: { title: "Oasis", typePillLabel: "Work" },
  } as any;

  const historyBreadcrumbs = [
    { current: true, title: "history.title" },
    { entity: true, routeName: RouteNames.SingleEntity },
  ];

  beforeEach(() => {
    rootRoute.value = {} as any;
    breadcrumbRoutes.value = [];
    mocks.apolloQuery.mockReset();
    mocks.apolloQuery
      .mockResolvedValueOnce({
        data: {
          Entities: {
            results: [
              {
                id: "C-1",
                type: "collection",
                intialValues: { title: "Collection" },
              },
            ],
          },
        },
      })
      .mockResolvedValue({ data: { Entities: { results: [] } } });
  });

  it("adds the entity as the last crumb, leading to the configured route", async () => {
    await useBreadcrumbs(routeConfig).determineBreadcrumbsFromRouteConfig(
      historyBreadcrumbs,
      entity,
    );

    expect(breadcrumbRoutes.value[breadcrumbRoutes.value.length - 1]).toEqual({
      id: "W-1",
      type: "work",
      title: "Oasis",
      routeName: RouteNames.SingleEntity,
    });
  });

  it("follows the entity's own breadcrumb path and lets its parents lead to the configured route too", async () => {
    await useBreadcrumbs(routeConfig).determineBreadcrumbsFromRouteConfig(
      historyBreadcrumbs,
      entity,
    );

    const parent = breadcrumbRoutes.value.find((crumb) => crumb.id === "C-1");
    expect(parent?.routeName).toBe(RouteNames.SingleEntity);
  });

  it("uses a plain configured title for the current crumb, without the entity's type pill", async () => {
    await useBreadcrumbs(routeConfig).determineBreadcrumbsFromRouteConfig(
      historyBreadcrumbs,
      entity,
    );

    expect(rootRoute.value.rootTitle).toBe("history.title");
    expect(rootRoute.value.typePillLabel).toBeUndefined();
  });

  it("remembers the slug of the primary entity as one of its ids", async () => {
    await useBreadcrumbs(routeConfig).determineBreadcrumbsFromRouteConfig(
      historyBreadcrumbs,
      { ...entity, intialValues: { ...entity.intialValues, slug: "oasis" } },
    );

    expect(rootRoute.value.rootRouteIds).toContain("oasis");
  });

  it("takes the current title from a related entity and shows the configured pill label", async () => {
    const related = [
      { id: "W-1", type: "work_word", intialValues: { title: "Work title" } },
      {
        id: "M-1",
        type: "manifestation_word",
        intialValues: { title: "Manifestation title" },
      },
    ] as any[];

    await useBreadcrumbs(routeConfig).determineBreadcrumbsFromRouteConfig(
      [
        {
          current: true,
          pillLabel: "navigation.wem",
          title: { type: "manifestation", key: "title" },
        },
        { overviewPage: "HomePage", title: "navigation.home" },
      ],
      related[1],
      related,
    );

    expect(rootRoute.value.rootId).toBe("M-1");
    expect(rootRoute.value.rootTitle).toBe("Manifestation title");
    expect(rootRoute.value.typePillLabel).toEqual(
      expect.objectContaining({ formatter: "pill" }),
    );
    expect(breadcrumbRoutes.value).toEqual([
      { overviewPage: "HomePage", title: "navigation.home" },
    ]);
  });
});

describe("BreadCrumbs navigation", () => {
  const mountBreadCrumbs = () =>
    shallowMount(BreadCrumbs, {
      global: {
        provide: {
          config: { features: { supportsMultilingualMetadataEditing: false } },
        },
        stubs: { unicon: true },
      },
    });

  beforeEach(() => {
    mocks.push.mockClear();
    mocks.replace.mockClear();
    rootRoute.value = { rootTitle: "history.title" } as any;
  });

  it("opens the route a crumb names, instead of swapping the ids of the current page", async () => {
    breadcrumbRoutes.value = [
      {
        id: "W-1",
        type: "work",
        title: "Oasis",
        overviewPage: "",
        routeName: RouteNames.SingleEntity,
      } as any,
    ];
    const wrapper = mountBreadCrumbs();

    await wrapper.find("nav a").trigger("click");

    expect(mocks.push).toHaveBeenCalledWith({
      name: RouteNames.SingleEntity,
      params: { id: "W-1", type: "work" },
    });
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("keeps swapping the ids of the current page for a crumb without a route name", async () => {
    breadcrumbRoutes.value = [
      { id: "C-1", type: "collection", title: "Collection", overviewPage: "" },
    ];
    const wrapper = mountBreadCrumbs();

    await wrapper.find("nav a").trigger("click");

    expect(mocks.replace).toHaveBeenCalledWith({
      params: { id: "C-1", type: "collection" },
    });
    expect(mocks.push).not.toHaveBeenCalled();
  });
});

describe("BreadCrumbs multilingual title resolution", () => {
  const mountBreadCrumbs = () =>
    shallowMount(BreadCrumbs, {
      global: {
        provide: {
          config: { features: { supportsMultilingualMetadataEditing: false } },
        },
        stubs: { unicon: true, BaseTooltip: false },
      },
    });

  beforeEach(() => {
    mocks.locale.value = "en";
    rootRoute.value = {} as any;
    breadcrumbRoutes.value = [];
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows the value for the current locale when rootTitle is a TranslationEntry array", () => {
    rootRoute.value.rootTitle = [
      { key: "title", value: "English title", lang: "en" },
      { key: "title", value: "Nederlandse titel", lang: "nl" },
    ] as TranslationEntry[];
    const wrapper = mountBreadCrumbs();
    expect(wrapper.text()).toContain("English title");
    expect(wrapper.text()).not.toContain("Nederlandse titel");
  });

  it("shows the value for the nl locale when locale is nl and rootTitle is a TranslationEntry array", () => {
    mocks.locale.value = "nl";
    rootRoute.value.rootTitle = [
      { key: "title", value: "English title", lang: "en" },
      { key: "title", value: "Nederlandse titel", lang: "nl" },
    ] as TranslationEntry[];
    const wrapper = mountBreadCrumbs();
    expect(wrapper.text()).toContain("Nederlandse titel");
    expect(wrapper.text()).not.toContain("English title");
  });

  it("falls back to the first entry when no translation matches the current locale", () => {
    mocks.locale.value = "fr";
    rootRoute.value.rootTitle = [
      { key: "title", value: "English title", lang: "en" },
      { key: "title", value: "Nederlandse titel", lang: "nl" },
    ] as TranslationEntry[];
    const wrapper = mountBreadCrumbs();
    expect(wrapper.text()).toContain("English title");
  });

  it("passes a string rootTitle through t()", () => {
    rootRoute.value.rootTitle = "navigation.home";
    const wrapper = mountBreadCrumbs();
    expect(wrapper.text()).toContain("navigation.home");
  });

  it("shows empty string when rootTitle is undefined", () => {
    const wrapper = mountBreadCrumbs();
    expect(wrapper.text()).toBe("");
  });

  it("shows the previousRoute title for the matching locale when it is a TranslationEntry array", () => {
    mocks.locale.value = "nl";
    breadcrumbRoutes.value = [
      {
        id: "123",
        type: "entity",
        overviewPage: "Home",
        title: [
          { key: "title", value: "Previous English", lang: "en" },
          { key: "title", value: "Vorig Nederlands", lang: "nl" },
        ] as TranslationEntry[],
      },
    ];
    const wrapper = mountBreadCrumbs();
    expect(wrapper.text()).toContain("Vorig Nederlands");
    expect(wrapper.text()).not.toContain("Previous English");
  });
});
