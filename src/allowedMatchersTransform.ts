import { DocumentTransform } from "@apollo/client/core";
import { Kind, visit, type FieldNode } from "graphql";

// The server narrows the matchers of a filter (e.g. no "has a value" on a
// required field), which only reaches the filter when the query asks for it.
const selectsAllowedMatchers = (field: FieldNode) =>
  field.selectionSet?.selections.some(
    (selection) =>
      selection.kind === Kind.FIELD &&
      selection.name.value === "allowedMatchers",
  );

const withAllowedMatchers = (field: FieldNode): FieldNode => {
  if (!field.selectionSet || selectsAllowedMatchers(field)) return field;
  const allowedMatchers: FieldNode = {
    kind: Kind.FIELD,
    name: { kind: Kind.NAME, value: "allowedMatchers" },
  };
  return {
    ...field,
    selectionSet: {
      ...field.selectionSet,
      selections: [...field.selectionSet.selections, allowedMatchers],
    },
  };
};

export const allowedMatchersTransform = new DocumentTransform((document) =>
  visit(document, {
    Field(field) {
      if (field.name.value === "advancedFilter")
        return withAllowedMatchers(field);
    },
  }),
);
