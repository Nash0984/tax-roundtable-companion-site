import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  GitBranch,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import { External } from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import { formatApiError, formatDate, useSiteFigures, type SiteShellData } from "@/lib/site-data";
import {
  determineFilingStatus,
  EMPTY_FILING_STATUS_INPUT,
  type FilingStatusInput,
} from "@/tools/filing-status-tree";
import { freeFilingOptions, type FilingQuestions } from "@/tools/free-filing-options";
import {
  buildIntakeQrSlip,
  EMPTY_INTAKE_FLAGS,
  type IntakeSituationFlags,
} from "@/tools/intake-qr-slip";
import {
  emptyQrStatuses,
  QR_ITEMS,
  summarizeQr,
  type QrCheckStatus,
  type QrGroup,
  type QrStatuses,
} from "@/tools/quality-review-runner";
import { priorTaxYears, refundDeadline } from "@/tools/refund-deadlines";
import { substantialPresence } from "@/tools/substantial-presence";
import {
  routeUnbankedRefund,
  type AccountStatus,
} from "@/tools/unbanked-refund-router";
import { NumberField, StartOver } from "./shared";

export function SubstantialPresenceTool({ taxYear }: { taxYear: number }) {
  const [exempt, setExempt] = useState<"yes" | "no" | null>(null);
  const [thisYear, setThisYear] = useState("");
  const [lastYear, setLastYear] = useState("");
  const [yearBefore, setYearBefore] = useState("");

  const counted = substantialPresence(taxYear, {
    thisYear: Number(thisYear),
    lastYear: Number(lastYear),
    yearBefore: Number(yearBefore),
  });
  const ready = exempt === "yes" || (exempt === "no" && Number.isFinite(parseFloat(thisYear)) && Number.isFinite(parseFloat(lastYear)) && Number.isFinite(parseFloat(yearBefore)));
  const resident = exempt === "no" && counted.isResident;

  return (
    <div className="card tools-panel">
      <div>
        <h2>Form 1040 or Form 1040-NR?</h2>
        <p className="hint">
          For a client who is not a U.S. citizen and has no green card. A green card holder is a
          resident and files Form 1040. This is the IRS substantial presence test.
        </p>
      </div>

      <ChoiceGroup
        legend="Are the client's days exempt from the count?"
        hint="Usually a student on an F, J, M or Q visa in their first 5 calendar years, or a teacher or trainee on a J or Q visa in 2 of the last 6 years."
        choices={[
          { value: "yes", label: "Yes, exempt" },
          { value: "no", label: "No" },
        ]}
        value={exempt}
        onChange={setExempt}
      />

      {exempt === "no" && (
        <div className="tools-num-grid">
          <NumberField label={`Days in the U.S. in ${taxYear}`} value={thisYear} onChange={setThisYear} />
          <NumberField label={`Days in ${taxYear - 1}`} value={lastYear} onChange={setLastYear} />
          <NumberField label={`Days in ${taxYear - 2}`} value={yearBefore} onChange={setYearBefore} />
        </div>
      )}

      <div role="status" aria-live="polite">
        {ready && (
          <div className="check-result is-eligible">
            <div className="check-result-title">
              <CheckCircle2 size={20} aria-hidden="true" />
              <strong>{resident ? "Resident: Form 1040" : "Nonresident: Form 1040-NR"}</strong>
            </div>
            <p className="check-result-text">
              {exempt === "yes"
                ? "Exempt days do not count. The client also files Form 8843. Only a volunteer with the Foreign Student & Scholar certification can prepare this return (covers F, J, M, and Q visas only)."
                : counted.under31Days
                  ? `The client was here fewer than 31 days in ${taxYear}. Foreign Student & Scholar certification covers F, J, M, and Q visa holders only; nonresidents on other visas (such as B-1/B-2 or H-1B) are out of VITA/TCE scope.`
                  : resident
                    ? `The count is ${counted.countedDays.toFixed(1)} days, and 183 meets the test. A tax treaty or a closer connection to another country can change this.`
                    : `The count is ${counted.countedDays.toFixed(1)} days, under the 183 that meet the test. Foreign Student & Scholar certification covers F, J, M, and Q visa holders only; nonresidents on other visas (such as B-1/B-2 or H-1B) are out of VITA/TCE scope.`}
            </p>
          </div>
        )}
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test">IRS substantial presence test</External> ·{" "}
        <Link href="/guides/foreign-student-and-nonresident-form-1040nr/">Guide to Form 1040-NR</Link>
      </p>
    </div>
  );
}

export function FreeFilingTool({ data }: { data: SiteShellData }) {
  const figures = useSiteFigures();
  const [income, setIncome] = useState("");
  const [scope, setScope] = useState<"yes" | "no" | null>(null);
  const [mustFile, setMustFile] = useState<"yes" | "no" | null>(null);
  const [home, setHome] = useState<FilingQuestions["home"]>("elsewhere");

  const limit = (key: string) =>
    figures.data?.parameters.find((p) => p.parameterKey === key && p.taxYear === data.activeTaxYear);
  const vita = limit("vita_general_income_guideline");
  const irsFreeFile = limit("irs_free_file_agi_limit");
  const figuresError = figures.error && !figures.data ? formatApiError(figures.error, "bootstrap") : null;

  const parsedIncome = parseFloat(income);
  const ready = scope === "yes" || (scope === "no" && Number.isFinite(parsedIncome) && mustFile !== null);
  const options =
    ready && vita?.valueNumeric && irsFreeFile?.valueNumeric
      ? freeFilingOptions(
          {
            income: Number.isFinite(parsedIncome) ? parsedIncome : 0,
            outsideVolunteerScope: scope === "yes",
            notRequiredToFile: mustFile === "no",
            home,
          },
          { vita: vita.valueNumeric, irsFreeFile: irsFreeFile.valueNumeric },
        )
      : [];

  return (
    <div className="card tools-panel">
      <div>
        <h2>Can we prepare this return?</h2>
        <p className="hint">Use it at the front desk to send the client to the right free service.</p>
      </div>

      <ChoiceGroup
        legend="Does the return have any of these?"
        hint={
          <>
            Rental income, a business loss, many digital asset sales, or another topic your site
            cannot prepare. The Scope of Service chart in{" "}
            <External href="https://www.irs.gov/pub/irs-pdf/p4012.pdf">Pub. 4012</External> has the
            full list. Volunteers with the Military certification can prepare some rental income.
          </>
        }
        choices={[
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
        ]}
        value={scope}
        onChange={setScope}
      />

      {scope === "yes" && (
        <div className="tools-num-grid">
          <NumberField
            label="Household income for the year ($)"
            hint="Optional: narrows whether IRS Free File guided software applies."
            value={income}
            onChange={setIncome}
          />
        </div>
      )}

      {scope === "no" && (
        <>
          <div className="tools-num-grid">
            <NumberField label="Household income for the year ($)" value={income} onChange={setIncome} />
          </div>
          <ChoiceGroup
            legend="Does the client have to file a federal return?"
            choices={[
              { value: "yes", label: "Yes, or not sure" },
              { value: "no", label: "No" },
            ]}
            value={mustFile}
            onChange={setMustFile}
          />
          {mustFile === "no" && (
            <ChoiceGroup
              legend="Where does the client live?"
              choices={[
                { value: "colorado", label: "Colorado" },
                { value: "new-jersey", label: "New Jersey" },
                { value: "elsewhere", label: "Somewhere else" },
              ]}
              value={home}
              onChange={setHome}
            />
          )}
        </>
      )}

      <div role="status" aria-live="polite">
        {ready && figuresError && (
          <div className="alert alert-warn" role="alert" data-testid="status-triage-figures-error">
            <p>
              <strong>{figuresError.title}.</strong> {figuresError.message}
            </p>
            <button type="button" className="btn btn-outline" onClick={() => void figures.refetch()}>
              Retry
            </button>
          </div>
        )}
        {ready && !figuresError && !figures.data && <p>Loading income limits…</p>}
        {options.length > 0 && (
          <div className="check-result is-eligible">
            <div className="check-result-bar">
              <div className="check-result-title">
                <Compass size={20} aria-hidden="true" />
                <strong>{scope === "yes" ? "We cannot prepare this return" : "Free ways to file"}</strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton text={options.map((o) => `${o.name}: ${o.detail}`).join("\n")} />
                <StartOver
                  onClick={() => {
                    setIncome("");
                    setScope(null);
                    setMustFile(null);
                    setHome("elsewhere");
                  }}
                />
              </div>
            </div>
            <ul className="tools-options">
              {options.map((option) => (
                <li key={option.id}>
                  <strong>{option.href ? <External href={option.href}>{option.name}</External> : option.name}</strong>
                  <span>{option.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {vita && (
        <p className="hint">
          Source: <External href={vita.authorityUrl}>{vita.authorityCitation}</External>. Checked{" "}
          {formatDate(vita.verifiedOn)}.
        </p>
      )}
    </div>
  );
}

export function RefundDeadlineTool({ activeTaxYear }: { activeTaxYear: number }) {
  const [year, setYear] = useState<string | null>(null);
  const [extension, setExtension] = useState<"no" | "yes">("no");
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
  const result = year
    ? refundDeadline(Number(year), { activeTaxYear, hadExtension: extension === "yes", today })
    : null;

  return (
    <div className="card tools-panel">
      <div>
        <h2>Is it too late to claim an old refund?</h2>
        <p className="hint">
          For a client who never filed for an earlier year. The IRS keeps the refund after three
          years.
        </p>
      </div>

      <ChoiceGroup
        legend="Which tax year?"
        choices={priorTaxYears(activeTaxYear).map((value) => ({ value: String(value), label: String(value) }))}
        value={year}
        onChange={setYear}
      />
      <ChoiceGroup
        legend="Did the client get an extension for that year?"
        hint="They filed Form 4868 by the April deadline."
        choices={[
          { value: "no", label: "No, or not sure" },
          { value: "yes", label: "Yes" },
        ]}
        value={extension}
        onChange={setExtension}
      />

      <div role="status" aria-live="polite">
        {result && (
          <div className={`check-result ${result.isOpen ? "is-eligible" : "is-restricted"}`}>
            <div className="check-result-bar">
              <div className="check-result-title">
                <Clock size={20} aria-hidden="true" />
                <strong>
                  {result.isOpen
                    ? `File by ${formatDate(result.lastDay)}`
                    : `The deadline was ${formatDate(result.lastDay)}`}
                </strong>
              </div>
              <CopyNoteButton
                text={`${result.taxYear} refund: ${result.isOpen ? "file by" : "deadline was"} ${formatDate(result.lastDay)}. ${result.canEfile ? "Can be e-filed." : "Must be mailed."}`}
              />
            </div>
            <ul className="tools-options">
              {result.isOpen ? (
                <>
                  <li>
                    {result.daysLeft} {result.daysLeft === 1 ? "day" : "days"} left.
                    {result.fallsOnWeekend && " The last day falls on a weekend, so file before it."}
                  </li>
                  <li>
                    {result.canEfile
                      ? `The IRS takes ${result.taxYear} returns by e-file this season.`
                      : `The IRS no longer takes ${result.taxYear} returns by e-file. Print the return and send it by certified mail.`}
                  </li>
                  <li>
                    If a W-2 or 1099 is missing, the client can get a wage and income transcript from
                    their IRS online account or with Form 4506-T.
                  </li>
                </>
              ) : (
                <li>
                  The IRS cannot pay this refund. Ask about disaster relief, military service in a
                  combat zone, or a disability that kept the client from handling money, because
                  each can move the deadline.
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/filing/time-you-can-claim-a-credit-or-refund">IRS time limits for a refund</External> ·{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p4164.pdf">Pub. 4164, e-file years</External>
      </p>
    </div>
  );
}

export function UnbankedRefundTool() {
  const [accountStatus, setAccountStatus] = useState<AccountStatus | null>(null);
  const [splitRefund, setSplitRefund] = useState<"yes" | "no">("no");
  const [canOpen, setCanOpen] = useState<"yes" | "no">("yes");

  const plan = accountStatus
    ? routeUnbankedRefund({
        accountStatus,
        splitRefund,
        canOpenAccountBeforeFiling: canOpen,
      })
    : null;

  const reset = () => {
    setAccountStatus(null);
    setSplitRefund("no");
    setCanOpen("yes");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Unbanked refund and Form 8888 router</h2>
        <p className="hint">
          Pick a safe way to receive a refund without writing or entering any routing or bank
          account numbers here. Enter real banking details only inside the tax software.
        </p>
      </div>
      <ChoiceGroup
        legend="Does the filer have an account for direct deposit?"
        choices={[
          { value: "checking-savings", label: "Yes: checking or savings account" },
          { value: "prepaid-direct-deposit", label: "Yes: reloadable prepaid card" },
          { value: "none", label: "No bank account right now" },
        ]}
        value={accountStatus}
        onChange={setAccountStatus}
      />
      {accountStatus && (
        <ChoiceGroup
          legend="Do they want to split the refund across 2 or 3 accounts (Form 8888)?"
          choices={[
            { value: "no", label: "No, one deposit" },
            { value: "yes", label: "Yes, split it" },
          ]}
          value={splitRefund}
          onChange={setSplitRefund}
        />
      )}
      {accountStatus === "none" && (
        <ChoiceGroup
          legend="Can they open a low-fee account before filing?"
          choices={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No, need paper-check options" },
          ]}
          value={canOpen}
          onChange={setCanOpen}
        />
      )}
      <div role="status" aria-live="polite">
        {plan && (
          <div className="check-result is-eligible">
            <div className="check-result-title">
              <CheckCircle2 size={20} aria-hidden="true" />
              <strong>{plan.headline}</strong>
            </div>
            <ol>
              {plan.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <ul>
              {plan.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
            <div className="figures-row-actions">
              <CopyNoteButton
                text={[plan.headline, ...plan.steps.map((s, i) => `${i + 1}. ${s}`), ...plan.warnings].join("\n")}
                label="Copy plan"
              />
              <StartOver onClick={reset} />
            </div>
          </div>
        )}
      </div>
      <p className="hint">
        Resources:{" "}
        <External href="https://joinbankon.org/accounts/">Bank On certified accounts</External> ·{" "}
        <External href="https://www.irs.gov/forms-pubs/about-form-8888">IRS Form 8888</External> ·{" "}
        <Link href="/letters-and-rejects/?q=CP53E">Notice CP53E lookup</Link>
      </p>
    </div>
  );
}

export function IntakeQrSlipTool({ data }: { data: SiteShellData }) {
  const figures = useSiteFigures();
  const [flags, setFlags] = useState<IntakeSituationFlags>(EMPTY_INTAKE_FLAGS);
  const num = (key: string) =>
    figures.data?.parameters.find((p) => p.parameterKey === key && p.taxYear === data.activeTaxYear)
      ?.valueNumeric ?? undefined;
  const slip = buildIntakeQrSlip(flags, {
    taxYear: data.activeTaxYear,
    scheduleCExpenseLimit: num("vita_schedule_c_expense_limit"),
    militaryH1Cents: num("mileage_moving_first_half"),
    militaryH2Cents: num("mileage_moving_second_half"),
  });

  const toggle = (key: keyof IntakeSituationFlags) =>
    setFlags((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="card tools-panel">
      <div>
        <h2>Form 13614-C intake &amp; QR workpaper slip</h2>
        <p className="hint">
          Pick return situations to see the volunteer certification tier, documents to verify, and
          Quality Review checkpoints. Never add names, SSNs, or account numbers.
        </p>
      </div>
      <fieldset className="choice-group">
        <legend className="label">Return situations on Form 13614-C</legend>
        <ul className="reject-checklist">
          {(
            [
              ["standardWagesInterestSs", "Wages, interest, retirement, or Social Security (W-2, 1099-INT/R, SSA-1099)"],
              ["scheduleCGig", "Gig, rideshare, or self-employment income (Schedule C)"],
              ["capitalGainsBrokerage", "Stocks, brokerage sales, or capital gains (1099-B)"],
              ["hsaOrMarketplace1095A", "Marketplace health coverage (1095-A) or HSA (1099-SA)"],
              ["foreignStudent1040NR", "Foreign student or nonresident scholar (Form 1040-NR)"],
              ["militaryMoveOrCombat", "Military pay, combat zone, or PCS move"],
              ["claimingRefundableCreditsOrHoh", "Claiming EITC, CTC, AOTC, or Head of Household (Pub. 4012 interview check)"],
              ["itinOrMixedStatus", "ITIN / Form W-7 or mixed-status household (/prwora/ check)"],
              ["priorYearOrAmended", "Prior-year return or amendment (Form 1040-X)"],
            ] as const
          ).map(([key, label]) => (
            <li key={key}>
              <label>
                <input type="checkbox" checked={flags[key]} onChange={() => toggle(key)} />
                <span>{label}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="check-result is-eligible" role="status" aria-live="polite">
        <div className="check-result-title">
          <ClipboardCheck size={20} aria-hidden="true" />
          <strong>Required certification: {slip.certifications.join(", ")}</strong>
        </div>
        <h3>Documents to verify</h3>
        <ul>
          {slip.documentsNeeded.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <h3>Quality Review &amp; Pub. 4012 checkpoints</h3>
        <ul>
          {slip.qrCheckpoints.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="figures-row-actions">
          <CopyNoteButton text={slip.workpaperText} label="Copy zero-PII slip" />
          <StartOver onClick={() => setFlags(EMPTY_INTAKE_FLAGS)} />
        </div>
      </div>
      <p className="hint">
        Related: <Link href="/handouts/quality-review-checklist/">Printable QR checklist</Link> ·{" "}
        <Link href="/handouts/prwora-greeter-card-en-es/">Bilingual EN/ES greeter card</Link>
      </p>
    </div>
  );
}

const QR_GROUPS: readonly QrGroup[] = [
  "Intake and ID",
  "Return accuracy",
  "Filing and handoff",
];

export function QualityReviewRunnerTool() {
  const [statuses, setStatuses] = useState<QrStatuses>(() => emptyQrStatuses());
  const summary = summarizeQr(statuses);

  const setItemStatus = (id: string, status: QrCheckStatus) =>
    setStatuses((prev) => ({
      ...prev,
      [id]: prev[id] === status ? "pending" : status,
    }));

  return (
    <div className="card tools-panel">
      <div>
        <h2>Form 6729-C quality review checklist runner</h2>
        <p className="hint">
          Walk through all 18 IRS Pub. 5838 / Form 6729-C quality review items before taxpayer
          signature. Nothing entered is saved or sent. Never add client names, SSNs, ITINs, or bank
          numbers.
        </p>
      </div>

      <div className="figures-row-actions">
        <CopyNoteButton text={summary.workpaperNote} label="Copy zero-PII QR note" />
        <StartOver onClick={() => setStatuses(emptyQrStatuses())} />
      </div>

      <div className={`check-result ${summary.readyToSign ? "is-eligible" : "is-restricted"}`} role="status" aria-live="polite">
        <div className="check-result-title">
          {summary.readyToSign ? (
            <CheckCircle2 size={20} aria-hidden="true" />
          ) : (
            <ShieldCheck size={20} aria-hidden="true" />
          )}
          <strong>
            {summary.readyToSign
              ? "Ready for taxpayer signature"
              : `${summary.pending} pending, ${summary.needsFix} needs fix`}
          </strong>
        </div>
        <p className="check-result-text">
          Pass: {summary.passed} of {summary.total} | Needs fix: {summary.needsFix} | N/A:{" "}
          {summary.notApplicable} | Pending: {summary.pending}
        </p>
        {summary.fixItems.length > 0 && (
          <ul>
            {summary.fixItems.map((item) => (
              <li key={item.id}>
                #{item.number}: {item.label}
              </li>
            ))}
          </ul>
        )}
      </div>

      {QR_GROUPS.map((group) => (
        <section className="qr-group" key={group} aria-labelledby={`qr-group-${group.toLowerCase().replace(/\s+/g, "-")}`}>
          <h3 id={`qr-group-${group.toLowerCase().replace(/\s+/g, "-")}`}>{group}</h3>
          <ul className="qr-item-list">
            {QR_ITEMS.filter((item) => item.group === group).map((item) => {
              const current = statuses[item.id] ?? "pending";
              return (
                <li className="qr-item-row" key={item.id}>
                  <span className="qr-item-label">
                    <strong>#{item.number}.</strong> {item.label}
                  </span>
                  <div className="qr-status-group" role="group" aria-label={`Status for item ${item.number}`}>
                    {(
                      [
                        ["pass", "Pass"],
                        ["fix", "Needs fix"],
                        ["na", "N/A"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`chip ${current === value ? "is-active" : ""}`}
                        aria-pressed={current === value}
                        onClick={() => setItemStatus(item.id, value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="hint">
        Source:{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p5838.pdf">IRS Pub. 5838</External> ·{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/f6729c.pdf">IRS Form 6729-C</External> ·{" "}
        <Link href="/handouts/quality-review-checklist/">Printable QR checklist</Link>
      </p>
    </div>
  );
}

export function FilingStatusTreeTool() {
  const [input, setInput] = useState<FilingStatusInput>(EMPTY_FILING_STATUS_INPUT);
  const yesNo = [
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
  ] as const;

  const setField = <K extends keyof FilingStatusInput>(key: K, value: FilingStatusInput[K]) =>
    setInput((prev) => ({ ...prev, [key]: value }));

  const result = determineFilingStatus(input);
  const showMarriedHoh =
    input.marriedAtYearEnd === "yes" &&
    input.fileJointly === "no" &&
    (input.livedApartLast6Months === "yes" || input.spouseIsNonresidentAlien === "yes");
  const showQssChild =
    input.marriedAtYearEnd === "no" && input.spouseDiedInPrior2Years === "yes";
  const showHomeCost =
    (showMarriedHoh && input.hasHohQualifyingPerson === "yes") ||
    (showQssChild && input.hasQualifyingChildDependentForQss === "yes") ||
    (input.marriedAtYearEnd === "no" &&
      input.spouseDiedInPrior2Years !== null &&
      !(showQssChild && input.hasQualifyingChildDependentForQss === "yes") &&
      input.hasHohQualifyingPerson === "yes");
  const showUnmarriedHoh =
    input.marriedAtYearEnd === "no" &&
    input.spouseDiedInPrior2Years !== null &&
    (input.spouseDiedInPrior2Years === "no" ||
      input.hasQualifyingChildDependentForQss === "no" ||
      (input.hasQualifyingChildDependentForQss === "yes" && input.paidOverHalfHomeCost === "no"));

  return (
    <div className="card tools-panel">
      <div>
        <h2>Filing status decision tree (Pub. 4012 Tab B)</h2>
        <p className="hint">
          Answer a few yes or no questions to pick the best filing status. No names or personal IDs
          are collected.
        </p>
      </div>

      <ChoiceGroup
        legend="Was the filer legally married on December 31 of the tax year?"
        hint="Select Yes if the filer's spouse died during the tax year and the filer did not remarry before December 31 (IRS Pub. 501 considers them married for the year of death)."
        choices={yesNo}
        value={input.marriedAtYearEnd}
        onChange={(value) =>
          setInput({
            ...EMPTY_FILING_STATUS_INPUT,
            marriedAtYearEnd: value,
          })
        }
      />

      {input.marriedAtYearEnd === "yes" && (
        <>
          <ChoiceGroup
            legend="Are both spouses filing a joint return?"
            choices={yesNo}
            value={input.fileJointly}
            onChange={(value) => setField("fileJointly", value)}
          />
          {input.fileJointly === "no" && (
            <>
              <ChoiceGroup
                legend="Did the spouses live apart for all of the last 6 months of the year?"
                choices={yesNo}
                value={input.livedApartLast6Months}
                onChange={(value) => setField("livedApartLast6Months", value)}
              />
              <ChoiceGroup
                legend="Was the spouse a nonresident alien at any time during the year?"
                choices={yesNo}
                value={input.spouseIsNonresidentAlien}
                onChange={(value) => setField("spouseIsNonresidentAlien", value)}
              />
            </>
          )}
          {showMarriedHoh && (
            <ChoiceGroup
              legend="Did the filer have a qualifying person living in the home over half the year?"
              hint="If considered unmarried by living apart, it must be a child, stepchild, or foster child."
              choices={yesNo}
              value={input.hasHohQualifyingPerson}
              onChange={(value) => setField("hasHohQualifyingPerson", value)}
            />
          )}
        </>
      )}

      {input.marriedAtYearEnd === "no" && (
        <>
          <ChoiceGroup
            legend="Did the filer's spouse die in one of the prior 2 tax years (and the filer did not remarry)?"
            choices={yesNo}
            value={input.spouseDiedInPrior2Years}
            onChange={(value) => setField("spouseDiedInPrior2Years", value)}
          />
          {showQssChild && (
            <ChoiceGroup
              legend="Does the filer have a qualifying child or stepchild living at home all year?"
              choices={yesNo}
              value={input.hasQualifyingChildDependentForQss}
              onChange={(value) => setField("hasQualifyingChildDependentForQss", value)}
            />
          )}
          {showUnmarriedHoh && (
            <ChoiceGroup
              legend="Does the filer have a qualifying person for Head of Household?"
              hint="Includes a qualifying child, or certain relatives (a qualifying parent can live elsewhere if the filer paid over half of the parent's home cost)."
              choices={yesNo}
              value={input.hasHohQualifyingPerson}
              onChange={(value) => setField("hasHohQualifyingPerson", value)}
            />
          )}
        </>
      )}

      {showHomeCost && (
        <ChoiceGroup
          legend="Did the filer pay more than half the cost of keeping up the home for the year?"
          choices={yesNo}
          value={input.paidOverHalfHomeCost}
          onChange={(value) => setField("paidOverHalfHomeCost", value)}
        />
      )}

      <div role="status" aria-live="polite">
        {result && (
          <div className="check-result is-eligible">
            <div className="check-result-bar">
              <div className="check-result-title">
                <GitBranch size={20} aria-hidden="true" />
                <strong>{result.status}</strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton text={result.workpaperNote} label="Copy note" />
                <StartOver onClick={() => setInput(EMPTY_FILING_STATUS_INPUT)} />
              </div>
            </div>
            <p className="check-result-text">{result.reason}</p>
            <ul>
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="hint">
        Source:{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p4012.pdf">
          IRS Pub. 4012 (Tab B)
        </External>{" "}
        · <External href="https://www.irs.gov/pub/irs-pdf/p501.pdf">IRS Pub. 501</External>
      </p>
    </div>
  );
}
