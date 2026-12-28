import type { BrowserContext } from "@playwright/test";

export const startInEnglish = (context: BrowserContext) =>
  context.addInitScript(() => {
    if (sessionStorage.getItem("e2eLanguageSet")) return;
    sessionStorage.setItem("e2eLanguageSet", "true");
    const stored = localStorage.getItem("_displayPreferences");
    localStorage.setItem(
      "_displayPreferences",
      JSON.stringify({ ...JSON.parse(stored ?? "{}"), lang: "en" }),
    );
  });
