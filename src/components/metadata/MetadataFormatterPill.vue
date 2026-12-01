<template>
  <div class="flex flex-wrap items-center gap-1">
    <div
      v-for="entry in entries"
      :key="entry.label"
      :class="pillClasses(entry)"
      v-bind="badgeAttrs(entry)"
      :style="{
        background: settingsFor(entry.label, entry.nested)?.background,
        color: settingsFor(entry.label, entry.nested)?.text,
      }"
    >
      <template v-if="isBadge(entry)">{{ badgeLetter(entry.label) }}</template>
      <template v-else>
        <unicon
          v-if="iconFor(entry.label)"
          :name="iconFor(entry.label)?.name"
          :class="{
            'animate-spin [animation-direction:reverse]': settingsFor(
              entry.label,
            )?.spin,
          }"
          height="14"
          width="14"
        />
        <SanitizedHtml
          v-if="isHighlighted(entry)"
          :mode="SanitizeMode.Html"
          :content="entry.markup"
          class="inline [&_mark]:!text-black"
          :class="{ 'font-semibold': entry.nested }"
        />
        <span v-else :class="{ 'font-semibold': entry.nested }">{{
          entry.nested ? entry.label : displayValue(entry.label)
        }}</span>
        <span
          v-for="nestedValue in entry.values"
          :key="nestedValue.value"
          :title="nestedTitle(nestedValue)"
          class="inline-flex items-center rounded-full border border-black/10 bg-white px-1.5 py-px text-xs font-normal text-slate-700 shadow-sm"
          :style="{
            background: nestedSettingsFor(nestedValue.value)?.background,
            color: nestedSettingsFor(nestedValue.value)?.text,
          }"
        >
          <SanitizedHtml
            v-if="isHighlighted(nestedValue)"
            :mode="SanitizeMode.Html"
            :content="nestedValue.markup"
            class="inline [&_mark]:!text-black"
          />
          <template v-else>{{ displayValue(nestedValue.value) }}</template>
        </span>
      </template>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { formattersSettings } from "@/main";
import { useI18n } from "vue-i18n";
import { resolveOptionLabel } from "@/components/metadata/useValueTranslationKey";
import { Unicons } from "@/types";
import SanitizedHtml from "@/components/SanitizedHtml.vue";
import { SanitizeMode } from "@/generated-types/queries";
import { stripHighlightTags } from "@/helpers";

type NestedPillValue = { key: string; value: string };
type NestedPillEntry = {
  label: string;
  values: (NestedPillValue | string)[];
};

const props = withDefaults(
  defineProps<{
    formatter: string;
    label: string | string[] | NestedPillEntry[];
    translationKey?: string;
    valueOptions?: any[];
    size?: "sm" | "lg";
    badge?: boolean;
  }>(),
  {
    translationKey: undefined,
    size: "sm",
  },
);

const { t } = useI18n();

type HighlightedNestedValue = NestedPillValue & { markup: string };

const toNestedValue = (
  value: NestedPillValue | string,
): HighlightedNestedValue => {
  const { key, value: raw } =
    typeof value === "object" ? value : { key: "", value };
  return { key, value: stripHighlightTags(raw), markup: raw };
};

// Every value gets its own pill: one pill cannot carry two colours, and a
// joined string has no entry in formattersSettings to look up.
const entries = computed<
  {
    label: string;
    markup: string;
    values: HighlightedNestedValue[];
    nested: boolean;
  }[]
>(() =>
  (Array.isArray(props.label) ? props.label : [props.label])
    .filter(Boolean)
    .map((value) =>
      typeof value === "object"
        ? {
            label: stripHighlightTags(value.label),
            markup: value.label,
            values: (value.values ?? []).map(toNestedValue),
            nested: true,
          }
        : {
            label: stripHighlightTags(value),
            markup: value,
            values: [],
            nested: false,
          },
    ),
);

// Design-system badge tones: a client config may reference a tone instead of
// raw hex values ({ tone: "tone1" }); each client maps its types onto them.
const toneSettings: Record<string, { background: string; text: string }> = {
  tone1: {
    background: "var(--color-badge-tone1-bg)",
    text: "var(--color-badge-tone1-text)",
  },
  tone2: {
    background: "var(--color-badge-tone2-bg)",
    text: "var(--color-badge-tone2-text)",
  },
  tone3: {
    background: "var(--color-badge-tone3-bg)",
    text: "var(--color-badge-tone3-text)",
  },
  subtype: {
    background: "var(--color-badge-subtype-bg)",
    text: "var(--color-badge-subtype-text)",
  },
};

const RELATION_PILL_DEFAULT = {
  background: "var(--color-chip-neutral-bg)",
  text: "var(--color-chip-neutral-text)",
};

// Colours are keyed on the raw value, never on the translated display text —
// "medewerker" has no entry, its raw value "member" does.
const settingsFor = (value: string, isRelationLabel = false): any => {
  const [formatterType, configuredPillType] = props.formatter.split("|");
  if (configuredPillType === "auto")
    return {
      background: "var(--color-chip-relation-bg)",
      text: "var(--color-chip-relation-text)",
    };
  if (configuredPillType === "color")
    return { background: value, text: textColorFor(value) };
  const pillType = configuredPillType || value.toLowerCase();
  const settings = formattersSettings[formatterType]?.[pillType];
  // A tone supplies the colours; icon, shape and letter stay from config.
  if (settings?.tone && toneSettings[settings.tone])
    return { ...settings, ...toneSettings[settings.tone] };
  if (settings || !isRelationLabel) return settings;
  return RELATION_PILL_DEFAULT;
};

const nestedSettingsFor = (value: string): any => {
  const [formatterType] = props.formatter.split("|");
  return formattersSettings[formatterType]?.[value.toLowerCase()];
};

const textColorFor = (background: string): string => {
  const hex = background.replace("#", "");
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? "var(--color-black)" : "var(--color-white)";
};

const iconFor = (value: string) => Unicons[settingsFor(value)?.icon];

type PillEntry = { label: string; values: NestedPillValue[]; nested: boolean };

// A config entry with shape "badge" renders as a letter badge
// (e.g. { tone: "tone1", shape: "badge", letter: "W" }).
const isBadge = (entry: PillEntry): boolean =>
  !entry.nested &&
  (props.badge || settingsFor(entry.label)?.shape === "badge");

const badgeLetter = (value: string): string =>
  settingsFor(value)?.letter ??
  (props.badge
    ? displayValue(value)
    : displayValue(value).charAt(0).toUpperCase());

const badgeAttrs = (entry: PillEntry) =>
  isBadge(entry)
    ? { role: "img", "aria-label": displayValue(entry.label) }
    : {};

// Sizes and padding come from the chip/badge component tokens.
const pillClasses = (entry: PillEntry): string[] => {
  const settings = settingsFor(entry.label, entry.nested);
  const layout = "inline-flex items-center gap-1 flex-wrap gap-y-0.5";
  const colours = settings?.background
    ? []
    : ["bg-chip-neutral-bg", "text-chip-neutral-text"];
  const shape = "rounded-chip border border-transparent";

  if (isBadge(entry))
    return [
      "inline-flex items-center justify-center",
      "text-badge font-black h-(--badge-size) min-w-(--badge-size) px-(--badge-padding-x)",
      shape,
      ...colours,
    ];
  if (!settings) return [layout, props.size === "lg" ? "text-lg" : "text-sm"];
  if (entry.nested)
    return [layout, "text-chip py-0.5 pl-2 pr-1", shape, ...colours];
  if (props.size === "lg")
    return [
      layout,
      "text-chip-lg font-bold p-(--chip-padding-lg)",
      shape,
      ...colours,
    ];
  return [
    layout,
    "text-chip font-bold p-(--chip-padding)",
    shape,
    ...colours,
  ];
};

// Names what the chip is, since a value like "programmer" does not say by
// itself that it is a function rather than a role.
const nestedTitle = ({ key, value }: NestedPillValue): string | undefined => {
  if (!key) return undefined;
  const keyTranslation = t(`metadata.labels.${key}`);
  const name =
    keyTranslation === `metadata.labels.${key}` ? key : keyTranslation;
  return `${name}: ${displayValue(value)}`;
};

const isHighlighted = ({
  markup,
  label,
  value,
  nested,
}: {
  markup: string;
  label?: string;
  value?: string;
  nested?: boolean;
}): boolean => {
  const plain = label ?? value ?? "";
  if (markup === plain) return false;
  return nested || displayValue(plain) === plain;
};

const displayValue = (value: string): string => {
  const optionLabel = resolveOptionLabel(value, props.valueOptions);
  const key = props.translationKey
    ? props.translationKey.replace("$value", value)
    : optionLabel;
  if (!key) return value;

  const translated = t(key);
  if (translated !== key) return translated;
  return optionLabel ?? value;
};
</script>
