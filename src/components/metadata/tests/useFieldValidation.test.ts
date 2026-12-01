import { describe, expect, it } from "vitest";
import { ValidationRules, type Validation } from "@/generated-types/queries";
import {
  hasValidationRule,
  useFieldValidation,
} from "@/components/metadata/useFieldValidation";

const validationOf = (...value: string[]): Validation => ({ value });

const rulesFor = (
  validation: Validation | undefined,
  { isEdit = true, isFieldRequired = false } = {},
) =>
  useFieldValidation(() => validation).getValidationRules(
    isEdit,
    isFieldRequired,
  );

describe("useFieldValidation", () => {
  it("applies no_xss by default", () => {
    expect(rulesFor(undefined)).toEqual({ no_xss: true });
    expect(rulesFor(validationOf("email"))).toEqual({
      no_xss: true,
      email: true,
    });
  });

  it("drops the default no_xss when the validation is no_defaults", () => {
    expect(rulesFor(validationOf("no_defaults"))).toEqual({});
  });

  it("keeps other rules next to no_defaults", () => {
    expect(rulesFor(validationOf("no_defaults", "email"))).toEqual({
      email: true,
    });
  });

  it("adds required when the field is required", () => {
    expect(
      rulesFor(validationOf("no_defaults"), { isFieldRequired: true }),
    ).toEqual({ required: true });
  });

  it("passes rule parameters, keeping commas and pipes inside a regex", () => {
    expect(
      rulesFor(
        validationOf("required", "between:-180,180", "regex:/^a|b,c$/i"),
      ),
    ).toEqual({
      no_xss: true,
      required: true,
      between: ["-180", "180"],
      regex: [/^a|b,c$/i],
    });
  });

  it("hands relation rules their settings as one parameter in edit mode", () => {
    expect(
      rulesFor(
        validationOf(
          "has_required_relation:1:hasCreator:false",
          "has_min_max_amount_of_relations:hasAuthor:1:3",
        ),
      ),
    ).toEqual({
      no_xss: true,
      has_required_relation: ["1:hasCreator:false"],
      has_min_max_amount_of_relations: ["hasAuthor:1:3"],
    });
  });

  it("turns required relation rules into required when creating", () => {
    expect(
      rulesFor(
        validationOf(
          "has_required_relation:1:hasCreator:false",
          "has_one_of_required_relations:1:hasA:hasB",
        ),
        { isEdit: false },
      ),
    ).toEqual({ no_xss: true, required: true });
  });
});

describe("useFieldValidation with a required relation field", () => {
  it("lets the relation rule enforce it in edit mode instead of adding required", () => {
    expect(
      rulesFor(validationOf("has_required_relation:1:hasCreator:false"), {
        isFieldRequired: true,
      }),
    ).toEqual({
      no_xss: true,
      has_required_relation: ["1:hasCreator:false"],
    });
  });
});

describe("useFieldValidation edge cases", () => {
  it("skips relation rules that arrive without their settings", () => {
    expect(
      rulesFor(validationOf("has_one_of_required_relations", "required")),
    ).toEqual({ no_xss: true, required: true });
  });

  it("drops the g and y flags, which make RegExp.test stateful", () => {
    const { regex } = rulesFor(validationOf("regex:/^a$/giy")) as {
      regex: RegExp[];
    };
    expect(regex[0].flags).toBe("i");
  });
});

describe("hasValidationRule", () => {
  it("matches rule names exactly, ignoring parameters", () => {
    const validation = validationOf("has_required_relation:1:hasCreator:false");
    expect(
      hasValidationRule(validation, ValidationRules.HasRequiredRelation),
    ).toBe(true);
    expect(hasValidationRule(validation, ValidationRules.Required)).toBe(false);
    expect(
      hasValidationRule(validation, [
        ValidationRules.Required,
        ValidationRules.HasRequiredRelation,
      ]),
    ).toBe(true);
    expect(hasValidationRule(undefined, ValidationRules.Required)).toBe(false);
  });
});
