import { useCallback, useEffect, useState } from "react";

export type ColorScheme = "light" | "dark";
export type StoredColorScheme = ColorScheme | null;

export const COLOR_SCHEME_STORAGE_KEY = "color-scheme";

export function parseStoredColorScheme(raw: string | null | undefined): StoredColorScheme {
  return raw === "light" || raw === "dark" ? raw : null;
}

export function getStoredColorScheme(): StoredColorScheme {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredColorScheme(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function getSystemColorScheme(): ColorScheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function getResolvedColorScheme(
  stored: StoredColorScheme,
  system: ColorScheme,
): ColorScheme {
  return stored ?? system;
}

/**
 * Two-state toggle algorithm aligned with Modern Web Guidance:
 * - Target the opposite of the currently rendered scheme.
 * - If the target differs from the current system preference, persist it literally.
 * - If the target matches the current system preference, remove the stored override
 *   so the site returns to following the system preference (`light dark`).
 */
export function computeNextToggle(
  stored: StoredColorScheme,
  system: ColorScheme,
): StoredColorScheme {
  const current = getResolvedColorScheme(stored, system);
  const target: ColorScheme = current === "dark" ? "light" : "dark";
  return target === system ? null : target;
}

export function applyColorSchemeMeta(stored: StoredColorScheme): void {
  if (typeof document === "undefined") return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.appendChild(meta);
  }
  meta.content = stored ?? "light dark";
}

export function saveColorScheme(stored: StoredColorScheme): void {
  if (typeof window === "undefined") return;
  try {
    if (stored === null) {
      window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, stored);
    }
  } catch {
    // Still apply in-memory meta change when storage is blocked.
  }
  applyColorSchemeMeta(stored);
}

export function useColorScheme() {
  const [stored, setStored] = useState<StoredColorScheme>(() => getStoredColorScheme());
  const [system, setSystem] = useState<ColorScheme>(() => getSystemColorScheme());

  useEffect(() => {
    applyColorSchemeMeta(stored);
  }, [stored]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystem(event.matches ? "dark" : "light");
    };
    media.addEventListener("change", handleMediaChange);
    return () => media.removeEventListener("change", handleMediaChange);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === COLOR_SCHEME_STORAGE_KEY || event.key === null) {
        setStored(parseStoredColorScheme(event.newValue));
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const resolved = getResolvedColorScheme(stored, system);

  const toggle = useCallback(() => {
    const next = computeNextToggle(getStoredColorScheme(), getSystemColorScheme());
    saveColorScheme(next);
    setStored(next);
  }, []);

  return { stored, system, resolved, toggle };
}
