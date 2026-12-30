import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { postWithProgress } from "../postWithProgress";

class FakeXhr {
  static last: FakeXhr;
  upload: Record<string, any> = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  status = 0;
  responseText = "";
  open = vi.fn();
  send = vi.fn();
  abort = vi.fn(() => this.onabort?.());
  constructor() {
    FakeXhr.last = this;
  }
}

const post = (onProgress = vi.fn(), signal = new AbortController().signal) =>
  postWithProgress("http://storage.test/x", new FormData(), signal, onProgress);

describe("postWithProgress", () => {
  beforeEach(() => vi.stubGlobal("XMLHttpRequest", FakeXhr));
  afterEach(() => vi.unstubAllGlobals());

  it("reports the sent fraction and 1 once everything is sent", () => {
    const onProgress = vi.fn();
    post(onProgress);
    FakeXhr.last.upload.onprogress({ loaded: 25, total: 100 });
    FakeXhr.last.upload.onload();
    expect(onProgress.mock.calls).toEqual([[0.25], [1]]);
  });

  it("resolves with status and body, also for an error status", async () => {
    const response = post();
    Object.assign(FakeXhr.last, { status: 400, responseText: '"A4009 dup"' });
    FakeXhr.last.onload?.();
    expect((await response).ok).toBe(false);
    expect(await (await response).text()).toBe('"A4009 dup"');
  });

  it("rejects on a network error", async () => {
    const response = post();
    FakeXhr.last.onerror?.();
    await expect(response).rejects.toThrow("Network error");
  });

  it("aborts the request with the signal", async () => {
    const controller = new AbortController();
    const response = post(vi.fn(), controller.signal);
    controller.abort();
    await expect(response).rejects.toBe(controller.signal.reason);
    expect(FakeXhr.last.abort).toHaveBeenCalled();
  });
});
