import { describe, it, expect } from "vitest";
import { buildPageTitle, resolveTitle } from "@/composables/pageTitle";

const translations: Record<string, string> = {
  "navigation.assets": "Assets",
  "entity-types.asset": "Asset",
  "entity-types.work": "Work",
  "types.asset": "Asset",
  "types.IotDevice": "ANPR IoT Device",
};
const t = (key: string) => translations[key] ?? key;

const overviewRoute = (title?: string, overviewPage = "assets") => ({
  params: {},
  meta: { breadcrumbs: [{ overviewPage, title }] },
});
const detailRoute = (id = "a1") => ({ params: { id }, meta: {} });

const build = (overrides: Partial<Parameters<typeof buildPageTitle>[0]>) =>
  buildPageTitle({
    applicationTitle: "DAMS",
    route: { params: {}, meta: {} },
    root: {},
    t,
    locale: "en",
    ...overrides,
  });

describe("resolveTitle", () => {
  it("translates a key", () => {
    expect(resolveTitle("navigation.assets", "en", t)).toBe("Assets");
  });

  it("picks the entry for the current locale", () => {
    const value = [
      { lang: "nl", value: "De kat" },
      { lang: "en", value: "The cat" },
    ];
    expect(resolveTitle(value, "en", t)).toBe("The cat");
  });

  it("falls back to the first entry when the locale is missing", () => {
    expect(resolveTitle([{ lang: "nl", value: "De kat" }], "fr", t)).toBe(
      "De kat",
    );
  });

  it("returns an empty string without a value", () => {
    expect(resolveTitle(undefined, "en", t)).toBe("");
  });
});

describe("buildPageTitle", () => {
  it("shows only the application title on a page without breadcrumbs", () => {
    expect(build({})).toBe("DAMS");
  });

  it("ignores a leftover breadcrumb title on a page without breadcrumbs", () => {
    expect(build({ root: { rootTitle: "navigation.assets" } })).toBe("DAMS");
  });

  it("adds the overview title on an overview page", () => {
    expect(build({ route: overviewRoute("navigation.assets") })).toBe(
      "DAMS - Assets",
    );
  });

  it("falls back to the overview page name without a title", () => {
    expect(build({ route: overviewRoute(undefined, "assets") })).toBe(
      "DAMS - assets",
    );
  });

  it("adds the entity type and title on a detail page", () => {
    expect(
      build({
        route: detailRoute("a1"),
        root: {
          rootId: "a1",
          rootTitle: "De kat in de zak",
          typePillLabel: {
            label: "asset",
            translationKey: "entity-types.$value",
          },
        },
      }),
    ).toBe("DAMS - Asset - De kat in de zak");
  });

  it("leaves out an untranslated type label", () => {
    expect(
      build({
        route: detailRoute("a1"),
        root: {
          rootId: "a1",
          rootTitle: "De kat",
          typePillLabel: { label: ["person"] },
        },
      }),
    ).toBe("DAMS - De kat");
  });

  it("takes the type from the types translations", () => {
    expect(
      build({
        route: detailRoute("a1"),
        root: { rootId: "a1", rootTitle: "De kat", rootTypes: ["asset"] },
      }),
    ).toBe("DAMS - Asset - De kat");
  });

  it("tries each entity type until one has a translation", () => {
    expect(
      build({
        route: detailRoute("d1"),
        root: {
          rootId: "d1",
          rootTitle: "Camera 4",
          rootTypes: ["iot_device", "IotDevice"],
        },
      }),
    ).toBe("DAMS - ANPR IoT Device - Camera 4");
  });

  it("prefers a translated type pill over the types translations", () => {
    expect(
      build({
        route: detailRoute("a1"),
        root: {
          rootId: "a1",
          rootTitle: "De kat",
          rootTypes: ["asset"],
          typePillLabel: {
            label: "work",
            translationKey: "entity-types.$value",
          },
        },
      }),
    ).toBe("DAMS - Work - De kat");
  });

  it("matches a detail page reached by the entity's slug", () => {
    expect(
      build({
        route: detailRoute("P-001"),
        root: {
          rootId: "entity-1",
          rootRouteIds: ["entity-1", "P-001"],
          rootTitle: "Jan",
        },
      }),
    ).toBe("DAMS - Jan");
  });

  it("leaves out the type when the entity has none", () => {
    expect(
      build({
        route: detailRoute("a1"),
        root: { rootId: "a1", rootTitle: "De kat" },
      }),
    ).toBe("DAMS - De kat");
  });

  it("shows only the application title while another entity's data is still there", () => {
    expect(
      build({
        route: detailRoute("a2"),
        root: { rootId: "a1", rootTitle: "De kat" },
      }),
    ).toBe("DAMS");
  });

  it("falls back to Elody without an application title", () => {
    expect(build({ applicationTitle: undefined })).toBe("Elody");
  });
});
