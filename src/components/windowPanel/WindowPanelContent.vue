<template>
  <div
    :class="[
      {
        'flex items-end':
          isEdit &&
          repeatablePanelConfig?.repeatableFieldsHelper
            .repetitionDeleteIsAvailable.value,
      },
    ]"
  >
    <div v-if="relationArray.length">
      <div class="pl-2 rounded-sm bg-accent-light">
        <p class="text-sm text-text-body">{{ t("entity.belongs-to") }}</p>
        <div class="rounded-sm border-solid border-neutral-30 border-2">
          <div
            v-for="(relation, index) in relationArray"
            :key="index"
            class="bg-background-light py-2"
          >
            <entity-element-relation :relation="relation" />
          </div>
        </div>
      </div>
    </div>

    <!-- In a preview: one label/value grid, each field a row of it. -->
    <div
      v-else
      :data-cy="compact ? 'preview-field-grid' : undefined"
      :class="[
        compact
          ? [
              'grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)] gap-x-3.5 gap-y-1.5',
              {
                '@xs/panel:grid-cols-[minmax(0,max-content)_minmax(0,1fr)_minmax(0,max-content)_minmax(0,1fr)]':
                  !singleColumn && canBeMultipleColumns !== false,
              },
            ]
          : {
              'grid grid-cols-[repeat(auto-fit,_minmax(15.625rem,_1fr))] gap-2 max-w-full':
                canBeMultipleColumns,
            },
      ]"
    >
      <!-- Existing code, kept as is: v-show has no effect on a <template>,
           so hideEmptyFields doesn't hide anything here yet; the panel
           writes the localized value back into its own field list. -->
      <!-- eslint-disable vue/no-useless-template-attributes, vue/valid-v-show, vue/no-mutating-props -->
      <template
        v-for="(metadata, index) in metadatafields"
        v-show="itemMustBeShown(metadata.value)"
        :key="metadata.key"
      >
        <MultilingualWrapper
          :metadata="metadatafields[index]"
          :form-id="formId"
          @update:metadata="
            (updatedMetadata) => (metadatafields[index] = updatedMetadata)
          "
        >
          <!-- eslint-enable vue/no-useless-template-attributes, vue/valid-v-show, vue/no-mutating-props -->
          <template #default="{ localizedMetadata }">
            <metadata-wrapper
              v-if="
                !nonStandardFieldTypes.includes(metadata.__typename) &&
                !parentIsListItem &&
                metadata.unit !== Unit.CoordinatesDefault
              "
              :class="{ 'py-2 px-2': !compact }"
              :form-id="formId"
              :is-edit="isEdit"
              :repeatablePanelConfig="repeatablePanelConfig"
              :metadata="localizedMetadata || metadatafields[index]"
              :show-errors="editState.showErrors"
              :base-library-mode="metadata.baseLibraryMode"
            />

            <entity-element-coordinate-edit
              v-if="
                metadata.inputField && metadata.unit === Unit.CoordinatesDefault
              "
              :class="{ 'col-span-full': compact }"
              :fieldKey="metadata.key"
              :label="metadata.label"
              v-model:value="metadata.value"
              :input-field="metadata.inputField"
              :entity-uuid="formId"
              :permitted="metadata.permitted"
              :non-editable-field="metadata.nonEditableField ?? false"
              :read-only="metadata.readOnly ?? false"
            />

            <entity-element-list
              v-if="
                metadata.__typename === nonStandardFieldTypes[0] && !deferLists
              "
              :class="{ 'col-span-full': compact }"
              :id="formId"
              :types="metadata.entityTypes"
              :entity-id="formId"
              :entity-list="metadata.entityList ?? []"
              :identifiers="identifiers"
              :disable-library-bar="metadata.disableLibraryBar"
              headerStyle="none"
              v-bind="metadata"
            />
            <entity-element-w-y-s-i-w-y-g
              v-if="metadata.__typename === nonStandardFieldTypes[1]"
              :form-id="formId"
              :element="localizedMetadata || metadata"
              :display-inline="true"
            />
          </template>
        </MultilingualWrapper>
      </template>
    </div>
    <div
      class="pb-2"
      v-if="
        repeatablePanelConfig?.repeatableFieldsHelper
          .repetitionDeleteIsAvailable.value && isEdit
      "
    >
      <base-button-new
        :icon="DamsIcons.Trash"
        :aria-label="t('inline-edit.remove-row')"
        @click="emit('decreaseRepeatedFieldAmount')"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent } from "vue";
import { inject } from "vue";
import { useI18n } from "vue-i18n";
import {
  PanelType,
  Unit,
  type PanelRelation,
  type MetadataField,
  DamsIcons,
} from "@/generated-types/queries";
import EntityElementList from "@/components/entityElements/EntityElementList.vue";
import MetadataWrapper from "@/components/metadata/MetadataWrapper.vue";
import EntityElementCoordinateEdit from "@/components/EntityElementCoordinateEdit.vue";
const EntityElementWYSIWYG = defineAsyncComponent(() => import("@/components/entityElements/WYSIWYG/EntityElementWYSIWYG.vue"));
import BaseButtonNew from "@/components/base/BaseButtonNew.vue";
import EntityElementRelation from "@/components/EntityElementRelation.vue";
import MultilingualWrapper from "@/components/metadata/MultilingualWrapper.vue";
import type { PanelRepetitionProps } from "@/composables/useRepeatableFields";

const emit = defineEmits<{
  (event: "decreaseRepeatedFieldAmount"): void;
}>();

defineProps<{
  panelType: PanelType;
  relationArray: PanelRelation[];
  metadatafields: MetadataField[];
  // undefined = not set by the panel; only an explicit false forces one column in a preview
  canBeMultipleColumns?: boolean;
  formId: string;
  isEdit: boolean;
  editState: any;
  identifiers: string[];
  parentIsListItem: boolean;
  repeatablePanelConfig?: PanelRepetitionProps;
  deferLists?: boolean;
}>();

const { t } = useI18n();
const config = inject("config") as any;
const compact: boolean = inject("CompactPreview", false);
const singleColumn: boolean = inject("PreviewSingleColumn", false);
const nonStandardFieldTypes = ["EntityListElement", "WysiwygElement"];

const itemMustBeShown = (value: any): boolean => {
  if (config.customization.hideEmptyFields === true && !value) return false;
  return true;
};
</script>
