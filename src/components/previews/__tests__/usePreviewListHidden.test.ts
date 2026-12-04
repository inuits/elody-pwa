import { describe, it, expect, vi, beforeEach } from "vitest";
import { nextTick } from "vue";

const KEY = "elody-preview-list-hidden";

describe("previewListHidden", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it("starts with the list shown", async () => {
    const { previewListHidden } = await import("../usePreviewListHidden");
    expect(previewListHidden.value).toBe(false);
  });

  it("remembers the choice in the browser", async () => {
    const { previewListHidden } = await import("../usePreviewListHidden");
    previewListHidden.value = true;
    await nextTick();
    expect(localStorage.getItem(KEY)).toBe("true");

    vi.resetModules();
    const reloaded = await import("../usePreviewListHidden");
    expect(reloaded.previewListHidden.value).toBe(true);
  });
});
