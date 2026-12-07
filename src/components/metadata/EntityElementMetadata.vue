<template>
  <div
    data-cy="entity-element-metadata"
    v-if="baseLibraryMode === BaseLibraryModes.NormalBaseLibrary"
    dir="auto"
    :class="[
      { 'font-bold': highlight },
      `text-value text-text-secondary ${breakWords || compactPreview ? 'break-words' : 'break-normal'}`,
    ]"
  >
    <div v-if="linesToRender">
      <div v-for="(item, index) in linesToRender" :key="index">
        <a
          v-if="stringIsUrl(item)"
          class="underline"
          target="_blank"
          :href="item"
          >{{ t(linkText) || item }}<span
            data-cy="external-link-glyph"
            aria-hidden="true"
            class="inline-flex align-middle pl-1"
            ><unicon :name="Unicons.ExternalLinkAlt.name" height="12" /></span
        ></a>
        <SanitizedHtml
          v-else-if="stringIsHtml(item)"
          :mode="SanitizeMode.Html"
          :content="String(item)"
        />
        <p v-else data-cy="metadata-value">{{ item }}</p>
      </div>
      <div v-if="linesToRender.length == 0">{{ emptyDisplayValue }}</div>
    </div>
    <div v-else-if="isCoordinates">
      {{ `(${value.latitude}, ${value.longitude})` }}
    </div>
    <div v-else-if="customValue">
      {{ customValue }}
    </div>
    <div v-else>
      <div class="flex items-center" v-if="stringIsUrl(readableValue)">
        <div
          v-if="(linkIcon && Unicons[linkIcon as DamsIcons]) || linkIcon"
          class="pr-2"
        >
          <unicon
            v-if="linkIcon && Unicons[linkIcon as DamsIcons]"
            :name="Unicons[linkIcon as DamsIcons].name"
            height="12"
          />
          <CustomIcon v-else-if="linkIcon" :icon="linkIcon" :size="12" />
        </div>
        <SanitizedHtml
          :content="processedDisplayValue"
          :link-text="t(linkText)"
        ></SanitizedHtml>
        <span
          data-cy="external-link-glyph"
          aria-hidden="true"
          class="flex shrink-0 pl-1 text-text-link"
        >
          <unicon :name="Unicons.ExternalLinkAlt.name" height="12" />
        </span>
      </div>

      <p v-else-if="stringIsHtml(readableValue)">
        <SanitizedHtml
          :mode="SanitizeMode.Html"
          :content="processedDisplayValue.toString()"
        ></SanitizedHtml>
      </p>
      <p
        v-else
        data-cy="metadata-value"
        class="whitespace-pre-line"
        :class="{ 'opacity-[var(--opacity-empty)]': readableValue === '' }"
      >
        {{ processedDisplayValue }}
      </p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import {
  BaseLibraryModes,
  type DamsIcons,
  SanitizeMode,
  type Unit,
} from "@/generated-types/queries";
import {
  convertUnitToReadbleFormat,
  stringIsHtml,
  stringIsUrl,
} from "@/helpers";
import { computed, inject } from "vue";
import { useI18n } from "vue-i18n";
import { useEmptyValueLabel } from "@/composables/useEmptyValueLabel";
import { Unicons } from "@/types";
import CustomIcon from "@/components/CustomIcon.vue";
import SanitizedHtml from "@/components/SanitizedHtml.vue";

const props = withDefaults(
  defineProps<{
    label?: string;
    value?: any;
    unit?: string;
    linkText?: string;
    customValue?: string;
    linkIcon?: string;
    baseLibraryMode?: BaseLibraryModes;
    translationKey?: string;
    highlight?: boolean;
    breakWords?: boolean;
  }>(),
  {
    linkText: "",
    baseLibraryMode: BaseLibraryModes.NormalBaseLibrary,
    highlight: false,
    breakWords: false,
  },
);

const { t } = useI18n();
const compactPreview: boolean = inject("CompactPreview", false);

const isCoordinates = computed(() => {
  return (
    props.value?.hasOwnProperty("latitude") &&
    props.value?.hasOwnProperty("longitude")
  );
});

const readableValue = computed(() => {
  if (isCoordinates.value) return {};
  return convertUnitToReadbleFormat(props.unit as Unit, props.value ?? "");
});

const translateValue = (value: unknown) => {
  if (!props.translationKey) return value;
  const normalizedTranslationKey = props.translationKey.replace(
    "$value",
    String(value),
  );
  const translated = t(normalizedTranslationKey);
  return translated !== normalizedTranslationKey ? translated : value;
};

const linesToRender = computed<string[] | null>(() => {
  if (Array.isArray(readableValue.value))
    return readableValue.value.map(translateValue);
  if (typeof readableValue.value === "string") {
    const lines = readableValue.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "");
    if (lines.length > 1) return lines;
  }
  return null;
});

const processedDisplayValue = computed<string>(() =>
  displayValue.value.toString(),
);

// In list/table cells an empty value is a dimmed dash; the "No value"
// copy belongs to field rows only.
const emptyDisplayValue = useEmptyValueLabel();

const displayValue = computed(() => {
  if (isCoordinates.value) return readableValue.value;

  if (readableValue.value === "") return emptyDisplayValue.value;
  if (Array.isArray(readableValue.value)) return readableValue.value;

  return translateValue(readableValue.value);
});
</script>
