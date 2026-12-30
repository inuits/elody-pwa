import type Dropzone from "dropzone";
import { type DropzoneFile } from "dropzone";
import { computed, ref, watch } from "vue";
import {
  type ActionProgressStep,
  type EntityInput,
  ProgressStepStatus,
  ProgressStepType,
  TypeModals,
  UploadFlow,
  type IntialValues,
  type BaseEntity,
} from "@/generated-types/queries";
import useEntitySingle from "@/composables/useEntitySingle";
import { useDynamicForm } from "@/components/dynamicForms/useDynamicForm";
import { useBaseModal } from "@/composables/useBaseModal";
import { useErrorCodes } from "@/composables/useErrorCodes";
import { apolloClient, router } from "@/main";
import { useImport } from "@/composables/useImport";
import { getTranslatedMessage } from "@/helpers";
import { useOcrUpload } from "@/composables/upload/useOcrUpload";
import {
  type UploadFlowConfiguration,
  useUploadFlowConfiguration,
} from "@/composables/upload/useUploadFlowConfiguration";
import { postWithProgress } from "./postWithProgress";
import { useUploadState } from "./useUploadState";
import {
  DuplicateMediafileError,
  type UploadSettings,
  UploadStatus,
} from "./types";
import { deepToRaw } from "@/utils/deepToRaw";

const mainFileTypes = [
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];
// 10 mins
const UPLOAD_TIMEOUT_MS = 10 * 60 * 1000;

const {
  getMessageAndCodeFromErrorString,
  getSeverityFromErrorString,
} = useErrorCodes();
const mediafiles = computed((): DropzoneFile[] =>
  files.value.filter(
    (file: DropzoneFile) =>
      ![
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/csv",
        "application/vnd.ms-excel",
      ].includes(file.type),
  ),
);
const mainFile = computed((): DropzoneFile | undefined =>
  files.value.find((file: DropzoneFile) => mainFileTypes.includes(file.type)),
);

const filesContainsFileOfType = (mimetype: string) =>
  files.value.some((file: DropzoneFile) => file.type === mimetype);

const containsFileOfType = computed<{ [key: string]: boolean }>(() => {
  return {
    csv:
      filesContainsFileOfType("text/csv") ||
      filesContainsFileOfType("application/vnd.ms-excel"),
    xml: filesContainsFileOfType("text/xml"),
    excel: filesContainsFileOfType(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
  };
});

const uploadFlowConfiguration = computed<UploadFlowConfiguration | undefined>(
  () =>
    useUploadFlowConfiguration().getUploadFlowConfiguration(uploadFlow.value),
);
const uploadValidationFn = computed<() => boolean>(
  () => uploadFlowConfiguration.value?.checkUploadValidity,
);
const enableUploadButton = computed(() => uploadValidationFn.value());

const {
  uploadStatus,
  uploadProgress,
  amountUploaded,
  dryRunComplete,
  dryRunFeedback,
  files,
  lastUploadedFileIndex,
  currentUploadAbortController,
  uploadProgressPercentage,
  isAwaitingUploadResponse,
  uploadType,
  requiredMediafiles,
  uploadFlow,
  missingFileNames,
  failedUploads,
  standaloneFileType,
  reinitializeDynamicFormFunc,
  csvOnlyUploadSFailed,
  jobIdentifier,
  prefetchedUploadUrls,
  batchUploadError,
  extraMediafileType,
  typeToIncludeInUrl,
  shouldIncludeTypeInUrl,
  duplicateMediafiles,
} = useUploadState();

const useUpload = (config: any = {}) => {
  const initializeUpload = (settings: UploadSettings): void => {
    uploadFlow.value = settings.uploadFlow;
    const type = settings.typeToIncludeInUrl;
    const shouldBeIncluded = settings.shouldIncludeTypeInUrl;
    const mediafileType = settings.extraMediafileType;

    if (type) typeToIncludeInUrl.value = type;
    if (shouldBeIncluded) shouldIncludeTypeInUrl.value = shouldBeIncluded;
    if (mediafileType) extraMediafileType.value = mediafileType;
  };

  const __uploadCsvWithoutMediafiles = async () => {
    try {
      await batchEntities(getCsvBlob(), false);
      toggleUploadStatus();
      updateGlobalUploadProgress(
        ProgressStepType.Upload,
        ProgressStepStatus.Complete,
      );
      csvOnlyUploadSFailed.value = false;
    } catch (error: Promise<string>) {
      csvOnlyUploadSFailed.value = true;
      const message = await error;
      updateGlobalUploadProgress(
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
      );
      throw Error(message);
    }
  };

  const __uploadExcelFile = async () => {
    try {
      if (!mainFile.value) throw Error("No Excel file found for upload");

      const result = (await batchEntities(__getMainFile())) as {
        entities: unknown[];
      };
      await __uploadMediafilesWithTicketUrl(false, undefined);

      amountUploaded.value = result?.entities?.length || 0;
    } catch (error: any) {
      const message = await error;
      updateGlobalUploadProgress(
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
      );
      throw Error(message);
    }
  };

  const __uploadMediafilesWithTicketUrl = async (
    isLinkedUpload: boolean,
    entityInput: EntityInput | undefined = undefined,
  ): Promise<void> => {
    const generator = uploadGenerator(
      config,
      isLinkedUpload ? useEntitySingle().getEntityUuid() : "",
      entityInput,
    );

    const errors = [];

    for await (const upload of generator) {
      if (!upload?.response.ok && !upload?.warning) {
        const errorText = await upload?.response.text();
        __uploadExceptionHandler(errorText, upload.file);
        errors.push(errorText);
        continue;
      }
      updateFileThumbnails(
        upload.file,
        ProgressStepType.Upload,
        ProgressStepStatus.Complete,
      );

      amountUploaded.value++;
    }
    toggleUploadStatus();
    const globalUploadStatus: ProgressStepStatus = failedUploads.value.length
      ? ProgressStepStatus.Failed
      : ProgressStepStatus.Complete;
    updateGlobalUploadProgress(ProgressStepType.Upload, globalUploadStatus);
    if (errors.length > 0) {
      throw errors.join(", ");
    }
  };

  const upload = async (
    isLinkedUpload: boolean,
    entityInput: EntityInput,
    intialValues: IntialValues,
  ) => {
    if (!validateFiles()) return;
    updateGlobalUploadProgress(
      ProgressStepType.Upload,
      ProgressStepStatus.Loading,
    );
    toggleUploadStatus();
    setDeleteFileButtonVisibility("invisible");

    if (uploadFlow.value === UploadFlow.XmlMarc) {
      await __uploadXml(intialValues);

      [
        ProgressStepType.Prepare,
        ProgressStepType.Validate,
        ProgressStepType.Upload,
      ].forEach((status: ProgressStepType) => {
        updateGlobalUploadProgress(status, ProgressStepStatus.Complete);
      });

      toggleUploadStatus();
      return;
    }

    if (uploadFlow.value == UploadFlow.Excel) {
      await __uploadExcelFile();
      return;
    }

    if (
      uploadFlow.value === UploadFlow.MediafilesOnly ||
      uploadFlow.value === UploadFlow.OptionalMediafiles
    )
      updateGlobalUploadProgress(
        ProgressStepType.Prepare,
        ProgressStepStatus.Complete,
      );

    if (uploadFlow.value === UploadFlow.CsvOnly)
      await __uploadCsvWithoutMediafiles();
    else await __uploadMediafilesWithTicketUrl(isLinkedUpload, entityInput);
  };

  const uploadCsvForReordering = async (parentId: string) => {
    const file = __getMainFile();
    updateFileThumbnails(
      file,
      ProgressStepType.Upload,
      ProgressStepStatus.Loading,
    );

    let response: Response;
    try {
      response = await fetch(`/api/upload/csv?parentId=${parentId}`, {
        headers: { "Content-Type": "text/csv" },
        method: "POST",
        body: getCsvBlob(),
        // 10 mins timeout because reordering can take a long time if there are many entities
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
    } catch (error) {
      updateFileThumbnails(
        file,
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
      );
      throw error;
    }

    if (!response.ok) {
      let body: any;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      const upstreamErrors = body?.extensions?.response?.body?.errors;
      const errors: string[] = [
        ...(upstreamErrors?.entities ?? []),
        ...(upstreamErrors?.mediafiles ?? []),
      ];
      updateFileThumbnails(
        file,
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
        errors,
      );
      throw new Error(
        `Error while adjusting the order of entities: ${response.status}: ${response.statusText}`,
      );
    }

    updateFileThumbnails(
      file,
      ProgressStepType.Upload,
      ProgressStepStatus.Complete,
    );
    files.value = [];
  };

  const __uploadExceptionHandler = (
    errorDescription: string | string[] | undefined,
    file: DropzoneFile,
  ) => {
    if (!errorDescription)
      errorDescription = getTranslatedMessage(
        "dropzone.errorNotification.description",
      ) as string;
    updateFileThumbnails(
      file,
      ProgressStepType.Upload,
      ProgressStepStatus.Failed,
      Array.isArray(errorDescription) ? errorDescription : [errorDescription],
    );
  };

  const __processMessageObject = async (messageObj: any): Promise<string[]> => {
    if (!messageObj) return [];
    const messages: string[] = [];
    const keys = Object.keys(messageObj);
    await Promise.all(
      keys.map(async (key: string): Promise<void> => {
        const messageList = await Promise.all(
          messageObj[key].map(async (message: string) => {
            try {
              const errorObject =
                await getMessageAndCodeFromErrorString(message);
              return errorObject.message;
            } catch (error) {
              console.error(`Error processing message: ${message}`, error);
              return null;
            }
          }),
        );
        if (messageList.length) {
          messages.push(...messageList);
        }
      }),
    );
    return messages;
  };

  const getDryRunFeedback = async (
    dryRunResult: any,
  ): Promise<{ errors: string[]; warnings: string[] }> => {
    const [errors, warnings] = await Promise.all([
      __processMessageObject(dryRunResult.errors),
      __processMessageObject(dryRunResult.warnings),
    ]);
    return { errors, warnings };
  };

  const handleDryRunResult = async (
    dryRunResult: any,
    file: DropzoneFile,
  ): Promise<void> => {
    try {
      const feedback = await getDryRunFeedback(dryRunResult);
      const mediafilesInDryRun: any[] = dryRunResult.mediafiles || [];

      if (uploadFlow.value === UploadFlow.MediafilesWithOcr) {
        useOcrUpload().handleOcrDryRunResult(mediafilesInDryRun);
      } else {
        requiredMediafiles.value = mediafilesInDryRun.map(
          (mediafile: any) => mediafile.filename,
        );
      }
      dryRunFeedback.value = feedback;
      dryRunComplete.value = true;

      const dryRunStatus: ProgressStepStatus = dryRunFeedback.value.errors
        .length
        ? ProgressStepStatus.Failed
        : ProgressStepStatus.Complete;

      updateGlobalUploadProgress(ProgressStepType.Validate, dryRunStatus);
      updateFileThumbnails(
        file,
        ProgressStepType.Validate,
        dryRunStatus,
        dryRunFeedback.value.errors,
      );
      __handleFileThumbnailWarning(file, dryRunFeedback.value.warnings);
      if (
        dryRunStatus === ProgressStepStatus.Complete &&
        mediafiles?.value &&
        mediafiles.value.length
      )
        mediafiles.value.forEach((mediafile: DropzoneFile) => {
          updateFileThumbnails(
            mediafile,
            ProgressStepType.Validate,
            ProgressStepStatus.Complete,
          );
        });
      verifyAllNeededFilesArePresent();
    } catch (e) {
      console.error(e);
      dryRunFeedback.value.errors.push("upload-fields.errors.dry-run-failed");
      updateGlobalUploadProgress(
        ProgressStepType.Validate,
        ProgressStepStatus.Failed,
      );
      updateFileThumbnails(
        file,
        ProgressStepType.Validate,
        ProgressStepStatus.Failed,
      );
    }
  };

  const dryRunCsv = async (file: DropzoneFile) => {
    updateGlobalUploadProgress(
      ProgressStepType.Validate,
      ProgressStepStatus.Loading,
    );
    updateFileThumbnails(
      file,
      ProgressStepType.Validate,
      ProgressStepStatus.Loading,
    );
    let dryRunResult;
    try {
      if (!mainFile.value) throw Error("No main file found for dry run");
      dryRunResult = await batchEntities(__getMainFile(), true);
      await handleDryRunResult(dryRunResult, file);
    } catch (error: any) {
      const message = await error;
      dryRunFeedback.value.errors.push(message);
      updateGlobalUploadProgress(
        ProgressStepType.Validate,
        ProgressStepStatus.Failed,
      );
      updateFileThumbnails(
        file,
        ProgressStepType.Validate,
        ProgressStepStatus.Failed,
        [message],
      );
    }
  };

  const batchEntities = async (
    csv: Blob,
    isDryRun: boolean = false,
  ): Promise<{ entities: BaseEntity[]; links: string[] } | number> => {
    if (!mainFile.value) throw Error("No main file found for batch upload");
    const filename = __getMainFile().name;
    const contentType = containsFileOfType.value.excel
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/csv";
    const acceptHeader = "application/json";
    const formData = new FormData();
    const shouldContainType =
      shouldIncludeTypeInUrl.value && typeToIncludeInUrl.value;
    formData.append("file", csv);

    const queryParams = new URLSearchParams({
      filename,
      ...(isDryRun && { dry_run: "true" }),
      ...(extraMediafileType.value && {
        extra_mediafile_type: extraMediafileType.value,
      }),
      ...(jobIdentifier.value && { main_job_id: jobIdentifier.value }),
      ...(shouldContainType && { type: typeToIncludeInUrl.value }),
    });

    const response = await fetch(
      `/api/upload/batch?${queryParams.toString()}`,
      {
        method: "POST",
        headers: {
          "Content-Type": contentType,
          Accept: acceptHeader,
        },
        body: csv,
      },
    );

    let parsedResult;
    if (!response.ok) {
      if (!isDryRun) toggleUploadStatus();
      updateGlobalUploadProgress(
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
      );
      parsedResult = JSON.parse(await response.text()).extensions.response.body;
    } else {
      parsedResult = JSON.parse(await response.text());
    }

    if (parsedResult?.parent_job_id || parsedResult?.job_id)
      jobIdentifier.value = parsedResult?.parent_job_id || parsedResult?.job_id;

    if (isDryRun) return parsedResult;
    else return parsedResult;
  };

  const toggleUploadStatus = () => {
    if (uploadStatus.value === UploadStatus.NoUpload)
      uploadStatus.value = UploadStatus.Uploading;
    else if (uploadStatus.value === UploadStatus.Uploading) {
      uploadStatus.value = UploadStatus.Finished;
      uploadProgressPercentage.value = 0;
    } else if (uploadStatus.value === UploadStatus.Finished)
      uploadStatus.value = UploadStatus.Uploading;
  };

  // TODO: this is temp handler for demo #139636
  const __getXmlFile = (): DropzoneFile => {
    return files.value.find((file: DropzoneFile) =>
      ["text/xml", "application/xml"].includes(file.type),
    );
  };

  const getXmlBlob = () => {
    try {
      const xmlFile = __getXmlFile();
      return new Blob([xmlFile], { type: xmlFile.type });
    } catch (e: any) {
      throw Error(e);
    }
  };

  const __uploadXml = async (intialValues: IntialValues): Promise<string> => {
    const upload_type = intialValues.upload_type;
    const response = await fetch(`api/upload/xml?upload_type=${upload_type}`, {
      headers: { "Content-Type": "text/xml" },
      method: "POST",
      body: getXmlBlob(),
    });

    if (!response.ok) {
      //TODO: Should use handleHttpError() when error codes are implemented
      const responseBody = await response.json();
      const httpErrorMessages: string =
        responseBody?.extensions?.response?.body?.message ||
        (responseBody?.extensions?.response?.body as string);
      __uploadExceptionHandler(httpErrorMessages, __getXmlFile());
      return Promise.reject(httpErrorMessages);
    }
    return JSON.parse(await response.text());
  };

  const __getMainFile = (): DropzoneFile => {
    return mainFile.value as DropzoneFile;
  };

  const __getCsvString = async (): Promise<string> => {
    return new Promise((resolve, reject) => {
      const fileText = ref<string | null>(null);
      const reader = new FileReader();
      const csvFile = __getMainFile();
      reader.onload = async (e) => {
        fileText.value = e.target?.result as string;
        resolve(fileText.value);
      };
      reader.onerror = (event) => {
        reject(event.target?.error);
      };
      reader.readAsText(csvFile);
    });
  };

  const getCsvBlob = () => {
    try {
      const csvFile = __getMainFile();
      return new Blob([csvFile], { type: csvFile.type });
    } catch (e: any) {
      throw Error(e);
    }
  };

  const getExcelFile = (): DropzoneFile => {
    return __getMainFile() as DropzoneFile;
  };

  const __getUploadUrl = async (
    file: DropzoneFile,
    entityId: string = "",
    entityInput: EntityInput | undefined = undefined,
  ) => {
    let uploadUrl: string | undefined;

    const uploadUrlFunction = uploadFlowConfiguration.value!.getUploadUrl;
    if (uploadUrlFunction) {
      uploadUrl = await uploadUrlFunction({
        entityId,
        file,
        entityInput,
      });
    }

    if (!uploadUrl) {
      updateFileThumbnails(
        file,
        ProgressStepType.Prepare,
        ProgressStepStatus.Failed,
      );
      throw new Error("Upload url is undefined.");
    }

    return uploadUrl;
  };

  const __constructExternalUrlForUpload = (
    url: string,
    storageApiUrl: string,
    file: DropzoneFile,
  ): string => {
    try {
      const urlObject = new URL(url);
      const origin = new URL(storageApiUrl).origin;
      return origin + urlObject.pathname + "?" + urlObject.searchParams;
    } catch (e: any) {
      updateFileThumbnails(
        file,
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
        ["Something went wrong during upload"],
      );
      updateGlobalUploadProgress(
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
      );
      throw Error(e);
    }
  };

  // Every file before this one has been handled, whether it went up or failed
  const __updateSentPercentage = (file: DropzoneFile, sentFraction: number) => {
    const sumSizes = (files: DropzoneFile[]) =>
      files.reduce((sum, { size }) => sum + size, 0);
    const total = sumSizes(mediafiles.value);
    const handled = sumSizes(
      mediafiles.value.slice(0, mediafiles.value.indexOf(file)),
    );
    setUploadProgressPercentage(
      total ? ((handled + file.size * sentFraction) / total) * 100 : 0,
    );
  };

  const __uploadFile = async (
    file: DropzoneFile,
    url: string,
    config: any,
    isLinkedUpload: boolean = false,
  ) => {
    updateFileThumbnails(
      file,
      ProgressStepType.Upload,
      ProgressStepStatus.Loading,
    );
    const formData = new FormData();
    formData.append("file", file);
    const extUrl = __constructExternalUrlForUpload(
      url,
      config.api.storageApiUrl,
      file,
    );
    currentUploadAbortController.value = new AbortController();
    const signal = currentUploadAbortController.value.signal;
    const response = await postWithProgress(
      extUrl,
      formData,
      signal,
      (sentFraction) => {
        __updateSentPercentage(file, sentFraction);
        isAwaitingUploadResponse.value = sentFraction === 1;
      },
    ).finally(() => (isAwaitingUploadResponse.value = false));

    if (!response.ok) {
      // storage-api answers with a JSON-encoded string
      const errorText = (await response.text())
        .trim()
        .replace(/^"(.*)"$/s, "$1");
      const { code, message, severity } =
        await getSeverityFromErrorString(errorText);

      if (severity === "warning") {
        updateFileThumbnails(
          file,
          ProgressStepType.Upload,
          ProgressStepStatus.Complete,
        );
        // The storage key is "<md5>-<filename>", and the md5 identifies the existing mediafile
        const existingFile =
          code === "A4009"
            ? errorText.match(/existing_file:(?:.*\/)?([0-9a-f]{32})-(.+?) - /)
            : null;
        // Clients without the mediafile module's link mutation keep the plain warning
        const canLink =
          isLinkedUpload &&
          existingFile &&
          (await useImport().loadDocument("LinkMediafileToEntity"));
        if (canLink && existingFile)
          duplicateMediafiles.value.push({
            file,
            existingId: existingFile[1],
            existingName: existingFile[2],
            link: true,
          });
        else __handleFileThumbnailWarning(file, [message]);
        file.status = "uploaded";
        return {
          response,
          file,
          warning: message,
        };
      }

      updateFileThumbnails(
        file,
        ProgressStepType.Upload,
        ProgressStepStatus.Failed,
        [message],
      );
      return Promise.reject(message);
    }

    file.status = "uploaded";

    return {
      response,
      file: file,
    };
  };

  async function* uploadGenerator(
    config: any,
    entityId: string = "",
    entityInput: EntityInput | undefined = undefined,
  ) {
    updateGlobalUploadProgress(
      ProgressStepType.Validate,
      ProgressStepStatus.Complete,
    );
    updateGlobalUploadProgress(
      ProgressStepType.Prepare,
      ProgressStepStatus.Complete,
    );

    let filesToUpload = mediafiles.value;
    if (lastUploadedFileIndex.value !== -1)
      filesToUpload = mediafiles.value.slice(lastUploadedFileIndex.value);

    for (const file of filesToUpload) {
      let prepared = false;
      try {
        lastUploadedFileIndex.value = files.value.indexOf(file);
        file.status = "uploading";
        if (uploadStatus.value === UploadStatus.Paused) break;
        __updateSentPercentage(file, 0);
        updateFileThumbnails(
          file,
          ProgressStepType.Prepare,
          ProgressStepStatus.Loading,
        );
        const url = await __getUploadUrl(file, entityId, entityInput);
        updateFileThumbnails(
          file,
          ProgressStepType.Prepare,
          ProgressStepStatus.Complete,
        );
        prepared = true;
        yield await __uploadFile(file, url, config, !!entityId);
      } catch (error) {
        if (error instanceof DuplicateMediafileError) {
          updateFileThumbnails(
            file,
            ProgressStepType.Prepare,
            ProgressStepStatus.Complete,
          );
          duplicateMediafiles.value.push({
            file,
            existingId: error.existingId,
            existingName: error.existingId,
            link: true,
          });
          file.status = "uploaded";
          yield {
            file,
            response: { ok: false, text: () => error.message },
            warning: error.message,
          };
          continue;
        }
        // A rejected upload-URL request (e.g. a duplicate) left the prepare step spinning
        if (!prepared)
          updateFileThumbnails(
            file,
            ProgressStepType.Prepare,
            ProgressStepStatus.Failed,
          );
        updateFileThumbnails(
          file,
          ProgressStepType.Upload,
          ProgressStepStatus.Failed,
          [error],
        );

        yield {
          file: file,
          response: {
            ok: false,
            text: () => error || "Something went wrong",
          },
        };
      }
    }
  }

  const validateFiles = () => {
    if (!uploadFlowConfiguration.value) return false;
    return uploadFlowConfiguration.value.validateFiles();
  };

  const removeFileToUpload = (
    fileToRemove: DropzoneFile,
    isValidationFile: boolean = false,
  ) => {
    failedUploads.value = failedUploads.value.filter(
      (fileName: string) => fileName !== fileToRemove.name,
    );
    files.value = files.value.filter(
      (file: DropzoneFile) => file !== fileToRemove,
    );
    if (!files.value.length || isValidationFile) {
      resetUpload(true);
    }
    if (!mediafiles.value.length)
      updateGlobalUploadProgress(
        ProgressStepType.Prepare,
        ProgressStepStatus.Empty,
      );
  };

  const addFileToUpload = async (
    fileToAdd: DropzoneFile,
    isValidationFile: boolean,
  ): Promise<void> => {
    files.value.push(fileToAdd);
    if (!isValidationFile) {
      updateFileThumbnails(
        fileToAdd,
        ProgressStepType.Validate,
        ProgressStepStatus.Complete,
      );
      return;
    }
    await dryRunCsv(fileToAdd);
  };

  const setUploadProgressPercentage = (newPercentage: number): void => {
    uploadProgressPercentage.value = newPercentage;
  };

  const resetUploadDropzone = (): void => {
    useDynamicForm().dynamicFormUploadFields.value.forEach(
      (dropzone: Dropzone) => {
        dropzone.removeAllFiles();
      },
    );
  };

  const pauseUpload = () => {
    if (uploadFlow.value !== UploadFlow.MediafilesOnly)
      throw Error(
        "Pausing an upload is only allowed in 'mediafilesOnly' flows",
      );
    if (currentUploadAbortController.value)
      currentUploadAbortController.value.abort();
    updateGlobalUploadProgress(
      ProgressStepType.Upload,
      ProgressStepStatus.Paused,
    );
    uploadStatus.value = UploadStatus.Paused;
    setDeleteFileButtonVisibility("visible");
  };

  const resumeUpload = () => {
    if (uploadStatus.value !== UploadStatus.Paused)
      throw Error("Unable to resume an upload that has not been paused");
    currentUploadAbortController.value = undefined;
    setDeleteFileButtonVisibility("invisible");
    uploadStatus.value = UploadStatus.Uploading;
    __uploadMediafilesWithTicketUrl(true);
  };

  const resetUpload = (isDryRunReset: boolean = false) => {
    if (!isDryRunReset) {
      standaloneFileType.value = undefined;
      uploadStatus.value = UploadStatus.NoUpload;
      files.value = [];
      failedUploads.value = [];
      amountUploaded.value = 0;
      resetUploadDropzone();
      reinitializeDynamicFormFunc.value();
    }
    prefetchedUploadUrls.value = [];
    batchUploadError.value = undefined;
    duplicateMediafiles.value = [];
    lastUploadedFileIndex.value = -1;
    dryRunFeedback.value = { errors: [], warnings: [] };
    dryRunComplete.value = false;
    missingFileNames.value = [];
    requiredMediafiles.value = [];
    jobIdentifier.value = undefined;
    resetUploadProgress();
    __resetFileThumbnails();
  };

  const processExtraneousFiles = (requiredFileNames: string[]): boolean => {
    let areAllFilesPresent = true;
    if (!dryRunComplete.value) return false;
    if (uploadFlow.value === UploadFlow.MediafilesWithOcr)
      requiredFileNames.push(...useOcrUpload().optionalFileNames.value);

    const errorMessageEnding = containsFileOfType.value.excel
      ? "is not in Excel"
      : "is not in CSV";
    mediafiles.value.forEach((file: DropzoneFile) => {
      if (!requiredFileNames.includes(file.name)) {
        areAllFilesPresent = false;
        updateFileThumbnails(
          file,
          ProgressStepType.Validate,
          ProgressStepStatus.Failed,
          [`${file.name} ${errorMessageEnding}`],
        );
      }
    });
    return areAllFilesPresent;
  };

  const verifyAllNeededFilesArePresent = (): boolean => {
    try {
      missingFileNames.value = [];

      if (
        uploadFlow.value === UploadFlow.MediafilesOnly ||
        uploadFlow.value === UploadFlow.OptionalMediafiles ||
        (uploadFlow.value === UploadFlow.XmlMarc &&
          containsFileOfType.value.xml) ||
        (uploadFlow.value === UploadFlow.MediafilesWithOptionalCsv &&
          !containsFileOfType.value.csv)
      ) {
        return true;
      }

      if (!containsFileOfType.value.csv && !dryRunComplete.value) return false;

      const requiredFileNames: string[] = [...requiredMediafiles.value];
      let areAllFilesPresent: boolean = true;

      updateGlobalUploadProgress(
        ProgressStepType.Prepare,
        ProgressStepStatus.Loading,
      );

      requiredFileNames.forEach((requiredFileName: string) => {
        const file: DropzoneFile | undefined = mediafiles.value.find(
          (file: DropzoneFile) => file.name === requiredFileName,
        );
        if (!file) {
          areAllFilesPresent = false;
          missingFileNames.value.push(requiredFileName);
        }
      });

      areAllFilesPresent = processExtraneousFiles(requiredFileNames);

      updateGlobalUploadProgress(
        ProgressStepType.Prepare,
        areAllFilesPresent
          ? ProgressStepStatus.Complete
          : ProgressStepStatus.Incomplete,
      );

      if (
        (uploadFlow.value === UploadFlow.MediafilesWithRequiredCsv ||
          uploadFlow.value === UploadFlow.MediafilesWithOcr) &&
        mediafiles.value.length <= 0
      ) {
        updateGlobalUploadProgress(
          ProgressStepType.Prepare,
          ProgressStepStatus.Failed,
        );
        return false;
      }

      return areAllFilesPresent;
    } catch {
      updateGlobalUploadProgress(
        ProgressStepType.Prepare,
        ProgressStepStatus.Failed,
      );
      return false;
    }
  };

  const isFileMainType = (file: DropzoneFile): boolean => {
    return mainFileTypes.includes(file.type);
  };

  const resetUploadProgress = (): void => {
    if (!uploadProgress.value) return;
    const newProgress = structuredClone(deepToRaw(uploadProgress.value));

    newProgress.forEach((step: ActionProgressStep) => {
      step.status = ProgressStepStatus.Empty;
    });

    uploadProgress.value = newProgress;
  };

  const updateGlobalUploadProgress = (
    stepType: ProgressStepType,
    status: ProgressStepStatus,
  ): void => {
    if (!uploadProgress.value) return;
    const newProgress = structuredClone(deepToRaw(uploadProgress.value));

    newProgress.forEach((step: ActionProgressStep) => {
      if (step.stepType !== stepType) return;
      step.status = status;
    });

    uploadProgress.value = newProgress;
  };

  const __hideAllFileProgressSteps = (stepTypeContainer: Element): void => {
    Array.from(stepTypeContainer.children).forEach((child: Element) => {
      if (!child.classList.contains("hidden")) child.classList.add("hidden");
    });
  };

  const __resetFileThumbnails = () => {
    mediafiles.value.forEach((mediafile: DropzoneFile) => {
      __setAllProgressStepsToStatus(mediafile, ProgressStepStatus.Empty);
    });
  };

  const __setAllProgressStepsToStatus = (
    file: DropzoneFile,
    progressStepStatus: ProgressStepStatus,
  ) => {
    Object.values(ProgressStepType).forEach(
      (progressStepType: ProgressStepType) => {
        updateFileThumbnails(file, progressStepType, progressStepStatus);
      },
    );
  };

  const updateFileThumbnails = (
    file: DropzoneFile,
    stepType: ProgressStepType,
    status: ProgressStepStatus,
    errors: string[] = [],
  ): void => {
    const stepClass: string = `file-${stepType}-${status}`;
    const stepTypeContainerClass: string = `file-${stepType}-container`;

    const stepNode: Element | null = file.previewTemplate
      .getElementsByClassName(stepClass)
      .item(0);
    const stepTypeContainer = file.previewTemplate
      .getElementsByClassName(stepTypeContainerClass)
      .item(0);

    if (!stepNode || !stepTypeContainer) return;
    __hideAllFileProgressSteps(stepTypeContainer);
    stepNode.classList.remove("hidden");
    __updateFileProgressbar(file, stepNode);

    if (status !== ProgressStepStatus.Failed && !errors.length) return;
    __handleFileThumbnailError(file, errors);
  };

  // upload.md: role="progressbar" per row; value = steps done, text = the
  // translated status of the step that changed (the step node's title).
  const __updateFileProgressbar = (file: DropzoneFile, stepNode: Element) => {
    const progressbar = file.previewTemplate.querySelector('[role="progressbar"]');
    if (!progressbar) return;
    const stepsDone = progressbar.querySelectorAll(
      '[class*="-complete"]:not(.hidden)',
    ).length;
    progressbar.setAttribute("aria-label", file.name);
    progressbar.setAttribute("aria-valuenow", String(stepsDone));
    progressbar.setAttribute("aria-valuetext", stepNode.getAttribute("title") ?? "");
  };

  const __handleFileThumbnailError = (
    file: DropzoneFile,
    errors: string[],
  ): void => {
    const filePreview: HTMLElement = file.previewTemplate;
    if (
      isFileMainType(file) === false &&
      !failedUploads.value.includes(file.name)
    )
      failedUploads.value.push(file.name);

    const errorContainer: Element | null = filePreview
      .getElementsByClassName("error-message-container")
      .item(0);
    if (!errorContainer || !errors) return;

    errorContainer.innerHTML = "";
    if (errors.length <= 0) {
      filePreview.classList.remove("border-2", "border-danger");
      errorContainer.classList.add("hidden");
      return;
    }

    const errorList = document.createElement("ul");
    errorList.classList.add("list-disc");
    errors.forEach((error: string) => {
      const errorNode = document.createElement("li");
      const htmlLinkElement = checkMessageForLinks(error);
      if (htmlLinkElement) {
        errorNode.appendChild(htmlLinkElement);
      } else {
        errorNode.textContent = error;
      }
      errorList.appendChild(errorNode);
    });
    errorContainer.appendChild(errorList);

    filePreview.classList.add("border-2", "border-danger");
    errorContainer.classList.remove("hidden");
  };

  const __handleFileThumbnailWarning = (
    file: DropzoneFile,
    warnings: string[],
  ): void => {
    const filePreview: HTMLElement = file.previewTemplate;
    const warningContainer: Element | null = filePreview
      .getElementsByClassName("warning-message-container")
      .item(0);
    if (!warningContainer) return;

    warningContainer.innerHTML = "";
    if (!warnings || warnings.length <= 0) {
      warningContainer.classList.add("hidden");
      return;
    }

    const warningList = document.createElement("ul");
    warningList.classList.add("list-disc");
    warnings.forEach((warning: string) => {
      const warningNode = document.createElement("li");
      const htmlLinkElement = checkMessageForLinks(warning);
      if (htmlLinkElement) {
        warningNode.appendChild(htmlLinkElement);
      } else {
        warningNode.textContent = warning;
      }
      warningList.appendChild(warningNode);
    });
    warningContainer.appendChild(warningList);
    warningContainer.classList.remove("hidden");
  };

  const extractStringBeforeLink = (input: string): string | undefined => {
    const regex = /(.*?)\$LINK\(/;
    const match = input.match(regex);

    if (match && match[1]) {
      return match[1].trim();
    }

    return undefined;
  };

  const extractLinkContent = (error: string): string | undefined => {
    try {
      if (!error) return undefined;
      const linkRegex = /\$LINK\(([^)]+)\)/;
      const match = error.match(linkRegex);

      if (match && match[1]) return match[1];
      return undefined;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  };

  const extractLinkArguments = (
    linkContent: string,
  ): [string, string] | undefined => {
    try {
      const partsRegex = /([^,]+)\s*,\s*([^)]+)/;
      const match = linkContent.match(partsRegex);

      if (match && match[1] && match[2])
        return [match[1].trim(), match[2].trim()];

      return undefined;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  };

  const extractEntityId = (entityIdWithName: string): string | undefined => {
    const entityIdregex = /^([^-]+)-/;
    const match = entityIdWithName.match(entityIdregex);

    if (match && match[1]) return match[1];

    return undefined;
  };

  const checkMessageForLinks = (
    error: string,
  ): HTMLAnchorElement | undefined => {
    const linkContent = extractLinkContent(error);
    if (!linkContent) return undefined;

    const [type, entityIdWithName] = extractLinkArguments(linkContent);
    if (!type || !entityIdWithName) return undefined;

    const entityId = extractEntityId(entityIdWithName);
    if (!entityId) return undefined;

    const anchor = document.createElement("a");
    anchor.href = "#";
    anchor.textContent = extractStringBeforeLink(error) || error;
    anchor.classList.add("underline");
    anchor.addEventListener("click", (event) => {
      event.preventDefault();
      const routePath = `/${type}/${entityId}`;
      const route = router.resolve({ path: routePath });
      window.open(route.fullPath, "_blank");
    });
    return anchor;
  };

  const setDeleteFileButtonVisibility = (
    visibility: "visible" | "invisible" = "visible",
  ) => {
    const previews = document.querySelectorAll<HTMLDivElement>(
      "[data-dz-file-preview]",
    );
    const uploadedStatuses = ["uploaded", "uploading"];
    const filesThatHaveBeenUploaded = files.value.filter((file: DropzoneFile) =>
      uploadedStatuses.includes(file.status),
    );

    previews.forEach((previewItem) => {
      const previewFilename: string | undefined =
        previewItem.querySelector("[data-dz-name]")?.innerHTML;
      const deleteFileButton = previewItem.querySelector("[data-dz-remove]");
      const hasBeenUploaded: boolean = !!filesThatHaveBeenUploaded.find(
        (file: DropzoneFile) => file.name === previewFilename,
      );

      if (visibility === "invisible") {
        deleteFileButton?.classList.add("hidden");
        return;
      }

      if (!hasBeenUploaded && deleteFileButton) {
        deleteFileButton.classList.remove("hidden");
      }
    });
  };

  const linkDuplicateMediafiles = async (): Promise<number> => {
    const toLink = duplicateMediafiles.value.filter(
      (duplicate) => duplicate.link,
    );
    if (!toLink.length) return 0;
    const entityId = useEntitySingle().getEntityUuid();
    const mutation = await useImport().loadDocument("LinkMediafileToEntity");
    await Promise.all(
      toLink.map((duplicate) =>
        apolloClient.mutate({
          mutation,
          variables: { entityId, mediaFileInput: { _id: duplicate.existingId } },
        }),
      ),
    );
    await apolloClient.refetchQueries({ include: "active" });
    // Entity element lists with a custom query only refetch through the entity page
    await useEntitySingle().getRefetch()?.();
    return toLink.length;
  };

  const sortFiles = (): void => {
    files.value = files.value.sort((a, b) => {
      if (a.name < b.name) return -1;
      else return 1;
    });
  };

  return {
    pauseUpload,
    resumeUpload,
    resetUpload,
    addFileToUpload,
    removeFileToUpload,
    dryRunCsv,
    dryRunFeedback,
    getDryRunFeedback,
    upload,
    validateFiles,
    toggleUploadStatus,
    uploadStatus,
    setUploadProgressPercentage,
    uploadProgressPercentage,
    isAwaitingUploadResponse,
    files,
    uploadType,
    enableUploadButton,
    mediafiles,
    requiredMediafiles,
    csvOnlyUploadSFailed,
    verifyAllNeededFilesArePresent,
    updateGlobalUploadProgress,
    dryRunComplete,
    uploadProgress,
    amountUploaded,
    updateFileThumbnails,
    initializeUpload,
    uploadCsvForReordering,
    uploadFlow,
    missingFileNames,
    failedUploads,
    standaloneFileType,
    jobIdentifier,
    reinitializeDynamicFormFunc,
    __getCsvString,
    extraMediafileType,
    __handleFileThumbnailError,
    __handleFileThumbnailWarning,
    containsFileOfType,
    batchEntities,
    getCsvBlob,
    getExcelFile,
    sortFiles,
    prefetchedUploadUrls,
    batchUploadError,
    duplicateMediafiles,
    linkDuplicateMediafiles,
  };
};

const mapMissingFileNamesToErrors = (): string[] => {
  return missingFileNames.value.map(
    (filename: string) =>
      `${getTranslatedMessage("actions.upload.missing", [filename])}`,
  );
};

watch(
  () => [missingFileNames.value, dryRunFeedback.value],
  () => {
    if (!mainFile.value) return;

    const errors = [
      ...dryRunFeedback.value.errors,
      ...mapMissingFileNamesToErrors(),
    ];
    useUpload().__handleFileThumbnailError(mainFile.value, errors);
    useUpload().__handleFileThumbnailWarning(
      mainFile.value,
      dryRunFeedback.value.warnings,
    );
  },
);

watch(
  () => mediafiles.value.length,
  (amountOfFiles: number) => {
    useUpload().verifyAllNeededFilesArePresent();

    if (
      uploadFlow.value !== UploadFlow.MediafilesOnly &&
      uploadFlow.value !== UploadFlow.OptionalMediafiles
    )
      return;

    if (amountOfFiles === 0 && uploadStatus.value !== UploadStatus.NoUpload) {
      uploadStatus.value = UploadStatus.NoUpload;
      amountUploaded.value = 0;
    }
  },
);

watch(
  () => failedUploads.value.length,
  (amountOfFiles: number) => {
    if (
      uploadFlow.value !== UploadFlow.MediafilesOnly &&
      uploadFlow.value !== UploadFlow.OptionalMediafiles
    )
      return;

    const shouldResetGlobalUploadProgress =
      amountOfFiles === 0 &&
      uploadStatus.value === UploadStatus.Finished &&
      mediafiles.value.length !== 0;

    if (shouldResetGlobalUploadProgress) {
      useUpload().updateGlobalUploadProgress(
        ProgressStepType.Upload,
        ProgressStepStatus.Complete,
      );
    }
  },
);

watch(
  () => files.value.length,
  (amountOfFiles: number) => {
    if (uploadStatus.value === UploadStatus.Finished) return;

    const containsFiles = !!amountOfFiles;
    useBaseModal().changeCloseConfirmation(
      TypeModals.DynamicForm,
      containsFiles,
    );
  },
  { immediate: true },
);

window.addEventListener("beforeunload", (event: BeforeUnloadEvent) => {
  // Closing the form clears the files, but its upload loop can still flip the status back
  const isUploading =
    uploadStatus.value === UploadStatus.Uploading && files.value.length > 0;
  if (!isUploading) return;
  event.preventDefault();
  event.returnValue = "";
});

export default useUpload;
