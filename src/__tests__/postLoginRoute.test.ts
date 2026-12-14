import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  POST_LOGIN_ROUTE_MAX_AGE_MS,
  rememberPostLoginRoute,
  takePostLoginRoute,
} from "../postLoginRoute";

describe("postLoginRoute", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives back the remembered route with its query", () => {
    rememberPostLoginRoute("/work_word/W-1?commentThread=CMT-1");

    expect(takePostLoginRoute()).toBe("/work_word/W-1?commentThread=CMT-1");
  });

  it("gives the route back only once", () => {
    rememberPostLoginRoute("/work_word/W-1");
    takePostLoginRoute();

    expect(takePostLoginRoute()).toBeUndefined();
  });

  it("keeps the last remembered route", () => {
    rememberPostLoginRoute("/work_word/W-1");
    rememberPostLoginRoute("/person/PERS-1");

    expect(takePostLoginRoute()).toBe("/person/PERS-1");
  });

  it("is empty when nothing was remembered", () => {
    expect(takePostLoginRoute()).toBeUndefined();
  });

  it("forgets a route remembered too long ago", () => {
    rememberPostLoginRoute("/work_word/W-1");
    vi.advanceTimersByTime(POST_LOGIN_ROUTE_MAX_AGE_MS + 1);

    expect(takePostLoginRoute()).toBeUndefined();
  });

  it.each([
    "/",
    "",
    "//evil.example.org/path",
    "https://evil.example.org/path",
    "/\\evil.example.org",
    "work_word/W-1",
    "/unauthorized",
  ])("does not remember %j", (path) => {
    rememberPostLoginRoute(path);

    expect(takePostLoginRoute()).toBeUndefined();
  });

  it("ignores a stored value that is not its own", () => {
    sessionStorage.setItem("elody_post_login_route", "not json");

    expect(takePostLoginRoute()).toBeUndefined();
  });

  it("ignores an unsafe stored route", () => {
    sessionStorage.setItem(
      "elody_post_login_route",
      JSON.stringify({ path: "//evil.example.org", at: Date.now() }),
    );

    expect(takePostLoginRoute()).toBeUndefined();
  });
});
