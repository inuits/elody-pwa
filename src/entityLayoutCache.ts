import {
  Kind,
  visit,
  type DocumentNode,
  type FragmentDefinitionNode,
  type SelectionNode,
  type SelectionSetNode,
} from "graphql";

const ENTITY_VALUE_FIELDS = new Set(["selectedOptions"]);
const RELATION_TYPE_FIELD = "relationType";

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const fieldNode = (name: string): SelectionNode => ({
  kind: Kind.FIELD,
  name: { kind: Kind.NAME, value: name },
});

const fragmentsOf = (document: DocumentNode) =>
  new Map(
    document.definitions
      .filter(
        (definition): definition is FragmentDefinitionNode =>
          definition.kind === Kind.FRAGMENT_DEFINITION,
      )
      .map((fragment) => [fragment.name.value, fragment]),
  );

const usedFragmentNames = (document: DocumentNode): Set<string> => {
  const fragments = fragmentsOf(document);
  const used = new Set<string>();
  const walk = (node: unknown) =>
    visit(node as DocumentNode, {
      FragmentSpread(spread) {
        const name = spread.name.value;
        if (used.has(name)) return;
        used.add(name);
        const fragment = fragments.get(name);
        if (fragment) walk(fragment);
      },
    });
  document.definitions
    .filter((definition) => definition.kind === Kind.OPERATION_DEFINITION)
    .forEach(walk);
  return used;
};

const pruneToEntityValues = (
  selectionSet: SelectionSetNode,
  fragments: Map<string, FragmentDefinitionNode>,
  prunedFragments: Map<string, FragmentDefinitionNode | null>,
): SelectionSetNode | undefined => {
  const prune = (set: SelectionSetNode) =>
    pruneToEntityValues(set, fragments, prunedFragments);
  const selections = selectionSet.selections.flatMap(
    (selection): SelectionNode[] => {
      if (selection.kind === Kind.FIELD) {
        if (ENTITY_VALUE_FIELDS.has(selection.name.value)) return [selection];
        const pruned = selection.selectionSet && prune(selection.selectionSet);
        return pruned ? [{ ...selection, selectionSet: pruned }] : [];
      }
      if (selection.kind === Kind.INLINE_FRAGMENT) {
        const pruned = prune(selection.selectionSet);
        return pruned ? [{ ...selection, selectionSet: pruned }] : [];
      }
      const name = `${selection.name.value}__entityValues`;
      if (!prunedFragments.has(name)) {
        prunedFragments.set(name, null);
        const fragment = fragments.get(selection.name.value);
        const pruned = fragment && prune(fragment.selectionSet);
        prunedFragments.set(
          name,
          pruned && fragment
            ? {
                ...fragment,
                name: { kind: Kind.NAME, value: name },
                selectionSet: pruned,
              }
            : null,
        );
      }
      return prunedFragments.get(name)
        ? [{ ...selection, name: { kind: Kind.NAME, value: name } }]
        : [];
    },
  );
  if (
    selections.some(
      (selection) =>
        selection.kind === Kind.FIELD &&
        ENTITY_VALUE_FIELDS.has(selection.name.value),
    )
  )
    selections.push(fieldNode(RELATION_TYPE_FIELD));
  return selections.length ? { ...selectionSet, selections } : undefined;
};

const withUsedFragments = (
  document: DocumentNode,
  prunedFragments: Map<string, FragmentDefinitionNode | null>,
): DocumentNode => {
  const withPrunedFragments: DocumentNode = {
    ...document,
    definitions: [
      ...document.definitions,
      ...[...prunedFragments.values()].filter(
        (fragment): fragment is FragmentDefinitionNode => !!fragment,
      ),
    ],
  };
  const used = usedFragmentNames(withPrunedFragments);
  return {
    ...withPrunedFragments,
    definitions: withPrunedFragments.definitions.filter(
      (definition) =>
        definition.kind !== Kind.FRAGMENT_DEFINITION ||
        used.has(definition.name.value),
    ),
  };
};

const withoutSelectedOptionsDocuments = new WeakMap<
  DocumentNode,
  DocumentNode
>();

export const withoutSelectedOptions = (
  document: DocumentNode,
): DocumentNode => {
  const known = withoutSelectedOptionsDocuments.get(document);
  if (known) return known;
  const stripped = visit(document, {
    Field: (field) =>
      ENTITY_VALUE_FIELDS.has(field.name.value) ? null : undefined,
  });
  withoutSelectedOptionsDocuments.set(document, stripped);
  return stripped;
};

const selectedOptionsDocuments = new WeakMap<DocumentNode, DocumentNode>();
const labelsWithOptions = new WeakMap<
  DocumentNode,
  WeakMap<DocumentNode, DocumentNode>
>();

const resultsSelectionOf = (
  optionsDocument: DocumentNode,
): SelectionSetNode | undefined => {
  for (const definition of optionsDocument.definitions) {
    if (definition.kind !== Kind.OPERATION_DEFINITION) continue;
    for (const root of definition.selectionSet.selections) {
      if (root.kind !== Kind.FIELD || !root.selectionSet) continue;
      const results = root.selectionSet.selections.find(
        (selection) =>
          selection.kind === Kind.FIELD && selection.name.value === "results",
      );
      if (results?.kind === Kind.FIELD && results.selectionSet)
        return results.selectionSet;
    }
  }
  return undefined;
};

const LABEL_FIELDS = new Set([
  "id",
  "uuid",
  "type",
  "__typename",
  "intialValues",
]);

const inlined = (
  selectionSet: SelectionSetNode,
  fragments: Map<string, FragmentDefinitionNode>,
): SelectionSetNode => ({
  ...selectionSet,
  selections: selectionSet.selections.flatMap((selection): SelectionNode[] => {
    if (selection.kind === Kind.FRAGMENT_SPREAD) {
      const fragment = fragments.get(selection.name.value);
      if (!fragment) return [];
      return [
        {
          kind: Kind.INLINE_FRAGMENT,
          typeCondition: fragment.typeCondition,
          selectionSet: inlined(fragment.selectionSet, fragments),
        },
      ];
    }
    if (!selection.selectionSet) return [selection];
    return [
      {
        ...selection,
        selectionSet: inlined(selection.selectionSet, fragments),
      },
    ];
  }),
});

const trimmedToLabels = (selectionSet: SelectionSetNode): SelectionSetNode => ({
  ...selectionSet,
  selections: selectionSet.selections.flatMap((selection): SelectionNode[] => {
    if (selection.kind === Kind.FIELD)
      return LABEL_FIELDS.has(selection.name.value) ? [selection] : [];
    if (selection.kind !== Kind.INLINE_FRAGMENT) return [];
    const inner = trimmedToLabels(selection.selectionSet);
    return inner.selections.length
      ? [{ ...selection, selectionSet: inner }]
      : [];
  }),
});

const withOptionsSelection = (
  labels: DocumentNode,
  optionsDocument: DocumentNode,
): DocumentNode => {
  const results = resultsSelectionOf(optionsDocument);
  if (!results) return labels;
  const optionSelection = trimmedToLabels(
    inlined(results, fragmentsOf(optionsDocument)),
  );
  const selected = visit(labels, {
    Field: (field) =>
      ENTITY_VALUE_FIELDS.has(field.name.value)
        ? { ...field, selectionSet: optionSelection }
        : undefined,
  });
  const used = new Set<string>();
  visit(optionSelection, {
    Variable: (variable) => {
      used.add(variable.name.value);
    },
  });
  const optionVariables = optionsDocument.definitions.flatMap((definition) =>
    definition.kind === Kind.OPERATION_DEFINITION
      ? (definition.variableDefinitions ?? [])
      : [],
  );
  const definitions = selected.definitions.map((definition) => {
    if (definition.kind !== Kind.OPERATION_DEFINITION) return definition;
    const declared = new Set(
      (definition.variableDefinitions ?? []).map(
        (variable) => variable.variable.name.value,
      ),
    );
    const missing = optionVariables.filter(
      (variable) =>
        used.has(variable.variable.name.value) &&
        !declared.has(variable.variable.name.value),
    );
    return missing.length
      ? {
          ...definition,
          variableDefinitions: [
            ...(definition.variableDefinitions ?? []),
            ...missing,
          ],
        }
      : definition;
  });
  return { ...selected, definitions };
};

export const selectedOptionsDocument = (
  document: DocumentNode,
  optionsDocument?: DocumentNode,
): DocumentNode => {
  if (optionsDocument) {
    const byOptions = labelsWithOptions.get(document) ?? new WeakMap();
    labelsWithOptions.set(document, byOptions);
    const known = byOptions.get(optionsDocument);
    if (known) return known;
    const labels = withOptionsSelection(
      selectedOptionsDocument(document),
      optionsDocument,
    );
    byOptions.set(optionsDocument, labels);
    return labels;
  }
  const known = selectedOptionsDocuments.get(document);
  if (known) return known;
  const fragments = fragmentsOf(document);
  const prunedFragments = new Map<string, FragmentDefinitionNode | null>();
  const pruned = visit(document, {
    OperationDefinition: (operation) => ({
      ...operation,
      name: operation.name && {
        ...operation.name,
        value: `${operation.name.value}SelectedOptions`,
      },
      selectionSet: {
        ...operation.selectionSet,
        selections: operation.selectionSet.selections.map((root) =>
          root.kind === Kind.FIELD && root.selectionSet
            ? {
                ...root,
                selectionSet: pruneToEntityValues(
                  root.selectionSet,
                  fragments,
                  prunedFragments,
                ) ?? {
                  kind: Kind.SELECTION_SET,
                  selections: [fieldNode("__typename")],
                },
              }
            : root,
        ),
      },
    }),
  });
  const labels = withUsedFragments(pruned, prunedFragments);
  selectedOptionsDocuments.set(document, labels);
  return labels;
};

export type EntitySelectedOptions = {
  entityId: string;
  byRelation: Promise<Map<string, unknown[] | null>>;
};

export const selectedOptionsByRelation = (
  result: unknown,
): Map<string, unknown[] | null> => {
  const byRelation = new Map<string, unknown[] | null>();
  const walk = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!isPlainObject(value)) return;
    const options = value.selectedOptions;
    const relationType = value[RELATION_TYPE_FIELD];
    if (Array.isArray(options) && typeof relationType === "string") {
      const known = byRelation.get(relationType);
      byRelation.set(
        relationType,
        known === undefined ||
          (known && JSON.stringify(known) === JSON.stringify(options))
          ? options
          : null,
      );
    }
    Object.values(value).forEach(walk);
  };
  walk(result);
  return byRelation;
};

export const entityPageDocuments = (
  document: DocumentNode,
  optionsDocument?: DocumentNode,
) => {
  const entity = withoutSelectedOptions(document);
  return {
    entity,
    labels:
      entity === document
        ? undefined
        : selectedOptionsDocument(document, optionsDocument),
  };
};
