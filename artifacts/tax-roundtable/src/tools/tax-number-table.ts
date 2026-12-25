import type { TaxParameterRecord } from "@/lib/site-data";

export interface TaxNumberRow {
  key: string;
  label: string;
  topic: string;
  current: TaxParameterRecord | null;
  prior: TaxParameterRecord | null;
  /** "+$350", "Same", or empty when the two years cannot be compared. */
  change: string;
}

export interface TaxNumberTopic {
  topic: string;
  rows: TaxNumberRow[];
}

const MONEY_AND_CENTS = { maximumFractionDigits: 2 } as const;

function changeLabel(current: TaxParameterRecord | null, prior: TaxParameterRecord | null): string {
  if (!current || !prior) return "";
  if (current.valueText === prior.valueText) return "Same";
  if (current.valueNumeric === null || prior.valueNumeric === null) return "";
  const difference = current.valueNumeric - prior.valueNumeric;
  const size = Math.abs(difference).toLocaleString("en-US", MONEY_AND_CENTS);
  if (size === "0") return "Same";
  const sign = difference > 0 ? "+" : "-";
  if (current.valueType === "currency") return `${sign}$${size}`;
  if (current.valueType === "percent") return `${sign}${size} points`;
  return current.unit.startsWith("cents") ? `${sign}${size} cents` : `${sign}${size}`;
}

/** One row for each number, with this year beside last year, under its topic. */
export function taxNumberTopics(parameters: readonly TaxParameterRecord[], year: number): TaxNumberTopic[] {
  const shown = parameters
    .filter((item) => item.taxYear === year || item.taxYear === year - 1)
    // This year first, so its label, topic and place win over last year's.
    .toSorted((a, b) => b.taxYear - a.taxYear || a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
  const find = (key: string, taxYear: number) =>
    shown.find((item) => item.parameterKey === key && item.taxYear === taxYear) ?? null;
  const rows = shown
    .filter((item, index) => shown.findIndex((other) => other.parameterKey === item.parameterKey) === index)
    .toSorted((a, b) => a.sortOrder - b.sortOrder)
    .map((item): TaxNumberRow => {
      const current = find(item.parameterKey, year);
      const prior = find(item.parameterKey, year - 1);
      return {
        key: item.parameterKey,
        label: item.label,
        topic: item.topic,
        current,
        prior,
        change: changeLabel(current, prior),
      };
    });
  return [...new Set(rows.map((row) => row.topic))].map((topic) => ({
    topic,
    rows: rows.filter((row) => row.topic === topic),
  }));
}
