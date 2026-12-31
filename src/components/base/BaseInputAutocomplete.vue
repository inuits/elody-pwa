<template>
  <Multiselect
    ref="multiselectRef"
    data-cy="multiselect"
    v-if="inputValue"
    v-model="inputValue"
    mode="tags"
    :options="safeOptions"
    :searchable="searchable"
    :show-options="searchable"
    :close-on-select="true"
    :classes="classes"
    :caret="!disabled"
    :placeholder="placeholder"
    :aria="labelledBy ? { 'aria-labelledby': labelledBy } : undefined"
    :append-to="someModalIsOpened ? modalTeleportTarget() : 'body'"
    :loading="loading"
    :disabled="disabled"
    :noOptionsText="noOptionsText"
    :object="true"
    :create-option="createOptionConfig.canCreateOption"
    :search-filter="resolvedSearchFilter"
    label="label"
    valueProp="value"
    @search-change="handleSearchChange"
    :on-create="handleTagCreate"
    @close="handleClose"
    @open="repositionDropdown"
  >
    <template v-slot:option="{ option }">
      <div
        v-if="
          createOptionConfig.createPromptTranslationKey &&
          !options?.some((o) => o.value === option.value)
        "
      >
        {{ t(createOptionConfig.createPromptTranslationKey, [option.label]) }}
      </div>
      <div
        v-else
        data-cy="autocomplete-option"
        :class="
          option.image
            ? 'flex flex-col items-start gap-1'
            : 'flex items-center gap-2'
        "
      >
        <ImageViewer
          v-if="option.image && !failedImages.has(option.image)"
          class="shrink-0"
          :url="mediafileImageUrl(option.image)"
          :media-is-link="stringIsUrl(option.image)"
          :height-class="nativeImageHeightClass"
          :width-class="nativeImageWidthClass"
          @error="failedImages.add(option.image)"
        />
        <SanitizedHtml
          :mode="SanitizeMode.Html"
          :content="option.label"
        ></SanitizedHtml>
        <span v-if="option.secondaryLabel" class="text-sm opacity-70">
          {{ option.secondaryLabel }}
        </span>
      </div>
    </template>
    <template v-slot:tag="{ option, handleTagRemove, disabled }">
      <div
        data-cy="autocomplete-tag-row"
        :class="
          hasOptionImages
            ? 'flex flex-col items-start basis-full'
            : 'contents'
        "
      >
        <div
          v-if="option.image && !failedImages.has(option.image)"
          data-cy="autocomplete-tag-image"
          class="flex items-center shrink-0 mb-1"
        >
          <ImageViewer
            :url="mediafileImageUrl(option.image)"
            :media-is-link="stringIsUrl(option.image)"
            :height-class="nativeImageHeightClass"
            :width-class="nativeImageWidthClass"
            @error="failedImages.add(option.image)"
          />
        </div>
        <div
          data-cy="autocomplete-tag"
          :class="[
            classes.tag,
            isTagEditable(option) ? 'cursor-text' : 'cursor-default',
            { 'pr-2': !isEdit },
            {
              'hover:!bg-background-normal hover:!text-accent-accent !cursor-pointer':
                tagIsLink,
            },
          ]"
          :data-tag-link="tagIsLink || undefined"
          @click.stop="() => handleTagClick(option)"
        >
          {{ stripHighlightTags(option.label) }}
          <span v-if="option.secondaryLabel" class="opacity-70">
            · {{ option.secondaryLabel }}
          </span>
          <!-- data-tag-input: the chip's value box (e.g. a page number). At
               rest the disabled input lets clicks through to this box, so a
               field row can open its editor from it. -->
          <div
            v-if="displayInputForTag"
            data-tag-input
            @click.stop
            @mousedown.stop
            @keydown.stop
          >
            <BaseInputTextNumberDatetime
              v-if="!isPlainText"
              class="ml-2"
              :class="{ 'pointer-events-none': props.disabled }"
              size="compact"
              :style="{
                width: `${Math.max(Math.ceil(getTagInputValue(option.value).length * 1.2) + 4, 6)}ch`,
              }"
              :model-value="getTagInputValue(option.value)"
              @update:model-value="
                setTagInputValue(option.value, $event as string)
              "
              :input-style="isPlainText ? 'plainText' : 'default'"
              type="text"
              :disabled="disabled"
            />
            <div v-else class="pl-0 text-value !text-text-body w-max">
              {{ getReadOnlyInputValue(option) }}
            </div>
          </div>
          <span
            v-if="!disabled"
            role="button"
            tabindex="0"
            :aria-label="`${removeChipLabel} ${option.label}`"
            class="multiselect-tag-remove !cursor-pointer"
            @mousedown.stop
            @click.prevent.stop="handleTagRemove(option, $event)"
            @keydown.enter.prevent.stop="handleTagRemove(option, $event)"
          >
            <span class="multiselect-tag-remove-icon"></span>
          </span>
        </div>
      </div>
    </template>
    <template v-slot:afterlist>
      <div v-if="shouldShowTypingHint" class="multiselect-typing-hint">
        {{ t("autocomplete.find-more-options-placeholder") }}
      </div>
    </template>
  </Multiselect>
</template>

<script lang="ts" setup>
import ImageViewer from "@/components/base/ImageViewer.vue";
import { SanitizeMode, type DropdownOption } from "@/generated-types/queries";
import Multiselect from "@vueform/multiselect";
import SanitizedHtml from "@/components/SanitizedHtml.vue";
import {
  mediafileImageUrl,
  nativeImageHeightClass,
  nativeImageWidthClass,
  stringIsUrl,
  stripHighlightTags,
} from "@/helpers";
import useEntitySingle from "@/composables/useEntitySingle";
import BaseInputTextNumberDatetime from "@/components/base/BaseInputTextNumberDatetime.vue";
import { computed, inject, nextTick, reactive, ref, unref, watch } from "vue";
import { useBaseModal } from "@/composables/useBaseModal";
import { useEditMode } from "@/composables/useEdit";
import { useI18n } from "vue-i18n";
import type { VirtualKeyboardContext } from "@/composables/useMetadataVirtualKeyboard";
import { modalTeleportTarget } from "@/composables/useModalTeleportTarget";

type AutocompleteStyle =
  | "default"
  | "defaultWithBorder"
  | "readOnly"
  | "readOnlyAsPlainText";

const props = withDefaults(
  defineProps<{
    modelValue: DropdownOption[] | undefined;
    options: DropdownOption[];
    autocompleteStyle: AutocompleteStyle;
    relationType?: string;
    // The client config links these chips to their entity pages.
    tagsAreLinks?: boolean;
    selectType?: "multi" | "single";
    placeholder?: string;
    labelledBy?: string;
    disabled?: boolean;
    relation?: boolean;
    loading?: boolean;
    noOptionsText?: string;
    createOptionConfig?: {
      canCreateOption: boolean;
      createPromptTranslationKey?: string;
      addOnBlur?: boolean;
      editOnTagClick?: boolean;
    };
    searchFilter?: (option: any, query: string, context?: any) => any;
    displayInputForTag?: boolean;
    initialTagInputValues?: Map<string | number, string>;
    disableVirtualKeyboardContext?: boolean;
    replaceOnTagClick?: boolean;
  }>(),
  {
    selectType: "multi",
    placeholder: "",
    disabled: false,
    relation: false,
    loading: false,
    createOptionConfig: () => ({ canCreateOption: false }),
    searchFilter: undefined,
    displayInputForTag: false,
    initialTagInputValues: undefined,
    disableVirtualKeyboardContext: false,
    replaceOnTagClick: false,
  },
);

const failedImages = reactive(new Set<string>());

const emit = defineEmits<{
  (event: "addOption", option: DropdownOption[]): void;
  (event: "handleTagClick", option: DropdownOption[]): void;
  (event: "searchChange", value: string): void;
  (event: "update:modelValue", modelValue: DropdownOption[] | undefined): void;
  (event: "update:tagInputValues", values: Map<string | number, string>): void;
}>();

const { isEdit } = useEditMode(useEntitySingle().getEntityUuid());
const { someModalIsOpened } = useBaseModal();
const tagIsLink = computed<boolean>(
  () =>
    !unref(isEdit) &&
    props.tagsAreLinks &&
    props.autocompleteStyle !== "readOnlyAsPlainText",
);
const { t, te } = useI18n();
const removeChipLabel = computed<string>(() =>
  te("autocomplete.remove-chip") ? t("autocomplete.remove-chip") : "Remove",
);
const searchValue = ref<string>();
const isReplacing = ref(false);
const multiselectRef = ref();
const virtualKeyboardContext = inject<VirtualKeyboardContext | null>(
  "virtualKeyboardContext",
  null,
);

watch(
  () => virtualKeyboardContext?.isOpen.value,
  (open) => {
    if (props.disableVirtualKeyboardContext) return;
    if (open) return multiselectRef.value?.open();
    multiselectRef.value?.close();
  },
);

watch(
  () => virtualKeyboardContext?.searchQuery.value,
  (query) => {
    if (props.disableVirtualKeyboardContext) return;
    if (query === undefined || query === null) return;
    if (multiselectRef.value && multiselectRef.value.search !== query) {
      multiselectRef.value.search = query;
    }
  },
);

const isPlainText = computed(
  () => props.disabled && props.autocompleteStyle === "readOnlyAsPlainText",
);
const tagInputValues = ref<Map<string | number, string>>(new Map());

const getTagInputValue = (optionValue: string | number): string => {
  return tagInputValues.value.get(optionValue) ?? "";
};

const setTagInputValue = (optionValue: string | number, value: string) => {
  tagInputValues.value.set(optionValue, value);
  emit("update:tagInputValues", new Map(tagInputValues.value));
};

const getReadOnlyInputValue = (option: DropdownOption) => {
  if (!inputValue.value) return "";
  const tagInputValue = getTagInputValue(option.value);
  const isLastOption =
    inputValue.value.findIndex((opt) => opt.value === option.value) ===
    inputValue.value.length - 1;
  const separator = props.displayInputForTag && !isLastOption ? ", " : "";
  return !isLastOption ? `${tagInputValue}${separator}` : tagInputValue;
};

watch(
  () => props.initialTagInputValues,
  (initial) => {
    if (!initial) return;
    tagInputValues.value = new Map(initial);
  },
  { immediate: true },
);

const inputValue = computed<DropdownOption[] | undefined>({
  get() {
    return props.modelValue;
  },
  set(value) {
    if (props.selectType === "single" && value && value.length > 1)
      value = value.slice(-1);
    isReplacing.value = false;
    emit("update:modelValue", value);
  },
});

const labelsById = (options: DropdownOption[] | undefined) =>
  new Map(options?.map(({ value, label }) => [value, label]));

watch(
  () => props.modelValue,
  (current, previous) => {
    const shown = labelsById(previous);
    const isRelabelled = current?.some(
      ({ value, label }) => shown.has(value) && shown.get(value) !== label,
    );
    if (isRelabelled) multiselectRef.value?.update(current, false);
  },
  { flush: "post" },
);

const safeOptions = computed(() => props.options?.map((o) => ({ ...o })) ?? []);

const repositionDropdown = async () => {
  await nextTick();
  requestAnimationFrame(() => multiselectRef.value?.updatePopper?.());
};

const defaultSearchFilter = (option: DropdownOption, query: string) => {
  const label = stripHighlightTags(String(option?.label ?? "")).toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => label.includes(term));
};

const resolvedSearchFilter = computed(
  () => props.searchFilter ?? defaultSearchFilter,
);

const searchable = computed<boolean>(() => {
  return (
    isReplacing.value ||
    !inputValue.value ||
    inputValue.value[0]?.value === "" ||
    props.selectType === "multi" ||
    (props.selectType === "single" && inputValue.value.length < 1)
  );
});

watch([safeOptions, searchable], () => {
  if (multiselectRef.value?.isOpen) repositionDropdown();
});

const shouldShowTypingHint = computed(() => {
  const isReachedOptionsLimit = props.options && props.options.length >= 20;
  const isSearchValueEmpty = !searchValue.value?.trim();
  return isReachedOptionsLimit && isSearchValueEmpty;
});

const hasOptionImages = computed(() =>
  (props.options || []).some((option) => option?.image),
);

const classes = computed(() => {
  const isEmpty =
    !inputValue.value ||
    inputValue.value.length <= 0 ||
    inputValue.value[0]?.value === "";

  const defaultContainerStyles = "multiselect rounded-input items-stretch";
  const result: Record<string, string> = {
    container: `${defaultContainerStyles} border-none`,
    containerActive: "outline-2 outline-focus-ring outline-offset-1",
    tagsSearch: "multiselect-tags-search !border-none focus:ring-0 p-0",
    // Related entities are relation chips (clicking navigates); chosen
    // values are value chips that follow the client accent.
    tag: props.relationType
      ? "multiselect-tag !bg-chip-relation-bg !text-chip-relation-text !rounded-chip !font-bold !opacity-100"
      : "multiselect-tag !bg-chip-value-bg !text-chip-value-text !rounded-chip !font-bold !opacity-100",
    dropdown: hasOptionImages.value
      ? "multiselect-dropdown -bottom-px !max-h-96"
      : "multiselect-dropdown -bottom-px",
    // Edit controls share one height (--control-height, minus the border).
    spacer: "multiselect-spacer !h-(--multiselect-spacer-height) !py-0",
    ...(isEmpty ? { tags: "multiselect-tags multiselect-tags-margin" } : {}),
  };

  if (props.autocompleteStyle === "defaultWithBorder") {
    result["container"] =
      `${defaultContainerStyles} !border-border-default hover:!border-border-dashed !rounded-input`;
  }

  if (props.autocompleteStyle === "readOnly") {
    // Transparent so the field row's hover wash shows through.
    result["container"] = "multiselect border-none !bg-transparent";
    result["tags"] =
      "grow shrink flex flex-wrap items-center gap-1 min-w-0 rtl:pl-0 rtl:pr-2";
    result["tag"] = `${result["tag"]} !m-0`;
    result["tagsSearchWrapper"] = "!hidden";
    // A read-only value is only as tall as its chips, like a text value.
    result["spacer"] = "hidden";
  }

  if (props.autocompleteStyle === "readOnlyAsPlainText") {
    result["container"] = "multiselect border-none !bg-transparent";
    result["tag"] =
      "multiselect-tag !bg-transparent !font-normal !text-value !h-(--chip-plain-text-height) !p-0 !rounded-none !text-text-body !opacity-100 hover:!bg-transparent hover:!text-text-body";
    result["tags"] = "flex min-w-0 rtl:pl-0 rtl:pr-2";
    result["tagsSearchWrapper"] = "!hidden";
    result["spacer"] = "hidden";
  }

  return result;
});

watch(
  () => inputValue.value,
  (newOptions) => {
    if (!newOptions || !props.displayInputForTag) return;
    const currentValues = new Set(newOptions.map((o) => o.value));
    let didDelete = false;
    for (const key of tagInputValues.value.keys()) {
      if (!currentValues.has(key)) {
        tagInputValues.value.delete(key);
        didDelete = true;
      }
    }
    if (didDelete) {
      emit("update:tagInputValues", new Map(tagInputValues.value));
    }
  },
  { flush: "post" },
);

const handleTagCreate = async (option: any) => {
  emit("addOption", option);
  return false;
};

const canEditFreeText = computed(
  () => props.createOptionConfig.canCreateOption && !props.disabled,
);

const toFreeTextOption = (
  search: unknown,
  selected: DropdownOption[] | undefined,
): DropdownOption | undefined => {
  const text = String(search ?? "").trim();
  if (!text) return undefined;
  if (selected?.some((option) => option.value === text)) return undefined;
  return { label: text, value: text } as DropdownOption;
};

const handleClose = (multiselect: { search?: string } | undefined) => {
  isReplacing.value = false;
  if (!canEditFreeText.value || !props.createOptionConfig.addOnBlur) return;
  const option = toFreeTextOption(multiselect?.search, inputValue.value);
  if (option) emit("addOption", option as any);
};

const isTagEditable = (option: DropdownOption): boolean =>
  canEditFreeText.value &&
  !!props.createOptionConfig.editOnTagClick &&
  !props.options?.some((predefined) => predefined.value === option.value);

const handleTagClick = async (option: DropdownOption) => {
  emit("handleTagClick", option as any);
  if (
    props.replaceOnTagClick &&
    props.selectType === "single" &&
    !props.disabled &&
    multiselectRef.value
  ) {
    isReplacing.value = true;
    await nextTick();
    multiselectRef.value.focus?.();
    multiselectRef.value.open?.();
    return;
  }
  if (!isTagEditable(option) || !multiselectRef.value) return;
  const remaining = (inputValue.value ?? []).filter(
    (selected) => selected.value !== option.value,
  );
  const pending = toFreeTextOption(multiselectRef.value.search, remaining);
  inputValue.value = pending ? [...remaining, pending] : remaining;
  multiselectRef.value.search = String(option.label ?? option.value);
  multiselectRef.value.focus?.();
  multiselectRef.value.open?.();
};

const handleSearchChange = (value: string) => {
  searchValue.value = value;
  if (
    !props.disableVirtualKeyboardContext &&
    virtualKeyboardContext &&
    virtualKeyboardContext.searchQuery.value !== value
  ) {
    // Should refactor keyboard to support multiple fields in 1 metadatawrapper parent
    virtualKeyboardContext.searchQuery.value = value;
  }
  emit("searchChange", value);
};
</script>

<style>
@reference "@/assets/main.css";
@import "@/assets/multiselect-custom-theme.css";

.multiselect-search {
  border: none;
}

.multiselect-search:focus {
  border: none;
  border-color: transparent;
  outline: none;
}
</style>
