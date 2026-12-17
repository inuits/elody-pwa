import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  clearBreadcrumbPathAndAddOverviewPage: vi.fn(),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: vi.fn(),
    beforeEach: vi.fn(),
    resolve: (to: { name?: string }) => ({
      href: `/${(to.name ?? "").toLowerCase()}`,
    }),
  }),
}));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key, locale: ref("en") }),
}));
vi.mock("@/composables/useBreadcrumbs", async () => {
  const { ref, computed } = await import("vue");
  const breadcrumbRoutes = ref([
    { id: "", overviewPage: "Works", title: "Werken", type: "" },
  ]);
  return {
    breadcrumbRoutes,
    rootRoute: ref({
      rootTitle: "Work 1",
      typePillLabel: { formatter: "pill|auto", label: "W" },
    }),
    useBreadcrumbs: () => ({
      clearBreadcrumbPathAndAddOverviewPage:
        mocks.clearBreadcrumbPathAndAddOverviewPage,
      previousRoute: computed(() => breadcrumbRoutes.value.at(-1)),
    }),
  };
});
vi.mock("@/composables/useNavMenu", async () => {
  const { ref } = await import("vue");
  return { isCompact: ref(false) };
});
vi.mock("@/composables/useEdit", () => ({
  useEditMode: () => ({ isEdit: false }),
}));
vi.mock("@/composables/useFormHelper", () => ({
  useFormHelper: () => ({ discardEditForForm: vi.fn() }),
}));
vi.mock("@/composables/useConfirmModal", () => ({
  useConfirmModal: () => ({ confirm: vi.fn() }),
}));

import BreadCrumbs from "@/components/BreadCrumbs.vue";
import { breadcrumbRoutes } from "@/composables/useBreadcrumbs";
import { isCompact } from "@/composables/useNavMenu";

const overview = { id: "", overviewPage: "Works", title: "Werken", type: "" };

const mountCrumbs = (slots = {}) =>
  mount(BreadCrumbs, {
    slots,
    global: {
      provide: { config: {} },
      stubs: {
        unicon: true,
        MetadataFormatterPill: {
          name: "MetadataFormatterPill",
          props: { formatter: String, label: String, badge: Boolean },
          template: "<i />",
        },
        CustomIcon: true,
      },
    },
  });

const clickOverview = async () => {
  const wrapper = mountCrumbs();
  const crumb = wrapper.findAll("a").find((link) => link.text() === "Werken")!;
  await crumb.trigger("click");
  await flushPromises();
};

describe("BreadCrumbs", () => {
  beforeEach(() => {
    mocks.push.mockReset();
    mocks.clearBreadcrumbPathAndAddOverviewPage.mockReset();
    (breadcrumbRoutes as any).value = [overview];
    isCompact.value = false;
  });

  // Catalogue Breadcrumb: capsules in a navigation landmark.
  it("renders the trail as a breadcrumb landmark ending on the current page", () => {
    const wrapper = mountCrumbs();

    expect(wrapper.find("nav").attributes("aria-label")).toBe(
      "navigation.breadcrumb",
    );
    const current = wrapper.find('[aria-current="page"]');
    expect(current.text()).toBe("Work 1");
    expect(current.classes()).toEqual(
      expect.arrayContaining(["rounded-pill", "bg-surface-muted"]),
    );
  });

  // Handoff navigation.md: ancestors are plain links, so middle-click works.
  it("renders an ancestor crumb as a link to its page", () => {
    const crumb = mountCrumbs().find("nav a");

    expect(crumb.text()).toBe("Werken");
    expect(crumb.attributes("href")).toBe("/works");
  });

  it("leaves a modified click to the browser, to open the crumb elsewhere", async () => {
    await mountCrumbs().find("nav a").trigger("click", { metaKey: true });

    expect(mocks.push).not.toHaveBeenCalled();
  });

  // Deviates from handoff navigation.md (ticket 170669): a long title is cut off on one row.
  describe("a current title too long for the row", () => {
    const hoverTitle = async (overflows: boolean) => {
      vi.useFakeTimers();
      const wrapper = mount(BreadCrumbs, {
        attachTo: document.body,
        global: {
          provide: { config: {} },
          stubs: {
            unicon: true,
            MetadataFormatterPill: true,
            CustomIcon: true,
          },
        },
      });
      const title = wrapper.find('[data-cy="breadcrumb-current-title"]');
      Object.defineProperty(title.element, "scrollWidth", {
        value: overflows ? 500 : 100,
      });
      Object.defineProperty(title.element, "clientWidth", { value: 100 });
      await title.trigger("mouseenter");
      vi.advanceTimersByTime(300);
      await flushPromises();
      vi.useRealTimers();
      return { wrapper, title };
    };

    it("is cut off with an ellipsis", async () => {
      const { wrapper, title } = await hoverTitle(true);
      expect(title.classes()).toContain("truncate");
      wrapper.unmount();
    });

    it("shows the full title in a tooltip on hover", async () => {
      const { wrapper } = await hoverTitle(true);
      expect(
        document.body.querySelector('[role="tooltip"]')?.textContent,
      ).toContain("Work 1");
      wrapper.unmount();
    });

    it("shows no tooltip when the title fits", async () => {
      const { wrapper } = await hoverTitle(false);
      expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
      wrapper.unmount();
    });
  });

  it("opens the earlier steps from a named history button", async () => {
    (breadcrumbRoutes as any).value = [
      overview,
      { id: "a", title: "Asset A", type: "asset" },
      { id: "b", title: "Asset B", type: "asset" },
    ];
    const wrapper = mountCrumbs();
    const toggle = wrapper.find('[data-cy="breadcrumb-history"]');

    expect(toggle.element.tagName).toBe("BUTTON");
    expect(toggle.text()).toContain("2");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(toggle.attributes("aria-label")).toBe(
      "navigation.breadcrumb-history",
    );

    await toggle.trigger("click");

    expect(toggle.attributes("aria-expanded")).toBe("true");
    expect(
      wrapper
        .findAll('[data-cy="breadcrumb-history-item"]')
        .map((a) => a.text()),
    ).toEqual(["Asset A", "Werken"]);
  });

  it("resets the path to the overview page, under its title, once the navigation succeeds", async () => {
    mocks.push.mockResolvedValue(undefined);
    await clickOverview();
    expect(mocks.push).toHaveBeenCalledWith({ name: "Works" });
    expect(mocks.clearBreadcrumbPathAndAddOverviewPage).toHaveBeenCalledWith(
      "Werken",
    );
  });

  // A leave prompt (unsaved changes) can cancel the navigation: the page and
  // its breadcrumbs stay as they were.
  it("keeps the path when the navigation is cancelled", async () => {
    mocks.push.mockResolvedValue({ type: 4 });
    await clickOverview();
    expect(mocks.clearBreadcrumbPathAndAddOverviewPage).not.toHaveBeenCalled();
  });

  it("shows the current page's type as a badge (catalogue Breadcrumb)", () => {
    const pill = mountCrumbs().findComponent({ name: "MetadataFormatterPill" });
    expect(pill.props()).toMatchObject({
      formatter: "pill|auto",
      label: "W",
      badge: true,
    });
  });

  describe("on a small screen", () => {
    beforeEach(() => {
      isCompact.value = true;
      (breadcrumbRoutes as any).value = [
        overview,
        { id: "a", title: "Asset A", type: "asset" },
      ];
    });

    it("leads back one step with a back link instead of the trail", () => {
      const wrapper = mountCrumbs();
      const links = wrapper.findAll("nav a");
      expect(links.map((link) => link.text())).toEqual(["Asset A"]);
      expect(wrapper.find('[data-cy="breadcrumb-history"]').exists()).toBe(
        false,
      );
      expect(wrapper.text()).not.toContain("›");
    });

    it("shows the current page's title in full on a row of its own", () => {
      const current = mountCrumbs().find('[aria-current="page"]');
      expect(current.text()).toBe("Work 1");
      expect(current.classes()).toContain("basis-full");
      expect(current.classes()).not.toContain("rounded-pill");
    });

    it("puts the aside next to the back link, before the title", () => {
      const wrapper = mountCrumbs({ aside: '<span data-test="aside" />' });
      const aside = wrapper.find('[data-test="aside"]').element;
      expect(
        aside.compareDocumentPosition(
          wrapper.find('[aria-current="page"]').element,
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("leaves the aside out on a wide screen", () => {
    const wrapper = mountCrumbs({ aside: '<span data-test="aside" />' });
    expect(wrapper.find('[data-test="aside"]').exists()).toBe(false);
  });
});
