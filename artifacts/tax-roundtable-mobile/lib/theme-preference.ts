export type ThemePreference = "system" | "light" | "dark";
export type ResolvedColorScheme = "light" | "dark";

export const THEME_PREFERENCE_STORAGE_KEY = "roundtable.mobile.themePreference";

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === "light" || raw === "dark" || raw === "system") {
    return raw;
  }
  return "system";
}

export function resolveColorScheme(
  preference: ThemePreference,
  systemScheme: "light" | "dark" | null | undefined,
): ResolvedColorScheme {
  if (preference === "light" || preference === "dark") {
    return preference;
  }
  return systemScheme === "dark" ? "dark" : "light";
}
