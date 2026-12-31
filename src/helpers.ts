import {
  type BaseEntity,
  type BaseRelationValuesInput,
  type ColumnList,
  DamsIcons,
  type DropdownOption,
  type Entity,
  type EntityListElement,
  Entitytyping,
  GetCustomFormattersSettingsDocument,
  InputFieldTypes,
  type IntialValues,
  type Metadata,
  type MetadataInput,
  type PanelInfo,
  type PanelMetaData,
  type PanelRelationMetaData,
  RouteNames,
  type Unit,
  type WindowElementPanel,
  type RepetitionConfig,
  type WysiwygElement,
} from "@/generated-types/queries";
import { createI18n } from "vue-i18n";
import { i18n } from "@/main.ts";
import { useEntityMediafileSelector } from "@/composables/useEntityMediafileSelector";
import { useFormHelper } from "@/composables/useFormHelper";
import {
  type RouteLocationNormalizedLoaded,
  type Router,
  useRoute,
} from "vue-router";
import { useStateManagement } from "@/composables/useStateManagement";
import { useErrorCodes } from "@/composables/useErrorCodes";
import { apolloClient, auth, typeUrlMapping } from "@/main";
import { computed } from "vue";
import DOMPurify from "dompurify";
import { onError } from "@apollo/client/link/error";
import type { GraphQLError } from "graphql/error";

const navigationTargetIdKey = "navigate_to_id";
const navigationTargetTypeKey = "navigate_to_type";

const getEntityRouteParams = (
  entity: Entity,
): { id: string | undefined; type: string } => {
  const intialValues = entity.intialValues as Record<string, any> | undefined;
  const targetId = intialValues?.[navigationTargetIdKey];
  const targetType = intialValues?.[navigationTargetTypeKey];
  if (targetId && targetType) return { id: targetId, type: targetType };

  return {
    id:
      entity.intialValues?.slug ||
      entity.uuid ||
      getValueFromTeaserMetadata(
        entity.teaserMetadata as Record<string, MetadataInput>,
        "id",
      ),
    type: getMappedSlug(entity),
  };
};

export const goToEntityPage = (
  entity: Entity,
  listItemRouteName: string,
  router: Router,
) => {
  router.push(getEntityPageRoute(entity, listItemRouteName));
};

export const goToEntityTypeRoute = (
  entityType: Entitytyping,
  sorting: { key: string; asc: boolean } | undefined = undefined,
  destinations: { entityType: string; destination: string }[],
  router: Router,
) => {
  try {
    const route = destinations.find(
      (destination: { entityType: string; destination: string }) =>
        destination.entityType === entityType,
    );

    if (route) {
      if (router.currentRoute.value.path === `/${route.destination}`) {
        window.location.href = `/${route.destination}`;
      } else {
        router.push(`/${route.destination}`);
      }
      if (sorting) {
        const routes = router.getRoutes();
        const routeLocation = routes.find(
          (routeLocation: RouteLocationNormalizedLoaded) =>
            routeLocation.path.includes(route.destination),
        );
        setSortConfigurationForRoute(routeLocation, sorting);
      }
    }
  } catch (e) {
    console.log("Unable to navigate to this route", e);
  }
};

export const parseRegexFromString = (raw: string): RegExp | undefined => {
  try {
    if (!raw) return undefined;
    const match = raw.match(/^\/(.*)\/([gimsuy]*)$/);
    if (!match) return undefined;
    const [, pattern, flags] = match;

    const newPattern = pattern.replace(/\\\\/g, "\\");

    return new RegExp(newPattern, flags);
  } catch (e) {
    console.error("Something went wrong while parsing regex", e);
    return undefined;
  }
};

const getValueFromTeaserMetadata = (
  teaserMetadata: Record<string, MetadataInput> = {},
  key: string,
): string | undefined => {
  if (!teaserMetadata[key]) return undefined;
  const teaserMetadataItem = teaserMetadata[key];

  return teaserMetadataItem.value;
};

export const getTranslatedMessage = (
  key: string,
  variables: Record<string, string> | string[] | undefined = undefined,
) => i18n.global.t(key, variables);

export const currentLocale = computed(() => i18n.global.locale);

export const setSortConfigurationForRoute = (
  route: RouteLocationNormalizedLoaded,
  sorting: { key: string; asc: boolean },
) => {
  const currentRouteState = useStateManagement().getStateForRoute(route);
  const newRouteState = { ...currentRouteState };
  if (newRouteState.queryVariables) {
    newRouteState.queryVariables.searchValue.order_by = sorting.key;
    newRouteState.queryVariables.searchValue.isAsc = sorting.asc;
  }
  useStateManagement().updateStateForRoute(route, newRouteState);
};

export const getEntityPageRoute = (
  entity: Entity,
  listItemRouteName: string,
) => {
  return {
    name: listItemRouteName,
    params: getEntityRouteParams(entity),
  };
};

export const getRouterLinkForEntityDetailPage = (
  entityId: string,
  entityTypename: any,
  listItemRouteName: string = "SingleEntity",
) => {
  return {
    name: listItemRouteName,
    params: {
      id: entityId,
      type: getMappedSlug(entityTypename),
    },
  };
};

export const goToEntityPageById = (
  entityId: string,
  entityTypename: any,
  listItemRouteName: string = "SingleEntity",
  router: Router,
) => {
  router.push(
    getRouterLinkForEntityDetailPage(
      entityId,
      entityTypename,
      listItemRouteName,
    ),
  );
};

export const getMappedSlug = (entity: Entity): string => {
  const mappedSlug = typeUrlMapping?.mapping[entity.__typename];
  return mappedSlug ? mappedSlug : entity.type;
};

export const mapUrlToEntityType = (type: string): string | undefined => {
  return typeUrlMapping?.reverseMapping[type];
};

export const updateEntityMediafileOnlyForMediafiles = (
  mediafileViewerContext: string,
  entity: Entity,
  onlyRemove: boolean = false,
) => {
  if (entity.type?.toLowerCase() === Entitytyping.Mediafile) {
    useEntityMediafileSelector().setEntityMediafiles(
      mediafileViewerContext,
      [],
    );
    if (onlyRemove) return;
    useEntityMediafileSelector().updateSelectedEntityMediafile(
      mediafileViewerContext,
      entity,
    );
  }
};

export const getEntityIdFromRoute = (): string | undefined => {
  return asString(useRoute()?.params["id"]) || undefined;
};

export const setupI18n = (translations: object, applicationLocale: string) => {
  return createI18n({
    legacy: false,
    globalInjection: true,
    locale: applicationLocale,
    fallbackLocale: "en",
    messages: translations,
    missingWarn: false,
    fallbackWarn: false,
  });
};

export const setCssVariable = (variableName: string, value: string): void => {
  const root = document.querySelector(":root") as HTMLElement;
  root.style.setProperty(variableName, value);
};

export const asString = (x: string | string[]) => (Array.isArray(x) ? x[0] : x);

export const stringIsUrl = (value: unknown): boolean => {
  if (value && typeof value !== "string") return false;
  const stringValue = value as string;
  try {
    const url = new URL(stringValue);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return /^(https?:\/\/|www\.)/i.test(stringValue);
  }
};

export const nativeImageWidthClass = "w-auto max-w-52";
export const nativeImageHeightClass = "h-auto max-h-24";
export const optionImageWidthClass = "w-auto max-w-32";
export const optionImageHeightClass = "h-auto max-h-14";

export const mediafileImageUrl = (image: string): string =>
  stringIsUrl(image) ? image : `/api/iiif/3/${image}/full/max/0/default.png`;

export const stringIsHtml = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  return /<\/?[a-z][\s\S]*>/i.test(value);
};

export const getIdFromKey = (prefix: string = "entities", key: string) => {
  if (key.includes(prefix + "/")) {
    return key.replace(prefix + "/", "");
  } else {
    return key;
  }
};

export const customSort = (
  customSortOrder: string[],
  arrayToSort: any[],
  sortKey: string,
) => {
  const ordering: any = {};
  for (let i = 0; i < customSortOrder.length; i++) {
    ordering[customSortOrder[i]] = i;
  }

  arrayToSort.sort(function (a: any, b: any) {
    return ordering[a[sortKey]] - ordering[b[sortKey]];
  });
  return arrayToSort;
};

export const convertSizeToTailwind = (size: string = "hundred"): string => {
  const sizeObject: { [key: string]: string } = {
    ten: "w-1/10",
    twenty: "w-2/10",
    thirty: "w-3/10",
    forty: "w-4/10",
    fifty: "w-5/10",
    sixty: "w-6/10",
    seventy: "w-7/10",
    eighty: "w-8/10",
    ninety: "w-9/10",
    hundred: "w-full",
  };

  return sizeObject[size];
};

const { mediafileSelectionState } = useEntityMediafileSelector();

// Fixfix
export const getValueForPanelMetadata = (
  metadataItemKey: string,
  entityId: string,
  mediafileViewerContext: string,
  typeOfInputField?: string,
  repetitionConfig: RepetitionConfig | undefined = undefined,
  repetitionIndex: number | undefined = undefined,
): string => {
  const form = useFormHelper().getForm(entityId);
  if (form) {
    if (repetitionConfig && repetitionIndex !== undefined) {
      // Returns the whole repetition item (an object keyed by each sibling
      // field's own key), not this field's value — callers (useMetadataWrapper's
      // mount-time seeding, MetadataWrapper's diff-pill check) drill into it by
      // their own `metadata.key`.
      return (
        form.values.intialValues[repetitionConfig.repetitionKey]?.[
          repetitionIndex
        ] || ""
      );
    }
    if (typeOfInputField === InputFieldTypes.Checkbox)
      return Boolean(form.values.intialValues[metadataItemKey]);
    return form.values.intialValues[metadataItemKey];
  } else if (
    mediafileSelectionState.value[mediafileViewerContext]?.selectedMediafile
  ) {
    return (
      mediafileSelectionState.value[mediafileViewerContext].selectedMediafile
        .intialValues as any
    )?.[metadataItemKey];
  }
  return "";
};

export const getMetadataFields = (
  objectToGetMetadataFrom: WindowElementPanel | PanelMetaData[],
  formId: string,
  repetitionIndex: number | undefined = undefined,
): Array<PanelMetaData | EntityListElement> => {
  const fields: Array<PanelMetaData | EntityListElement> = [];

  if (objectToGetMetadataFrom.bulkData)
    return objectToGetMetadataFrom.bulkData.map((bulkDataItem: any) => {
      return {
        label: bulkDataItem.key,
        key: bulkDataItem.key,
        value: bulkDataItem.value,
      };
    });

  Object.values(objectToGetMetadataFrom).forEach((value) => {
    if (!value || typeof value !== "object") return;
    if (
      (value.__typename && value.__typename === "EntityListElement") ||
      value.__typename === "WysiwygElement"
    ) {
      fields.push(value);
    } else if (value.__typename === "PanelMetaData") {
      const key: string = (value as PanelMetaData).key;
      const field = {
        key: key,
        label: (value as PanelMetaData).label,
        unit: (value as PanelMetaData).unit,
        linkText: (value as PanelMetaData).linkText,
        value:
          (value as PanelInfo).value ||
          getValueForPanelMetadata(
            key,
            formId,
            undefined,
            value.inputField?.type,
            objectToGetMetadataFrom.repetitionConfig,
            repetitionIndex,
          ),
        inputField: (value as PanelMetaData).inputField,
        nonEditableField: (value as PanelMetaData).nonEditableField,
        showOnlyInEditMode: (value as PanelMetaData).showOnlyInEditMode,
        tooltip: (value as PanelMetaData).tooltip,
        lineClamp: (value as PanelMetaData).lineClamp,
        valueTranslationKey: (value as PanelMetaData).valueTranslationKey,
        onlyForEntityTypes: (value as PanelMetaData).onlyForEntityTypes,
        readOnly: (value as PanelMetaData).readOnly,
        copyToClipboard: (value as PanelMetaData).copyToClipboard,
        defaultValue: (value as PanelMetaData).defaultValue,
        disabled: (value as PanelMetaData).disabled,
        isMultilingual: (value as PanelMetaData).isMultilingual,
        masked: (value as PanelMetaData).masked,
        revealQuery: (value as PanelMetaData).revealQuery,
        __typename: (value as PanelMetaData).__typename,
      };

      fields.push(field);
    }
  });

  return fields;
};

const countFilledValues = (value: any): number => {
  if (Array.isArray(value)) return value.filter(countFilledValues).length;
  if (value?.links) return countFilledValues(value.links);
  const text = value?.label ?? value ?? "";
  return String(text).trim() ? 1 : 0;
};

const isTeaserFieldHidden = (
  key: string,
  field: Partial<PanelMetaData & PanelRelationMetaData>,
  intialValues: Record<string, any>,
): boolean => {
  const ownCount = countFilledValues(intialValues[key]);
  if (field.hideWhenEmpty && ownCount === 0) return true;
  if (!field.hideWhenCoveredBy) return false;

  const coveringCount = countFilledValues(
    intialValues[field.hideWhenCoveredBy],
  );
  return coveringCount > 0 && coveringCount >= ownCount;
};

export const formatTeaserMetadata = (
  teaserMetadata: Record<string, Metadata>,
  intialValues: Record<string, IntialValues>,
  previewComponentEnabled: boolean = false,
): object => {
  const formatted = [];
  for (const key in teaserMetadata) {
    if (teaserMetadata[key]?.permitted === false) continue;
    if (key !== "__typename" && intialValues && teaserMetadata[key].label) {
      if (isTeaserFieldHidden(key, teaserMetadata[key], intialValues)) continue;
      const newTeaserMetadata = {
        ...teaserMetadata[key],
        value: intialValues[key],
      };
      formatted.push(newTeaserMetadata);
    }
  }
  if (previewComponentEnabled) return [formatted[0]];
  return formatted;
};

type ConversionFunction = (value: string, detail: string) => string;

export const convertUnitToReadbleFormat = (unit: Unit, value: string) => {
  if (unit == undefined) {
    return value;
  }

  const unitConversionTable: Record<string, ConversionFunction> = {
    DATE: (value: string, detail: string) =>
      convertDateToReadbleFormat(value, detail, false),
    DATETIME: (value: string, detail: string) =>
      convertDateToReadbleFormat(value, detail, true),
    SECONDS: (value: string) => `${value} s`,
    COORDINATES: (value: string) =>
      `${(value as any).longitude}, ${(value as any).latitude}`,
    PERCENT: (value: string) =>
      Number(value) !== -1 ? `${Number(value) * 100}%` : "charging",
    VOLT: (value: string) => `${value} V`,
    PX: (value: string) => `${value}px`,
    BYTES: (value: string) => convertBytesToHumanFormat(value),
  };

  const details = unit.split("_");

  if (!unitConversionTable[details[0]] || value == "") {
    return value;
  }
  const conversionFunction = unitConversionTable[details[0] as string];
  return conversionFunction(value, details[1]);
};

export const convertBytesToHumanFormat = (
  bytesInput: string | number
): string => {
  if (bytesInput == null || bytesInput === "") return "0 B";

  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const k = 1024;
  let rawBytes: number;

  // Handle direct numbers (like a MongoDB long returned as a JS number)
  if (typeof bytesInput === "number") {
    if (isNaN(bytesInput) || bytesInput <= 0) return "0 B";
    rawBytes = bytesInput;
  } else {
    // Handle string parsing
    const match = String(bytesInput).trim().match(/^([0-9]*\.?[0-9]+)\s*([a-zA-Z]*)$/i);

    if (!match) return "0 B";

    const value = parseFloat(match[1]);
    let unit = match[2].toUpperCase();

    if (isNaN(value) || value <= 0) return "0 B";

    if (unit === "" || unit === "BYTE" || unit === "BYTES") {
      unit = "B";
    }

    const unitIndex = sizes.indexOf(unit);
    const baseIndex = unitIndex !== -1 ? unitIndex : 0;
    
    rawBytes = value * Math.pow(k, baseIndex);
  }

  // Format the raw bytes into a human-readable string
  if (rawBytes === 0) return "0 B";

  const i = Math.max(0, Math.min(Math.floor(Math.log(rawBytes) / Math.log(k)), sizes.length - 1));
  const decimals = 2;

  return `${parseFloat((rawBytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
};

export const convertDateToReadbleFormat = (
  dateString: string,
  format: string,
  showTime: boolean,
): string => {
  const date = new Date(dateString);
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: showTime ? "numeric" : undefined,
    minute: showTime ? "numeric" : undefined,
    second: showTime ? "numeric" : undefined,
    hour12: undefined,
  };
  let dateFormat;
  if (format !== "DEFAULT") {
    options.hour12 = format.slice(-2) == "12";
  }
  switch (format.slice(0, 3)) {
    case "DMY":
      dateFormat = "en-GB";
      break;
    case "MDY":
      dateFormat = "en-US";
      break;
    default:
      dateFormat = undefined;
      break;
  }
  return new Intl.DateTimeFormat(dateFormat, options).format(date);
};

export const createPlaceholderEntities = (amount: number): any[] => {
  const placeholders = [];
  for (let i = 0; i < amount; i++) {
    placeholders.push({
      id: `${i}`,
      teaserMetadata: [
        { key: "", value: "", label: "" },
        { key: "", value: "", label: "" },
        { key: "", value: "", label: "" },
        { key: "", value: "", label: "" },
      ],
    });
  }
  return placeholders;
};

export const findPanelMetadata = (
  obj: any,
  parentIsEditable?: boolean,
): PanelMetaData[] => {
  const results: PanelMetaData[] = [];

  if (obj && obj.__typename === "PanelMetaData") {
    if (parentIsEditable !== false) {
      results.push(obj);
    }
  }

  if (typeof obj === "object") {
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const nestedResults = findPanelMetadata(obj[key], obj.isEditable);
        results.push(...nestedResults);
      }
    }
  }

  return results;
};

export const findWysiwygElement = (obj: any): WysiwygElement[] => {
  const results: WysiwygElement[] = [];

  if (obj && obj.__typename === "WysiwygElement") {
    results.push(obj);
  }

  if (typeof obj === "object") {
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const nestedResults = findWysiwygElement(obj[key]);
        results.push(...nestedResults);
      }
    }
  }

  return results;
};

export const findEntityListElement = (obj: any): EntityListElement[] => {
  const results: EntityListElement[] = [];

  if (obj && obj.__typename === "EntityListElement") {
    results.push(obj);
  }

  if (typeof obj === "object") {
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const nestedResults = findEntityListElement(obj[key]);
        results.push(...nestedResults);
      }
    }
  }

  return results;
};

export type RepeatablePanelFields = {
  repetitionKey: string;
  fieldKeys: string[];
};

// A repeatable panel (WindowElementPanel with a repetitionConfig) stores its
// values as an array under `intialValues[repetitionKey]`, one object per
// repetition, keyed by each nested PanelMetaData's own `.key` — not as flat
// top-level `intialValues` entries. Diffing needs to know both the array key
// and the per-item field keys to compare each repetition element-wise.
export const findRepeatablePanelFields = (
  obj: any,
): RepeatablePanelFields[] => {
  const results: RepeatablePanelFields[] = [];

  if (obj && typeof obj === "object") {
    const repetitionKey = obj.repetitionConfig?.repetitionKey;
    if (obj.__typename === "WindowElementPanel" && repetitionKey) {
      const fieldKeys = Object.values(obj)
        .filter((value: any) => value && value.__typename === "PanelMetaData")
        .map((value: any) => value.key as string);
      results.push({ repetitionKey, fieldKeys });
    }

    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        results.push(...findRepeatablePanelFields(obj[key]));
      }
    }
  }

  return results;
};

export const getEntityTitle = (entity: BaseEntity): string => {
  let title: string = entity.id;
  if (entity.intialValues?.title) title = entity.intialValues.title;
  else if (entity.intialValues?.name) title = entity.intialValues.name;
  else if (entity.intialValues?.computed_title)
    title = entity.intialValues.computed_title;
  else if (entity.intialValues?.email) title = entity.intialValues.email;
  else if (entity.intialValues?.prefLabel)
    title = entity.intialValues.prefLabel;
  else if (entity.intialValues?.code) title = entity.intialValues.code;
  else if (entity.intialValues?.wording) title = entity.intialValues.wording;
  else if (entity.intialValues?.originalTitle)
    title = entity.intialValues.originalTitle;
  else if (entity.intialValues?.preferred_title)
    title = entity.intialValues.preferred_title;
  else if (entity.intialValues?.original_headtitle)
    title = entity.intialValues.original_headtitle;
  else if (entity.intialValues?.description)
    title = entity.intialValues.description;
  return title;
};

export const getFromExpressEndpoint = async (
  endpoint: "version" | "app-configs",
) => {
  const response = await fetch(
    import.meta.env.VUE_APP_CONFIG_URL
      ? import.meta.env.VUE_APP_CONFIG_URL
      : `/api/${endpoint}`,
    {
      cache: "no-store",
      headers: {
        "X-Tenant-ID": sessionStorage.getItem("active_tenant_id") || "",
      },
    },
  );
  return await response.json();
};

export const getApplicationDetails = () => {
  return getFromExpressEndpoint("app-configs");
};

export const getFormattersSettings = async () => {
  return await apolloClient
    .query({
      query: GetCustomFormattersSettingsDocument,
      fetchPolicy: "no-cache",
      notifyOnNetworkStatusChange: true,
    })
    .then((result) => {
      return result.data.CustomFormattersSettings;
    });
};

export const getObjectsBasedOnTypename = (
  parent: any,
  typename: string,
): [] => {
  const objects = [];
  Object.values(parent).forEach((child) => {
    if (child?.__typename === typename) objects.push(child);
  });
  return objects;
};

export const isDateTime = (dateTimeString: any): boolean => {
  if (
    typeof dateTimeString !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(dateTimeString)
  )
    return false;
  const date = new Date(dateTimeString);
  return !isNaN(date.getTime());
};

export const addCurrentTimeZoneToDateTimeString = (
  dateTimeString: any,
): string => {
  if (typeof dateTimeString !== "string") return dateTimeString;
  const date = new Date();
  const timeZoneOffset = -date.getTimezoneOffset();
  const sign = timeZoneOffset >= 0 ? "+" : "-";
  const hours = Math.floor(Math.abs(timeZoneOffset) / 60)
    .toString()
    .padStart(2, "0");
  const minutes = (Math.abs(timeZoneOffset) % 60).toString().padStart(2, "0");
  const timeZoneString = `${sign}${hours}:${minutes}`;

  return dateTimeString + timeZoneString;
};

export const extractDate = (dateTimeStr: string): string => {
  const dt = new Date(dateTimeStr);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");

  if (isNaN(year) || isNaN(month) || isNaN(day)) return undefined;
  return `${year}-${month}-${day}`;
};

export const extractTime = (dateTimeStr: string): string => {
  const dt = new Date(dateTimeStr);
  const time = dt.toTimeString().split(" ")[0];
  return time === "Invalid" ? undefined : time;
};

export const getHomeRoute = (config: any) => {
  return config.routerConfig?.filter(
    (item) => item.name === RouteNames.Home,
  )[0];
};

export const getChildrenOfHomeRoutes = (config: any): [] => {
  return config?.routerConfig?.filter(
    (item) => item.name === RouteNames.Home,
  )[0].children;
};

// period string is in format of: "1 week", "2 month", "5 year"
export function calculateFutureDate(period: string): Date {
  const now = new Date();
  const [amount, unit] = period.split(" ");
  switch (unit) {
    case "day":
    case "days":
      now.setDate(now.getDate() + parseInt(amount));
      break;
    case "week":
    case "weeks":
      now.setDate(now.getDate() + parseInt(amount) * 7);
      break;
    case "month":
    case "months":
      now.setMonth(now.getMonth() + parseInt(amount));
      break;
    default:
      throw new Error(`Invalid period: ${period}`);
  }
  return now.getTime() / 1000;
}

export const getTitleOrNameFromEntity = (entity: Entity): string => {
  if (!entity.intialValues) return "";
  return (
    entity.intialValues.title ||
    entity.intialValues.name ||
    entity.intialValues.computed_title ||
    entity.intialValues.originalTitle ||
    entity.intialValues.original_filename ||
    entity.intialValues.filename ||
    entity.intialValues.preferred_title ||
    entity.intialValues.original_headtitle ||
    entity.intialValues.serial_number ||
    entity.intialValues.code ||
    entity.id ||
    entity.uuid
  );
};

export const getRouteMetadataInfoFromEntity = (
  config: any,
  entitytype: Entitytyping | string,
): any => {
  const homeRoutes = getChildrenOfHomeRoutes(config);
  const entityRoute = homeRoutes.filter(
    (item: any) =>
      item.meta.entityType?.toLowerCase() === entitytype.toLowerCase(),
  )[0];
  if (!entityRoute) return;
  return entityRoute.meta;
};

export function downloadCsv(fileName: string, csvString?: string): void {
  const blob = new Blob([csvString], { type: "text/csv" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();

  URL.revokeObjectURL(url);
}

export function downloadFile(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();

  URL.revokeObjectURL(url);
}

export const extractObjectsByTypename = (
  obj: Record<string, any>,
  typename: string,
): Record<string, any>[] => {
  const result: Record<string, any>[] = [];

  const recurse = (current: any): void => {
    if (typeof current !== "object" || current === null) return;

    if (current.__typename === typename) {
      result.push(current);
    }

    Object.keys(current).forEach((key) => {
      recurse(current[key]);
    });
  };

  recurse(obj);

  return result;
};

export const normalizeEmptyInitialValuesByFieldType = (
  initialData: any,
  metadataFields: PanelMetaData[],
) => {
  const newInitialData = { ...initialData };
  const arrayMetadataFields = [
    InputFieldTypes.DropdownMultiselectMetadata,
    InputFieldTypes.DropdownMultiselectRelations,
  ];

  metadataFields.forEach((field: PanelMetaData) => {
    if (!field?.key) return;
    const fieldType = field.inputField?.type as InputFieldTypes;
    const isMetadataEmpty = newInitialData[field.key] === "";
    if (!isMetadataEmpty) return;

    if (arrayMetadataFields.includes(fieldType)) {
      newInitialData[field.key] = [];
    } else if (fieldType === InputFieldTypes.Checkbox) {
      newInitialData[field.key] = false;
    }
  });

  return newInitialData;
};

export const determineDefaultIntialValues = (
  initialData: any,
  columns: ColumnList,
) => {
  const metadataFields = extractObjectsByTypename(
    columns,
    "PanelMetaData",
  ) as PanelMetaData[];

  return normalizeEmptyInitialValuesByFieldType(initialData, metadataFields);
};

// deepToRaw lives in its own leaf module (only depends on vue) so it can be
// imported by low-level composables such as useStateManagement without pulling
// in this module's heavy dependency graph. Re-exported here for existing callers.
export { deepToRaw } from "@/utils/deepToRaw";

export const mapModelValueToDropdownOptions = (
  values: any | any[],
): DropdownOption[] => {
  if (!values) return [];

  if (Array.isArray(values)) {
    return values.map((item) => {
      if (item.__typename === "DropdownOption") return item;
      return {
        icon: DamsIcons.NoIcon,
        label: item,
        value: item,
        __typename: "DropdownOption",
      };
    });
  }

  return [
    {
      icon: DamsIcons.NoIcon,
      label: values,
      value: values,
      __typename: "DropdownOption",
    },
  ];
};

export const mapRelationValuesToDropdownOptions = (
  relations: BaseRelationValuesInput[],
) => {
  const relationDropdowns: DropdownOption[] = [];
  relations.forEach((relation: BaseRelationValuesInput) => {
    relationDropdowns.push({
      icon: DamsIcons.NoIcon,
      label: relation.value,
      value: relation.key,
    });
  });
  return relationDropdowns;
};

export const requiresAuthForEntity = (
  type: string,
  metaOfChildRoutes: any[],
): boolean => {
  const entityType = mapUrlToEntityType(type) || type;
  if (!entityType) return false;

  const metaOfLinkedEntity = metaOfChildRoutes.find(
    (item) =>
      String(item.entityType).toLowerCase() ===
      String(entityType).toLowerCase(),
  );
  if (!metaOfLinkedEntity || !metaOfLinkedEntity.requiresAuth) return false;

  return !auth.isAuthenticated.value;
};

export const extractTitleKeyFromMetadataFilter = (metadataFilter: string) => {
  return metadataFilter.split(".")[1];
};

export const extractValueFromObject = (object: any, path: string): unknown => {
  if (!path) return null;

  if (path.includes("|")) {
    const parts = path.split("|");
    for (const part of parts) {
      const result = extractValueFromObject(object, part);

      if (result !== undefined && result !== null && result !== "") {
        return result;
      }
    }
  }

  const segments = path.split(".");
  let current = object;

  for (let i = 0; i < segments.length; i++) {
    if (current == null) return undefined;

    const segment = segments[i];

    if (Array.isArray(current)) {
      const remainingPath = segments.slice(i).join(".");
      const results = current
        .map((item) => extractValueFromObject(item, remainingPath))
        .filter((val) => val !== undefined && val !== "");

      return results.length ? results : undefined;
    }

    current = current[segment];
  }

  if (Array.isArray(current) && current.length === 0) {
    return undefined;
  }

  return current;
};

export const isAbortError = (error: any): boolean => {
  if (!error) return false;

  if (error.name === "AbortError") {
    return true;
  }

  if (error.networkError?.name === "AbortError") {
    return true;
  }

  if (error.networkError?.message?.toLowerCase().includes("aborted")) {
    return true;
  }

  return false;
};

const BASE_ALLOWED_TAGS = [
  "a",
  "p",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "ol",
  "ul",
  "br",
  "b",
  "i",
  "mark",
];

/**
 * @param extraTags Additional element names to keep, e.g. the `elody-<tag>` custom
 *   elements produced by the WYSIWYG tagging extension. Without them DOMPurify's
 *   closed allowlist drops the element and its `data-entity-id`, silently stripping
 *   every tag out of rendered content. Callers pass the names their own
 *   configuration can actually produce, so the allowlist stays closed.
 */
const TAG_ATTRIBUTES = ["data-entity-id", "data-label", "data-entity-type"];

export const sanitizeHtml = (content: any, extraTags: string[] = []) => {
  return DOMPurify.sanitize(content, {
    FORBID_TAGS: ["style", "img", "video", "audio", "script", "svg"],
    USE_PROFILES: { html: true },
    ALLOWED_TAGS: [...BASE_ALLOWED_TAGS, ...extraTags],
    ADD_ATTR: extraTags.length ? TAG_ATTRIBUTES : [],
    // Listing a custom element in ALLOWED_TAGS is NOT enough: DOMPurify routes anything
    // with a hyphen in its name through this check instead, so without it every
    // `elody-<tag>` was flattened to its text and the entity id went with it.
    CUSTOM_ELEMENT_HANDLING: {
      tagNameCheck: (name: string) => extraTags.includes(name),
      attributeNameCheck: (name: string) => TAG_ATTRIBUTES.includes(name),
      allowCustomizedBuiltInElements: false,
    },
  });
};

export const stripHighlightTags = <T>(value: T): T =>
  typeof value === "string" ? (value.replace(/<\/?mark>/gi, "") as T) : value;

export const toArray = <T>(value: T | T[] | undefined): T[] => {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
};

export const looksLikeEntityId = (
  value: string | undefined | null,
): boolean => {
  if (!value || /\s/.test(value)) return false;
  const isPrefixedId = /^[A-Z0-9]{1,12}-[A-Za-z0-9_-]{3,}$/.test(value);
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    );
  return isPrefixedId || isUuid;
};

export const stripEmbeddedViewerSuffix = (url: string): string => {
  const suffix = /\/embed\/viewer\/?$/;
  try {
    const parsed = new URL(url);
    parsed.pathname = parsed.pathname.replace(suffix, "");
    return parsed.toString();
  } catch {
    return url.replace(suffix, "");
  }
};

export const getEnvironmentLabel = (
  deploymentEnvironment: string | undefined,
): string => {
  const environment = deploymentEnvironment?.trim() || "";
  if (/^(prod|production|prd)$/i.test(environment)) return "";
  return environment.toUpperCase();
};

export const graphqlErrorInterceptor = onError(
  ({ graphQLErrors, operation }): any => {
    const { handleGraphqlError } = useErrorCodes();
    const context = operation.getContext() as {
      skipGlobalErrorHandling?: boolean;
      locallyHandledStatusCodes?: number[];
    };

    if (graphQLErrors) {
      for (const error of graphQLErrors) {
        const status = Number(
          error.extensions?.response?.status || error.extensions?.statusCode,
        );

        if (status === 401 || status >= 500) {
          handleGraphqlError(
            { response: { errors: [error] } } as unknown as GraphQLError,
            false,
          );
          return;
        }

        if (
          context.skipGlobalErrorHandling ||
          context.locallyHandledStatusCodes?.includes(status)
        ) {
          continue;
        }

        handleGraphqlError(
          { response: { errors: [error] } } as unknown as GraphQLError,
          false,
        );
      }
    }
  },
);

export const tagMultilingualMetadata = <T extends { key: string }>(
  metadata: T[],
  fields: { key?: string | null; isMultilingual?: boolean | null }[],
  locale: string,
): (T & { lang?: string })[] => {
  const multilingualKeys = new Set(
    fields.filter((field) => field.isMultilingual).map((field) => field.key),
  );
  return metadata.map((item) =>
    multilingualKeys.has(item.key) ? { ...item, lang: locale } : item,
  );
};
