import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref, type EffectScope, type Ref } from "vue";
import type { SeenTracking } from "@/types/contextMenuRouteConfig";

const createEntity = vi.hoisted(() => vi.fn());
const saveEntityValues = vi.hoisted(() => vi.fn());
const mutate = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => vi.fn());

vi.mock("@/main", () => ({ apolloClient: { mutate, query } }));
vi.mock("@/composables/useManageEntities", () => ({
  useManageEntities: () => ({
    createEntity,
    saveEntityValues,
    addRelations: vi.fn(),
  }),
}));
vi.mock("@/composables/useAuth", () => ({
  useAuth: () => ({ getUserName: () => "Tester" }),
}));

const {
  groupComments,
  extractTaggedRelations,
  flattenRelationsExceptTags,
  tagElementName,
  tagRelationTypesOf,
  createFieldsOf,
  createFieldMetadataFrom,
  createFieldDisplayValuesOf,
  createFieldValuesOf,
  isOwnComment,
  isThreadParticipant,
  statusTransitionsOf,
  useThreadSeenTracking,
  useComments,
} = await import("../useComments");
const { useSeenItems } = await import("../useSeenItems");

const comment = (
  id: string,
  { subjectId, status, createdAt }: any = {},
): any => ({
  id,
  uuid: id,
  type: "comment",
  intialValues: { body: `<p>${id}</p>`, status, created_at: createdAt },
  relationValues: {
    ref_parent_entity: [{ key: "W-1", type: "ref_parent_entity" }],
    ...(subjectId
      ? { ref_subject: [{ key: subjectId, type: "ref_subject" }] }
      : {}),
  },
});

describe("flattenRelationsExceptTags", () => {
  it("keeps an editStatus on every surviving relation", () => {
    const relations = flattenRelationsExceptTags(
      comment("CMT-a", { subjectId: "CMT-x" }),
      ["refTaggedUsers"],
    );

    expect(relations.length).toBe(2);
    for (const relation of relations) {
      expect(relation.editStatus).toBeTruthy();
    }
  });

  it("drops the tag relations it is asked to replace", () => {
    const withTags = comment("CMT-a");
    withTags.relationValues.refTaggedUsers = [
      { key: "U-1", type: "refTaggedUsers" },
    ];

    const relations = flattenRelationsExceptTags(withTags, ["refTaggedUsers"]);

    expect(relations.map((relation: any) => relation.type)).toEqual([
      "ref_parent_entity",
    ]);
  });
});

describe("tagRelationTypesOf", () => {
  const configurations: any = [
    { tag: "user", relationType: "refTaggedUsers" },
    { tag: "entity", relationType: "refTaggedEntities" },
    { relationType: "refWords" },
  ];

  it("lists every relation type the configuration can produce", () => {
    expect(tagRelationTypesOf(configurations)).toEqual([
      "refTaggedUsers",
      "refTaggedEntities",
    ]);
  });

  it("still excludes a relation type whose last tag was just removed", () => {
    const withUserTag = comment("CMT-a");
    withUserTag.relationValues.refTaggedUsers = [
      { key: "U-1", type: "refTaggedUsers" },
    ];

    const relations = flattenRelationsExceptTags(
      withUserTag,
      tagRelationTypesOf(configurations),
    );

    expect(relations.map((relation: any) => relation.type)).toEqual([
      "ref_parent_entity",
    ]);
  });
});

describe("tagElementName", () => {
  it("lowercases the configured tag, as the browser does", () => {
    expect(tagElementName("User")).toBe("elody-user");
  });
});

describe("groupComments", () => {
  it("splits subjects from replies and counts them", () => {
    const threads = groupComments([
      comment("CMT-a", { status: "open", createdAt: "2026-01-01" }),
      comment("CMT-b", { createdAt: "2026-01-02" }),
      comment("CMT-a1", { subjectId: "CMT-a", createdAt: "2026-01-03" }),
      comment("CMT-a2", { subjectId: "CMT-a", createdAt: "2026-01-04" }),
      comment("CMT-b1", { subjectId: "CMT-b", createdAt: "2026-01-05" }),
    ]);

    expect(threads).toHaveLength(2);

    const threadA = threads.find((t) => t.subject.id === "CMT-a")!;
    const threadB = threads.find((t) => t.subject.id === "CMT-b")!;
    expect(threadA.replyCount).toBe(2);
    expect(threadB.replyCount).toBe(1);
    expect(threadA.replies.map((r) => r.id)).toEqual(["CMT-a1", "CMT-a2"]);
  });

  it("defaults a subject with no status property to open", () => {
    const [thread] = groupComments([comment("CMT-a")]);
    expect(thread.status).toBe("open");
  });

  it("keeps an archived status", () => {
    const [thread] = groupComments([comment("CMT-a", { status: "archived" })]);
    expect(thread.status).toBe("archived");
  });

  it("keeps an explicit resolved status", () => {
    const [thread] = groupComments([comment("CMT-a", { status: "resolved" })]);
    expect(thread.status).toBe("resolved");
  });

  it("orders threads newest first and replies oldest first", () => {
    const threads = groupComments([
      comment("CMT-old", { createdAt: "2026-01-01" }),
      comment("CMT-new", { createdAt: "2026-06-01" }),
      comment("CMT-r2", { subjectId: "CMT-new", createdAt: "2026-06-03" }),
      comment("CMT-r1", { subjectId: "CMT-new", createdAt: "2026-06-02" }),
    ]);

    expect(threads.map((t) => t.subject.id)).toEqual(["CMT-new", "CMT-old"]);
    expect(threads[0].replies.map((r) => r.id)).toEqual(["CMT-r1", "CMT-r2"]);
  });

  it("ignores a reply whose subject is not in the list", () => {
    const threads = groupComments([
      comment("CMT-a"),
      comment("CMT-orphan", { subjectId: "CMT-missing" }),
    ]);
    expect(threads).toHaveLength(1);
    expect(threads[0].replyCount).toBe(0);
  });
});

describe("extractTaggedRelations", () => {
  const configurations: any = [
    { tag: "user", relationType: "refTaggedUsers", taggableEntityType: "user" },
    {
      tag: "work",
      relationType: "refTaggedEntities",
      taggableEntityType: "work",
    },
  ];

  it("maps @ and # tags to their configured relation types and dedupes", () => {
    const html =
      "<p>hey " +
      '<elody-user data-entity-id="U-1" contenteditable="false">Ann</elody-user>' +
      " see " +
      '<elody-work data-entity-id="W-7" contenteditable="false">Dune</elody-work>' +
      // Same user tagged twice must yield a single relation.
      '<elody-user data-entity-id="U-1" contenteditable="false">Ann</elody-user>' +
      "</p>";

    const relations = extractTaggedRelations(html, configurations);

    expect(relations).toHaveLength(2);
    expect(
      relations.filter((r) => r.type === "refTaggedUsers").map((r) => r.key),
    ).toEqual(["U-1"]);
    expect(
      relations.filter((r) => r.type === "refTaggedEntities").map((r) => r.key),
    ).toEqual(["W-7"]);
  });

  it("keeps the same id separate when tagged as a user and as an entity", () => {
    const html =
      '<p><elody-user data-entity-id="X-1">a</elody-user>' +
      '<elody-work data-entity-id="X-1">b</elody-work></p>';
    expect(extractTaggedRelations(html, configurations)).toHaveLength(2);
  });

  it("returns nothing for an untagged body", () => {
    expect(extractTaggedRelations("<p>hi there</p>", configurations)).toEqual(
      [],
    );
  });

  it("skips tag elements that carry no entityId", () => {
    expect(
      extractTaggedRelations(
        "<p><elody-user>Ann</elody-user></p>",
        configurations,
      ),
    ).toEqual([]);
  });

  it("ignores an element whose name is not in this composer's configuration", () => {
    const html = '<p><elody-word data-entity-id="W-9">x</elody-word></p>';
    expect(extractTaggedRelations(html, configurations)).toEqual([]);
  });

  it("returns nothing when there is no body or no configuration", () => {
    expect(extractTaggedRelations("", configurations)).toEqual([]);
    expect(extractTaggedRelations("<p>x</p>", [])).toEqual([]);
  });
});

const categoryField: any = {
  __typename: "PanelMetaData",
  label: "element-labels.comment-category",
  key: "category",
  inputField: {
    type: "dropdownSingleselectMetadata",
    options: [
      { label: "dropdown-labels.comment-category-fiction", value: "Fictie" },
      { label: "dropdown-labels.comment-category-music", value: "Muziek" },
    ],
  },
};

const priorityField: any = {
  __typename: "PanelMetaData",
  label: "priority",
  key: "priority",
  inputField: { type: "text" },
};

describe("createFieldsOf", () => {
  it("lists every aliased metadata field of the configuration", () => {
    expect(
      createFieldsOf({
        __typename: "CommentCreateFields",
        category: categoryField,
        priority: priorityField,
      } as any),
    ).toEqual([categoryField, priorityField]);
  });

  it("returns nothing when no create fields are configured", () => {
    expect(createFieldsOf(undefined)).toEqual([]);
    expect(createFieldsOf(null)).toEqual([]);
  });
});

describe("createFieldMetadataFrom", () => {
  it("turns the filled in create fields into metadata", () => {
    expect(
      createFieldMetadataFrom([categoryField, priorityField], {
        body: "<p>x</p>",
        category: "Fictie",
        priority: "high",
      }),
    ).toEqual([
      { key: "category", value: "Fictie" },
      { key: "priority", value: "high" },
    ]);
  });

  it("leaves out create fields that were left empty", () => {
    expect(
      createFieldMetadataFrom([categoryField, priorityField], {
        category: "",
      }),
    ).toEqual([]);
  });

  it("clears emptied create fields when asked to keep them", () => {
    expect(
      createFieldMetadataFrom(
        [categoryField, priorityField],
        { category: "", priority: "high" },
        { keepEmpty: true },
      ),
    ).toEqual([
      { key: "category", value: "" },
      { key: "priority", value: "high" },
    ]);
  });

  it("never picks up form values that are not a configured create field", () => {
    expect(
      createFieldMetadataFrom([categoryField], {
        body: "<p>x</p>",
        category: "Muziek",
      }),
    ).toEqual([{ key: "category", value: "Muziek" }]);
  });
});

describe("createFieldDisplayValuesOf", () => {
  it("returns the stored value with the formatter it was fetched with", () => {
    expect(
      createFieldDisplayValuesOf([categoryField], {
        intialValues: { category: { formatter: "pill|auto", label: "Muziek" } },
      } as any),
    ).toEqual([
      {
        key: "category",
        value: "Muziek",
        formatter: "pill|auto",
        options: categoryField.inputField.options,
      },
    ]);
  });

  it("keeps a plain stored value without a formatter", () => {
    expect(
      createFieldDisplayValuesOf([priorityField], {
        intialValues: { priority: "high" },
      } as any),
    ).toEqual([
      { key: "priority", value: "high", formatter: undefined, options: [] },
    ]);
  });

  it("skips create fields the comment has no value for", () => {
    expect(
      createFieldDisplayValuesOf([categoryField, priorityField], {
        intialValues: { category: { formatter: "pill|auto", label: "" } },
      } as any),
    ).toEqual([]);
  });
});

describe("useComments.post", () => {
  it("adds the create field metadata to a new comment", async () => {
    createEntity.mockClear();
    await useComments().post({
      entityId: "W-1",
      body: "<p>hi</p>",
      metadata: [{ key: "category", value: "Fictie" }],
    });

    expect(createEntity.mock.calls[0][0].metadata).toEqual([
      { key: "body", value: "<p>hi</p>" },
      { key: "author_name", value: "Tester" },
      { key: "status", value: "open" },
      { key: "category", value: "Fictie" },
    ]);
  });
});

describe("createFieldValuesOf", () => {
  it("returns the stored value of every create field, unwrapped from its formatter", () => {
    expect(
      createFieldValuesOf([categoryField, priorityField], {
        intialValues: {
          category: { formatter: "pill|auto", label: "Muziek" },
          priority: "high",
        },
      } as any),
    ).toEqual({ category: "Muziek", priority: "high" });
  });

  it("seeds an empty value for a create field the comment has no value for", () => {
    expect(
      createFieldValuesOf([categoryField], { intialValues: {} } as any),
    ).toEqual({ category: "" });
  });
});

describe("isOwnComment", () => {
  const authoredBy = (createdBy?: string): any => ({
    id: "CMT-1",
    intialValues: { created_by: createdBy },
  });

  it("recognises the author by any of their identities", () => {
    expect(
      isOwnComment(authoredBy("ann@inuits.eu"), ["U-1", "ann@inuits.eu"]),
    ).toBe(true);
  });

  it("compares identities case-insensitively", () => {
    expect(isOwnComment(authoredBy("Ann@Inuits.eu"), ["ann@inuits.eu"])).toBe(
      true,
    );
  });

  it("does not recognise someone else", () => {
    expect(isOwnComment(authoredBy("bob@inuits.eu"), ["ann@inuits.eu"])).toBe(
      false,
    );
  });

  it("never matches when the author or the identities are unknown", () => {
    expect(isOwnComment(authoredBy(undefined), ["ann@inuits.eu"])).toBe(false);
    expect(isOwnComment(authoredBy(""), [undefined, null, ""])).toBe(false);
  });
});

describe("useComments.edit", () => {
  it("saves the body together with the edited create fields", async () => {
    saveEntityValues.mockClear();
    await useComments().edit({
      comment: comment("CMT-1"),
      body: "<p>new</p>",
      metadata: [{ key: "category", value: "" }],
      configurations: [],
    });

    expect(saveEntityValues.mock.calls[0][1].metadata).toEqual([
      { key: "body", value: "<p>new</p>" },
      { key: "category", value: "" },
    ]);
  });
});

describe("useComments.remove", () => {
  it("deletes the comment as a single entity", async () => {
    mutate.mockClear();
    await useComments().remove(comment("CMT-2", { subjectId: "CMT-1" }));

    expect(mutate).toHaveBeenCalledOnce();
    expect(mutate.mock.calls[0][0].variables).toEqual({
      id: "CMT-2",
      path: "entities",
      deleteMediafiles: false,
    });
  });
});

describe("statusTransitionsOf", () => {
  it("an open thread can only be resolved", () => {
    expect(statusTransitionsOf("open", true)).toEqual(["resolved"]);
  });

  it("a participant can reopen or archive a resolved thread", () => {
    expect(statusTransitionsOf("resolved", true)).toEqual(["open", "archived"]);
  });

  it("someone outside the thread can only reopen a resolved thread", () => {
    expect(statusTransitionsOf("resolved", false)).toEqual(["open"]);
  });

  it("an archived thread can only be reopened, by anyone", () => {
    expect(statusTransitionsOf("archived", true)).toEqual(["open"]);
    expect(statusTransitionsOf("archived", false)).toEqual(["open"]);
  });
});

describe("isThreadParticipant", () => {
  const authored = (id: string, createdBy: string, subjectId?: string) => {
    const authoredComment = comment(id, { subjectId });
    authoredComment.intialValues.created_by = createdBy;
    return authoredComment;
  };
  const thread: any = {
    subject: authored("CMT-a", "a@inuits.eu"),
    replies: [authored("CMT-b", "b@inuits.eu", "CMT-a")],
  };

  it("the thread author takes part", () => {
    expect(isThreadParticipant(thread, ["A@inuits.eu"])).toBe(true);
  });

  it("a reply author takes part", () => {
    expect(isThreadParticipant(thread, [undefined, "b@inuits.eu"])).toBe(true);
  });

  it("someone who wrote nothing in the thread does not take part", () => {
    expect(isThreadParticipant(thread, ["c@inuits.eu"])).toBe(false);
  });
});

describe("useThreadSeenTracking", () => {
  let tracking: Ref<SeenTracking | undefined>;
  let scope: EffectScope;

  const track = (
    isOpen: Ref<boolean>,
    current: Ref<any>,
  ): ReturnType<typeof useThreadSeenTracking> =>
    scope.run(() => useThreadSeenTracking(tracking, isOpen, current))!;

  const seenThread = (
    subjectCreatedAt: string,
    ...replyCreatedAts: string[]
  ): any => {
    const subject = comment("S-1", { createdAt: subjectCreatedAt });
    subject.intialValues.last_activity_at = [
      subjectCreatedAt,
      ...replyCreatedAts,
    ].sort()[replyCreatedAts.length];
    return {
      subject,
      replies: replyCreatedAts.map((createdAt, idx) =>
        comment(`R-${idx + 1}`, { subjectId: "S-1", createdAt }),
      ),
    };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-09T12:00:00.000Z"));
    useSeenItems().seenItems.value = {};
    scope = effectScope();
    tracking = ref<SeenTracking | undefined>({
      display: "highlightNew",
      activityKey: "last_activity_at",
      ttlDays: 30,
    });
  });

  afterEach(() => {
    scope.stop();
    vi.useRealTimers();
  });

  it("marks the thread as seen with its activity value once it is open", async () => {
    const isOpen = ref(false);
    const current = ref<any>(
      seenThread("2026-10-01T10:00:00Z", "2026-10-05T10:00:00Z"),
    );

    track(isOpen, current);
    await nextTick();
    expect(useSeenItems().seenAtOf("S-1")).toBeUndefined();

    isOpen.value = true;
    await nextTick();
    expect(useSeenItems().seenAtOf("S-1")).toBe(
      Date.parse("2026-10-05T10:00:00Z"),
    );
  });

  it("marks new activity while the thread is open, such as an own reply", async () => {
    const current = ref<any>(seenThread("2026-10-01T10:00:00Z"));

    track(ref(true), current);
    await nextTick();
    current.value = seenThread("2026-10-01T10:00:00Z", "2026-10-09T11:59:00Z");
    await nextTick();

    expect(useSeenItems().seenAtOf("S-1")).toBe(
      Date.parse("2026-10-09T11:59:00Z"),
    );
  });

  it("labels the replies that came after the previous visit as new", async () => {
    useSeenItems().markAsSeen("S-1", { at: "2026-10-05T10:00:00Z" });
    const isOpen = ref(false);
    const current = ref<any>(
      seenThread(
        "2026-10-01T10:00:00Z",
        "2026-10-05T10:00:00Z",
        "2026-10-07T10:00:00Z",
      ),
    );

    const { isCommentNew } = track(isOpen, current);
    isOpen.value = true;
    await nextTick();

    expect(isCommentNew(current.value.subject)).toBe(false);
    expect(isCommentNew(current.value.replies[0])).toBe(false);
    expect(isCommentNew(current.value.replies[1])).toBe(true);
  });

  it("forgets the previous visit when the thread is opened again", async () => {
    const isOpen = ref(true);
    const current = ref<any>(
      seenThread("2026-10-01T10:00:00Z", "2026-10-07T10:00:00Z"),
    );

    const { isCommentNew } = track(isOpen, current);
    await nextTick();
    expect(isCommentNew(current.value.replies[0])).toBe(true);

    isOpen.value = false;
    await nextTick();
    isOpen.value = true;
    await nextTick();
    expect(isCommentNew(current.value.replies[0])).toBe(false);
  });

  it("does nothing when comments do not track seen items", async () => {
    tracking.value = undefined;
    const current = ref<any>(seenThread("2026-10-09T10:00:00Z"));

    const { isCommentNew } = track(ref(true), current);
    await nextTick();

    expect(useSeenItems().seenAtOf("S-1")).toBeUndefined();
    expect(isCommentNew(current.value.subject)).toBe(false);
  });
});

describe("useComments marks own activity as seen", () => {
  const tracking = ref<SeenTracking | undefined>({
    display: "highlightNew",
    activityKey: "last_activity_at",
    ttlDays: 30,
  });
  const NOW = "2026-10-09T12:00:00.000Z";

  const withActivity = (item: any, lastActivityAt: string): any => {
    item.intialValues.last_activity_at = lastActivityAt;
    return item;
  };

  const serverReturns = (...comments: any[]) =>
    query.mockResolvedValue({
      data: { Entities: { results: comments } },
    });

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    useSeenItems().seenItems.value = {};
    createEntity.mockReset();
    saveEntityValues.mockReset();
    mutate.mockReset();
    serverReturns();
    await useComments().load("W-1", "parent-key");
  });

  afterEach(() => vi.useRealTimers());

  it("marks a newly started thread as seen", async () => {
    createEntity.mockResolvedValue({ id: "S-NEW" });
    serverReturns(withActivity(comment("S-NEW"), "2026-10-09T11:59:59Z"));

    await useComments(tracking).post({ entityId: "W-1", body: "<p>hi</p>" });

    expect(useSeenItems().seenAtOf("S-NEW")).toBe(Date.parse(NOW));
  });

  it("marks the thread as seen with the server activity when it is later than now", async () => {
    createEntity.mockResolvedValue({ id: "R-1" });
    serverReturns(
      withActivity(comment("S-1"), "2026-10-09T12:00:05Z"),
      comment("R-1", { subjectId: "S-1" }),
    );

    await useComments(tracking).post({
      entityId: "W-1",
      subjectId: "S-1",
      body: "<p>reply</p>",
    });

    expect(useSeenItems().seenAtOf("S-1")).toBe(
      Date.parse("2026-10-09T12:00:05Z"),
    );
  });

  it("marks the thread of an edited reply as seen", async () => {
    serverReturns(
      withActivity(comment("S-1"), "2026-10-09T11:00:00Z"),
      comment("R-1", { subjectId: "S-1" }),
    );

    await useComments(tracking).edit({
      comment: comment("R-1", { subjectId: "S-1" }),
      body: "<p>edited</p>",
      configurations: [],
    });

    expect(useSeenItems().seenAtOf("S-1")).toBe(Date.parse(NOW));
  });

  it("marks the thread as seen after a status change", async () => {
    serverReturns(withActivity(comment("S-1"), "2026-10-09T11:00:00Z"));

    await useComments(tracking).setStatus(comment("S-1"), "resolved");

    expect(useSeenItems().seenAtOf("S-1")).toBe(Date.parse(NOW));
  });

  it("marks the thread as seen after removing a reply", async () => {
    serverReturns(withActivity(comment("S-1"), "2026-10-09T11:00:00Z"));

    await useComments(tracking).remove(comment("R-1", { subjectId: "S-1" }));

    expect(useSeenItems().seenAtOf("S-1")).toBe(Date.parse(NOW));
  });

  it("marks nothing when the removed thread is gone", async () => {
    serverReturns();

    await useComments(tracking).remove(comment("S-1"));

    expect(useSeenItems().seenAtOf("S-1")).toBeUndefined();
  });

  it("marks nothing when comments do not track seen items", async () => {
    createEntity.mockResolvedValue({ id: "S-NEW" });
    serverReturns(withActivity(comment("S-NEW"), "2026-10-09T11:59:59Z"));

    await useComments().post({ entityId: "W-1", body: "<p>hi</p>" });

    expect(useSeenItems().seenAtOf("S-NEW")).toBeUndefined();
  });
});
