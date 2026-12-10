import { describe, it, expect, vi, beforeEach } from "vitest";

const STORAGE_KEY = "elody.colorScheme";

const stubSystemPreference = (prefersDark: boolean) => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: prefersDark, addEventListener: vi.fn() })),
  );
};

const loadComposable = async () => {
  vi.resetModules();
  const { useColorScheme } = await import("@/composables/useColorScheme");
  return useColorScheme();
};

describe("useColorScheme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    stubSystemPreference(false);
  });

  it("follows the system preference when nothing is stored", async () => {
    stubSystemPreference(true);
    const { isDark } = await loadComposable();
    expect(isDark.value).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("prefers the stored choice over the system preference", async () => {
    stubSystemPreference(true);
    localStorage.setItem(STORAGE_KEY, "light");
    const { isDark } = await loadComposable();
    expect(isDark.value).toBe(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("toggles the dark class and persists the choice", async () => {
    localStorage.setItem(STORAGE_KEY, "light");
    const { isDark, toggleColorScheme } = await loadComposable();
    toggleColorScheme();
    expect(isDark.value).toBe(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");

    toggleColorScheme(); // dark → system, OS is light
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("cycles light → dark → system → light", async () => {
    localStorage.setItem(STORAGE_KEY, "light");
    const { colorSchemePreference, toggleColorScheme } =
      await loadComposable();
    expect(colorSchemePreference.value).toBe("light");
    toggleColorScheme();
    expect(colorSchemePreference.value).toBe("dark");
    toggleColorScheme();
    expect(colorSchemePreference.value).toBe("system");
    toggleColorScheme();
    expect(colorSchemePreference.value).toBe("light");
  });

  it("system clears the stored choice and follows the OS again", async () => {
    stubSystemPreference(true);
    localStorage.setItem(STORAGE_KEY, "dark");
    const { isDark, colorSchemePreference, toggleColorScheme } =
      await loadComposable();
    toggleColorScheme();
    expect(colorSchemePreference.value).toBe("system");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(isDark.value).toBe(true);
  });

  it("follows live OS changes only while on system", async () => {
    let onChange: (event: { matches: boolean }) => void = () => {};
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: (_: string, listener: typeof onChange) =>
          (onChange = listener),
      })),
    );
    const { isDark, toggleColorScheme } = await loadComposable();
    onChange({ matches: true });
    expect(isDark.value).toBe(true);

    toggleColorScheme(); // system → light
    onChange({ matches: true });
    expect(isDark.value).toBe(false);
  });
});
