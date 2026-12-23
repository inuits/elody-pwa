import type {
  ActionTone,
  ContextMenuElodyActionEnum,
  ContextMenuFormFlow,
  ContextMenuGeneralActionEnum,
  EntityButtonStyle,
  EntityButtonConfig,
  TypeModals,
} from "@/generated-types/queries";

export type { EntityButtonStyle, EntityButtonConfig };

type BaseAction = {
  label: string;
  icon: string;
  hideForMetadata?: { key: string; equals: string | number | boolean };
  tone?: ActionTone;
};

export type DownloadZipActionConfig = BaseAction & {
  type: "downloadZip";
  endpointUrl: string;
  endpointMethod: string;
  filename?: string;
};

export type ElodyActionConfig = BaseAction & {
  type: "elody";
  action: ContextMenuElodyActionEnum;
  formQuery?: string;
  formFlow?: ContextMenuFormFlow;
  formTitle?: string;
  formRelationType?: string;
  typeModal?: TypeModals;
  hidden?: boolean;
  showAsButton?: boolean;
};

export type QueryActionConfig = BaseAction & {
  type: "query";
  query: string;
  refreshAfterAction?: boolean;
  navigateToCreatedEntity?: boolean;
  relationTypesToExtract?: string[];
  showAsButton?: boolean;
};

export type LinkActionConfig = BaseAction & {
  type: "link";
};

export type GeneralActionConfig = BaseAction & {
  type: "general";
  action: ContextMenuGeneralActionEnum;
};

export type CustomActionConfig = BaseAction & {
  type: "custom";
  action: ContextMenuElodyActionEnum;
  endpointUrl: string;
  endpointMethod: string;
};

export type ExportCsvRelatedActionConfig = BaseAction & {
  type: "exportCsvRelated";
  entityType: string;
  parentRelation: string;
};

export type ContextMenuActionRouteConfig =
  | DownloadZipActionConfig
  | ElodyActionConfig
  | QueryActionConfig
  | LinkActionConfig
  | GeneralActionConfig
  | CustomActionConfig
  | ExportCsvRelatedActionConfig;

export type ToggleEntityButtonConfig = {
  toggle: true;
  metadataKey: string;
  equals?: string | number | boolean;
  whenTrue: EntityButtonConfig | false;
  whenFalse: EntityButtonConfig | false;
};

export const isToggleButton = (
  btn: EntityButtonConfig | ToggleEntityButtonConfig,
): btn is ToggleEntityButtonConfig => "toggle" in btn && btn.toggle === true;

export type SeenDisplay = "dimSeen" | "highlightNew";

export type SeenTracking = {
  activityKey?: string;
  display: SeenDisplay;
  ttlDays?: number;
};

export type EntityConfig = {
  actions?: ContextMenuActionRouteConfig[];
  hasEditMetadataButton?: boolean;
  deleteButton?: EntityButtonConfig | ToggleEntityButtonConfig | false;
  deleteLinkedMediafilesByDefault?: boolean;
  trackSeen?: boolean;
  seenActivityKey?: string;
  seenDisplay?: SeenDisplay;
  seenTtlDays?: number;
  jobStatusPolling?: boolean;
  showNavigationArrows?: boolean;
  showHistoryButton?: boolean;
};

export type EntityPageConfig = Record<string, EntityConfig>;

declare module "vue-router" {
  interface RouteMeta {
    entityPageConfig?: EntityPageConfig;
  }
}
