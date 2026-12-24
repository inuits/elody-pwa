import type {
  DisplayCondition,
  WindowElementPanel,
} from "@/generated-types/queries";

type DisplayConditionEntity = {
  metadata?: Record<string, any>;
  relations?: Record<string, any>;
};

export const isDisplayConditionMet = (
  condition: DisplayCondition | null | undefined,
  { metadata, relations }: DisplayConditionEntity,
): boolean => {
  if (!condition?.key) return true;
  if (condition.value)
    return String(metadata?.[condition.key]) === String(condition.value);
  return relations?.[condition.key] !== undefined;
};

export const withDisplayableFields = (
  panel: WindowElementPanel,
  entity: DisplayConditionEntity,
): WindowElementPanel => {
  const entries = Object.entries(panel);
  const displayable = entries.filter(
    ([, field]) =>
      (field as any)?.__typename !== "PanelMetaData" ||
      isDisplayConditionMet((field as any).displayCondition, entity),
  );
  return displayable.length === entries.length
    ? panel
    : (Object.fromEntries(displayable) as WindowElementPanel);
};
