import { describe, expect, it } from "vitest";
import { isQueryOnlyRouteUpdate } from "../routeUpdates";

describe("isQueryOnlyRouteUpdate", () => {
  it("is true when only the query changes", () => {
    expect(
      isQueryOnlyRouteUpdate(
        { path: "/person/PERS-1" },
        { path: "/person/PERS-1" },
      ),
    ).toBe(true);
  });

  it("is false when the entity changes", () => {
    expect(
      isQueryOnlyRouteUpdate(
        { path: "/person/PERS-2" },
        { path: "/person/PERS-1" },
      ),
    ).toBe(false);
  });

  it("is false when the type changes", () => {
    expect(
      isQueryOnlyRouteUpdate(
        { path: "/nomen/PERS-1" },
        { path: "/person/PERS-1" },
      ),
    ).toBe(false);
  });
});
