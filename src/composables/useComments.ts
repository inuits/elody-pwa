import { ref, watch, type Ref } from "vue";
import { apolloClient } from "@/main";
import {
  AdvancedFilterTypes,
  Collection,
  DeleteDataDocument,
  EditStatus,
  Entitytyping,
  GetEntitiesDocument,
  SearchInputType,
  type BaseRelationValuesInput,
  type CommentCreateFields,
  type DropdownOption,
  type MetadataValuesInput,
  type PanelMetaData,
  type TaggableEntityConfiguration,
} from "@/generated-types/queries";
import { useManageEntities } from "@/composables/useManageEntities";
import { useAuth } from "@/composables/useAuth";
import {
  isNewSince,
  useSeenItems,
  useSeenState,
} from "@/composables/useSeenItems";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";

export type CommentStatus = "open" | "resolved" | "archived";

export type Comment = {
  id: string;
  uuid: string;
  type: string;
  intialValues: {
    body?: string;
    status?: string;
    author_name?: string;
    created_at?: string;
    created_by?: string;
    updated_at?: string;
    edited_at?: string;
    [key: string]: any;
  };
  relationValues?: Record<string, { key: string; type?: string }[]>;
};

export type CommentThread = {
  subject: Comment;
  replies: Comment[];
  replyCount: number;
  status: CommentStatus;
};

const COMMENT_FETCH_LIMIT = 200;

const RELATION_PARENT_ENTITY = "ref_parent_entity";
const RELATION_SUBJECT = "ref_subject";

export const groupComments = (comments: Comment[]): CommentThread[] => {
  const isSubject = (comment: Comment) =>
    !comment.relationValues?.[RELATION_SUBJECT]?.length;

  const repliesBySubjectId = new Map<string, Comment[]>();
  comments
    .filter((comment) => !isSubject(comment))
    .forEach((reply) => {
      const subjectId = reply.relationValues![RELATION_SUBJECT][0].key;
      const existing = repliesBySubjectId.get(subjectId) ?? [];
      existing.push(reply);
      repliesBySubjectId.set(subjectId, existing);
    });

  const byCreationDate = (a: Comment, b: Comment) =>
    String(a.intialValues?.created_at ?? "").localeCompare(
      String(b.intialValues?.created_at ?? ""),
    );

  return comments
    .filter(isSubject)
    .sort((a, b) => byCreationDate(b, a)) // newest thread first
    .map((subject) => {
      const replies = (repliesBySubjectId.get(subject.id) ?? []).sort(
        byCreationDate,
      );
      return {
        subject,
        replies,
        replyCount: replies.length,
        // A subject created before the status property existed reads as open.
        status: (subject.intialValues?.status as CommentStatus) ?? "open",
      };
    });
};

export const tagElementName = (tag: string): string =>
  `elody-${tag.toLowerCase()}`;

export const tagRelationTypesOf = (
  configurations: TaggableEntityConfiguration[],
): string[] => [
  ...new Set(
    configurations
      .filter((configuration) => configuration.tag)
      .map((configuration) => configuration.relationType),
  ),
];

export const extractTaggedRelations = (
  html: string,
  configurations: TaggableEntityConfiguration[],
): BaseRelationValuesInput[] => {
  const relationTypeByElementName = new Map(
    configurations
      .filter((configuration) => configuration.tag)
      .map((configuration) => [
        tagElementName(configuration.tag!),
        configuration.relationType,
      ]),
  );
  if (!relationTypeByElementName.size || !html) return [];

  const container = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html",
  );

  const relations = new Map<string, BaseRelationValuesInput>();

  container.querySelectorAll("[data-entity-id]").forEach((element) => {
    const relationType = relationTypeByElementName.get(
      element.tagName.toLowerCase(),
    );
    const entityId = element.getAttribute("data-entity-id");
    if (!relationType || !entityId) return;
    relations.set(`${relationType}|${entityId}`, {
      key: entityId,
      type: relationType,
      editStatus: EditStatus.New,
    });
  });

  return [...relations.values()];
};

export const flattenRelationsExceptTags = (
  comment: Comment,
  tagRelationTypes: string[],
): BaseRelationValuesInput[] =>
  Object.values(comment.relationValues ?? {})
    .flat()
    .filter((relation: any) => !tagRelationTypes.includes(relation.type))
    .map((relation: any) => ({
      key: relation.key,
      type: relation.type,
      editStatus: EditStatus.Unchanged,
    }));

export const createFieldsOf = (
  createFields: CommentCreateFields | null | undefined,
): PanelMetaData[] =>
  Object.values(createFields ?? {}).filter(
    (field: any) => field?.__typename === "PanelMetaData",
  ) as PanelMetaData[];

const isEmptyValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

export const createFieldMetadataFrom = (
  fields: PanelMetaData[],
  values: Record<string, unknown>,
  { keepEmpty = false }: { keepEmpty?: boolean } = {},
): MetadataValuesInput[] =>
  fields
    .filter((field) => keepEmpty || !isEmptyValue(values[field.key]))
    .map((field) => ({
      key: field.key,
      value: isEmptyValue(values[field.key]) ? "" : values[field.key],
    }));

export type CreateFieldDisplayValue = {
  key: string;
  value: unknown;
  formatter?: string;
  options: (DropdownOption | null)[];
};

const unwrapFormattedValue = (
  stored: any,
): { value: unknown; formatter?: string } =>
  stored && typeof stored === "object" && "formatter" in stored
    ? { value: stored.label, formatter: stored.formatter }
    : { value: stored, formatter: undefined };

export const createFieldDisplayValuesOf = (
  fields: PanelMetaData[],
  comment: Comment,
): CreateFieldDisplayValue[] =>
  fields
    .map((field) => ({
      key: field.key,
      ...unwrapFormattedValue(comment.intialValues?.[field.key]),
      options: field.inputField?.options ?? [],
    }))
    .filter((displayValue) => !isEmptyValue(displayValue.value));

export const createFieldValuesOf = (
  fields: PanelMetaData[],
  comment: Comment,
): Record<string, unknown> =>
  Object.fromEntries(
    fields.map((field) => {
      const { value } = unwrapFormattedValue(comment.intialValues?.[field.key]);
      return [field.key, isEmptyValue(value) ? "" : value];
    }),
  );

export const isOwnComment = (
  comment: Comment,
  identities: (string | null | undefined)[],
): boolean => {
  const author = String(comment.intialValues?.created_by ?? "").toLowerCase();
  return (
    !!author &&
    identities.some(
      (identity) => !!identity && identity.toLowerCase() === author,
    )
  );
};

export const isThreadParticipant = (
  thread: Pick<CommentThread, "subject" | "replies">,
  identities: (string | null | undefined)[],
): boolean =>
  [thread.subject, ...thread.replies].some((comment) =>
    isOwnComment(comment, identities),
  );

export const statusTransitionsOf = (
  status: CommentStatus,
  isParticipant: boolean,
): CommentStatus[] => {
  if (status === "open") return ["resolved"];
  if (status === "resolved")
    return isParticipant ? ["open", "archived"] : ["open"];
  return ["open"];
};

const commentsByParentEntity = ref<Record<string, Comment[]>>({});
const loadingParentEntities = ref<string[]>([]);
/**
 * Where a comment stores its parent entity, which is entirely client configuration (the
 * schema prefix and the property path both differ per client).
 */
let parentEntityFilterKey: string | undefined;

const parentEntityIdOf = (comment: Comment): string | undefined =>
  comment.relationValues?.[RELATION_PARENT_ENTITY]?.[0]?.key;

const threadIdOf = (comment: Comment): string =>
  comment.relationValues?.[RELATION_SUBJECT]?.[0]?.key ?? comment.id;

const toTimestamp = (value: unknown): number => {
  const timestamp = Date.parse(String(value ?? ""));
  return Number.isFinite(timestamp) ? timestamp : 0;
};

export const useComments = (tracking?: Ref<SeenTracking | undefined>) => {
  const { createEntity, saveEntityValues } = useManageEntities();
  const { getUserName } = useAuth();
  const { markAsSeen } = useSeenItems();

  const threadsFor = (entityId: string): CommentThread[] =>
    groupComments(commentsByParentEntity.value[entityId] ?? []);

  const isLoadingFor = (entityId: string): boolean =>
    loadingParentEntities.value.includes(entityId);

  const threadFor = (subjectId: string): CommentThread | undefined =>
    Object.keys(commentsByParentEntity.value)
      .flatMap(threadsFor)
      .find((thread) => thread.subject.id === subjectId);

  const load = async (entityId: string, filterKey: string): Promise<void> => {
    parentEntityFilterKey = filterKey;
    loadingParentEntities.value = [...loadingParentEntities.value, entityId];
    try {
      const response = await apolloClient.query({
        query: GetEntitiesDocument,
        variables: {
          type: Entitytyping.Comment,
          limit: COMMENT_FETCH_LIMIT,
          skip: 1,
          searchValue: { value: "", isAsc: true },
          advancedSearchValue: [],
          searchInputType: SearchInputType.AdvancedInputType,
          advancedFilterInputs: [
            {
              type: AdvancedFilterTypes.Type,
              value: "comment",
              match_exact: true,
            },
            {
              type: AdvancedFilterTypes.Selection,
              key: [filterKey],
              value: [entityId],
              match_exact: true,
            },
          ],
        },
        fetchPolicy: "no-cache",
      });
      commentsByParentEntity.value = {
        ...commentsByParentEntity.value,
        [entityId]: response.data?.Entities?.results ?? [],
      };
    } finally {
      loadingParentEntities.value = loadingParentEntities.value.filter(
        (loading) => loading !== entityId,
      );
    }
  };

  const refresh = async (entityId: string | undefined): Promise<void> => {
    if (entityId && parentEntityFilterKey)
      await load(entityId, parentEntityFilterKey);
  };

  const markOwnActivitySeen = (threadId: string | undefined) => {
    const trackingValue = tracking?.value;
    const subject = threadId ? threadFor(threadId)?.subject : undefined;
    if (!trackingValue?.activityKey || !subject) return;
    const serverActivity = toTimestamp(
      subject.intialValues?.[trackingValue.activityKey],
    );
    markAsSeen(subject.id, {
      at: Math.max(serverActivity, Date.now()),
      ttlDays: trackingValue.ttlDays,
    });
  };

  const post = async ({
    entityId,
    subjectId,
    body,
    taggedRelations = [],
    metadata = [],
  }: {
    entityId: string;
    subjectId?: string;
    body: string;
    taggedRelations?: BaseRelationValuesInput[];
    metadata?: MetadataValuesInput[];
  }): Promise<void> => {
    const created = await createEntity({
      entityType: Entitytyping.Comment,
      metadata: [
        { key: "body", value: body },
        { key: "author_name", value: getUserName() ?? "" },
        ...(subjectId ? [] : [{ key: "status", value: "open" }]),
        ...metadata,
      ],
      relations: [
        {
          key: entityId,
          type: RELATION_PARENT_ENTITY,
          editStatus: EditStatus.New,
        },
        ...(subjectId
          ? [
              {
                key: subjectId,
                type: RELATION_SUBJECT,
                editStatus: EditStatus.New,
              },
            ]
          : []),
        ...taggedRelations,
      ],
    });
    await refresh(entityId);
    markOwnActivitySeen(subjectId ?? created?.id);
  };

  const edit = async ({
    comment,
    body,
    taggedRelations = [],
    metadata = [],
    configurations,
  }: {
    comment: Comment;
    body: string;
    taggedRelations?: BaseRelationValuesInput[];
    metadata?: MetadataValuesInput[];
    configurations: TaggableEntityConfiguration[];
  }): Promise<void> => {
    await saveEntityValues(comment.id, {
      metadata: [{ key: "body", value: body }, ...metadata],
      relations: [
        ...flattenRelationsExceptTags(
          comment,
          tagRelationTypesOf(configurations),
        ),
        ...taggedRelations,
      ],
    });
    await refresh(parentEntityIdOf(comment));
    markOwnActivitySeen(threadIdOf(comment));
  };

  const setStatus = async (
    subject: Comment,
    status: CommentStatus,
  ): Promise<void> => {
    await saveEntityValues(subject.id, {
      metadata: [{ key: "status", value: status }],
      relations: flattenRelationsExceptTags(subject, []),
    });
    await refresh(parentEntityIdOf(subject));
    markOwnActivitySeen(subject.id);
  };

  const remove = async (comment: Comment): Promise<void> => {
    await apolloClient.mutate({
      mutation: DeleteDataDocument,
      variables: {
        id: comment.id,
        path: Collection.Entities,
        deleteMediafiles: false,
      },
    });
    await refresh(parentEntityIdOf(comment));
    markOwnActivitySeen(threadIdOf(comment));
  };

  return {
    threadsFor,
    threadFor,
    isLoadingFor,
    load,
    post,
    edit,
    setStatus,
    remove,
  };
};

export const useThreadSeenTracking = (
  tracking: Ref<SeenTracking | undefined>,
  isOpen: Ref<boolean>,
  thread: Ref<Pick<CommentThread, "subject" | "replies"> | undefined>,
) => {
  const { seenAtOf } = useSeenItems();
  const { markSeen } = useSeenState(tracking);

  const previousSeenAt = ref<number | undefined>(undefined);
  let visitedThreadId: string | undefined;

  watch(
    () =>
      [
        isOpen.value,
        thread.value?.subject.id,
        tracking.value?.activityKey &&
          thread.value?.subject.intialValues?.[tracking.value.activityKey],
      ] as const,
    ([open, threadId]) => {
      if (!open || !thread.value) {
        visitedThreadId = undefined;
        return;
      }
      if (visitedThreadId !== threadId) {
        visitedThreadId = threadId;
        previousSeenAt.value = seenAtOf(threadId!);
      }
      markSeen(thread.value.subject.id, thread.value.subject.intialValues);
    },
    { immediate: true },
  );

  const isCommentNew = (comment: Comment): boolean =>
    tracking.value?.display === "highlightNew" &&
    isNewSince(
      comment.intialValues?.created_at,
      previousSeenAt.value,
      tracking.value.ttlDays,
    );

  return { isCommentNew };
};
