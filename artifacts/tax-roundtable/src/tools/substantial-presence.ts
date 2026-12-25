// Substantial presence test: 26 U.S.C. 7701(b)(3). Days count in full this year,
// a third last year, and a sixth the year before.

export interface PresenceResult {
  countedDays: number;
  isResident: boolean;
  /** True when fewer than 31 days this year settles it. */
  under31Days: boolean;
}

const days = (value: number, most: number) => (Number.isFinite(value) ? Math.min(most, Math.max(0, value)) : 0);
const daysInYear = (year: number) => (new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365);

export function substantialPresence(
  taxYear: number,
  present: { thisYear: number; lastYear: number; yearBefore: number },
): PresenceResult {
  const thisYear = days(present.thisYear, daysInYear(taxYear));
  const countedDays =
    thisYear +
    days(present.lastYear, daysInYear(taxYear - 1)) / 3 +
    days(present.yearBefore, daysInYear(taxYear - 2)) / 6;
  const under31Days = thisYear < 31;
  // The small allowance keeps thirds and sixths that add up to exactly 183 from falling short.
  return { countedDays, isResident: !under31Days && countedDays + 1e-9 >= 183, under31Days };
}
