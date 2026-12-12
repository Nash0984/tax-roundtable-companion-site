// Dates are stored as YYYY-MM-DD (calendar dates) or ISO date-times (moments).
// The site shows dates the way U.S. readers expect: "Dec 11, 2026".

const SITE_TIME_ZONE = "America/New_York";

export function formatCalendarDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

export function formatMonthAndYear(isoDate: string): string {
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(isoDate)) return isoDate;
  const [year, month] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatMomentInSiteTimeZone(isoDateTime: string): string {
  const moment = new Date(isoDateTime);
  if (Number.isNaN(moment.getTime())) return isoDateTime;
  const text = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: SITE_TIME_ZONE,
  }).format(moment);
  return `${text} ET`;
}

/** Today's calendar date in the site's time zone, as YYYY-MM-DD. */
export function todayInSiteTimeZone(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: SITE_TIME_ZONE }).format(now);
}

/** The current month in the site's time zone, as YYYY-MM. */
export function monthInSiteTimeZone(now: Date = new Date()): string {
  return todayInSiteTimeZone(now).slice(0, 7);
}

/**
 * Guides are reviewed each October, when the IRS releases the new Pub 4012.
 * The next review is October 1 of this year if the review happened before October,
 * otherwise October 1 of next year.
 */
export function nextOctoberReviewDate(reviewedOn: string): string {
  const [year, month] = reviewedOn.split("-").map(Number);
  const reviewYear = month >= 10 ? year + 1 : year;
  return `${reviewYear}-10-01`;
}
