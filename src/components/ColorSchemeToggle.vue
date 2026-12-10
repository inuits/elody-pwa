<template>
  <div>
    <BaseTooltip position="bottom" :tooltip-offset="8" :show-delay="0">
      <template #activator="{ on, describedBy }">
        <button
          v-on="on"
          type="button"
          data-cy="color-scheme-toggle"
          :aria-describedby="describedBy"
          :aria-label="isExpanded ? undefined : label"
          :class="buttonClasses"
          @click="toggleColorScheme"
        >
          <unicon
            :name="icons[colorSchemePreference]"
            :height="isExpanded ? 20 : 18"
            aria-hidden="true"
          />
          <span v-if="isExpanded">{{ label }}</span>
        </button>
      </template>
      <template v-if="!isExpanded" #default>
        {{ label }}
      </template>
    </BaseTooltip>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import BaseTooltip from "@/components/base/BaseTooltip.vue";
import { ColorScheme, useColorScheme } from "@/composables/useColorScheme";

// Expanded: an icon + label row, like the drawer's log-out row
const props = defineProps<{ isExpanded?: boolean }>();

const { t } = useI18n();
const { colorSchemePreference, toggleColorScheme } = useColorScheme();

// Shows the active choice; a click cycles light → dark → system
const icons = {
  [ColorScheme.Light]: "sun",
  [ColorScheme.Dark]: "moon",
  [ColorScheme.System]: "desktop",
};
const labels = {
  [ColorScheme.Light]: "navigation.light-mode",
  [ColorScheme.Dark]: "navigation.dark-mode",
  [ColorScheme.System]: "navigation.system-theme",
};
const label = computed(() => t(labels[colorSchemePreference.value]));

const buttonClasses = computed(() => [
  "flex items-center rounded-(--nav-rail-item-radius) text-text-muted cursor-pointer hover:bg-accent-highlight",
  props.isExpanded
    ? "w-full min-h-(--nav-rail-item-height) px-2 gap-2 text-table"
    : "justify-center shrink-0 size-(--control-height)",
]);
</script>
