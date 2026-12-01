import { ValidationRules, type Validation } from "@/generated-types/queries";

export type ValidationRuleSet = Record<string, unknown>;

// Rules that make a relation field required on their own.
const REQUIRED_RELATION_RULES: string[] = [
  ValidationRules.HasRequiredRelation,
  ValidationRules.HasOneOfRequiredRelations,
];

// These rules read their settings from one ":"-separated parameter.
const SINGLE_PARAMETER_RULES: string[] = [
  ValidationRules.HasRequiredRelation,
  ValidationRules.HasMinMaxAmountOfRelations,
  ValidationRules.HasOneOfRequiredRelations,
  ValidationRules.HasOneOfRequiredMetadata,
];

const splitRule = (rule: string): [string, string | undefined] => {
  const separatorIndex = rule.indexOf(":");
  if (separatorIndex === -1) return [rule, undefined];
  return [rule.slice(0, separatorIndex), rule.slice(separatorIndex + 1)];
};

const toRegExp = (pattern: string): RegExp => {
  const unescaped = pattern.replace(/\\\\/g, "\\");
  const literal = unescaped.match(/^\/(.*)\/([a-z]*)$/s);
  if (!literal) return new RegExp(unescaped);
  // g and y make RegExp.test stateful: the same value can pass, then fail.
  return new RegExp(literal[1], literal[2].replace(/[gy]/g, ""));
};

const toRuleParameters = (name: string, parameters?: string): unknown => {
  if (parameters === undefined) return true;
  if (name === ValidationRules.Regex) return [toRegExp(parameters)];
  if (SINGLE_PARAMETER_RULES.includes(name)) return [parameters];
  return parameters.split(",");
};

const toList = <T>(value: T | T[] | null | undefined): T[] => {
  if (Array.isArray(value)) return value;
  if (value) return [value];
  return [];
};

const ruleNames = (validation?: Validation | null): string[] =>
  toList(validation?.value).map((rule) => splitRule(rule)[0]);

export const hasValidationRule = (
  validation: Validation | null | undefined,
  rule: string | string[],
): boolean => {
  const names = ruleNames(validation);
  return toList(rule).some((name) => names.includes(name));
};

export const useFieldValidation = (
  getValidation: () => Validation | null | undefined,
): {
  getValidationRules: (
    isEdit: boolean,
    isFieldRequired: boolean,
  ) => ValidationRuleSet;
} => {
  const getValidationRules = (
    isEdit: boolean,
    isFieldRequired: boolean,
  ): ValidationRuleSet => {
    const rules = toList(getValidation()?.value);
    const ruleSet: ValidationRuleSet = {};
    if (!rules.includes(ValidationRules.NoDefaults)) ruleSet.no_xss = true;

    rules.forEach((rule) => {
      const [name, parameters] = splitRule(rule);
      if (name === ValidationRules.NoDefaults) return;
      // Relations of an entity that does not exist yet cannot be counted, so
      // creating only checks that something was picked.
      if (!isEdit && REQUIRED_RELATION_RULES.includes(name)) {
        ruleSet.required = true;
        return;
      }
      const isMissingItsSettings =
        SINGLE_PARAMETER_RULES.includes(name) && parameters === undefined;
      if (isMissingItsSettings) return;
      ruleSet[name] = toRuleParameters(name, parameters);
    });

    // A relation rule already enforces "required" in its own way.
    const hasRelationRule = REQUIRED_RELATION_RULES.some(
      (name) => name in ruleSet,
    );
    if (isFieldRequired && !hasRelationRule) ruleSet.required = true;
    return ruleSet;
  };

  return { getValidationRules };
};
