import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref, nextTick } from "vue";
import { useJobStatusPolling } from "../useJobStatusPolling";

const mocks = vi.hoisted(() => ({
  useQuery: vi.fn(),
  displayPersistentNotification: vi.fn(),
  closeNotification: vi.fn(),
  displaySuccessNotification: vi.fn(),
  displayWarningNotification: vi.fn(),
  displayErrorNotification: vi.fn(),
  getMessageAndCodeFromErrorString: vi.fn(),
}));

vi.mock("@vue/apollo-composable", () => ({
  useQuery: mocks.useQuery,
}));

vi.mock("@/composables/useErrorCodes", () => ({
  useErrorCodes: () => ({
    getMessageAndCodeFromErrorString: mocks.getMessageAndCodeFromErrorString,
  }),
}));

vi.mock("@/composables/useBaseNotification", () => ({
  useBaseNotification: () => ({
    displayPersistentNotification: mocks.displayPersistentNotification,
    closeNotification: mocks.closeNotification,
    displaySuccessNotification: mocks.displaySuccessNotification,
    displayWarningNotification: mocks.displayWarningNotification,
    displayErrorNotification: mocks.displayErrorNotification,
  }),
}));

// The watcher resolves the job info asynchronously; nextTick alone does not
// drain those microtasks.
const flush = async () => {
  await nextTick();
  await nextTick();
};

const setup = (jobPollResult: unknown = null) => {
  const result = ref(
    jobPollResult ? { jobStatusForEntity: jobPollResult } : null,
  );
  const stop = vi.fn();
  mocks.useQuery.mockReturnValue({ result, stop });

  const options = {
    enabled: ref(true),
    entityId: ref("DL-1"),
    entityType: ref("download"),
    onJobCompleted: vi.fn(),
  };
  useJobStatusPolling(options);

  return { result, stop, options };
};

describe("useJobStatusPolling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Date, "now").mockReturnValue(42);
    mocks.getMessageAndCodeFromErrorString.mockImplementation(
      async (info: string) => ({ code: "W4012", message: `translated:${info}` }),
    );
  });

  it("passes id and type as query variables", () => {
    setup();

    const [, variablesFn] = mocks.useQuery.mock.calls[0];
    expect(variablesFn()).toEqual({ id: "DL-1", type: "download" });
  });

  it("does not enable the query when disabled", () => {
    const { options } = setup();
    options.enabled.value = false;

    const [, , optionsFn] = mocks.useQuery.mock.calls[0];
    expect(optionsFn().enabled).toBe(false);
  });

  it("polls every 10 seconds while enabled", () => {
    setup();

    const [, , optionsFn] = mocks.useQuery.mock.calls[0];
    expect(optionsFn().pollInterval).toBe(10000);
  });

  it("does not show a toast when the entity has no job", async () => {
    const { result } = setup();
    result.value = { jobStatusForEntity: { hasJob: false, jobId: null, status: null } };
    await nextTick();

    expect(mocks.displayPersistentNotification).not.toHaveBeenCalled();
  });

  it("shows a persistent in-progress toast while the job is running", async () => {
    const { result } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    expect(mocks.displayPersistentNotification).toHaveBeenCalledWith(
      42,
      "job-status-polling.in-progress-title",
      "job-status-polling.in-progress-description",
      "warn",
    );
  });

  it("closes the in-progress toast, shows success, and calls onJobCompleted when finished", async () => {
    const { result, stop, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "finished" } };
    await nextTick();

    expect(mocks.closeNotification).toHaveBeenCalledWith(42);
    expect(mocks.displaySuccessNotification).toHaveBeenCalledWith(
      "job-status-polling.finished-title",
      "job-status-polling.finished-description",
    );
    expect(options.onJobCompleted).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("shows an error toast, stops polling and calls onJobCompleted when failed", async () => {
    const { result, stop, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "failed" } };
    await nextTick();

    expect(mocks.displayErrorNotification).toHaveBeenCalledWith(
      "job-status-polling.failed-title",
      "job-status-polling.failed-description",
    );
    expect(options.onJobCompleted).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("shows a warning toast and calls onJobCompleted when the job finished with a warning", async () => {
    const { result, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "warning" } };
    await nextTick();

    expect(mocks.displayWarningNotification).toHaveBeenCalledWith(
      "job-status-polling.warning-title",
      "job-status-polling.warning-description",
    );
    expect(options.onJobCompleted).toHaveBeenCalledOnce();
  });

  it("disables the query once polling has stopped", async () => {
    const { result } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "failed" } };
    await nextTick();

    const [, , optionsFn] = mocks.useQuery.mock.calls[0];
    expect(optionsFn().enabled).toBe(false);
  });

  it("stays silent and just stops when the job was already terminal on the very first check", async () => {
    const { result, stop, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "finished" } };
    await nextTick();

    expect(mocks.displayPersistentNotification).not.toHaveBeenCalled();
    expect(mocks.displaySuccessNotification).not.toHaveBeenCalled();
    expect(options.onJobCompleted).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("reports a job that finished between polls once it was seen without a job yet", async () => {
    const { result, options } = setup();
    result.value = {
      jobStatusForEntity: { hasJob: false, jobId: null, status: null },
    };
    await nextTick();

    result.value = {
      jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "finished" },
    };
    await nextTick();

    expect(mocks.displaySuccessNotification).toHaveBeenCalledWith(
      "job-status-polling.finished-title",
      "job-status-polling.finished-description",
    );
    expect(options.onJobCompleted).toHaveBeenCalledOnce();
  });

  it("starts over for the next entity when the page is reused", async () => {
    const { result, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "finished" } };
    await nextTick();

    options.entityId.value = "DL-2";
    await nextTick();
    vi.spyOn(Date, "now").mockReturnValue(43);
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-2", status: "running" } };
    await nextTick();

    const [, , optionsFn] = mocks.useQuery.mock.calls[0];
    expect(optionsFn().enabled).toBe(true);
    expect(mocks.displayPersistentNotification).toHaveBeenLastCalledWith(
      43,
      "job-status-polling.in-progress-title",
      "job-status-polling.in-progress-description",
      "warn",
    );
  });

  it("always asks the network, so a revisited entity never replays a stale status", () => {
    setup();

    const [, , optionsFn] = mocks.useQuery.mock.calls[0];
    expect(optionsFn().fetchPolicy).toBe("network-only");
  });

  it("gives up when no job shows up for the entity", async () => {
    vi.useFakeTimers();
    try {
      const { result } = setup();
      result.value = { jobStatusForEntity: { hasJob: false, jobId: null, status: null } };
      await nextTick();

      vi.advanceTimersByTime(120000);
      await nextTick();

      const [, , optionsFn] = mocks.useQuery.mock.calls[0];
      expect(optionsFn().enabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps polling a job that showed up before the no-job timeout", async () => {
    vi.useFakeTimers();
    try {
      const { result } = setup();
      result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
      await nextTick();

      vi.advanceTimersByTime(120000);
      await nextTick();

      const [, , optionsFn] = mocks.useQuery.mock.calls[0];
      expect(optionsFn().enabled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops the outcome of the previous entity when the page moved on meanwhile", async () => {
    let resolveMessage: (value: { code: string; message: string }) => void = () => {};
    mocks.getMessageAndCodeFromErrorString.mockImplementation(
      () => new Promise((resolve) => (resolveMessage = resolve)),
    );
    const { result, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();
    result.value = {
      jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "failed", info: "W4012 - x" },
    };
    await nextTick();

    options.entityId.value = "DL-2";
    await nextTick();
    resolveMessage({ code: "W4012", message: "translated" });
    await flush();

    expect(mocks.displayErrorNotification).not.toHaveBeenCalled();
    expect(options.onJobCompleted).not.toHaveBeenCalled();
  });

  it("closes the in-progress toast of the previous entity when the page is reused", async () => {
    const { result, options } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    options.entityId.value = "DL-2";
    await nextTick();

    expect(mocks.closeNotification).toHaveBeenCalledWith(42);
  });

  it("stays silent when a warning was already terminal on the very first check", async () => {
    const { result, options } = setup();
    result.value = {
      jobStatusForEntity: {
        hasJob: true,
        jobId: "job-1",
        status: "warning",
        info: "Some items were skipped",
      },
    };
    await flush();

    expect(mocks.displayWarningNotification).not.toHaveBeenCalled();
    expect(options.onJobCompleted).not.toHaveBeenCalled();
  });

  it("still reports a failure that was already terminal on the very first check", async () => {
    const { result, stop, options } = setup();
    result.value = {
      jobStatusForEntity: {
        hasJob: true,
        jobId: "job-1",
        status: "failed",
        info: "W4012 - No mediafiles",
      },
    };
    await flush();

    expect(mocks.displayErrorNotification).toHaveBeenCalledWith(
      "job-status-polling.failed-title",
      "translated:W4012 - No mediafiles",
    );
    expect(options.onJobCompleted).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("uses the job info as the failure description", async () => {
    const { result } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    result.value = {
      jobStatusForEntity: {
        hasJob: true,
        jobId: "job-1",
        status: "failed",
        info: "W4013 - Nothing downloadable",
      },
    };
    await flush();

    expect(mocks.displayErrorNotification).toHaveBeenCalledWith(
      "job-status-polling.failed-title",
      "translated:W4013 - Nothing downloadable",
    );
  });

  it("uses the job info as the warning description", async () => {
    const { result } = setup();
    result.value = { jobStatusForEntity: { hasJob: true, jobId: "job-1", status: "running" } };
    await nextTick();

    result.value = {
      jobStatusForEntity: {
        hasJob: true,
        jobId: "job-1",
        status: "warning",
        info: "Some items were skipped",
      },
    };
    await flush();

    expect(mocks.displayWarningNotification).toHaveBeenCalledWith(
      "job-status-polling.warning-title",
      "translated:Some items were skipped",
    );
  });
});
