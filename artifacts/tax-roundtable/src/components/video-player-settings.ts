/** Where Able Player keeps a visitor's player settings in their browser. */
const SETTINGS = "Able-Player";
const RESET_DONE = "descPauseReset";

/**
 * Able Player saves its own defaults the first time a page shows a video.
 * Clearing `prefDescPause` once ensures the default of not pausing at 0:00
 * reaches returning browsers without overriding later user choices.
 */
export function clearOldDescriptionPause(
  getStorage: () => Pick<Storage, "getItem" | "setItem"> = () => window.localStorage,
) {
  try {
    const storage = getStorage();
    const saved = JSON.parse(storage.getItem(SETTINGS) ?? "null") as {
      preferences?: Record<string, unknown>;
      sign?: Record<string, unknown>;
      transcript?: Record<string, unknown>;
      voices?: unknown[];
    } | null;
    const preferences = saved?.preferences ?? {};
    const settings = saved?.preferences
      ? { ...saved, preferences }
      : { preferences, sign: {}, transcript: {}, voices: [] };
    if (preferences[RESET_DONE]) return;
    delete preferences.prefDescPause;
    preferences[RESET_DONE] = true;
    storage.setItem(SETTINGS, JSON.stringify(settings));
  } catch {
    // Storage is blocked or holds unreadable settings; Able Player will use its defaults.
  }
}
