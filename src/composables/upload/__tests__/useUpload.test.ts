import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { flushPromises } from "@vue/test-utils";
import useUpload from "../useUpload";
import { UploadFlow } from "@/generated-types/queries";
import { DuplicateMediafileError, UploadStatus } from "../types";

vi.mock("@/helpers", () => ({
  getTranslatedMessage: vi.fn((key, args) => `Missing ${args[0]}`),
}));

vi.mock("@/composables/useErrorCodes", () => ({
  useErrorCodes: () => ({
    handleHttpError: vi.fn(),
    getMessageAndCodeFromErrorString: vi
      .fn()
      .mockResolvedValue({ message: "Error" }),
    getSeverityFromErrorString: vi.fn(async (raw: string) => {
      if (raw.includes("A4011"))
        return {
          code: "A4011",
          message: "File empty.txt is empty.",
          severity: "warning",
        };
      if (raw.includes("A4009"))
        return { code: "A4009", message: "Duplicate file", severity: "warning" };
      return { code: "W0001", message: "Error", severity: "error" };
    }),
  }),
}));

const apolloMock = vi.hoisted(() => ({
  mutate: vi.fn(),
  refetchQueries: vi.fn(),
}));

vi.mock("@/main", () => ({
  apolloClient: apolloMock,
  router: { resolve: () => ({ fullPath: "" }) },
}));

const importMock = vi.hoisted(() => ({
  loadDocument: async (name: string): Promise<string | undefined> =>
    `${name}Document`,
}));
vi.mock("@/composables/useImport", () => ({
  useImport: () => ({ loadDocument: (name: string) => importMock.loadDocument(name) }),
}));

vi.mock("@/composables/useEntitySingle", () => ({
  default: () => ({
    getEntityUuid: () => "entity-1",
    getRefetch: () => entityRefetch,
  }),
}));

const entityRefetch = vi.hoisted(() => vi.fn());

const progressMock = vi.hoisted(() => ({
  onRequest: vi.fn<(onProgress: (fraction: number) => void) => void>(),
}));
vi.mock("../postWithProgress", () => ({
  postWithProgress: (
    url: string,
    body: FormData,
    signal: AbortSignal,
    onProgress: (fraction: number) => void,
  ) => {
    progressMock.onRequest(onProgress);
    return global.fetch(url, { method: "POST", body, signal });
  },
}));

const uploadUrlMock = vi.hoisted(() => ({
  getUploadUrl: async (): Promise<string> =>
    "http://storage.test/upload/ticket?x=1",
}));

vi.mock("@/composables/upload/useUploadFlowConfiguration", () => ({
  useUploadFlowConfiguration: () => ({
    getUploadFlowConfiguration: vi.fn().mockReturnValue({
      checkUploadValidity: () => true,
      validateFiles: () => true,
      getUploadUrl: () => uploadUrlMock.getUploadUrl(),
    }),
  }),
}));

vi.mock("@/composables/useBaseModal", () => ({
  useBaseModal: () => ({ changeCloseConfirmation: vi.fn() }),
}));

vi.mock("@/components/dynamicForms/useDynamicForm", async () => {
  return { useDynamicForm: () => ({ dynamicFormUploadFields: ref([]) }) };
});

vi.mock("../useUploadState", async () => {
  const files = ref([]);
  const missingFileNames = ref([]);
  const dryRunFeedback = ref({ errors: [], warnings: [] });
  const failedUploads = ref([]);
  const uploadFlow = ref("MediafilesWithRequiredCsv");
  const uploadProgress = ref([]);
  const uploadStatus = ref("Uploading");
  const amountUploaded = ref(0);
  const dryRunComplete = ref(false);
  const requiredMediafiles = ref([]);
  const standaloneFileType = ref("");
  const csvOnlyUploadSFailed = ref(false);
  const jobIdentifier = ref("");
  const prefetchedUploadUrls = ref([]);
  const batchUploadError = ref(undefined);
  const extraMediafileType = ref("");
  const typeToIncludeInUrl = ref("");
  const shouldIncludeTypeInUrl = ref(false);
  const lastUploadedFileIndex = ref(-1);
  const currentUploadAbortController = ref(undefined);
  const uploadProgressPercentage = ref(0);
  const isAwaitingUploadResponse = ref(false);
  const uploadType = ref("");
  const duplicateMediafiles = ref([]);

  return {
    useUploadState: () => ({
      files,
      missingFileNames,
      dryRunFeedback,
      failedUploads,
      uploadFlow,
      uploadProgress,
      uploadStatus,
      amountUploaded,
      dryRunComplete,
      requiredMediafiles,
      standaloneFileType,
      csvOnlyUploadSFailed,
      jobIdentifier,
      prefetchedUploadUrls,
      batchUploadError,
      extraMediafileType,
      typeToIncludeInUrl,
      shouldIncludeTypeInUrl,
      lastUploadedFileIndex,
      currentUploadAbortController,
      uploadProgressPercentage,
      isAwaitingUploadResponse,
      uploadType,
      duplicateMediafiles,
      reinitializeDynamicFormFunc: ref(() => {}),
      resetState: vi.fn(),
    }),
  };
});

describe("useUpload - Missing Mediafiles validation", () => {
  const mockBatchEntitiesResponse = {
    errors: {},
    mediafiles: [{ filename: "missing-image.jpg" }],
  };

  beforeEach(() => {
    vi.clearAllMocks();

    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockBatchEntitiesResponse)),
      } as Response),
    );
  });

  const createFakeFile = (name: string, type: string) => {
    const previewTemplate = document.createElement("div");

    const warningContainer = document.createElement("div");
    warningContainer.classList.add("warning-message-container", "hidden");

    const errorContainer = document.createElement("div");
    errorContainer.classList.add("error-message-container", "hidden");

    const validateContainer = document.createElement("div");
    validateContainer.classList.add("file-validate-container");
    const validateLoading = document.createElement("div");
    validateLoading.classList.add("file-validate-loading");
    validateContainer.appendChild(validateLoading);

    previewTemplate.appendChild(warningContainer);
    previewTemplate.appendChild(errorContainer);
    previewTemplate.appendChild(validateContainer);

    return { name, type, previewTemplate, status: "added" } as any;
  };


  it("shows upload errors and warnings as text, never as markup", () => {
    const file = createFakeFile("<img src=x onerror=alert(1)>.tiff", "image/tiff");
    const { __handleFileThumbnailError, __handleFileThumbnailWarning } =
      useUpload({});
    const message = `${file.name} could not be uploaded`;

    __handleFileThumbnailError(file, [message]);
    __handleFileThumbnailWarning(file, [message]);

    for (const selector of [".error-message-container", ".warning-message-container"]) {
      const container = file.previewTemplate.querySelector(selector);
      expect(container.querySelector("img")).toBeNull();
      expect(container.querySelector("li").textContent).toBe(message);
    }
  });

  it("calls the error handler and updates DOM for missing mediafiles in a CSV file", async () => {
    const csvFile = createFakeFile("data.csv", "text/csv");
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();

    await addFileToUpload(csvFile, true);

    const errorContainer = csvFile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(
      csvFile.previewTemplate.classList.contains("border-danger"),
    ).toBe(true);
    expect(errorContainer?.classList.contains("hidden")).toBe(false);
    expect(errorContainer?.innerHTML).toContain("Missing missing-image.jpg");
  });

  it("calls the error handler and updates DOM for missing mediafiles in an Excel file", async () => {
    const excelFile = createFakeFile(
      "data.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();
    await addFileToUpload(excelFile, true);

    const errorContainer = excelFile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(
      excelFile.previewTemplate.classList.contains("border-danger"),
    ).toBe(true);
    expect(errorContainer?.classList.contains("hidden")).toBe(false);
    expect(errorContainer?.innerHTML).toContain("Missing missing-image.jpg");
  });

  it("does not call the error handler and does not update DOM for missing mediafiles in an Excel file", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify({ errors: {}, mediafiles: [] }),
    } as Response);

    const excelFile = createFakeFile(
      "data.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();
    await addFileToUpload(excelFile, true);

    const errorContainer = excelFile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(
      excelFile.previewTemplate.classList.contains("border-danger"),
    ).toBe(false);
    expect(errorContainer?.classList.contains("hidden")).toBe(true);
    expect(errorContainer?.innerHTML).toContain("");
  });

  it("does not call the error handler and does not update DOM for missing mediafiles in an CSV file", async () => {
    vi.mocked(global.fetch).mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify({ errors: {}, mediafiles: [] }),
    } as Response);

    const csvFile = createFakeFile("data.csv", "text/csv");
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();
    await addFileToUpload(csvFile, true);

    const errorContainer = csvFile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(
      csvFile.previewTemplate.classList.contains("border-danger"),
    ).toBe(false);
    expect(errorContainer?.classList.contains("hidden")).toBe(true);
    expect(errorContainer?.innerHTML).toContain("");
  });
});

describe("useUpload - Warnings from dry run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const createFakeFile = (name: string, type: string) => {
    const previewTemplate = document.createElement("div");

    const warningContainer = document.createElement("div");
    warningContainer.classList.add("warning-message-container", "hidden");

    const errorContainer = document.createElement("div");
    errorContainer.classList.add("error-message-container", "hidden");

    const validateContainer = document.createElement("div");
    validateContainer.classList.add("file-validate-container");
    const validateLoading = document.createElement("div");
    validateLoading.classList.add("file-validate-loading");
    validateContainer.appendChild(validateLoading);

    previewTemplate.appendChild(warningContainer);
    previewTemplate.appendChild(errorContainer);
    previewTemplate.appendChild(validateContainer);

    return { name, type, previewTemplate, status: "added" } as any;
  };

  it("shows warnings in warning container and does not set red border", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(
            JSON.stringify({
              errors: {},
              warnings: { row_1: ["W0001 duplicate key"] },
              mediafiles: [],
            }),
          ),
      } as Response),
    );

    const csvFile = createFakeFile("data.csv", "text/csv");
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();
    await addFileToUpload(csvFile, true);

    const warningContainer = csvFile.previewTemplate.querySelector(
      ".warning-message-container",
    );
    const errorContainer = csvFile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(warningContainer?.classList.contains("hidden")).toBe(false);
    expect(warningContainer?.innerHTML).toContain("Error");
    expect(
      csvFile.previewTemplate.classList.contains("border-danger"),
    ).toBe(false);
    expect(errorContainer?.classList.contains("hidden")).toBe(true);
  });

  it("shows both warnings and errors when backend returns both", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(
            JSON.stringify({
              errors: { row_1: ["E0001 invalid value"] },
              warnings: { row_2: ["W0001 duplicate key"] },
              mediafiles: [],
            }),
          ),
      } as Response),
    );

    const csvFile = createFakeFile("data.csv", "text/csv");
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();
    await addFileToUpload(csvFile, true);

    const warningContainer = csvFile.previewTemplate.querySelector(
      ".warning-message-container",
    );
    const errorContainer = csvFile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(warningContainer?.classList.contains("hidden")).toBe(false);
    expect(errorContainer?.classList.contains("hidden")).toBe(false);
    expect(
      csvFile.previewTemplate.classList.contains("border-danger"),
    ).toBe(true);
  });

  it("hides warning container when no warnings present", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(
            JSON.stringify({
              errors: {},
              warnings: {},
              mediafiles: [],
            }),
          ),
      } as Response),
    );

    const csvFile = createFakeFile("data.csv", "text/csv");
    const { addFileToUpload, resetUpload } = useUpload({});

    resetUpload();
    await addFileToUpload(csvFile, true);

    const warningContainer = csvFile.previewTemplate.querySelector(
      ".warning-message-container",
    );

    expect(warningContainer?.classList.contains("hidden")).toBe(true);
  });

  it("sets dryRunFeedback errors empty and warnings populated when only warnings returned", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(
            JSON.stringify({
              errors: {},
              warnings: { row_1: ["W0001 duplicate key"] },
              mediafiles: [],
            }),
          ),
      } as Response),
    );

    const csvFile = createFakeFile("data.csv", "text/csv");
    const { addFileToUpload, resetUpload, dryRunFeedback } = useUpload({});

    resetUpload();
    await addFileToUpload(csvFile, true);

    expect(dryRunFeedback.value.errors).toHaveLength(0);
    expect(dryRunFeedback.value.warnings.length).toBeGreaterThan(0);
  });
});

describe("useUpload - Warnings from mediafile upload", () => {
  const createFakeMediafile = (name: string, type: string) => {
    const previewTemplate = document.createElement("div");

    const warningContainer = document.createElement("div");
    warningContainer.classList.add("warning-message-container", "hidden");

    const errorContainer = document.createElement("div");
    errorContainer.classList.add("error-message-container", "hidden");

    previewTemplate.appendChild(warningContainer);
    previewTemplate.appendChild(errorContainer);

    return { name, type, previewTemplate, status: "added" } as any;
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a yellow warning (not a red error) when the upload returns an alert (A) code and does not mark the file as failed", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        text: () => Promise.resolve("A4011 File empty.txt is empty."),
      } as unknown as Response),
    );

    const {
      upload,
      resetUpload,
      files,
      failedUploads,
      amountUploaded,
      uploadFlow,
      uploadStatus,
    } = useUpload({ api: { storageApiUrl: "http://storage.test" } });

    resetUpload();
    uploadFlow.value = UploadFlow.MediafilesOnly;
    uploadStatus.value = UploadStatus.NoUpload;

    const mediafile = createFakeMediafile("empty.txt", "text/plain");
    files.value = [mediafile];

    await upload(false, {} as any, {} as any);
    await flushPromises();

    const warningContainer = mediafile.previewTemplate.querySelector(
      ".warning-message-container",
    );
    const errorContainer = mediafile.previewTemplate.querySelector(
      ".error-message-container",
    );

    expect(warningContainer?.classList.contains("hidden")).toBe(false);
    expect(warningContainer?.innerHTML).toContain("File empty.txt is empty.");
    expect(errorContainer?.classList.contains("hidden")).toBe(true);
    expect(
      mediafile.previewTemplate.classList.contains("border-danger"),
    ).toBe(false);
    expect(failedUploads.value).not.toContain("empty.txt");
    expect(amountUploaded.value).toBeGreaterThan(0);
  });
});

describe("useUpload - CSV reordering upload", () => {
  const createReorderCsvFile = (name: string) => {
    const previewTemplate = document.createElement("div");

    const uploadContainer = document.createElement("div");
    uploadContainer.classList.add("file-upload-container");
    ["empty", "loading", "complete", "failed"].forEach((status) => {
      const step = document.createElement("div");
      step.classList.add(`file-upload-${status}`);
      if (status !== "empty") step.classList.add("hidden");
      uploadContainer.appendChild(step);
    });

    const warningContainer = document.createElement("div");
    warningContainer.classList.add("warning-message-container", "hidden");
    const errorContainer = document.createElement("div");
    errorContainer.classList.add("error-message-container", "hidden");

    previewTemplate.appendChild(warningContainer);
    previewTemplate.appendChild(errorContainer);
    previewTemplate.appendChild(uploadContainer);

    return { name, type: "text/csv", previewTemplate, status: "added" } as any;
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("marks the upload step complete after a successful reorder request", async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: true } as Response));

    const { resetUpload, files, uploadCsvForReordering } = useUpload({});
    resetUpload();
    const csvFile = createReorderCsvFile("order.csv");
    files.value = [csvFile];

    await uploadCsvForReordering("parent-1");

    const completeStep = csvFile.previewTemplate.querySelector(
      ".file-upload-complete",
    );
    expect(completeStep?.classList.contains("hidden")).toBe(false);
    expect(files.value).toHaveLength(0);
  });

  it("marks the upload step failed and shows the backend errors under the preview when the reorder request fails", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 500,
        statusText: "Server Error",
        json: () =>
          Promise.resolve({
            message: "500: Internal Server Error",
            extensions: {
              response: {
                url: "http://collection-api-digipolis-dams:5000/entities/parent-1/order",
                status: 500,
                statusText: "Internal Server Error",
                body: {
                  errors: {
                    entities: [
                      "1) ParserError('Expected 3 fields in line 3, saw 4')",
                    ],
                    mediafiles: [],
                  },
                  job_id: "e7c12f41-a527-44ee-afbc-2a34dc98b021",
                },
              },
            },
          }),
      } as unknown as Response),
    );

    const { resetUpload, files, uploadCsvForReordering } = useUpload({});
    resetUpload();
    const csvFile = createReorderCsvFile("order.csv");
    files.value = [csvFile];

    await expect(uploadCsvForReordering("parent-1")).rejects.toThrow();

    const failedStep = csvFile.previewTemplate.querySelector(
      ".file-upload-failed",
    );
    expect(failedStep?.classList.contains("hidden")).toBe(false);

    const errorContainer = csvFile.previewTemplate.querySelector(
      ".error-message-container",
    );
    expect(errorContainer?.classList.contains("hidden")).toBe(false);
    expect(errorContainer?.innerHTML).toContain(
      "ParserError('Expected 3 fields in line 3, saw 4')",
    );
  });

  it("does not crash when the failed response has no JSON body", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 500,
        statusText: "Server Error",
      } as Response),
    );

    const { resetUpload, files, uploadCsvForReordering } = useUpload({});
    resetUpload();
    const csvFile = createReorderCsvFile("order.csv");
    files.value = [csvFile];

    await expect(uploadCsvForReordering("parent-1")).rejects.toThrow();

    const failedStep = csvFile.previewTemplate.querySelector(
      ".file-upload-failed",
    );
    expect(failedStep?.classList.contains("hidden")).toBe(false);
  });
});

describe("useUpload - per-file progressbar", () => {
  const STEPS = ["validate", "prepare", "upload"];
  const STATUSES = ["empty", "loading", "complete", "failed"];

  // Mirrors UploadFilePreviewProgress: one container per step, one node per
  // status, each node titled with its translated status.
  const createRow = (name: string) => {
    const previewTemplate = document.createElement("div");
    const bar = document.createElement("div");
    bar.setAttribute("role", "progressbar");
    STEPS.forEach((step) => {
      const container = document.createElement("div");
      container.classList.add(`file-${step}-container`);
      STATUSES.forEach((status) => {
        const node = document.createElement("div");
        node.classList.add(`file-${step}-${status}`);
        if (status !== "empty") node.classList.add("hidden");
        node.setAttribute("title", `${step} ${status}`);
        container.appendChild(node);
      });
      bar.appendChild(container);
    });
    previewTemplate.appendChild(bar);
    ["warning-message-container", "error-message-container"].forEach((c) => {
      const el = document.createElement("div");
      el.classList.add(c, "hidden");
      previewTemplate.appendChild(el);
    });
    return { name, type: "image/png", previewTemplate } as any;
  };
  const bar = (file: any) =>
    file.previewTemplate.querySelector('[role="progressbar"]');

  it("names the row's progressbar after the file", () => {
    const file = createRow("scan_001.tiff");
    useUpload().updateFileThumbnails(file, "upload" as any, "loading" as any);
    expect(bar(file).getAttribute("aria-label")).toBe("scan_001.tiff");
  });

  it("counts the completed steps as the value", () => {
    const file = createRow("scan_001.tiff");
    const { updateFileThumbnails } = useUpload();
    updateFileThumbnails(file, "validate" as any, "complete" as any);
    updateFileThumbnails(file, "prepare" as any, "complete" as any);
    expect(bar(file).getAttribute("aria-valuenow")).toBe("2");
  });

  it("stops the prepare spinner when the server rejects the file", async () => {
    const original = uploadUrlMock.getUploadUrl;
    uploadUrlMock.getUploadUrl = () =>
      Promise.reject("Entity with following identifiers already exists");
    const { upload, resetUpload, files, uploadFlow, uploadStatus } = useUpload(
      { api: { storageApiUrl: "http://storage.test" } },
    );
    resetUpload();
    uploadFlow.value = UploadFlow.MediafilesOnly;
    uploadStatus.value = UploadStatus.NoUpload;
    const file = createRow("dup.pdf");
    files.value = [file];

    await upload(false, {} as any, {} as any).catch(() => undefined);
    await flushPromises();
    uploadUrlMock.getUploadUrl = original;

    const visible = (cls: string) =>
      !file.previewTemplate.querySelector(`.${cls}`).classList.contains("hidden");
    expect(visible("file-prepare-loading")).toBe(false);
    expect(visible("file-prepare-failed")).toBe(true);
  });

  it("describes the step that changed last", () => {
    const file = createRow("scan_001.tiff");
    useUpload().updateFileThumbnails(file, "upload" as any, "loading" as any);
    expect(bar(file).getAttribute("aria-valuetext")).toBe("upload loading");
  });
});

describe("useUpload - sent bytes", () => {
  it("weighs progress by file size and is busy while waiting for the response", async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: true } as Response));
    const upload = useUpload({ api: { storageApiUrl: "http://storage.test" } });
    upload.resetUpload();
    upload.uploadFlow.value = UploadFlow.MediafilesOnly;
    const createFile = (name: string, size: number) =>
      ({
        name,
        size,
        type: "image/jpeg",
        previewTemplate: document.createElement("div"),
      }) as any;
    upload.files.value = [createFile("a.jpg", 300), createFile("b.jpg", 100)];

    const seen: [number, boolean][] = [];
    progressMock.onRequest.mockImplementation((onProgress) =>
      [0.5, 1].forEach((fraction) => {
        onProgress(fraction);
        seen.push([
          upload.uploadProgressPercentage.value,
          upload.isAwaitingUploadResponse.value,
        ]);
      }),
    );
    await upload.upload(false, {} as any, {} as any);
    progressMock.onRequest.mockReset();

    expect(seen).toEqual([
      [37.5, false],
      [75, true],
      [87.5, false],
      [100, true],
    ]);
    expect(upload.isAwaitingUploadResponse.value).toBe(false);
  });
});

describe("useUpload - Duplicate mediafiles", () => {
  const createFakeMediafile = (name: string) => {
    const previewTemplate = document.createElement("div");
    const warningContainer = document.createElement("div");
    warningContainer.classList.add("warning-message-container", "hidden");
    previewTemplate.appendChild(warningContainer);
    return { name, type: "image/jpeg", previewTemplate, status: "added" } as any;
  };

  const uploadDuplicate = async (isLinkedUpload: boolean) => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        text: () =>
          Promise.resolve(
            "A4009 | existing_file:6d3c9201451f9d39123db0d1c6131d52-sunset rio.jpeg - Duplicate file sunset rio.jpeg matches existing file.",
          ),
      } as unknown as Response),
    );
    const upload = useUpload({ api: { storageApiUrl: "http://storage.test" } });
    upload.resetUpload();
    upload.uploadFlow.value = UploadFlow.MediafilesOnly;
    upload.uploadStatus.value = UploadStatus.NoUpload;
    const mediafile = createFakeMediafile("sunset-rio.jpeg");
    upload.files.value = [mediafile];
    await upload.upload(isLinkedUpload, {} as any, {} as any);
    await flushPromises();
    return { ...upload, mediafile };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("offers the existing mediafile for linking instead of showing the warning", async () => {
    const { duplicateMediafiles, mediafile } = await uploadDuplicate(true);

    expect(duplicateMediafiles.value).toEqual([
      {
        file: mediafile,
        existingId: "6d3c9201451f9d39123db0d1c6131d52",
        existingName: "sunset rio.jpeg",
        link: true,
      },
    ]);
    expect(
      mediafile.previewTemplate
        .querySelector(".warning-message-container")
        ?.classList.contains("hidden"),
    ).toBe(true);
  });

  it("keeps the plain warning for uploads that are not on an entity", async () => {
    const { duplicateMediafiles, mediafile } = await uploadDuplicate(false);

    expect(duplicateMediafiles.value).toEqual([]);
    expect(
      mediafile.previewTemplate
        .querySelector(".warning-message-container")
        ?.classList.contains("hidden"),
    ).toBe(false);
  });

  it("keeps the plain warning when the client lacks the link mutation", async () => {
    const original = importMock.loadDocument;
    importMock.loadDocument = async () => undefined;
    const { duplicateMediafiles, mediafile } = await uploadDuplicate(true);
    importMock.loadDocument = original;

    expect(duplicateMediafiles.value).toEqual([]);
    expect(
      mediafile.previewTemplate
        .querySelector(".warning-message-container")
        ?.classList.contains("hidden"),
    ).toBe(false);
  });

  it("links only the duplicates the user kept selected", async () => {
    const { duplicateMediafiles, linkDuplicateMediafiles } =
      await uploadDuplicate(true);
    duplicateMediafiles.value.push({
      ...duplicateMediafiles.value[0],
      existingId: "skipped",
      link: false,
    });

    await expect(linkDuplicateMediafiles()).resolves.toBe(1);

    expect(apolloMock.mutate).toHaveBeenCalledTimes(1);
    expect(apolloMock.mutate).toHaveBeenCalledWith({
      mutation: "LinkMediafileToEntityDocument",
      variables: {
        entityId: "entity-1",
        mediaFileInput: { _id: "6d3c9201451f9d39123db0d1c6131d52" },
      },
    });
    expect(apolloMock.refetchQueries).toHaveBeenCalledWith({ include: "active" });
    expect(entityRefetch).toHaveBeenCalled();
  });

  it("offers the existing mediafile when its creation hit a duplicate identifier", async () => {
    const original = uploadUrlMock.getUploadUrl;
    uploadUrlMock.getUploadUrl = async () => {
      throw new DuplicateMediafileError("sheep.JPEG");
    };
    const upload = useUpload({ api: { storageApiUrl: "http://storage.test" } });
    upload.resetUpload();
    upload.uploadFlow.value = UploadFlow.MediafilesOnly;
    upload.uploadStatus.value = UploadStatus.NoUpload;
    const mediafile = createFakeMediafile("sheep.JPEG");
    upload.files.value = [mediafile];
    await upload.upload(true, {} as any, {} as any);
    await flushPromises();
    uploadUrlMock.getUploadUrl = original;

    expect(upload.duplicateMediafiles.value).toEqual([
      {
        file: mediafile,
        existingId: "sheep.JPEG",
        existingName: "sheep.JPEG",
        link: true,
      },
    ]);
    expect(upload.failedUploads.value).not.toContain("sheep.JPEG");
  });

  it("clears the duplicates on reset", async () => {
    const { duplicateMediafiles, resetUpload } = await uploadDuplicate(true);

    resetUpload();

    expect(duplicateMediafiles.value).toEqual([]);
  });
});

describe("closing or reloading the tab", () => {
  const mediafile = { name: "sheep.JPEG", type: "image/jpeg", size: 1 } as any;
  const unload = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event;
  };

  it("asks before leaving while files are uploading", () => {
    const { files, uploadStatus } = useUpload();
    files.value = [mediafile];
    uploadStatus.value = UploadStatus.Uploading;

    expect(unload().defaultPrevented).toBe(true);
  });

  it.each([UploadStatus.NoUpload, UploadStatus.Finished])(
    "lets the tab close when the upload status is %s",
    (status) => {
      const { files, uploadStatus } = useUpload();
      files.value = [mediafile];
      uploadStatus.value = status;

      expect(unload().defaultPrevented).toBe(false);
    },
  );

  it("lets the tab close when the form was closed and its files cleared", () => {
    const { files, uploadStatus } = useUpload();
    files.value = [];
    uploadStatus.value = UploadStatus.Uploading;

    expect(unload().defaultPrevented).toBe(false);
  });
});
