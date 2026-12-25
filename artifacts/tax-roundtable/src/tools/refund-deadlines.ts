// The last day to claim a refund on a return that was never filed, and how it can be sent.
// Three-year limit: 26 U.S.C. 6511(b)(2)(A). Tax withheld counts as paid on April 15
// of the next year: 26 U.S.C. 6513(b).
// E-file years: IRS Pub. 4164, "Current and Prior 2 Tax Years are Accepted".

export interface RefundDeadline {
  taxYear: number;
  /** ISO date. A weekend date is kept, because the safe advice is to file before it. */
  lastDay: string;
  fallsOnWeekend: boolean;
  daysLeft: number;
  isOpen: boolean;
  canEfile: boolean;
}

const DAY = 24 * 60 * 60 * 1000;

export function refundDeadline(
  taxYear: number,
  options: { activeTaxYear: number; hadExtension: boolean; today: string },
): RefundDeadline {
  const lastDay = `${taxYear + 4}-${options.hadExtension ? "10" : "04"}-15`;
  const last = Date.parse(`${lastDay}T00:00:00Z`);
  const daysLeft = Math.round((last - Date.parse(`${options.today}T00:00:00Z`)) / DAY);
  const weekday = new Date(last).getUTCDay();
  return {
    taxYear,
    lastDay,
    fallsOnWeekend: weekday === 0 || weekday === 6,
    daysLeft,
    isOpen: daysLeft >= 0,
    canEfile: taxYear >= options.activeTaxYear - 2 && taxYear <= options.activeTaxYear,
  };
}

/** The prior years worth asking about: the four before the current filing season's returns. */
export function priorTaxYears(activeTaxYear: number): number[] {
  return [4, 3, 2, 1].map((back) => activeTaxYear - back);
}
