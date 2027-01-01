import { useId, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Scale, ShieldAlert, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import { CopyNoteButton } from "@/components/copy-note-button";
import { useSiteFigures } from "@/lib/site-data";
import {
  DEFAULT_FPL_100_BASE,
  evaluateBalanceDueHardship,
  evaluatePostFilingCase,
  evaluatePreQueueGuard,
  type BankOwnershipStatus,
  type EfilePreparerRole,
  type JurisdictionRegion,
  type NoticeKind,
  type PostQrChangeStatus,
} from "@/tools/hr11373-ops-checks";
import { dollars, NumberField, parseAmount, StartOver } from "./shared";

/**
 * Tool 1: Before you e-file — EFIN, PTIN, bank ownership, and Form 8879 re-signing check
 */
export function PreQueueGuardTool() {
  const [efinVerified, setEfinVerified] = useState<"yes" | "no">("yes");
  const [preparerRole, setPreparerRole] = useState<EfilePreparerRole>("vita_volunteer");
  const [ptinVerified, setPtinVerified] = useState<"yes" | "no">("no");
  const [bankOwnership, setBankOwnership] = useState<BankOwnershipStatus>("taxpayer_verified");
  const [postQrChange, setPostQrChange] = useState<PostQrChangeStatus>("none");
  const [form8879Resigned, setForm8879Resigned] = useState<"yes" | "no">("no");

  const result = evaluatePreQueueGuard({
    efinVerified: efinVerified === "yes",
    preparerRole,
    ptinVerified: ptinVerified === "yes",
    bankOwnership,
    postQrChange,
    form8879Resigned: form8879Resigned === "yes",
  });

  const reset = () => {
    setEfinVerified("yes");
    setPreparerRole("vita_volunteer");
    setPtinVerified("no");
    setBankOwnership("taxpayer_verified");
    setPostQrChange("none");
    setForm8879Resigned("no");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Before you e-file: EFIN, PTIN &amp; Form 8879</h2>
        <p className="hint">
          Run these quick checks before sending a return. Never enter a client&apos;s bank numbers
          or SSN here.
        </p>
      </div>

      <ChoiceGroup
        legend="Is the site's active 6-digit EFIN confirmed in the tax software?"
        choices={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No, or not sure" },
        ]}
        value={efinVerified}
        onChange={setEfinVerified}
      />

      <ChoiceGroup
        legend="Who prepared the return?"
        choices={[
          { value: "vita_volunteer", label: "Unpaid VITA/TCE volunteer (no PTIN needed)" },
          { value: "paid_preparer", label: "Paid preparer (active PTIN required)" },
        ]}
        value={preparerRole}
        onChange={setPreparerRole}
      />

      {preparerRole === "paid_preparer" && (
        <ChoiceGroup
          legend="Did you confirm the paid preparer's active PTIN?"
          choices={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
          value={ptinVerified}
          onChange={setPtinVerified}
        />
      )}

      <ChoiceGroup
        legend="Whose account is the refund going into?"
        choices={[
          { value: "taxpayer_verified", label: "The client's (or spouse's) own bank account" },
          { value: "no_direct_deposit", label: "No direct deposit (paper check or amount owed)" },
          { value: "staff_or_third_party", label: "A volunteer, preparer, or site account" },
        ]}
        value={bankOwnership}
        onChange={setBankOwnership}
        stacked
      />

      <ChoiceGroup
        legend="Did the bank account or mailing address change after quality review?"
        choices={[
          { value: "none", label: "No changes" },
          { value: "bank_changed", label: "Bank account changed" },
          { value: "address_changed", label: "Mailing address changed" },
          { value: "both_changed", label: "Both changed" },
        ]}
        value={postQrChange}
        onChange={setPostQrChange}
      />

      {postQrChange !== "none" && (
        <ChoiceGroup
          legend="Did a quality reviewer check the update and get a new signed Form 8879?"
          choices={[
            { value: "no", label: "No — only the earlier Form 8879 is signed" },
            { value: "yes", label: "Yes — checked and re-signed" },
          ]}
          value={form8879Resigned}
          onChange={setForm8879Resigned}
        />
      )}

      <div role="status" aria-live="polite">
        <div
          className={`check-result ${result.canReleaseToQueue ? "is-eligible" : "is-restricted"}`}
          data-testid="prequeue-guard-result"
        >
          <div className="check-result-bar">
            <div className="check-result-title">
              {result.canReleaseToQueue ? (
                <ShieldCheck size={20} aria-hidden="true" />
              ) : (
                <ShieldAlert size={20} aria-hidden="true" />
              )}
              <strong>
                {result.canReleaseToQueue ? "Ready to e-file" : "Hold return — fix before e-filing"}
              </strong>
            </div>
            <div className="figures-row-actions">
              <CopyNoteButton text={result.handoffNote} label="Copy note" />
              <StartOver onClick={reset} />
            </div>
          </div>

          <ul className="tools-options">
            {result.findings.map((finding) => (
              <li key={finding.code}>
                <strong>
                  {finding.severity === "block"
                    ? "Hold: "
                    : finding.severity === "warn"
                      ? "Note: "
                      : "OK: "}
                  {finding.title}
                </strong>
                <span>
                  {finding.detail} ({finding.citation})
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="hint">
        Related: <Link href="/tools/?tab=qr-runner">Form 6729-C Quality Review checklist</Link> ·{" "}
        <Link href="/site-ops/">Site operations</Link>
      </p>
    </div>
  );
}

/**
 * Tool 2: Can't pay or facing hardship? — 250% FPL check and pre-file Form 911 OBR hold warning
 */
export function BalanceDueHardshipTool({ taxYear }: { taxYear: number }) {
  const figures = useSiteFigures();
  const [householdSize, setHouseholdSize] = useState("1");
  const [region, setRegion] = useState<JurisdictionRegion>("contiguous48");
  const [agi, setAgi] = useState("");
  const [cannotPayLiving, setCannotPayLiving] = useState<"yes" | "no">("no");
  const [expectingRefundWithDebt, setExpectingRefundWithDebt] = useState<"yes" | "no">("no");
  const [hasEitc, setHasEitc] = useState<"yes" | "no">("no");

  const fpl100FromDb = (key: string, fallback100: number) => {
    const match = figures.data?.parameters.find(
      (p) => p.parameterKey === key && p.taxYear === taxYear,
    );
    return typeof match?.valueNumeric === "number" ? Math.round(match.valueNumeric / 4) : fallback100;
  };

  const fplParams = {
    fpl100Contiguous: [
      fpl100FromDb("ptc_income_limit_household_1", DEFAULT_FPL_100_BASE.fpl100Contiguous[0]),
      fpl100FromDb("ptc_income_limit_household_2", DEFAULT_FPL_100_BASE.fpl100Contiguous[1]),
      fpl100FromDb("ptc_income_limit_household_3", DEFAULT_FPL_100_BASE.fpl100Contiguous[2]),
      fpl100FromDb("ptc_income_limit_household_4", DEFAULT_FPL_100_BASE.fpl100Contiguous[3]),
    ] as [number, number, number, number],
    fpl100ExtraContiguous: DEFAULT_FPL_100_BASE.fpl100ExtraContiguous,
  };

  const sizeVal = parseAmount(householdSize);
  const agiVal = parseAmount(agi);
  const ready = sizeVal !== null && sizeVal >= 1 && agiVal !== null;

  const result = ready
    ? evaluateBalanceDueHardship(
        {
          householdSize: sizeVal,
          region,
          adjustedGrossIncome: agiVal,
          cannotPayLivingExpenses: cannotPayLiving === "yes",
          expectingRefundWithTaxDebt: expectingRefundWithDebt === "yes",
          hasEitc: hasEitc === "yes",
        },
        fplParams,
      )
    : null;

  const reset = () => {
    setHouseholdSize("1");
    setRegion("contiguous48");
    setAgi("");
    setCannotPayLiving("no");
    setExpectingRefundWithDebt("no");
    setHasEitc("no");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Hardship &amp; payment options (250% poverty guideline)</h2>
        <p className="hint">
          Check if household income is at or below 250% of the federal poverty guideline for lower
          IRS payment fees, collection pauses, or an Offset Bypass Refund hold. Nothing leaves your
          browser.
        </p>
      </div>

      <div className="grid-2">
        <NumberField
          label="Household size (1 to 12)"
          hint="Filer, spouse if filing jointly, and dependents"
          value={householdSize}
          onChange={setHouseholdSize}
        />
        <NumberField
          label="Estimated Adjusted Gross Income ($)"
          hint="Example: 38,500"
          value={agi}
          onChange={setAgi}
        />
      </div>

      <ChoiceGroup
        legend="Where does the client live?"
        choices={[
          { value: "contiguous48", label: "48 states & DC" },
          { value: "alaska", label: "Alaska" },
          { value: "hawaii", label: "Hawaii" },
        ]}
        value={region}
        onChange={setRegion}
      />

      <ChoiceGroup
        legend="Would paying the IRS or losing the refund keep them from covering basic living costs?"
        hint="Rent, utilities, food, or medical bills."
        choices={[
          { value: "no", label: "No" },
          { value: "yes", label: "Yes — immediate hardship" },
        ]}
        value={cannotPayLiving}
        onChange={setCannotPayLiving}
      />

      <ChoiceGroup
        legend="Are they expecting a refund while owing back federal taxes?"
        choices={[
          { value: "no", label: "No" },
          { value: "yes", label: "Yes" },
        ]}
        value={expectingRefundWithDebt}
        onChange={setExpectingRefundWithDebt}
      />

      {expectingRefundWithDebt === "yes" && (
        <ChoiceGroup
          legend="Does the expected refund include EITC?"
          choices={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
          value={hasEitc}
          onChange={setHasEitc}
        />
      )}

      <div role="status" aria-live="polite">
        {result && (
          <div className="stack-gap" data-testid="balance-due-hardship-result">
            {result.showPreFileObrWarning && (
              <div className="check-result is-restricted">
                <div className="check-result-title">
                  <AlertTriangle size={20} aria-hidden="true" />
                  <strong>Hold before filing: Ask TAS (Form 911) for an Offset Bypass Refund</strong>
                </div>
                <p className="check-result-text">
                  Contact TAS before the IRS processes the return—once the refund is taken to pay
                  back taxes, it is too late for an OBR.
                  {hasEitc === "yes" &&
                    " Automatic EITC bypass (H.R. 11373 Sec. 2106) does not start until after Dec. 28, 2027."}
                </p>
              </div>
            )}

            <div className={`check-result ${result.atOrBelow250Fpl ? "is-eligible" : ""}`}>
              <div className="check-result-bar">
                <div className="check-result-title">
                  <CheckCircle2 size={20} aria-hidden="true" />
                  <strong>
                    {result.percentOfFpl}% of poverty guideline —{" "}
                    {result.atOrBelow250Fpl
                      ? `At or below 250% (${dollars(result.fpl250Threshold)})`
                      : `Above 250% (${dollars(result.fpl250Threshold)})`}
                  </strong>
                </div>
                <div className="figures-row-actions">
                  <CopyNoteButton text={result.handoffNote} label="Copy note" />
                  <StartOver onClick={reset} />
                </div>
              </div>

              {result.options.length > 0 ? (
                <ul className="tools-options">
                  {result.options.map((opt) => (
                    <li key={opt.id}>
                      <strong>{opt.title}</strong>
                      <span>
                        {opt.summary} ({opt.effectiveTiming} · {opt.citation})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="check-result-text">
                  Review standard IRS payment plans (180-day short-term plan or Form 9465 monthly
                  plan) and check Form W-4 withholding for this year.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <p className="hint">
        Full rules, phone numbers &amp; 6-year filing rule:{" "}
        <Link href="/taxpayer-resources/">LITC &amp; TAS referrals</Link>
      </p>
    </div>
  );
}

/**
 * Tool 3: IRS letter due dates & Tax Court flags
 */
export function PostFilingFlagsTool() {
  const noticeDateId = useId();
  const [deficiency, setDeficiency] = useState("");
  const [hasCreditBan, setHasCreditBan] = useState<"no" | "yes">("no");
  const [creditBanYears, setCreditBanYears] = useState<"2" | "10">("2");
  const [noticeKind, setNoticeKind] = useState<NoticeKind>("none");
  const [noticeDateIso, setNoticeDateIso] = useState("");
  const [taxpayerAbroad, setTaxpayerAbroad] = useState<"no" | "yes">("no");

  const deficiencyVal = parseAmount(deficiency);
  const result = evaluatePostFilingCase({
    deficiencyAmount: deficiencyVal,
    hasCreditBan: hasCreditBan === "yes",
    creditBanYears: hasCreditBan === "yes" ? creditBanYears : null,
    noticeKind,
    noticeDateIso,
    taxpayerAbroad: taxpayerAbroad === "yes",
  });

  const hasOutput = result.flags.length > 0 || result.deadline !== null;

  const reset = () => {
    setDeficiency("");
    setHasCreditBan("no");
    setCreditBanYears("2");
    setNoticeKind("none");
    setNoticeDateIso("");
    setTaxpayerAbroad("no");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>IRS letter due dates &amp; Tax Court flags</h2>
        <p className="hint">
          Check the deadline on a paper IRS letter, whether a case qualifies for Tax Court Small Tax
          Case rules ($100,000 or less), or if a 2- or 10-year credit ban can go to Tax Court right
          away.
        </p>
      </div>

      <div className="grid-2">
        <NumberField
          label="Disputed IRS tax bill ($ — optional)"
          hint="Example: 18,500"
          value={deficiency}
          onChange={setDeficiency}
        />

        <div className="tools-field">
          <label htmlFor={noticeDateId}>Date printed on the IRS letter (optional)</label>
          <small>Used only on this device to count calendar days.</small>
          <input
            id={noticeDateId}
            type="date"
            value={noticeDateIso}
            onChange={(e) => setNoticeDateIso(e.target.value)}
          />
        </div>
      </div>

      <ChoiceGroup
        legend="Does the letter propose or place a 2-year or 10-year credit ban (EITC, CTC, or AOTC)?"
        choices={[
          { value: "no", label: "No" },
          { value: "yes", label: "Yes — 2-year or 10-year ban" },
        ]}
        value={hasCreditBan}
        onChange={setHasCreditBan}
      />

      {hasCreditBan === "yes" && (
        <ChoiceGroup
          legend="Which ban?"
          choices={[
            { value: "2", label: "2-year ban" },
            { value: "10", label: "10-year ban (fraud)" },
          ]}
          value={creditBanYears}
          onChange={setCreditBanYears}
        />
      )}

      <ChoiceGroup
        legend="Which IRS letter or clock?"
        choices={[
          { value: "none", label: "None / not checking a date" },
          {
            value: "deficiency_90_day",
            label: "Notice of Deficiency / CP3219A (90 days; 150 days abroad)",
          },
          {
            value: "math_error",
            label: "Math error letter / CP11, CP12, CP13 (60 days; 120 days abroad after June 26, 2027)",
          },
          {
            value: "cdp_lt11_30_day",
            label: "Final levy notice / LT11 / Letter 1058 (30 days)",
          },
          {
            value: "refund_claim_12m",
            label: "Refund claim filed date (12-month check after Dec. 28, 2027)",
          },
        ]}
        value={noticeKind}
        onChange={setNoticeKind}
        stacked
      />

      {(noticeKind === "math_error" || noticeKind === "deficiency_90_day") && (
        <ChoiceGroup
          legend="Was the letter mailed to an address outside the U.S.?"
          choices={[
            { value: "no", label: "No — U.S. address" },
            { value: "yes", label: "Yes — outside the U.S." },
          ]}
          value={taxpayerAbroad}
          onChange={setTaxpayerAbroad}
        />
      )}

      <div role="status" aria-live="polite">
        {hasOutput && (
          <div className="stack-gap" data-testid="post-filing-flags-result">
            {result.deadline && (
              <div
                className={`check-result ${
                  result.deadline.isPastDue || result.deadline.daysRemaining <= 14
                    ? "is-restricted"
                    : "is-eligible"
                }`}
              >
                <div className="check-result-bar">
                  <div className="check-result-title">
                    <Clock size={20} aria-hidden="true" />
                    <strong>
                      {result.deadline.label}: {result.deadline.dueDateIso} (
                      {result.deadline.daysAllowedLabel})
                    </strong>
                  </div>
                  {!result.flags.length && (
                    <div className="figures-row-actions">
                      <CopyNoteButton text={result.handoffNote} label="Copy note" />
                      <StartOver onClick={reset} />
                    </div>
                  )}
                </div>
                <p className="check-result-text">
                  <strong>
                    {result.deadline.isPastDue
                      ? `${Math.abs(result.deadline.daysRemaining)} days past calculated date.`
                      : `${result.deadline.daysRemaining} ${
                          result.deadline.daysRemaining === 1 ? "day" : "days"
                        } left.`}
                  </strong>{" "}
                  {result.deadline.statuteNote}
                </p>
              </div>
            )}

            {result.flags.length > 0 && (
              <div className="check-result">
                <div className="check-result-bar">
                  <div className="check-result-title">
                    <Scale size={20} aria-hidden="true" />
                    <strong>Flags &amp; LITC referral triggers</strong>
                  </div>
                  <div className="figures-row-actions">
                    <CopyNoteButton text={result.handoffNote} label="Copy note" />
                    <StartOver onClick={reset} />
                  </div>
                </div>
                <ul className="tools-options">
                  {result.flags.map((flag) => (
                    <li key={flag.title}>
                      <strong>{flag.title}</strong>
                      <span>
                        {flag.detail} ({flag.citation})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="hint">
        Related: <Link href="/letters-and-rejects/">Look up IRS letters &amp; rejects</Link> ·{" "}
        <Link href="/taxpayer-resources/">LITC &amp; TAS referrals</Link>
      </p>
    </div>
  );
}
