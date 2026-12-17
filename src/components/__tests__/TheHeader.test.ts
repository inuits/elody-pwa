import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { shallowMount } from "@vue/test-utils";
import { ref, computed } from "vue";
import TheHeader from "@/components/TheHeader.vue";
import { isCompact } from "@/composables/useNavMenu";

const mockRoute = ref({
  name: "SingleEntity",
  params: { type: "assets", id: "entity-1" } as Record<string, unknown>,
});

const mockEntityPageConfig = {
  actions: ref<unknown[]>([]),
  hasEditMetadataButton: ref<boolean | undefined>(undefined),
  deleteButton: ref<unknown>(undefined),
  showHistoryButton: ref<boolean>(false),
};

const mockIsAuthenticated = ref(true);
const mockHasRoute = vi.fn<(name: string) => boolean>(() => true);

vi.mock("vue-router", () => ({
  useRoute: () => mockRoute.value,
  useRouter: () => ({ hasRoute: mockHasRoute }),
}));

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (k: string) => k }),
}));

vi.mock("@/main", () => ({
  auth: { isAuthenticated: computed(() => mockIsAuthenticated.value) },
}));

vi.mock("@/composables/useEntityPageConfig", () => ({
  useEntityPageConfig: () => ({
    actions: mockEntityPageConfig.actions,
    hasEditMetadataButton: mockEntityPageConfig.hasEditMetadataButton,
    deleteButton: mockEntityPageConfig.deleteButton,
    showHistoryButton: mockEntityPageConfig.showHistoryButton,
  }),
}));

vi.mock("@/composables/usePageStatus", () => ({
  usePageStatus: () => ({ pageStatus: ref(undefined) }),
}));

vi.mock("@/helpers", () => ({
  mapUrlToEntityType: (slug: string) => (slug === "assets" ? "Asset" : slug),
  getRouteMetadataInfoFromEntity: () => undefined,
}));

const refreshAction = {
  type: "elody",
  action: "RefreshMetadata",
  label: "header.refresh",
  icon: "Refresh",
};

const mountHeader = () =>
  shallowMount(TheHeader, {
    global: {
      provide: {
        config: { features: { simpleSearch: false, hasTenantSelect: false } },
      },
    },
  });

describe("TheHeader context menu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.value = {
      name: "SingleEntity",
      params: { type: "assets", id: "entity-1" },
    };
    mockEntityPageConfig.actions.value = [];
    mockEntityPageConfig.hasEditMetadataButton.value = undefined;
    mockEntityPageConfig.deleteButton.value = undefined;
    mockEntityPageConfig.showHistoryButton.value = false;
    mockIsAuthenticated.value = true;
    mockHasRoute.mockReturnValue(true);
  });

  it("offers a spot next to the title for the page's create action", () => {
    const html = mountHeader().html();
    expect(html.indexOf('id="page-header-create"')).toBeGreaterThan(-1);
    expect(html.indexOf("bread-crumbs-stub")).toBeLessThan(
      html.indexOf('id="page-header-create"'),
    );
  });

  it("renders HeaderContextMenuActions when on a single-entity page with configured actions", () => {
    mockEntityPageConfig.actions.value = [refreshAction];

    const wrapper = mountHeader();
    const menu = wrapper.findComponent({ name: "HeaderContextMenuActions" });

    expect(menu.exists()).toBe(true);
    expect(menu.props("actions")).toEqual([refreshAction]);
    expect(menu.props("entityId")).toBe("entity-1");
    expect(menu.props("entityType")).toBe("Asset");
  });

  it("does not render HeaderContextMenuActions when actions list is empty", () => {
    mockEntityPageConfig.actions.value = [];

    const wrapper = mountHeader();

    expect(
      wrapper.findComponent({ name: "HeaderContextMenuActions" }).exists(),
    ).toBe(false);
  });

  it("does not render HeaderContextMenuActions on non-single-entity routes", () => {
    mockRoute.value = {
      name: "EntityList",
      params: { type: "assets" },
    };
    mockEntityPageConfig.actions.value = [refreshAction];

    const wrapper = mountHeader();

    expect(
      wrapper.findComponent({ name: "HeaderContextMenuActions" }).exists(),
    ).toBe(false);
  });

  it("also renders HeaderContextMenuActions on SingleMediafile routes", () => {
    mockRoute.value = {
      name: "SingleMediafile",
      params: { type: "mediafiles", id: "media-1" },
    };
    mockEntityPageConfig.actions.value = [refreshAction];

    const wrapper = mountHeader();

    expect(
      wrapper.findComponent({ name: "HeaderContextMenuActions" }).exists(),
    ).toBe(true);
  });
});

describe("TheHeader history button", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRoute.value = {
      name: "SingleEntity",
      params: { type: "assets", id: "entity-1" },
    };
    mockEntityPageConfig.actions.value = [];
    mockEntityPageConfig.hasEditMetadataButton.value = undefined;
    mockEntityPageConfig.deleteButton.value = undefined;
    mockEntityPageConfig.showHistoryButton.value = false;
    mockIsAuthenticated.value = true;
    mockHasRoute.mockReturnValue(true);
  });

  it("renders HistoryButton when on a single-entity page, config enables it, and the route is registered", () => {
    mockEntityPageConfig.showHistoryButton.value = true;

    const wrapper = mountHeader();
    const button = wrapper.findComponent({ name: "HistoryButton" });

    expect(button.exists()).toBe(true);
    expect(button.props("entityType")).toBe("Asset");
    expect(button.props("entityId")).toBe("entity-1");
  });

  it("does not render HistoryButton when config does not enable it", () => {
    mockEntityPageConfig.showHistoryButton.value = false;

    const wrapper = mountHeader();

    expect(wrapper.findComponent({ name: "HistoryButton" }).exists()).toBe(
      false,
    );
  });

  it("does not render HistoryButton when the HistoryComparison route is not registered", () => {
    mockEntityPageConfig.showHistoryButton.value = true;
    mockHasRoute.mockReturnValue(false);

    const wrapper = mountHeader();

    expect(wrapper.findComponent({ name: "HistoryButton" }).exists()).toBe(
      false,
    );
    expect(mockHasRoute).toHaveBeenCalledWith("HistoryComparison");
  });

  it("does not render HistoryButton on non-single-entity routes", () => {
    mockRoute.value = {
      name: "EntityList",
      params: { type: "assets" },
    };
    mockEntityPageConfig.showHistoryButton.value = true;

    const wrapper = mountHeader();

    expect(wrapper.findComponent({ name: "HistoryButton" }).exists()).toBe(
      false,
    );
  });

  // Detail template: the record stepper leads the breadcrumb row.
  it("puts the record stepper in front of the breadcrumbs", () => {
    const html = mountHeader().html();

    expect(html.indexOf("entity-navigation-arrows-stub")).toBeGreaterThan(-1);
    expect(html.indexOf("entity-navigation-arrows-stub")).toBeLessThan(
      html.indexOf("bread-crumbs-stub"),
    );
  });
});

// ui_kits AppShell: a flat full-width top bar, not a floating rounded card
describe("TheHeader bar", () => {
  it("is a flat bar with the top bar padding and a hairline below", () => {
    const classes = mountHeader().classes();
    expect(classes).toEqual(
      expect.arrayContaining([
        "p-(--topbar-pad)",
        "bg-surface",
        "border-b",
        "border-border-subtle",
      ]),
    );
    expect(classes).not.toEqual(expect.arrayContaining(["rounded-3xl"]));
    expect(classes.some((c) => /^m[xy]-/.test(c))).toBe(false);
  });
});

// Ticket 170669: a long title shrinks instead of pushing the actions to a second row.
describe("TheHeader on a wide screen", () => {
  it("lets the breadcrumbs shrink to keep the actions on their row", () => {
    const crumbs = mountHeader().findComponent({ name: "BreadCrumbs" });
    expect(crumbs.classes()).toEqual(
      expect.arrayContaining(["grow", "basis-0", "max-w-max"]),
    );
  });
});

describe("TheHeader display preferences", () => {
  it("puts the display size menu right after the colour scheme toggle", () => {
    const html = mountHeader().html();
    const toggle = html.indexOf("<color-scheme-toggle-stub");
    const scale = html.indexOf("<ui-scale-menu-stub");
    const language = html.indexOf("<language-select-stub");
    expect([toggle > -1, toggle < scale, scale < language]).toEqual([
      true,
      true,
      true,
    ]);
  });
});

describe("TheHeader on a small screen", () => {
  beforeEach(() => {
    isCompact.value = true;
  });
  afterEach(() => {
    isCompact.value = false;
    mockRoute.value = {
      name: "SingleEntity",
      params: { type: "assets", id: "entity-1" },
    };
  });

  const crumbs = () =>
    mountHeader().findComponent({ name: "BreadCrumbs" }).classes();

  it("keeps a list page's create pill on the title row", () => {
    mockRoute.value = { name: "Productions", params: {} };
    expect(crumbs()).toContain("flex-1");
    expect(crumbs()).not.toContain("basis-full");
  });

  it("gives a detail page's title a row of its own", () => {
    expect(crumbs()).toContain("basis-full");
  });
});
