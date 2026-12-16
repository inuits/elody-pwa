import { dequal as isEqual } from "dequal";

export type MergeSide = "left" | "right";

export type MergeField = {
  key: string;
  label: string;
};

export type MergeRow = MergeField & {
  leftValue: unknown;
  rightValue: unknown;
};

export type MergeChoices = Record<string, MergeSide>;

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === "";

const valuesAreInterchangeable = (left: unknown, right: unknown): boolean => {
  if (isEmpty(left) && isEmpty(right)) return true;
  return isEqual(left, right);
};

export const buildMergeRows = (
  fields: MergeField[],
  leftValues: Record<string, unknown>,
  rightValues: Record<string, unknown>,
): MergeRow[] =>
  fields
    .map(({ key, label }) => ({
      key,
      label,
      leftValue: leftValues[key],
      rightValue: rightValues[key],
    }))
    .filter((row) => !valuesAreInterchangeable(row.leftValue, row.rightValue));

export const buildMergedValues = (
  rows: MergeRow[],
  choices: MergeChoices,
  lockedFields: string[] = [],
): Record<string, unknown> =>
  Object.fromEntries(
    rows
      .filter((row) => !lockedFields.includes(row.key))
      .map((row) => {
        const [value, otherValue] =
          choices[row.key] === "right"
            ? [row.rightValue, row.leftValue]
            : [row.leftValue, row.rightValue];
        if (!isEmpty(value)) return [row.key, value];
        return [row.key, Array.isArray(otherValue) ? [] : ""];
      }),
  );
