import { computed, ref } from "vue";

export enum ColorScheme {
  Light = "light",
  Dark = "dark",
  System = "system",
}

const STORAGE_KEY = "elody.colorScheme";
const CYCLE = [ColorScheme.Light, ColorScheme.Dark, ColorScheme.System];

const readStoredScheme = (): ColorScheme => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as ColorScheme | null;
    return stored && CYCLE.includes(stored) ? stored : ColorScheme.System;
  } catch {
    return ColorScheme.System;
  }
};

const prefersDarkQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
const systemPrefersDark = ref(!!prefersDarkQuery?.matches);
prefersDarkQuery?.addEventListener("change", (event) => {
  systemPrefersDark.value = event.matches;
  applyColorScheme();
});

const colorSchemePreference = ref<ColorScheme>(readStoredScheme());
const isDark = computed(() =>
  colorSchemePreference.value === ColorScheme.System
    ? systemPrefersDark.value
    : colorSchemePreference.value === ColorScheme.Dark,
);
function applyColorScheme() {
  document.documentElement.classList.toggle("dark", isDark.value);
}
applyColorScheme();

export const useColorScheme = () => {
  const toggleColorScheme = () => {
    const current = CYCLE.indexOf(colorSchemePreference.value);
    colorSchemePreference.value = CYCLE[(current + 1) % CYCLE.length];
    applyColorScheme();
    try {
      if (colorSchemePreference.value === ColorScheme.System)
        localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, colorSchemePreference.value);
    } catch {
      // storage blocked: the choice lasts for this page load only
    }
  };
  return { isDark, colorSchemePreference, toggleColorScheme };
};
