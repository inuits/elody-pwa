<template>
  <BaseModal
    :modal-type="TypeModals.CommentThread"
    modal-height-style="min-h-[40vh]"
    :cancel-button-availabe="true"
    @hide-modal="closeModal(TypeModals.CommentThread)"
  >
    <!--
      The transition sits on this inner wrapper, not on BaseModal's native <dialog>:
      that element is toggled with showModal()/close(), which does not reliably run CSS
      transitions.
    -->
    <Transition name="thread">
      <div v-if="thread" class="p-4 flex flex-col gap-4 max-h-[80vh]">
        <div class="flex items-start justify-between gap-4">
          <h3 class="text-lg font-bold text-text-body">
            {{ t("comments.thread-title") }}
          </h3>
          <div class="flex items-center gap-2">
            <template v-if="canPost">
              <base-button-new
                v-for="status in statusTransitions"
                :key="status"
                :label="t(statusActions[status].label)"
                :icon="statusActions[status].icon"
                button-style="accentNormal"
                :disabled="isWorking"
                @click="changeStatus(status)"
              />
            </template>
            <div
              class="cursor-pointer"
              @click="closeModal(TypeModals.CommentThread)"
            >
              <unicon :name="Unicons.Cross.name" />
            </div>
          </div>
        </div>

        <div class="overflow-y-auto flex flex-col gap-3 pr-1">
          <comment-item
            v-if="editingCommentId !== thread.subject.id"
            :comment="thread.subject"
            :taggable-entity-configuration="taggableEntityConfiguration"
            :create-fields="createFields"
            :status="thread.status"
            :can-edit="canEditComment(thread.subject)"
            :can-delete="canDeleteComment(thread.subject)"
            :is-new="isNewForUser(thread.subject)"
            @edit="editingCommentId = thread.subject.id"
            @delete="deleteComment(thread.subject, true)"
            @open-entity="openTaggedEntity"
          />
          <comment-composer
            v-else
            :scratch-form-id="`comment-edit-${thread.subject.id}`"
            :composer="composer"
            :initial-body="thread.subject.intialValues?.body ?? ''"
            :create-fields="createFields"
            :initial-create-field-values="
              createFieldValuesOf(createFields, thread.subject)
            "
            :submit-label="t('comments.save')"
            :cancellable="true"
            @submit="
              (body, relations, metadata) =>
                saveEdit(thread.subject, body, relations, metadata)
            "
            @cancel="editingCommentId = undefined"
          />

          <div v-if="thread.replies.length" class="pl-6 flex flex-col gap-3">
            <TransitionGroup name="reply">
              <template v-for="reply in thread.replies" :key="reply.id">
                <comment-item
                  v-if="editingCommentId !== reply.id"
                  :comment="reply"
                  :taggable-entity-configuration="taggableEntityConfiguration"
                  :can-edit="canEditComment(reply)"
                  :can-delete="canDeleteComment(reply)"
                  :is-new="isNewForUser(reply)"
                  @edit="editingCommentId = reply.id"
                  @delete="deleteComment(reply, false)"
                  @open-entity="openTaggedEntity"
                />
                <comment-composer
                  v-else
                  :scratch-form-id="`comment-edit-${reply.id}`"
                  :composer="composer"
                  :initial-body="reply.intialValues?.body ?? ''"
                  :submit-label="t('comments.save')"
                  :cancellable="true"
                  @submit="
                    (body, relations) => saveEdit(reply, body, relations)
                  "
                  @cancel="editingCommentId = undefined"
                />
              </template>
            </TransitionGroup>
          </div>
        </div>

        <div
          v-if="canPost && thread.status === 'open'"
          class="border-t border-neutral-30 pt-3"
        >
          <comment-composer
            :key="`comment-reply-${thread.subject.id}`"
            :scratch-form-id="`comment-reply-${thread.subject.id}`"
            :composer="composer"
            :submit-label="t('comments.reply')"
            @submit="postReply"
          />
        </div>
        <p
          v-else-if="thread.status !== 'open'"
          class="text-sm text-text-placeholder"
        >
          {{ t(`comments.${thread.status}-hint`) }}
        </p>
      </div>
    </Transition>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/base/BaseModal.vue";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import CommentItem from "@/components/entityElements/comments/CommentItem.vue";
import CommentComposer from "@/components/entityElements/comments/CommentComposer.vue";
import { useBaseModal } from "@/composables/useBaseModal";
import {
  createFieldValuesOf,
  isOwnComment,
  isThreadParticipant,
  statusTransitionsOf,
  useComments,
  useThreadSeenTracking,
  type Comment,
  type CommentStatus,
} from "@/composables/useComments";
import { useAuth } from "@/composables/useAuth";
import { useConfirmModal } from "@/composables/useConfirmModal";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import { Unicons } from "@/types";
import {
  DamsIcons,
  Entitytyping,
  ModalStyle,
  TypeModals,
  type BaseRelationValuesInput,
  type MetadataValuesInput,
  type PanelMetaData,
  type WysiwygElement,
} from "@/generated-types/queries";

const { closeModal, getModalInfo, openModal } = useBaseModal();
const { seenTrackingForType } = useEntityPageConfig();
const commentSeenTracking = computed(() =>
  seenTrackingForType(Entitytyping.Comment),
);
const { threadFor, post, edit, setStatus, remove } =
  useComments(commentSeenTracking);
const { confirm } = useConfirmModal();
const { elodyUser, getUserEmail } = useAuth();
const { t } = useI18n();

const isWorking = ref<boolean>(false);
const editingCommentId = ref<string | undefined>(undefined);

const modalInfo = computed(() => getModalInfo(TypeModals.CommentThread));
const subjectId = computed<string | undefined>(() => modalInfo.value.subjectId);
const parentEntityId = computed<string | undefined>(
  () => modalInfo.value.parentEntityId,
);
// Permission is decided by the element that owns the entity context and travels with
// the payload, so the modal does not re-derive it from a different edit state.
const canPost = computed<boolean>(() => !!modalInfo.value.canPost);
const composer = computed<WysiwygElement | undefined>(
  () => modalInfo.value.composer,
);
const createFields = computed<PanelMetaData[]>(
  () => modalInfo.value.createFields ?? [],
);
const taggableEntityConfiguration = computed(
  () => composer.value?.taggingConfiguration?.taggableEntityConfiguration ?? [],
);

const thread = computed(() =>
  subjectId.value ? threadFor(subjectId.value) : undefined,
);

const { isCommentNew } = useThreadSeenTracking(
  commentSeenTracking,
  computed(() => modalInfo.value.open),
  thread,
);

// Stale edit state must not survive into the next thread the user opens.
watch(subjectId, () => (editingCommentId.value = undefined));
watch(
  () => thread.value?.status,
  (status) => {
    if (status !== "open") editingCommentId.value = undefined;
  },
);

const userIdentities = computed<(string | undefined)[]>(() => [
  elodyUser.value?.id,
  (elodyUser.value as any)?.intialValues?.email,
  getUserEmail(),
]);

const canEditComment = (comment: Comment): boolean =>
  canPost.value &&
  thread.value?.status === "open" &&
  isOwnComment(comment, userIdentities.value);

const canDeleteComment = (comment: Comment): boolean =>
  canPost.value && isOwnComment(comment, userIdentities.value);

const isNewForUser = (comment: Comment): boolean =>
  !isOwnComment(comment, userIdentities.value) && isCommentNew(comment);

const statusActions: Record<CommentStatus, { label: string; icon: DamsIcons }> =
  {
    open: { label: "comments.reopen", icon: DamsIcons.Redo },
    resolved: { label: "comments.resolve", icon: DamsIcons.Check },
    archived: { label: "comments.archive", icon: DamsIcons.ArchiveAlt },
  };

const statusTransitions = computed<CommentStatus[]>(() =>
  thread.value
    ? statusTransitionsOf(
        thread.value.status,
        isThreadParticipant(thread.value, userIdentities.value),
      )
    : [],
);

const withWorking = async (action: () => Promise<void>) => {
  isWorking.value = true;
  try {
    await action();
  } finally {
    isWorking.value = false;
  }
};

const postReply = (body: string, relations: BaseRelationValuesInput[]) =>
  withWorking(async () => {
    if (!parentEntityId.value || !subjectId.value) return;
    await post({
      entityId: parentEntityId.value,
      subjectId: subjectId.value,
      body,
      taggedRelations: relations,
    });
  });

const saveEdit = (
  comment: Comment,
  body: string,
  relations: BaseRelationValuesInput[],
  metadata: MetadataValuesInput[] = [],
) =>
  withWorking(async () => {
    // The configuration, not the surviving relations, decides which relation types are
    // being replaced — removing the last @mention has to delete that relation too.
    await edit({
      comment,
      body,
      taggedRelations: relations,
      metadata,
      configurations: taggableEntityConfiguration.value,
    });
    editingCommentId.value = undefined;
  });

const changeStatus = (status: CommentStatus) =>
  withWorking(async () => {
    if (!thread.value) return;
    await setStatus(thread.value.subject, status);
  });

const deleteComment = async (comment: Comment, isSubject: boolean) => {
  const choice = await confirm({
    title: t("confirm.delete-comment.title"),
    message: t(
      isSubject
        ? "confirm.delete-comment.message-thread"
        : "confirm.delete-comment.message",
    ),
    confirmLabel: t("confirm.delete-comment.confirm"),
    cancelLabel: t("confirm.delete-comment.cancel"),
  });
  if (choice !== "confirm") return;
  await withWorking(async () => {
    await remove(comment);
    if (editingCommentId.value === comment.id)
      editingCommentId.value = undefined;
    if (isSubject) closeModal(TypeModals.CommentThread);
  });
};

const openTaggedEntity = (entityId: string, entityType: Entitytyping) => {
  openModal(
    TypeModals.EntityDetailModal,
    ModalStyle.CenterWide,
    undefined,
    undefined,
    false,
    undefined,
    { entityId, entityType },
  );
};
</script>

<style scoped>
.thread-enter-active,
.thread-leave-active {
  transition:
    opacity 0.15s ease-out,
    transform 0.15s ease-out;
}

.thread-enter-from,
.thread-leave-to {
  opacity: 0;
  transform: scale(0.97);
}

.reply-enter-active,
.reply-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.reply-enter-from,
.reply-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.reply-move {
  transition: transform 0.2s ease;
}
</style>
