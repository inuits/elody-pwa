<template>
  <div class="w-full">
    <p v-if="rows.length === 0" class="py-4 text-text-subtitle">
      {{ t("bulk-operations.merge-modal.no-differences") }}
    </p>

    <div v-else class="w-full overflow-x-auto">
      <table class="w-full table-fixed border-collapse">
        <thead>
          <tr class="border-b border-neutral-40">
            <th class="w-1/4 p-2 text-left align-bottom">
              {{ t("bulk-operations.merge-modal.field") }}
            </th>
            <th
              v-for="side in sides"
              :key="side.name"
              class="w-3/8 p-2 text-left align-bottom"
            >
              <RouterLink
                class="cursor-pointer"
                :to="side.link"
                target="_blank"
              >
                {{ side.label }}
                <unicon
                  height="16"
                  :name="Unicons.ExternalLinkAlt.name"
                ></unicon
              ></RouterLink>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.key"
            class="border-b border-neutral-30"
          >
            <td class="p-2 font-bold align-top">{{ t(row.label) }}</td>
            <td
              v-for="side in sides"
              :key="side.name"
              class="relative p-2 align-top"
              :class="{ 'bg-background-normal/70': isLocked(row.key) }"
            >
              <label
                class="flex gap-2 items-start"
                :class="isLocked(row.key) ? 'cursor-default' : 'cursor-pointer'"
              >
                <input
                  type="radio"
                  class="mt-1"
                  :name="`merge-${row.key}`"
                  :value="side.name"
                  :checked="choiceFor(row.key) === side.name"
                  :disabled="isLocked(row.key)"
                  :data-testid="`choice-${row.key}-${side.name}`"
                  @change="choose(row.key, side.name)"
                />
                <span :class="{ 'pr-6': isLocked(row.key) }">
                  {{ displayValue(valueFor(row, side.name)) }}
                </span>
              </label>
              <locked-field-indicator
                v-if="isLocked(row.key) && side.name === 'right'"
                :is-locked="true"
                position="middle-right"
                tooltip="metadata.tooltips.immutable-field"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  MergeChoices,
  MergeRow,
  MergeSide,
} from "@/composables/useMergeDiff";
import LockedFieldIndicator from "@/components/metadata/LockedFieldIndicator.vue";
import { Unicons } from "@/types";
import { getRouterLinkForEntityDetailPage } from "@/helpers";

export type SideInfo = {
  label: string;
  id: string;
  type: string;
};

const props = withDefaults(
  defineProps<{
    rows: MergeRow[];
    leftSideInfo: SideInfo;
    rightSideInfo: SideInfo;
    choices?: MergeChoices;
    lockedFields?: string[];
  }>(),
  {
    choices: () => ({}),
    lockedFields: () => []
  },
);

const emit = defineEmits<{
  (event: "update:choices", choices: MergeChoices): void;
}>();

const { t } = useI18n();

const sides = computed<(SideInfo & { name: MergeSide; link: any })[]>(() =>
  [
    { name: "left" as MergeSide, ...props.leftSideInfo },
    { name: "right" as MergeSide, ...props.rightSideInfo },
  ].map((side) => ({
    ...side,
    link: getRouterLinkForEntityDetailPage(side.id, {
      type: side.type,
      __typename: side.type,
    }),
  })),
);

const isLocked = (key: string): boolean => props.lockedFields.includes(key);

const choiceFor = (key: string): MergeSide => props.choices[key] ?? "left";

const valueFor = (row: MergeRow, side: MergeSide): unknown =>
  side === "left" ? row.leftValue : row.rightValue;

const displayValue = (value: unknown): string => {
  if (value === undefined || value === null || value === "")
    return t("bulk-operations.merge-modal.empty-value");
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object" && "label" in value) return String(value.label);
  return String(value);
};

const choose = (key: string, side: MergeSide) => {
  if (isLocked(key)) return;
  emit("update:choices", { ...props.choices, [key]: side });
};
</script>
