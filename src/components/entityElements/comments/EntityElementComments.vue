<template>
  <div class="mb-5">
    <entity-element-wrapper
      :label="element.label"
      :entity-id="id"
      :is-collapsed="isCollapsed"
      @toggle-element-collapse="isCollapsed = !isCollapsed"
    >
      <template #content>
        <div
          class="flex flex-col gap-3 mx-1 mb-1 p-3 bg-background-normal rounded-b"
        >
          <div v-if="canPost && !isComposerOpen" class="self-start">
            <base-button-new
              :label="t('comments.new-thread')"
              :icon="DamsIcons.PlusCircle"
              button-style="accentAccent"
              button-size="small"
              force-show-label
              @click="isComposerOpen = true"
            />
          </div>

          <Transition name="composer">
            <div v-if="isComposerOpen" class="overflow-hidden">
              <comment-composer
                :scratch-form-id="`comment-new-${id}`"
                :composer="element.composer"
                :create-fields="createFields"
                :submit-label="t('comments.post')"
                :cancellable="true"
                @submit="postSubject"
                @cancel="isComposerOpen = false"
              />
            </div>
          </Transition>

          <p v-if="isLoading" class="text-sm text-text-placeholder">
            {{ t("comments.loading") }}
          </p>
          <p
            v-else-if="!threads.length"
            class="text-sm text-text-placeholder italic"
          >
            {{ t("comments.empty") }}
          </p>

          <TransitionGroup name="subject" tag="div" class="flex flex-col gap-2">
            <comment-item
              v-for="thread in threads"
              :key="thread.subject.id"
              :comment="thread.subject"
              :taggable-entity-configuration="taggableEntityConfiguration"
              :create-fields="createFields"
              :status="thread.status"
              :reply-count="thread.replyCount"
              :clickable="true"
              :is-new="isNew(thread.subject.id, thread.subject.intialValues)"
              @open="openThread(thread.subject.id)"
              @open-entity="openTaggedEntity"
            />
          </TransitionGroup>
        </div>
      </template>
    </entity-element-wrapper>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import EntityElementWrapper from "@/components/base/EntityElementWrapper.vue";
import CommentItem from "@/components/entityElements/comments/CommentItem.vue";
import CommentComposer from "@/components/entityElements/comments/CommentComposer.vue";
import { createFieldsOf, useComments } from "@/composables/useComments";
import { useBaseModal } from "@/composables/useBaseModal";
import { useCommentThreadDeepLink } from "@/composables/useCommentThreadDeepLink";
import { useEntityPageConfig } from "@/composables/useEntityPageConfig";
import { useSeenState } from "@/composables/useSeenItems";
import {
  type CommentsElement,
  DamsIcons,
  Entitytyping,
  ModalStyle,
  TypeModals,
  type BaseRelationValuesInput,
  type MetadataValuesInput,
  type PanelMetaData,
} from "@/generated-types/queries";

const props = defineProps<{
  element: CommentsElement;
  id: string;
}>();

const { t } = useI18n();
const { seenTrackingForType } = useEntityPageConfig();
const commentSeenTracking = computed(() =>
  seenTrackingForType(Entitytyping.Comment),
);
const { threadsFor, isLoadingFor, load, post } =
  useComments(commentSeenTracking);
const { openModal } = useBaseModal();
const { isNew } = useSeenState(commentSeenTracking);

const isComposerOpen = ref<boolean>(false);
const isCollapsed = ref<boolean>(false);

const canPost = computed<boolean>(() => !props.element.readOnly);

const threads = computed(() => threadsFor(props.id));
const isLoading = computed(() => isLoadingFor(props.id));

const taggableEntityConfiguration = computed(
  () =>
    props.element.composer?.taggingConfiguration?.taggableEntityConfiguration ??
    [],
);

const createFields = computed<PanelMetaData[]>(() =>
  createFieldsOf(props.element.createFields),
);

const openThread = (subjectId: string) => {
  openModal(
    TypeModals.CommentThread,
    ModalStyle.CenterWide,
    undefined,
    undefined,
    false,
    undefined,
    {
      subjectId,
      parentEntityId: props.id,
      composer: props.element.composer,
      createFields: createFields.value,
      canPost: canPost.value,
    },
  );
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

const postSubject = async (
  body: string,
  relations: BaseRelationValuesInput[],
  metadata: MetadataValuesInput[],
) => {
  await post({
    entityId: props.id,
    body,
    taggedRelations: relations,
    metadata,
  });
  isComposerOpen.value = false;
};

watch(
  () => props.id,
  async (entityId) => {
    await load(entityId, props.element.parentEntityFilterKey);
  },
  { immediate: true },
);

useCommentThreadDeepLink(
  props.id,
  computed(() => threads.value.map((thread) => thread.subject.id)),
  isLoading,
  openThread,
);
</script>

<style scoped>
.composer-enter-active,
.composer-leave-active {
  transition:
    opacity 0.2s ease,
    max-height 0.2s ease;
  max-height: 40rem;
}

.composer-enter-from,
.composer-leave-to {
  opacity: 0;
  max-height: 0;
}

.subject-enter-active,
.subject-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.subject-enter-from,
.subject-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

.subject-move {
  transition: transform 0.2s ease;
}
</style>
