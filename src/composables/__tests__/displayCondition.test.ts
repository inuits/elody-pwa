import { describe, expect, it } from "vitest";
import {
  isDisplayConditionMet,
  withDisplayableFields,
} from "@/composables/displayCondition";

const entity = {
  metadata: { status: "draft", level: 2 },
  relations: { ref_uniform_titles: [{ key: "T-1" }] },
};

describe("isDisplayConditionMet", () => {
  it.each([
    ["no condition", undefined, true],
    ["a condition without key", { key: "" }, true],
    ["a matching metadata value", { key: "status", value: "draft" }, true],
    ["a matching non-string value", { key: "level", value: "2" }, true],
    ["another metadata value", { key: "status", value: "published" }, false],
    ["a present relation", { key: "ref_uniform_titles" }, true],
    ["a missing relation", { key: "ref_series" }, false],
  ])("handles %s", (_name, condition, expected) => {
    expect(isDisplayConditionMet(condition as any, entity)).toBe(expected);
  });

  it("does not meet a condition without entity data", () => {
    expect(isDisplayConditionMet({ key: "ref_series" } as any, {})).toBe(false);
  });
});

describe("withDisplayableFields", () => {
  const field = (key: string, condition?: object) => ({
    __typename: "PanelMetaData",
    key,
    ...(condition ? { displayCondition: condition } : {}),
  });

  it("leaves out only the fields whose condition is not met", () => {
    const panel = {
      __typename: "WindowElementPanel",
      label: "Info",
      displayCondition: { key: "ref_series" },
      title: field("title"),
      shown: field("shown", { key: "ref_uniform_titles" }),
      hidden: field("hidden", { key: "ref_series" }),
    } as any;

    const result = withDisplayableFields(panel, entity);

    expect(Object.keys(result)).toEqual([
      "__typename",
      "label",
      "displayCondition",
      "title",
      "shown",
    ]);
    expect(panel.hidden).toBeDefined();
  });

  it("returns the same panel when every field is displayed", () => {
    const panel = {
      __typename: "WindowElementPanel",
      title: field("title"),
      empty: null,
    } as any;

    expect(withDisplayableFields(panel, entity)).toBe(panel);
  });
});
