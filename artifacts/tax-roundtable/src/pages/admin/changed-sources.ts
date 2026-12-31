const STALE_AFTER_MS = 48 * 3_600_000;

/** What to say when the nightly check is missing or old, so silence is not read as "no changes". */
export function runWarning(lastRunAt: string | null, now: Date): string | null {
  if (!lastRunAt) return "The source check has not run yet.";
  const last = new Date(lastRunAt);
  if (now.getTime() - last.getTime() <= STALE_AFTER_MS) return null;
  const date = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "America/New_York" });
  return `The source check has not finished since ${date.format(last)}.`;
}
