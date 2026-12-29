import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme as useSystemColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  parseThemePreference,
  resolveColorScheme,
  THEME_PREFERENCE_STORAGE_KEY,
  type ResolvedColorScheme,
  type ThemePreference,
} from "./theme-preference";

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedScheme: ResolvedColorScheme;
  isDark: boolean;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>("system");

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_PREFERENCE_STORAGE_KEY)
      .then((raw) => {
        if (active) {
          setPreferenceState(parseThemePreference(raw));
        }
      })
      .catch(() => {
        // Ignore storage errors and keep system default.
      });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void AsyncStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, next).catch(() => {
      // Preference remains applied in memory even if persistence fails.
    });
  }, []);

  const resolvedScheme = resolveColorScheme(preference, systemScheme);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedScheme,
      isDark: resolvedScheme === "dark",
      setPreference,
    }),
    [preference, resolvedScheme, setPreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  const systemScheme = useSystemColorScheme();
  if (ctx) return ctx;
  const resolvedScheme = resolveColorScheme("system", systemScheme);
  return {
    preference: "system",
    resolvedScheme,
    isDark: resolvedScheme === "dark",
    setPreference: () => {},
  };
}
