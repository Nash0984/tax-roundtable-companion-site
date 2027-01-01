import { useId } from "react";
import { RotateCcw } from "lucide-react";
import { typedNumber } from "@/tools/typed-number";

export type ToolTab =
  | "vin"
  | "spt"
  | "obbba"
  | "tipped-jobs"
  | "w4-step3"
  | "530a"
  | "triage"
  | "refund-cutoff"
  | "dependent"
  | "1099r"
  | "aca-payback"
  | "gig-schedule-c"
  | "unbanked-refund"
  | "intake-qr-slip"
  | "qr-runner"
  | "filing-status"
  | "education-credits"
  | "ss-tax"
  | "pre-queue-guard"
  | "balance-due-hardship"
  | "post-filing-flags";

export const dollars = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
const currencyCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
export const cents = (value: number) => currencyCents.format(value);

export function NumberField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputId = useId();
  const hintId = useId();
  return (
    <div className="tools-field">
      <label htmlFor={inputId}>{label}</label>
      {hint && <small id={hintId}>{hint}</small>}
      <input
        id={inputId}
        // A number box drops "17,000" without a word in some browsers, so this is a text box that cleans it.
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-describedby={hint ? hintId : undefined}
        value={value}
        onChange={(event) => onChange(typedNumber(event.target.value))}
      />
    </div>
  );
}

export function StartOver({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="figures-action-btn" onClick={onClick}>
      <RotateCcw size={14} aria-hidden="true" />
      <span>Start over</span>
    </button>
  );
}

export function parseAmount(raw: string): number | null {
  const cleaned = typedNumber(raw);
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
