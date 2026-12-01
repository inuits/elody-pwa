import { ValidationRules, type Validation } from "@/generated-types/queries";

export type ValidationRuleSet = Record<string, unknown>;

const RELATION_RULES_REQUIRED_ON_CREATE: string[] = [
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

const ruleNames = (validation?: Validation | null): string[] =>
  [validation?.value ?? []].flat().map((rule) => splitRule(rule)[0]);

export const hasValidationRule = (
  validation: Validation | null | undefined,
  rule: string | string[],
): boolean => {
  const names = ruleNames(validation);
  return (Array.isArray(rule) ? rule : [rule]).some((name) =>
    names.includes(name),
  );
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
    const rules = getValidation()?.value ?? [];
    const ruleSet: ValidationRuleSet = rules.includes(
      ValidationRules.NoDefaults,
    )
      ? {}
      : { no_xss: true };

    rules.forEach((rule) => {
      const [name, parameters] = splitRule(rule);
      if (name === ValidationRules.NoDefaults) return;
      // Relations of an entity that does not exist yet cannot be counted, so
      // creating only checks that something was picked.
      if (!isEdit && RELATION_RULES_REQUIRED_ON_CREATE.includes(name)) {
        ruleSet.required = true;
        return;
      }
      if (SINGLE_PARAMETER_RULES.includes(name) && parameters === undefined)
        return;
      ruleSet[name] = toRuleParameters(name, parameters);
    });

    const relationRuleEnforcesIt = RELATION_RULES_REQUIRED_ON_CREATE.some(
      (name) => name in ruleSet,
    );
    if (isFieldRequired && !relationRuleEnforcesIt) ruleSet.required = true;
    return ruleSet;
  };

  return { getValidationRules };
};
