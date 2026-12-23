import type { GraphQLError } from "graphql/error";
import { useStateManagement } from "@/composables/useStateManagement";
import { useBaseNotification } from "@/composables/useBaseNotification";
import useTenant from "@/composables/useTenant";
import { auth } from "@/main";
import { ErrorCodeType, PageStatus } from "@/generated-types/queries";
import type { ApolloError } from "@apollo/client/core";
import { useBaseModal } from "@/composables/useBaseModal";
import { getTranslatedMessage, isAbortError } from "@/helpers";
import { usePageStatus } from "@/composables/usePageStatus";

export type MessageSeverity = "error" | "warning";

export const useErrorCodes = (): {
  handleErrorByCodeType: (
    code: string,
    message?: string,
    statusCode?: string | number,
  ) => void;
  handleGraphqlError: (
    error: GraphQLError,
    skipErrorHandling?: boolean,
  ) => Promise<string>;
  handleHttpError: (httpResponse: Response) => Promise<string>;
  getMessageAndCodeFromApolloError: (apolloError: ApolloError) => Promise<{
    code: string;
    message: string;
  }>;
  getMessageAndCodeFromErrorString: (
    error: string,
  ) => Promise<{ code: string; message: string }>;
  getSeverityFromErrorString: (error: string) => Promise<{
    code: string | undefined;
    message: string;
    severity: MessageSeverity;
  }>;
} => {
  const { displayErrorNotification } = useBaseNotification();
  const { setPageStatus } = usePageStatus();

  const authHandlers: Record<string, (errorCodeType: ErrorCodeType) => void> = {
    "1001": () => handleUnauthorized(),
    "1013": () => handleUnauthorized(),
    "1003": (errorCodeType: ErrorCodeType) => handleAccessDenied(errorCodeType),
    "1004": (errorCodeType: ErrorCodeType) => handleAccessDenied(errorCodeType),
    "1008": (errorCodeType: ErrorCodeType) => handleAccessDenied(errorCodeType),
  };

  const readHandlers: Record<string, () => void> = {
    R0004: () => handleNotFound(),
  };

  const writeHandlers: Record<string, () => void> = {};

  const statusCodeHandlers: Record<
    number | string,
    (errorCodeType: ErrorCodeType, errorMessage?: string) => void
  > = {
    401: () => handleUnauthorized(),
    403: (errorCodeType: ErrorCodeType) => handleAccessDenied(errorCodeType),
    404: () => handleNotFound(),
    default: (_errorCodeType: ErrorCodeType, errorMessage?: string) =>
      showNotification(errorMessage || "An unknown error occurred"),
  };

  const __parseVariableStringToVariableObject = (
    stringVariables: string[],
  ): Record<string, string> | undefined => {
    try {
      const variablesObject: Record<string, string> = {};
      stringVariables.forEach((variable) => {
        const colonIndex = variable.indexOf(":");

        if (colonIndex !== -1) {
          const key = variable.substring(0, colonIndex);
          const value = variable.substring(colonIndex + 1);
          variablesObject[key] = value;
        }
      });
      return variablesObject;
    } catch {
      return undefined;
    }
  };

  const __getStringVariablesFromErrorMessage = (
    errorMessage: string,
  ): string[] => {
    try {
      const variablesString = errorMessage.split("|");
      const variables: string[] = [];
      variablesString.forEach((variable, index) => {
        if (index !== 0)
          variables.push(...variable.split(" - ")[0].trim().split("|"));
      });
      return variables;
    } catch {
      return [];
    }
  };

  const extractErrorComponentsFromErrorResponse = async (
    errorMessage: string,
  ): Promise<{
    code: string | undefined;
    message: string | undefined;
    variables: Record<string, string> | undefined;
  }> => {
    try {
      const errorCodeRegex = /\b[RW]\d{4,5}\b/g;
      const errorCodeMatch = errorMessage.match(errorCodeRegex);
      const errorCode: string = errorCodeMatch[0];

      const stringVariables =
        __getStringVariablesFromErrorMessage(errorMessage);
      const variableObjects =
        __parseVariableStringToVariableObject(stringVariables);

      const messageParts: string[] = errorMessage.split("-", 2);
      const message: string = messageParts[1] ? messageParts[1].trim() : "";
      const translatedMessage = await getTranslatedErrorMessageForCode(
        errorCode,
        message || errorMessage,
        variableObjects,
      );

      return {
        code: errorCode,
        message: translatedMessage,
        variables: variableObjects,
      };
    } catch {
      return { code: undefined, message: errorMessage, variables: undefined };
    }
  };

  const getTranslatedErrorMessageForCode = async (
    code: string | undefined,
    defaultMessage: string,
    variables: Record<string, string> | undefined,
  ): Promise<string> => {
    if (!code) return defaultMessage;
    const translationKey = `error-codes.${code}`;
    const translated = getTranslatedMessage(translationKey, variables) as string;
    return translated !== translationKey ? translated : defaultMessage;
  };

  const handleUnauthorized = async () => {
    const { setTenantInSessionStorage } = useTenant();
    const { closeAllModals } = useBaseModal();

    try {
      await auth.logout();
    } catch (error) {
      console.error("[Logout Error]", error);
    }
    useStateManagement().clearStorage();
    setTenantInSessionStorage("");
    closeAllModals();
    setPageStatus(PageStatus.Unauthorized);
  };

  const handleAccessDenied = (
    errorCodeType: ErrorCodeType = ErrorCodeType.Read,
  ) => {
    const { closeAllModals } = useBaseModal();

    if (errorCodeType === ErrorCodeType.Write) {
      displayErrorNotification(
        getTranslatedMessage("notifications.graphql-errors.forbidden.title"),
        getTranslatedMessage(
          "notifications.graphql-errors.forbidden.description",
        ),
      );
      return;
    }
    closeAllModals();
    setPageStatus(PageStatus.Forbidden);
  };

  const handleNotFound = () => {
    setPageStatus(PageStatus.NotFound);
  };

  const showNotification = (errorMessage: string) => {
    displayErrorNotification("Error", errorMessage);
  };

  const handleAuthCodes = (
    genericCodePart: string,
    errorCodeType: ErrorCodeType,
  ) => {
    authHandlers[genericCodePart](errorCodeType);
  };

  const handleWriteTypeError = (code: string, message: string): void => {
    if (!Object.keys(writeHandlers).includes(code)) {
      displayErrorNotification("Error", message);
      return;
    }
    writeHandlers[code]();
  };

  const handleReadTypeError = (
    code: string,
    message: string,
    statusCode?: string | number,
  ): void => {
    if (Object.keys(readHandlers).includes(code)) {
      readHandlers[code]();
      return;
    }
    if (Number(statusCode) >= 500) showNotification(message);
  };

  const handleErrorByCodeType = async (
    code: string,
    message: string = "",
    statusCode?: string | number,
  ): Promise<void> => {
    const genericCodePart: string = code.substring(1);
    const actionCodePart: string = Array.from(code)[0];

    const actionTypeMapper: Record<string, ErrorCodeType> = {
      R: ErrorCodeType.Read,
      W: ErrorCodeType.Write,
    };
    const errorCodeType: ErrorCodeType = actionTypeMapper[actionCodePart];

    const isCodeConfigured =
      Object.keys(authHandlers).includes(genericCodePart) ||
      Object.keys(readHandlers).includes(code) ||
      Object.keys(writeHandlers).includes(code);
    const statusCodeKey = statusCode?.toString();
    if (
      !isCodeConfigured &&
      statusCodeKey &&
      statusCodeKey !== "default" &&
      Object.keys(statusCodeHandlers).includes(statusCodeKey)
    ) {
      statusCodeHandlers[statusCodeKey](errorCodeType, message);
      return;
    }

    if (Object.keys(authHandlers).includes(genericCodePart))
      handleAuthCodes(genericCodePart, errorCodeType);
    else if (errorCodeType === ErrorCodeType.Read)
      handleReadTypeError(code, message, statusCode);
    else if (errorCodeType === ErrorCodeType.Write)
      handleWriteTypeError(code, message);
  };

  const fallbackOnRequestStatusCode = (
    statusCode: string | number | undefined,
    errorCodeType: ErrorCodeType,
    errorMessage: string,
  ): void => {
    const code = statusCode?.toString();
    if (!code || !Object.keys(statusCodeHandlers).includes(code)) {
      statusCodeHandlers["default"](errorCodeType, errorMessage);
      console.info(
        `An error with status code ${code} was handled by the default handler, add it to the statusCodeHandlers mapper to implement custom behaviour`,
      );
      return;
    }
    statusCodeHandlers[code](errorCodeType);
  };

  const getMessageAndCodeFromErrorString = async (
    error: string,
  ): Promise<{ code: string; message: string }> => {
    const errorObject = await extractErrorComponentsFromErrorResponse(error);
    return { code: errorObject.code, message: errorObject.message };
  };

  const getMessageAndCodeFromApolloError = async (
    apolloError: ApolloError,
  ): Promise<{ code: string; message: string }> => {
    const graphQLError = apolloError.graphQLErrors?.[0];
    let apolloMessage: string =
      graphQLError?.extensions?.response?.body ??
      graphQLError?.message ??
      apolloError.message;
    if (apolloMessage.message) apolloMessage = apolloMessage.message;

    return await getMessageAndCodeFromErrorString(apolloMessage);
  };

  const getSeverityFromErrorString = async (
    error: string,
  ): Promise<{
    code: string | undefined;
    message: string;
    severity: MessageSeverity;
  }> => {
    const alertCodeMatch = error.match(/\bA\d{4,5}\b/);
    if (!alertCodeMatch) {
      const { code, message } = await getMessageAndCodeFromErrorString(error);
      return { code, message, severity: "error" };
    }

    const code = alertCodeMatch[0];
    const stringVariables = __getStringVariablesFromErrorMessage(error);
    const variableObjects = __parseVariableStringToVariableObject(
      stringVariables,
    );
    const translationKey = `error-codes.${code}`;
    const translated = getTranslatedMessage(
      translationKey,
      variableObjects,
    ) as string;
    // Fall back to the backend's free text when no translation exists yet: drop
    // the code token and any "|var:value|" block, keeping the human-readable
    // part after the " - " separator (or the plain text if there is none).
    const withoutCode = error.replace(code, "").trim();
    const separatorIndex = withoutCode.indexOf(" - ");
    const fallbackMessage =
      separatorIndex !== -1
        ? withoutCode.slice(separatorIndex + 3).trim()
        : withoutCode;
    const message =
      translated !== translationKey ? translated : fallbackMessage;

    return { code, message, severity: "warning" };
  };

  const __extractStatusCodeAndMessageFromResponse = (
    responseType: "graphql" | "http",
    error: GraphQLError | Response,
  ): {
    statusCode: string;
    message: string;
  } => {
    if (responseType === "graphql") {
      const graphQLError = error as GraphQLError;
      const statusCode: number =
        graphQLError.response.errors[0]?.extensions?.response?.status?.toString() ||
        graphQLError.response.errors[0]?.extensions?.statusCode?.toString();
      const message: string =
        graphQLError.extensions?.response?.body?.message ||
        graphQLError.message;
      return { statusCode, message };
    }
    const httpError = error as Response;
    const statusCode: number =
      httpError.status || httpError?.extensions?.statusCode;
    const message =
      httpError?.statusText?.toString() || httpError?.message?.toString();
    return { statusCode, message };
  };

  const handleGraphqlError = async (
    error: GraphQLError,
    skipErrorHandling: boolean = false,
  ): Promise<string> => {
    const isAborted = isAbortError(error);

    if (isAborted) {
      return "";
    }

    const responseBody = error.response.errors[0]?.extensions?.response?.body;
    const graphqlErrorMessage =
      responseBody?.message ||
      (typeof responseBody === "string" && responseBody) ||
      error.response.errors[0]?.message;

    const { code, message } =
      await extractErrorComponentsFromErrorResponse(graphqlErrorMessage);

    if (!code && !skipErrorHandling) {
      const { statusCode } = __extractStatusCodeAndMessageFromResponse(
        "graphql",
        error,
      );
      fallbackOnRequestStatusCode(
        statusCode,
        ErrorCodeType.Read,
        graphqlErrorMessage,
      );
      return "";
    }

    if (skipErrorHandling) {
      return message as string;
    }

    const { statusCode } = __extractStatusCodeAndMessageFromResponse(
      "graphql",
      error,
    );
    handleErrorByCodeType(code, message, statusCode);
    return message as string;
  };

  const handleHttpError = async (httpResponse: Response): Promise<string> => {
    const pathname: string = new URL(httpResponse.url).pathname;
    if (pathname.includes("api/iiif") || pathname.includes("api/mediafile"))
      return "";
    const responseBody = await httpResponse.json();
    const httpErrorMessage: string =
      responseBody?.extensions?.response?.body?.message ||
      responseBody?.extensions?.response?.body;

    const { code, message } =
      await extractErrorComponentsFromErrorResponse(httpErrorMessage);

    if (!code) {
      const { statusCode, message } = __extractStatusCodeAndMessageFromResponse(
        "http",
        httpResponse,
      );
      fallbackOnRequestStatusCode(
        statusCode,
        ErrorCodeType.Read,
        httpErrorMessage || message,
      );
      return "";
    }

    handleErrorByCodeType(code, message, httpResponse.status);
    return message as string;
  };

  return {
    handleErrorByCodeType,
    handleGraphqlError,
    handleHttpError,
    getMessageAndCodeFromApolloError,
    getMessageAndCodeFromErrorString,
    getSeverityFromErrorString,
  };
};
