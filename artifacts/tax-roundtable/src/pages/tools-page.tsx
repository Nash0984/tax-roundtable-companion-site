import { useId, useState } from "react";
import {
  AlertCircle,
  Baby,
  BookOpen,
  Briefcase,
  Calculator,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  FileSpreadsheet,
  GitBranch,
  Globe2,
  HeartPulse,
  Landmark,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import {
  Breadcrumbs,
  External,
  PrepReferenceSubnav,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import {
  formatApiError,
  formatDate,
  useSiteFigures,
  useTippedOccupations,
  type SiteShellData,
} from "@/lib/site-data";
import {
  containsPersonalDetails,
  TAXPAYER_ID_SEARCH_MESSAGE,
} from "@/privacy/find-taxpayer-id-numbers";
import {
  DEFAULT_ACA_PAYBACK_PARAMS_2026,
  evaluateAcaPayback,
  type HsaCoverage,
} from "@/tools/aca-payback-check";
import {
  EMPTY_DEPENDENT_ANSWERS,
  evaluateDependent,
  isQualifyingChildRuledOut,
  prerequisitesPassed,
  type ChildAgeAnswer,
  type DependentAnswers,
  type JointReturnAnswer,
  type RelativeSupportAnswer,
  type YesNo,
} from "@/tools/dependent-qualifier";
import {
  DEFAULT_EDUCATION_PARAMS_2026,
  estimateEducationCredits,
  parseDollarRange,
  type EducationFilingStatus,
} from "@/tools/education-credits";
import {
  determineFilingStatus,
  EMPTY_FILING_STATUS_INPUT,
  type FilingStatusInput,
} from "@/tools/filing-status-tree";
import { freeFilingOptions, type FilingQuestions } from "@/tools/free-filing-options";
import {
  DEFAULT_SCHEDULE_C_PARAMS_2026,
  evaluateScheduleC,
  type ScheduleCOutOfScopeFlags,
} from "@/tools/gig-schedule-c";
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
import { schedule1ADeductions, type Schedule1AFilingStatus } from "@/tools/schedule-1a-deductions";
import {
  calculateSimplifiedMethod,
  type AnnuityPlanType,
  type AnnuityStartPeriod,
} from "@/tools/simplified-method";
import {
  DEFAULT_SS_TAX_PARAMS_2026,
  estimateSocialSecurityTaxable,
  type SsFilingStatus,
} from "@/tools/social-security-tax";
import { substantialPresence } from "@/tools/substantial-presence";
import {
  filterTippedOccupations,
  tippedOccupationCategories,
} from "@/tools/tipped-occupations";
import { typedNumber } from "@/tools/typed-number";
import {
  routeUnbankedRefund,
  type AccountStatus,
} from "@/tools/unbanked-refund-router";
import { cleanVin, vinProblem } from "@/tools/vin";
import { calculateW4Step3 } from "@/tools/w4-step3-credits";

type ToolTab =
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
  | "ss-tax";

interface VinDecodeApiResponse {
  vin: string;
  make: string;
  model: string;
  modelYear: string;
  plantCountry: string;
  plantCity: string;
  plantState: string;
  isUsAssembled: boolean;
  error?: string;
}

const dollars = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
const currencyCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const cents = (value: number) => currencyCents.format(value);

function NumberField({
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

function StartOver({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="figures-action-btn" onClick={onClick}>
      <RotateCcw size={14} aria-hidden="true" />
      <span>Start over</span>
    </button>
  );
}

function VinDecoderTool() {
  const [vinInput, setVinInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VinDecodeApiResponse | null>(null);

  async function handleDecode(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = cleanVin(vinInput);
    const problem = vinProblem(cleaned);
    if (problem) {
      setError(problem);
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/tools/vin-decode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin: cleaned }),
      });
      const data = (await res.json()) as VinDecodeApiResponse;
      if (!res.ok) {
        setError(data.error ?? "Unable to decode VIN.");
        setResult(null);
      } else {
        setResult(data);
      }
    } catch {
      setError("Could not reach the VIN decoder service.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card tools-panel">
      <div className="tools-panel-head">
        <div>
          <h2>Was the car assembled in the United States?</h2>
          <p className="hint">
            The car loan interest deduction is only for a new vehicle with final assembly in the
            United States, bought for personal use with a loan made after December 31, 2024. The
            vehicle identification number (VIN) is sent to the federal vehicle database. Do not
            enter anything else about the client.
          </p>
        </div>
      </div>

      <form className="tools-vin-form" onSubmit={handleDecode}>
        <label htmlFor="vin-input" className="tools-sublabel tools-vin-label">
          VIN (17 letters and numbers)
        </label>
        <input
          id="vin-input"
          type="text"
          maxLength={30}
          aria-describedby="vin-where"
          autoComplete="off"
          value={vinInput}
          onChange={(e) => setVinInput(e.target.value.toUpperCase())}
          className="tools-input"
        />
        <button type="submit" className="btn" disabled={loading}>
          {loading ? "Checking…" : "Check VIN"}
        </button>
      </form>

      <p className="hint" id="vin-where">
        Find it on the loan papers, the registration, or the driver's side of the dashboard.
      </p>

      {error && (
        <div className="check-result is-restricted" role="alert">
          <div className="check-result-title">
            <AlertCircle size={18} aria-hidden="true" />
            <strong>{error}</strong>
          </div>
        </div>
      )}

      {result && (
        <div
          className={`check-result ${result.isUsAssembled ? "is-eligible" : "is-restricted"}`}
          role="status"
          aria-live="polite"
        >
          <div className="check-result-bar">
            <div className="check-result-title">
              {result.isUsAssembled ? (
                <CheckCircle2 size={20} aria-hidden="true" />
              ) : (
                <AlertCircle size={20} aria-hidden="true" />
              )}
              <strong>
                {result.modelYear || "Vehicle"} {result.make || ""} {result.model || ""}
              </strong>
            </div>
            <span className={`check-pill ${result.isUsAssembled ? "is-ok" : "is-no"}`}>
              {result.isUsAssembled ? "Assembled in the U.S." : result.plantCountry ? "Assembled elsewhere" : "Not reported"}
            </span>
          </div>
          <p className="check-result-text">
            Plant location:{" "}
            <strong>
              {[result.plantCity, result.plantState, result.plantCountry]
                .filter(Boolean)
                .join(", ") || "Not reported by NHTSA"}
            </strong>
            .{" "}
            {result.isUsAssembled
              ? "The car meets the assembly rule. Check the other rules in the guide."
              : result.plantCountry
                ? "The interest on this car's loan is not deductible."
                : "The database does not say where this car was assembled. Look at the label on the driver's door frame or ask the dealer."}
          </p>
        </div>
      )}

      <p className="hint">
        Source:{" "}
        <External href="https://vpic.nhtsa.dot.gov/decoder/">NHTSA VIN decoder</External> ·{" "}
        <Link href="/guides/working-families-tax-cuts-schedule-1a/">Guide to these deductions</Link>
      </p>
    </div>
  );
}

function SubstantialPresenceTool({ taxYear }: { taxYear: number }) {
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
                ? "Exempt days do not count. The client also files Form 8843. Only a volunteer with the Foreign Student certification can prepare this return."
                : counted.under31Days
                  ? `The client was here fewer than 31 days in ${taxYear}. Only a volunteer with the Foreign Student certification can prepare this return.`
                  : resident
                    ? `The count is ${counted.countedDays.toFixed(1)} days, and 183 meets the test. A tax treaty or a closer connection to another country can change this.`
                    : `The count is ${counted.countedDays.toFixed(1)} days, under the 183 that meet the test. Only a volunteer with the Foreign Student certification can prepare this return.`}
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

function Schedule1AEstimator({
  taxYear,
  onSelectTab,
}: {
  taxYear: number;
  onSelectTab: (tab: ToolTab) => void;
}) {
  const blank = { modifiedAgi: "", tips: "", overtimePremium: "", carLoanInterest: "" };
  const [filingStatus, setFilingStatus] = useState<Schedule1AFilingStatus | null>(null);
  const [entries, setEntries] = useState(blank);
  const [peopleAge65, setPeopleAge65] = useState<"0" | "1" | "2">("0");
  const [timeAndAHalf, setTimeAndAHalf] = useState("");
  const enter = (key: keyof typeof blank) => (value: string) =>
    setEntries((current) => ({ ...current, [key]: value }));

  const ready = filingStatus !== null && Number.isFinite(parseFloat(entries.modifiedAgi));
  const result = schedule1ADeductions({
    filingStatus: filingStatus ?? "single",
    modifiedAgi: Number(entries.modifiedAgi),
    tips: Number(entries.tips),
    overtimePremium: Number(entries.overtimePremium),
    carLoanInterest: Number(entries.carLoanInterest),
    peopleAge65: Number(peopleAge65),
  });
  const rows: [string, number][] = [
    ["Tips", result.tips],
    ["Overtime", result.overtime],
    ["Car loan interest", result.carLoanInterest],
    ["Age 65 or older", result.seniors],
  ];
  const premium = Math.round(Math.max(0, Number(timeAndAHalf) || 0) / 3);

  return (
    <div className="card tools-panel">
      <div>
        <h2>Tips, overtime, car loan and age 65 deductions</h2>
        <p className="hint">
          An estimate of Schedule 1-A for {taxYear}. The client can take these with the standard
          deduction or with itemized deductions. TaxSlayer has the final amount.
        </p>
      </div>

      <ChoiceGroup
        legend="Filing status"
        choices={[
          { value: "single", label: "Single, head of household or surviving spouse" },
          { value: "joint", label: "Married filing jointly" },
          { value: "separate", label: "Married filing separately" },
        ]}
        value={filingStatus}
        onChange={(next) => {
          setFilingStatus(next);
          if (next !== "joint" && peopleAge65 === "2") setPeopleAge65("1");
        }}
      />

      <div className="tools-num-grid">
        <NumberField label="Adjusted gross income ($)" hint="Form 1040, line 11b" value={entries.modifiedAgi} onChange={enter("modifiedAgi")} />
        <NumberField label="Qualified tips ($)" hint="W-2 box 12, code TP" value={entries.tips} onChange={enter("tips")} />
        <NumberField label="Overtime premium ($)" hint="W-2 box 12, code TT" value={entries.overtimePremium} onChange={enter("overtimePremium")} />
        <NumberField label="Car loan interest ($)" hint="New car assembled in the U.S." value={entries.carLoanInterest} onChange={enter("carLoanInterest")} />
      </div>

      <ChoiceGroup
        legend={`Filers born before January 2, ${taxYear - 64}`}
        choices={
          filingStatus === "joint"
            ? [
                { value: "0", label: "None" },
                { value: "1", label: "One spouse" },
                { value: "2", label: "Both spouses" },
              ]
            : [
                { value: "0", label: "No" },
                { value: "1", label: "Yes" },
              ]
        }
        value={peopleAge65}
        onChange={setPeopleAge65}
      />

      <details className="check-disclosure">
        <summary>
          <Calculator size={14} aria-hidden="true" /> Work out the overtime premium from a pay stub
        </summary>
        <div className="tools-num-grid">
          <NumberField
            label="Total time-and-a-half pay ($)"
            hint="Only the extra half is deductible, which is one third of this total."
            value={timeAndAHalf}
            onChange={setTimeAndAHalf}
          />
          <div className="tools-field-action">
            <button
              type="button"
              className="btn btn-outline"
              disabled={premium <= 0}
              onClick={() => enter("overtimePremium")(String(premium))}
            >
              Use {dollars(premium)}
            </button>
          </div>
        </div>
      </details>

      <div role="status" aria-live="polite">
        {ready && (
          <div className="check-result is-eligible">
            <div className="check-result-bar">
              <div className="check-result-title">
                <Calculator size={20} aria-hidden="true" />
                <strong>Estimated deductions: {dollars(result.total)}</strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton
                  text={[
                    `Schedule 1-A estimate, tax year ${taxYear}: ${dollars(result.total)}`,
                    ...rows.map(([name, value]) => `${name}: ${dollars(value)}`),
                  ].join("\n")}
                />
                <StartOver
                  onClick={() => {
                    setFilingStatus(null);
                    setEntries(blank);
                    setPeopleAge65("0");
                    setTimeAndAHalf("");
                  }}
                />
              </div>
            </div>
            <dl className="tools-breakdown">
              {rows.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{dollars(value)}</dd>
                </div>
              ))}
            </dl>
            <p className="check-result-text">
              {filingStatus === "separate"
                ? "A married client must file jointly to deduct tips or overtime, or to take the age 65 deduction."
                : "Each person who had the tips or overtime, or who is 65 or older, needs a valid Social Security number."}
            </p>
          </div>
        )}
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/pub/irs-pdf/f1040s1a.pdf">IRS Schedule 1-A</External> ·{" "}
        <Link href="/guides/working-families-tax-cuts-schedule-1a/">Guide to these deductions</Link> ·{" "}
        <button
          type="button"
          className="link-button"
          onClick={() => onSelectTab("tipped-jobs")}
        >
          Check which jobs qualify for tips (TTOC)
        </button>
      </p>
    </div>
  );
}

function ChildAccountTool() {
  const [born, setBorn] = useState<"2025-2028" | "under-18" | "adult" | null>(null);
  const [citizen, setCitizen] = useState<"yes" | "no" | null>(null);
  const [ssn, setSsn] = useState<"yes" | "no" | null>(null);

  const yesNo = [
    { value: "yes", label: "Yes" },
    { value: "no", label: "No" },
  ] as const;
  const canOpen = (born === "2025-2028" || born === "under-18") && ssn === "yes";
  const getsDeposit = canOpen && born === "2025-2028" && citizen === "yes";
  const ready = born === "adult" || ssn === "no" || (canOpen && (born === "under-18" || citizen !== null));

  return (
    <div className="card tools-panel">
      <div>
        <h2>Can this child get a savings account and $1,000?</h2>
        <p className="hint">
          Form 4547 opens a Trump Account, a savings account for a child under 18. The Treasury adds
          $1,000 for some children.
        </p>
      </div>

      <ChoiceGroup
        legend="When was the child born?"
        choices={[
          { value: "2025-2028", label: "2025 to 2028" },
          { value: "under-18", label: "Before 2025, and under 18" },
          { value: "adult", label: "18 or older" },
        ]}
        value={born}
        onChange={setBorn}
      />
      <ChoiceGroup legend="Does the child have a Social Security number?" choices={yesNo} value={ssn} onChange={setSsn} />
      {born === "2025-2028" && (
        <ChoiceGroup legend="Is the child a U.S. citizen?" choices={yesNo} value={citizen} onChange={setCitizen} />
      )}

      <div role="status" aria-live="polite">
        {ready && (
          <div className={`check-result ${canOpen ? "is-eligible" : "is-restricted"}`}>
            <div className="check-result-title">
              {canOpen ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}
              <strong>
                {getsDeposit
                  ? "Yes: an account and the $1,000 deposit"
                  : canOpen
                    ? "An account, without the $1,000 deposit"
                    : "Not eligible for an account"}
              </strong>
            </div>
            <p className="check-result-text">
              {getsDeposit
                ? "File Form 4547 and complete Part III to ask for the deposit."
                : canOpen
                  ? "File Form 4547. The deposit is only for U.S. citizen children born from 2025 to 2028."
                  : "The child must be under 18 and have a Social Security number before the form is filed."}
            </p>
          </div>
        )}
      </div>

      <div className="alert alert-info">
        <p>
          <strong>Public benefits &amp; disability planning:</strong> Under{" "}
          <External href="https://secure.ssa.gov/apps10/poms.nsf/lnx/0501120250">
            SSA POMS SI 01120.250
          </External>
          , families receiving SSI or means-tested Medicaid should check how restricted accounts
          and distributions at age 18 affect resource limits. For eligible children with
          disabilities, ask a benefits navigator about the Age-17 ABLE account rollover option
          (IRC &sect; 529A / &sect; 530A). Separately, under 26 U.S.C. &sect; 6409, federal tax
          refunds remain excluded from income for SNAP and Medicaid.
        </p>
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/instructions/i4547">IRS instructions for Form 4547</External>{" "}
        ·{" "}
        <External href="https://secure.ssa.gov/apps10/poms.nsf/lnx/0501120250">
          SSA POMS SI 01120.250
        </External>{" "}
        · <Link href="/handouts/tax-refund-and-benefits/">Handout: refunds and public benefits</Link>
      </p>
    </div>
  );
}

function FreeFilingTool({ data }: { data: SiteShellData }) {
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

  const ready = scope === "yes" || (scope === "no" && Number.isFinite(parseFloat(income)) && mustFile !== null);
  const options =
    ready && vita?.valueNumeric && irsFreeFile?.valueNumeric
      ? freeFilingOptions(
          {
            income: Number(income),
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

function RefundDeadlineTool({ activeTaxYear }: { activeTaxYear: number }) {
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

function DependentQualifierTool({ data }: { data: SiteShellData }) {
  const figures = useSiteFigures();
  const [answers, setAnswers] = useState<DependentAnswers>(EMPTY_DEPENDENT_ANSWERS);
  const [grossIncomeInput, setGrossIncomeInput] = useState("");

  const paramFor = (key: string) =>
    figures.data?.parameters.find((p) => p.parameterKey === key && p.taxYear === data.activeTaxYear);
  const qrLimitParam = paramFor("qualifying_relative_gross_income_limit");
  const ctcParam = paramFor("child_tax_credit_max");
  const odcParam = paramFor("credit_for_other_dependents_max");
  const figuresError = figures.error && !figures.data ? formatApiError(figures.error, "bootstrap") : null;

  const setField = <K extends keyof DependentAnswers>(key: K, value: DependentAnswers[K]) =>
    setAnswers((current) => ({ ...current, [key]: value }));

  const parsedIncome =
    grossIncomeInput.trim() !== "" && Number.isFinite(parseFloat(grossIncomeInput))
      ? Number(grossIncomeInput)
      : null;

  const effectiveAnswers: DependentAnswers = {
    ...answers,
    grossIncome: parsedIncome,
  };

  const prereqsOk = prerequisitesPassed(effectiveAnswers);
  const childRuledOut = prereqsOk && isQualifyingChildRuledOut(effectiveAnswers);
  const needsFiguresNow =
    childRuledOut &&
    effectiveAnswers.isQualifyingChildOfAnother === "no" &&
    effectiveAnswers.meetsRelativeOrHousehold === "yes";

  const qrLimit = qrLimitParam?.valueNumeric;
  const result =
    typeof qrLimit === "number"
      ? evaluateDependent(effectiveAnswers, {
          taxYear: data.activeTaxYear,
          qualifyingRelativeGrossIncomeLimit: qrLimit,
          childTaxCreditMax: ctcParam?.valueNumeric ?? undefined,
          creditForOtherDependentsMax: odcParam?.valueNumeric ?? undefined,
        })
      : null;

  const missingQrLimitAfterLoad =
    needsFiguresNow && figures.data && !figuresError && typeof qrLimit !== "number";

  const reset = () => {
    setAnswers(EMPTY_DEPENDENT_ANSWERS);
    setGrossIncomeInput("");
  };

  const pillClass =
    result?.status === "qualifying-child" || result?.status === "qualifying-relative"
      ? "is-ok"
      : result?.status === "needs-tie-breaker"
        ? "is-warn"
        : "is-no";
  const pillText =
    result?.status === "qualifying-child"
      ? "Qualifying child"
      : result?.status === "qualifying-relative"
        ? "Qualifying relative"
        : result?.status === "needs-tie-breaker"
          ? "Tie-breaker needed"
          : "Not a dependent";

  return (
    <div className="card tools-panel">
      <div>
        <h2>Can they claim a dependent?</h2>
        <p className="hint">
          Walks through the Pub. 4012 Tab C qualifying child and qualifying relative tests for tax
          year {data.activeTaxYear}. Nothing entered here leaves your browser.
        </p>
      </div>

      {figuresError && (
        <div className="alert alert-warn" role="alert" data-testid="status-dependent-figures-error">
          <p>
            <strong>{figuresError.title}.</strong> {figuresError.message}
          </p>
          <button type="button" className="btn btn-outline" onClick={() => void figures.refetch()}>
            Retry
          </button>
        </div>
      )}

      <ChoiceGroup<YesNo>
        legend="Can the taxpayer (or spouse on a joint return) be claimed as a dependent on someone else's return?"
        choices={[
          { value: "no", label: "No" },
          { value: "yes", label: "Yes" },
        ]}
        value={answers.canFilerBeClaimed}
        onChange={(value) => setField("canFilerBeClaimed", value)}
      />

      {answers.canFilerBeClaimed === "no" && (
        <ChoiceGroup<JointReturnAnswer>
          legend="Is the person married and filing a joint return?"
          choices={[
            { value: "no", label: "No, or not married" },
            { value: "refund-only", label: "Yes, only to get a refund of withheld or estimated tax" },
            { value: "yes", label: "Yes, filing jointly to claim credits or owe tax" },
          ]}
          value={answers.personFiledJointReturn}
          onChange={(value) => setField("personFiledJointReturn", value)}
        />
      )}

      {answers.canFilerBeClaimed === "no" &&
        (answers.personFiledJointReturn === "no" || answers.personFiledJointReturn === "refund-only") && (
          <ChoiceGroup<YesNo>
            legend="Is the person a U.S. citizen, U.S. resident alien, U.S. national, or resident of Canada or Mexico?"
            choices={[
              { value: "yes", label: "Yes" },
              { value: "no", label: "No" },
            ]}
            value={answers.personCitizenOrResident}
            onChange={(value) => setField("personCitizenOrResident", value)}
          />
        )}

      {prereqsOk && (
        <ChoiceGroup<YesNo>
          legend="Is the person the filer's child, stepchild, foster child, sibling, half-sibling, stepsibling, or a descendant of any of them?"
          choices={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
          value={answers.meetsChildRelationship}
          onChange={(value) => setField("meetsChildRelationship", value)}
        />
      )}

      {prereqsOk && answers.meetsChildRelationship === "yes" && (
        <>
          <ChoiceGroup<ChildAgeAnswer>
            legend={`What is the person's age at the end of ${data.activeTaxYear}?`}
            choices={[
              { value: "under-17", label: "Under 17" },
              { value: "17-or-18", label: "17 or 18" },
              { value: "student-under-24", label: "Full-time student under 24 (5+ months)" },
              { value: "disabled", label: "Permanently and totally disabled (any age)" },
              { value: "no", label: "None of the above" },
            ]}
            value={answers.meetsChildAge}
            onChange={(value) => setField("meetsChildAge", value)}
          />

          {answers.meetsChildAge !== null && answers.meetsChildAge !== "no" && (
            <ChoiceGroup<YesNo>
              legend="Did the person live with the filer for more than half the year?"
              hint="Temporary absences for school, medical care, vacation, or military service count as time lived together."
              choices={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              value={answers.livedWithFilerOverHalfYear}
              onChange={(value) => setField("livedWithFilerOverHalfYear", value)}
            />
          )}

          {answers.meetsChildAge !== null &&
            answers.meetsChildAge !== "no" &&
            answers.livedWithFilerOverHalfYear === "yes" && (
              <ChoiceGroup<YesNo>
                legend="Did the person provide more than half of their own support?"
                choices={[
                  { value: "no", label: "No" },
                  { value: "yes", label: "Yes" },
                ]}
                value={answers.childProvidedOwnSupport}
                onChange={(value) => setField("childProvidedOwnSupport", value)}
              />
            )}

          {!childRuledOut &&
            answers.meetsChildAge !== null &&
            answers.livedWithFilerOverHalfYear === "yes" &&
            answers.childProvidedOwnSupport === "no" && (
              <ChoiceGroup<YesNo>
                legend="Can more than one person claim this child as a qualifying child?"
                choices={[
                  { value: "no", label: "No" },
                  { value: "yes", label: "Yes" },
                ]}
                value={answers.multiplePeopleCanClaimChild}
                onChange={(value) => setField("multiplePeopleCanClaimChild", value)}
              />
            )}
        </>
      )}

      {childRuledOut && (
        <>
          <ChoiceGroup<YesNo>
            legend="Is the person another taxpayer's qualifying child?"
            choices={[
              { value: "no", label: "No" },
              { value: "yes", label: "Yes" },
            ]}
            value={answers.isQualifyingChildOfAnother}
            onChange={(value) => setField("isQualifyingChildOfAnother", value)}
          />

          {answers.isQualifyingChildOfAnother === "no" && (
            <ChoiceGroup<YesNo>
              legend="Is the person a listed relative, or did they live with the filer all year as a member of the household?"
              hint="Listed relatives include parents, grandparents, aunts, uncles, nieces, nephews, siblings, and in-laws even if they did not live with the filer."
              choices={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              value={answers.meetsRelativeOrHousehold}
              onChange={(value) => setField("meetsRelativeOrHousehold", value)}
            />
          )}

          {needsFiguresNow && (
            <div className="tools-num-grid">
              <NumberField
                label="Person's gross income for the year ($)"
                hint={
                  typeof qrLimit === "number"
                    ? `Must be less than ${dollars(qrLimit)} for tax year ${data.activeTaxYear} (taxable income only).`
                    : "Taxable gross income only (loading active year limit…)."
                }
                value={grossIncomeInput}
                onChange={setGrossIncomeInput}
              />
            </div>
          )}

          {needsFiguresNow &&
            parsedIncome !== null &&
            typeof qrLimit === "number" &&
            parsedIncome < qrLimit && (
              <ChoiceGroup<RelativeSupportAnswer>
                legend="Did the filer provide more than half of the person's total support?"
                choices={[
                  { value: "yes", label: "Yes, more than half" },
                  { value: "multiple-support", label: "No, but a multiple support agreement applies (Form 2120)" },
                  { value: "no", label: "No" },
                ]}
                value={answers.filerProvidedOverHalfSupport}
                onChange={(value) => setField("filerProvidedOverHalfSupport", value)}
              />
            )}
        </>
      )}

      <div role="status" aria-live="polite">
        {missingQrLimitAfterLoad && (
          <div className="alert alert-warn" role="alert">
            <p>
              <strong>Income limit unavailable.</strong> The {data.activeTaxYear} qualifying
              relative gross income limit is missing from the site database.
            </p>
          </div>
        )}
        {needsFiguresNow && !figures.data && !figuresError && <p>Loading income limits…</p>}
        {result && (
          <div
            className={`check-result ${
              result.status === "qualifying-child" || result.status === "qualifying-relative"
                ? "is-eligible"
                : "is-restricted"
            }`}
          >
            <div className="check-result-bar">
              <div className="check-result-title">
                {result.status === "qualifying-child" || result.status === "qualifying-relative" ? (
                  <CheckCircle2 size={20} aria-hidden="true" />
                ) : (
                  <AlertCircle size={20} aria-hidden="true" />
                )}
                <strong>{result.headline}</strong>
              </div>
              <div className="figures-row-actions">
                <span className={`check-pill ${pillClass}`}>{pillText}</span>
                <CopyNoteButton
                  text={[
                    `Dependent check (${data.activeTaxYear}): ${result.headline}`,
                    result.summary,
                    result.creditNote,
                    ...result.notes,
                  ]
                    .filter(Boolean)
                    .join("\n")}
                />
                <StartOver onClick={reset} />
              </div>
            </div>
            <p className="check-result-text">{result.summary}</p>
            {result.creditNote && <p className="check-result-text">{result.creditNote}</p>}
            {result.notes.length > 0 && (
              <ul className="tools-options">
                {result.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/publications/p501">IRS Pub. 501</External> ·{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p4012.pdf">Pub. 4012, Tab C</External> ·{" "}
        <Link href="/guides/qualifying-relative-gross-income-test/">
          Qualifying relative income limit guide
        </Link>{" "}
        · <Link href="/prwora/">Refundable credits check</Link>
        {qrLimitParam && (
          <>
            {" "}
            · Checked {formatDate(qrLimitParam.verifiedOn)}.
          </>
        )}
      </p>
    </div>
  );
}

function SimplifiedMethodTool() {
  const [startPeriod, setStartPeriod] = useState<AnnuityStartPeriod>("after-1997");
  const [planType, setPlanType] = useState<AnnuityPlanType>("single");
  const [ageAtStart, setAgeAtStart] = useState("");
  const [grossDistribution, setGrossDistribution] = useState("");
  const [planCost, setPlanCost] = useState("");
  const [previouslyRecovered, setPreviouslyRecovered] = useState("0");
  const [monthsPaid, setMonthsPaid] = useState("12");

  const isJointAfter1997 = startPeriod === "after-1997" && planType === "joint";
  const parsedAge = parseFloat(ageAtStart);
  const parsedGross = parseFloat(grossDistribution);
  const parsedCost = parseFloat(planCost);
  const parsedRecovered = parseFloat(previouslyRecovered);
  const parsedMonths = parseFloat(monthsPaid);

  const ready =
    Number.isFinite(parsedAge) &&
    parsedAge > 0 &&
    grossDistribution.trim() !== "" &&
    Number.isFinite(parsedGross) &&
    planCost.trim() !== "" &&
    Number.isFinite(parsedCost);

  const result = ready
    ? calculateSimplifiedMethod({
        startPeriod,
        planType,
        ageAtStart: parsedAge,
        grossDistribution: parsedGross,
        planCost: parsedCost,
        previouslyRecovered: Number.isFinite(parsedRecovered) ? parsedRecovered : 0,
        monthsPaid: Number.isFinite(parsedMonths) ? parsedMonths : 12,
      })
    : null;

  const tableLabel =
    result?.tableUsed === "table-2"
      ? "Table 2"
      : result?.tableUsed === "pre-nov-1996-table-1"
        ? "Pre-Nov. 19, 1996 Table 1"
        : "Table 1";

  const reset = () => {
    setStartPeriod("after-1997");
    setPlanType("single");
    setAgeAtStart("");
    setGrossDistribution("");
    setPlanCost("");
    setPreviouslyRecovered("0");
    setMonthsPaid("12");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Pension tax-free part (Form 1099-R Simplified Method)</h2>
        <p className="hint">
          Works out the tax-free and taxable amounts of a qualified pension or annuity when Form
          1099-R box 2a is blank or marked &ldquo;Taxable amount not determined.&rdquo; Nothing
          entered here leaves your browser.
        </p>
      </div>

      <ChoiceGroup<AnnuityStartPeriod>
        legend="When did the annuity payments start?"
        choices={[
          { value: "after-1997", label: "After 1997" },
          { value: "nov-1996-to-1997", label: "Nov. 19, 1996 through Dec. 31, 1997" },
          { value: "on-or-before-nov-18-1996", label: "On or before Nov. 18, 1996" },
        ]}
        value={startPeriod}
        onChange={setStartPeriod}
      />

      {startPeriod === "after-1997" && (
        <ChoiceGroup<AnnuityPlanType>
          legend="Whose lives are the payments based on?"
          choices={[
            { value: "single", label: "One life (single annuitant)" },
            { value: "joint", label: "More than one life (joint and survivor)" },
          ]}
          value={planType}
          onChange={setPlanType}
        />
      )}

      <div className="tools-num-grid">
        <NumberField
          label={
            isJointAfter1997
              ? "Combined ages of both annuitants when payments started"
              : "Age of primary annuitant when payments started"
          }
          hint="Use whole years as of the annuity starting date."
          value={ageAtStart}
          onChange={setAgeAtStart}
        />
        <NumberField
          label="Gross distribution (Form 1099-R, box 1) ($)"
          value={grossDistribution}
          onChange={setGrossDistribution}
        />
        <NumberField
          label="Employee contributions / plan cost (box 9b) ($)"
          value={planCost}
          onChange={setPlanCost}
        />
        <NumberField
          label="Tax-free cost recovered in earlier years ($)"
          hint="Enter 0 if this is the first year of payments."
          value={previouslyRecovered}
          onChange={setPreviouslyRecovered}
        />
        <NumberField
          label="Monthly payments received this year"
          hint="Enter 1 to 12."
          value={monthsPaid}
          onChange={setMonthsPaid}
        />
      </div>

      <div role="status" aria-live="polite">
        {result && (
          <div className="check-result is-eligible">
            <div className="check-result-bar">
              <div className="check-result-title">
                <Landmark size={20} aria-hidden="true" />
                <strong>Taxable amount (Form 1040, line 5b): {cents(result.taxableAmount)}</strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton
                  text={[
                    `1099-R Simplified Method (${tableLabel}, ${result.expectedPayments} payments)`,
                    `Monthly tax-free amount: ${cents(result.monthlyTaxFree)}`,
                    `Tax-free part this year: ${cents(result.taxFreeThisYear)}`,
                    `Taxable amount (Form 1040, line 5b): ${cents(result.taxableAmount)}`,
                    `Remaining cost for next year: ${cents(result.remainingCostAfterThisYear)}`,
                  ].join("\n")}
                />
                <StartOver onClick={reset} />
              </div>
            </div>
            <dl className="tools-breakdown">
              <div>
                <dt>Expected monthly payments</dt>
                <dd>
                  {tableLabel} · {result.expectedPayments} months
                </dd>
              </div>
              <div>
                <dt>Monthly tax-free amount</dt>
                <dd>{cents(result.monthlyTaxFree)}</dd>
              </div>
              <div>
                <dt>Tax-free part this year</dt>
                <dd>{cents(result.taxFreeThisYear)}</dd>
              </div>
              <div>
                <dt>Taxable amount (Form 1040, line 5b)</dt>
                <dd>
                  <strong>{cents(result.taxableAmount)}</strong>
                </dd>
              </div>
              <div>
                <dt>Remaining cost for next year</dt>
                <dd>{cents(result.remainingCostAfterThisYear)}</dd>
              </div>
            </dl>
            {result.costFullyRecoveredBeforeYear && (
              <p className="check-result-text">
                The full plan cost was already recovered in prior years, so the entire distribution
                is taxable.
              </p>
            )}
            {result.costFullyRecoveredThisYear && (
              <p className="check-result-text">
                The plan cost is fully recovered this year. Future years will be 100% taxable.
              </p>
            )}
            {result.showAge75GuaranteeWarning && (
              <div className="alert alert-warn" role="alert">
                <p>
                  <strong>Check scope (age 75 or older).</strong> If the primary annuitant was age
                  75 or older when payments started and there are 5 or more years of guaranteed
                  payments, the General Rule in{" "}
                  <External href="https://www.irs.gov/publications/p939">Pub. 939</External> applies
                  and the return is out of VITA/TCE scope.
                </p>
              </div>
            )}
            {result.showPre1997Caution && (
              <div className="alert alert-warn" role="alert">
                <p>
                  <strong>Pre-November 19, 1996 start date.</strong> If the payer did not use the
                  Simplified Method before 1997, confirm whether the General Rule applies in Pub.
                  575.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/publications/p575">IRS Pub. 575</External> ·{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p4012.pdf">Pub. 4012, Tab D</External> ·{" "}
        <External href="https://www.irs.gov/pub/irs-drop/not98-2.pdf">Notice 98-2</External>
      </p>
    </div>
  );
}

function TippedOccupationsTool() {
  const searchId = useId();
  const hintId = useId();
  const queryState = useTippedOccupations();
  const [searchText, setSearchText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const occupations = queryState.data?.occupations ?? [];
  const categories = tippedOccupationCategories(occupations);
  const privacyFlagged = containsPersonalDetails(searchText);
  const matches = privacyFlagged
    ? []
    : filterTippedOccupations(occupations, searchText, selectedCategory);
  const apiError =
    queryState.error && !queryState.data
      ? formatApiError(queryState.error, "bootstrap")
      : null;

  const firstAuthority = occupations[0];

  return (
    <div className="card tools-panel">
      <div>
        <h2>Tipped jobs lookup (Treasury Tipped Occupation Codes)</h2>
        <p className="hint">
          Check whether a worker&rsquo;s job is on the IRS list of occupations that customarily and
          regularly received tips on or before December 31, 2024 (26 CFR 1.224-1, T.D. 10044).
        </p>
      </div>

      <div className="alert alert-info">
        <p>
          <strong>Qualified tips scope (Schedule 1-A):</strong> Voluntary tips only &mdash;
          mandatory service charges or automatic gratuities the customer cannot remove do not
          qualify. Tips must be reported on Form W-2, 1099-NEC, 1099-MISC, 1099-K, or Form 4137.
          Specified Service Trades or Businesses (SSTBs) under IRC &sect; 199A(d)(2) are excluded.
        </p>
      </div>

      {apiError && (
        <div className="alert alert-warn" role="alert" data-testid="status-ttoc-error">
          <p>
            <strong>{apiError.title}.</strong> {apiError.message}
          </p>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void queryState.refetch()}
          >
            Retry
          </button>
        </div>
      )}

      {!apiError && queryState.isLoading && <p role="status">Loading IRS tipped occupations…</p>}

      {!apiError && queryState.data && (
        <>
          <search>
            <div className="tools-field">
              <label htmlFor={searchId}>Search by job title, TTOC code, example, or SOC code</label>
              <small id={hintId}>
                Examples: bartender, 101, mixologist, barber, rideshare, delivery. Never enter a
                taxpayer&rsquo;s name or Social Security number.
              </small>
              <input
                id={searchId}
                type="search"
                className="tools-input"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby={hintId}
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
              />
            </div>

            {categories.length > 0 && (
              <div className="ttoc-filters">
                <p className="label" id="ttoc-category-label">
                  Filter by category
                </p>
                <ul className="chips" aria-labelledby="ttoc-category-label">
                  <li>
                    <button
                      type="button"
                      className="chip"
                      aria-pressed={selectedCategory === null}
                      onClick={() => setSelectedCategory(null)}
                    >
                      All ({occupations.length})
                    </button>
                  </li>
                  {categories.map((category) => (
                    <li key={category}>
                      <button
                        type="button"
                        className="chip"
                        aria-pressed={selectedCategory === category}
                        onClick={() =>
                          setSelectedCategory(selectedCategory === category ? null : category)
                        }
                      >
                        {category}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </search>

          {privacyFlagged && (
            <div className="alert alert-warn" role="alert" data-testid="status-ttoc-privacy">
              <p>{TAXPAYER_ID_SEARCH_MESSAGE}</p>
            </div>
          )}

          {!privacyFlagged && (
            <div role="status" aria-live="polite">
              <p className="hint">
                Showing <strong>{matches.length}</strong> of {occupations.length} IRS-listed
                occupations
                {selectedCategory ? ` in ${selectedCategory}` : ""}.
                {(searchText.trim() !== "" || selectedCategory !== null) && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => {
                        setSearchText("");
                        setSelectedCategory(null);
                      }}
                    >
                      Clear filter
                    </button>
                  </>
                )}
              </p>

              {matches.length === 0 ? (
                <div className="check-result is-restricted">
                  <div className="check-result-title">
                    <AlertCircle size={20} aria-hidden="true" />
                    <strong>No matching occupation found</strong>
                  </div>
                  <p className="check-result-text">
                    Try a shorter keyword or another word for the job. If the worker&rsquo;s
                    occupation is not on the IRS list (26 CFR 1.224-1), tips from that job do not
                    qualify for the Schedule 1-A qualified tips deduction.
                  </p>
                </div>
              ) : (
                <ul className="ttoc-list">
                  {matches.map((item) => (
                    <li key={item.code} className="ttoc-item">
                      <div className="check-result-bar">
                        <div className="check-result-title">
                          <span className="check-pill is-ok">TTOC {item.code}</span>
                          <strong>{item.title}</strong>
                        </div>
                        <CopyNoteButton
                          text={`TTOC ${item.code} — ${item.title} (${item.category})`}
                        />
                      </div>
                      <p className="hint ttoc-meta">
                        {item.category}
                        {item.socCodes ? ` · SOC ${item.socCodes}` : ""}
                      </p>
                      <p className="check-result-text">{item.description}</p>
                      {item.examples && (
                        <p className="hint">
                          <strong>Examples:</strong> {item.examples}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      <p className="hint">
        Source:{" "}
        <External
          href={
            firstAuthority?.authorityUrl ??
            "https://www.irs.gov/forms-pubs/occupations-that-customarily-and-regularly-received-tips-on-or-before-dec-31-2024"
          }
        >
          IRS list of tipped occupations ({firstAuthority?.authorityCitation ?? "26 CFR 1.224-1"})
        </External>{" "}
        · <Link href="/guides/working-families-tax-cuts-schedule-1a/">Schedule 1-A guide</Link>
        {firstAuthority && (
          <>
            {" "}
            · Checked {formatDate(firstAuthority.verifiedOn)}.
          </>
        )}
      </p>
    </div>
  );
}

function W4Step3Tool() {
  const figures = useSiteFigures();
  const [joint, setJoint] = useState<"no" | "yes">("no");
  const [income, setIncome] = useState("");
  const [children, setChildren] = useState("0");
  const [otherDeps, setOtherDeps] = useState("0");
  const [otherCredits, setOtherCredits] = useState("0");

  const paramFor2027 = (key: string) =>
    figures.data?.parameters.find((p) => p.parameterKey === key && p.taxYear === 2027);
  const ctc2027 = paramFor2027("child_tax_credit_max");
  const odc2027 = paramFor2027("credit_for_other_dependents_max");
  const figuresError =
    figures.error && !figures.data ? formatApiError(figures.error, "bootstrap") : null;

  const ready =
    income.trim() !== "" &&
    Number.isFinite(parseFloat(income)) &&
    typeof ctc2027?.valueNumeric === "number" &&
    typeof odc2027?.valueNumeric === "number";

  const result = ready
    ? calculateW4Step3({
        isJointReturn: joint === "yes",
        totalIncome: Number(income),
        qualifyingChildrenUnder17: Number(children),
        otherDependents: Number(otherDeps),
        childTaxCreditPerChild: ctc2027.valueNumeric!,
        otherDependentCredit: odc2027.valueNumeric!,
        otherCredits: Number(otherCredits),
      })
    : null;

  const reset = () => {
    setJoint("no");
    setIncome("");
    setChildren("0");
    setOtherDeps("0");
    setOtherCredits("0");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>2027 Form W-4 Step 3 (Credits)</h2>
        <p className="hint">
          Helps workers estimate Step 3 on the 8-page 2027 Form W-4. Nothing entered here leaves
          your browser.
        </p>
      </div>

      <div className="alert alert-info">
        <p>
          <strong>PRWORA &amp; SSN caution:</strong> Under T.D. 10064 (91 FR 85197), Treasury
          declined a blanket &sect; 6654 penalty waiver. Workers uncertain about SSN or
          citizenship/qualified-alien eligibility for EITC, CTC/ACTC, AOTC, or Adoption Credit
          should use conservative Step 3 amounts.
        </p>
      </div>

      {figuresError && (
        <div className="alert alert-warn" role="alert" data-testid="status-w4-figures-error">
          <p>
            <strong>{figuresError.title}.</strong> {figuresError.message}
          </p>
          <button type="button" className="btn btn-outline" onClick={() => void figures.refetch()}>
            Retry
          </button>
        </div>
      )}

      <ChoiceGroup<"no" | "yes">
        legend="Will the worker file Married Filing Jointly?"
        choices={[
          { value: "no", label: "No (Single, HoH, or MFS — $200,000 limit)" },
          { value: "yes", label: "Yes (Married Filing Jointly — $400,000 limit)" },
        ]}
        value={joint}
        onChange={setJoint}
      />

      <div className="tools-num-grid">
        <NumberField
          label="Expected 2027 total income ($)"
          value={income}
          onChange={setIncome}
        />
        <NumberField
          label="Qualifying children under age 17"
          hint={
            ctc2027
              ? `${dollars(ctc2027.valueNumeric ?? 0)} per child on 2027 Form W-4 Step 3(a).`
              : "Loading 2027 amount…"
          }
          value={children}
          onChange={setChildren}
        />
        <NumberField
          label="Other dependents"
          hint={
            odc2027
              ? `${dollars(odc2027.valueNumeric ?? 0)} per dependent on 2027 Form W-4 Step 3(b).`
              : "Loading 2027 amount…"
          }
          value={otherDeps}
          onChange={setOtherDeps}
        />
        <NumberField
          label="Other credits from Step 3 Credits Worksheet ($)"
          hint="EITC, AOTC/LLC, Child & Dependent Care, Adoption Credit, FSTC, Foreign Tax Credit."
          value={otherCredits}
          onChange={setOtherCredits}
        />
      </div>

      <div role="status" aria-live="polite">
        {!figuresError && !figures.data && <p>Loading 2027 credit amounts…</p>}
        {result && (
          <div className="check-result is-eligible">
            <div className="check-result-bar">
              <div className="check-result-title">
                <FileSpreadsheet size={20} aria-hidden="true" />
                <strong>Enter on Form W-4, Step 3: {dollars(result.step3Total)}</strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton
                  text={[
                    `2027 Form W-4 Step 3 total: ${dollars(result.step3Total)}`,
                    `Step 3(a) children: ${dollars(result.step3a)}`,
                    `Step 3(b) other dependents: ${dollars(result.step3b)}`,
                    `Other worksheet credits: ${dollars(result.otherCredits)}`,
                  ].join("\n")}
                />
                <StartOver onClick={reset} />
              </div>
            </div>
            <dl className="tools-breakdown">
              <div>
                <dt>Step 3(a) Qualifying children</dt>
                <dd>{dollars(result.step3a)}</dd>
              </div>
              <div>
                <dt>Step 3(b) Other dependents</dt>
                <dd>{dollars(result.step3b)}</dd>
              </div>
              <div>
                <dt>Other credits (pages 5–6 worksheet)</dt>
                <dd>{dollars(result.otherCredits)}</dd>
              </div>
              <div>
                <dt>Total for Form W-4, line 3</dt>
                <dd>
                  <strong>{dollars(result.step3Total)}</strong>
                </dd>
              </div>
            </dl>
            {result.overIncomeThreshold && (
              <p className="check-result-text">
                Total income is over {dollars(result.incomeThreshold)}, so Step 3(a) and Step 3(b)
                are $0.
              </p>
            )}
          </div>
        )}
      </div>

      <p className="hint">
        Source: <External href="https://www.irs.gov/pub/irs-pdf/fw4.pdf">IRS Form W-4 (2027)</External>{" "}
        · <Link href="/guides/form-w4-2027-withholding-and-credits-worksheet/">2027 Form W-4 guide</Link>
        {ctc2027 && (
          <>
            {" "}
            · Checked {formatDate(ctc2027.verifiedOn)}.
          </>
        )}
      </p>
    </div>
  );
}

function parseAmount(raw: string): number | null {
  const cleaned = typedNumber(raw);
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function AcaPaybackTool({ taxYear }: { taxYear: number }) {
  const figures = useSiteFigures();
  const [householdSize, setHouseholdSize] = useState("1");
  const [magi, setMagi] = useState("");
  const [aptc, setAptc] = useState("");
  const [age50, setAge50] = useState<"no" | "yes">("no");
  const [hsaCoverage, setHsaCoverage] = useState<HsaCoverage>("none");

  const num = (key: string, fallback: number) => {
    const match = figures.data?.parameters.find(
      (p) => p.parameterKey === key && p.taxYear === taxYear,
    );
    return typeof match?.valueNumeric === "number" ? match.valueNumeric : fallback;
  };
  const params = {
    fpl400Base: [
      num("ptc_income_limit_household_1", DEFAULT_ACA_PAYBACK_PARAMS_2026.fpl400Base[0]),
      num("ptc_income_limit_household_2", DEFAULT_ACA_PAYBACK_PARAMS_2026.fpl400Base[1]),
      num("ptc_income_limit_household_3", DEFAULT_ACA_PAYBACK_PARAMS_2026.fpl400Base[2]),
      num("ptc_income_limit_household_4", DEFAULT_ACA_PAYBACK_PARAMS_2026.fpl400Base[3]),
    ] as [number, number, number, number],
    fpl400ExtraPerson: DEFAULT_ACA_PAYBACK_PARAMS_2026.fpl400ExtraPerson,
    iraLimitUnder50: num("ira_contribution_limit", DEFAULT_ACA_PAYBACK_PARAMS_2026.iraLimitUnder50),
    iraLimit50Plus: num("ira_contribution_limit_50", DEFAULT_ACA_PAYBACK_PARAMS_2026.iraLimit50Plus),
    hsaLimitSelf: num("hsa_limit_self", DEFAULT_ACA_PAYBACK_PARAMS_2026.hsaLimitSelf),
    hsaLimitFamily: num("hsa_limit_family", DEFAULT_ACA_PAYBACK_PARAMS_2026.hsaLimitFamily),
  };

  const magiVal = parseAmount(magi);
  const aptcVal = parseAmount(aptc);
  const sizeVal = parseAmount(householdSize);
  const ready = sizeVal !== null && sizeVal >= 1 && magiVal !== null && aptcVal !== null;
  const result = ready
    ? evaluateAcaPayback(
        {
          householdSize: sizeVal,
          magi: magiVal,
          annualAptc: aptcVal,
          age50OrOlder: age50 === "yes",
          hsaCoverage,
        },
        params,
      )
    : null;

  const reset = () => {
    setHouseholdSize("1");
    setMagi("");
    setAptc("");
    setAge50("no");
    setHsaCoverage("none");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Form 1095-A and 2026 APTC payback check</h2>
        <p className="hint">
          Starting with 2026 returns, there is no repayment cap for extra advance Premium Tax
          Credit (APTC). Over 400% of the federal poverty line, all advance credit must be paid
          back (48 states and DC; Alaska and Hawaii have higher limits). Nothing entered leaves
          your browser.
        </p>
      </div>
      <div className="grid-2">
        <NumberField
          label="Tax household size (1 to 10)"
          hint="Example: 1"
          value={householdSize}
          onChange={setHouseholdSize}
        />
        <NumberField
          label="Estimated household MAGI ($)"
          hint="Example: 65,000"
          value={magi}
          onChange={setMagi}
        />
        <NumberField
          label="Total annual APTC from Form 1095-A Col. C ($)"
          hint="Example: 6,000"
          value={aptc}
          onChange={setAptc}
        />
      </div>
      <ChoiceGroup
        legend="Is the filer age 50 or older at year-end?"
        choices={[
          { value: "no", label: `No (IRA cap ${dollars(params.iraLimitUnder50)})` },
          { value: "yes", label: `Yes (IRA cap ${dollars(params.iraLimit50Plus)})` },
        ]}
        value={age50}
        onChange={setAge50}
      />
      <ChoiceGroup
        legend="HDHP / HSA eligibility for the year"
        choices={[
          { value: "none", label: "None / unsure" },
          { value: "self", label: `Self-only (${dollars(params.hsaLimitSelf)})` },
          { value: "family", label: `Family (${dollars(params.hsaLimitFamily)})` },
        ]}
        value={hsaCoverage}
        onChange={setHsaCoverage}
      />
      <div role="status" aria-live="polite">
        {result && (
          <div className={`check-result ${result.exceeds400Cliff ? "is-restricted" : "is-eligible"}`}>
            <div className="check-result-title">
              {result.exceeds400Cliff ? (
                <AlertCircle size={20} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={20} aria-hidden="true" />
              )}
              <strong>
                {result.exceeds400Cliff
                  ? `Over 400% FPL cliff by ${dollars(result.dollarsOverCliff)} (${result.percentOfFpl}% FPL)`
                  : `At or below 400% FPL (${result.percentOfFpl}% FPL)`}
              </strong>
            </div>
            <p className="check-result-text">
              {result.exceeds400Cliff
                ? `400% FPL limit for size ${Math.floor(sizeVal!)}: ${dollars(result.threshold400Fpl)}. No credit is allowed, so up to ${dollars(result.fullAptcAtRisk)} in APTC may be owed back. ` +
                  (result.canMitigateWithIraOnly
                    ? `A deductible traditional IRA contribution of ${dollars(result.dollarsOverCliff)} before April 15 could bring MAGI to 400% FPL.`
                    : result.canMitigateWithHsaOnly
                      ? `An eligible HSA contribution of ${dollars(result.dollarsOverCliff)} before April 15 could bring MAGI to 400% FPL.`
                      : result.canMitigateCombined
                        ? `Combined traditional IRA + HSA contributions up to ${dollars(result.maxCombinedMitigation)} before April 15 could bring MAGI to 400% FPL.`
                        : `Even max IRA/HSA contributions (${dollars(result.maxCombinedMitigation)}) do not reach 400% FPL; double-check all income adjustments.`)
                : `400% FPL limit for size ${Math.floor(sizeVal!)}: ${dollars(result.threshold400Fpl)}. Note: in 2026, any excess advance credit below 400% FPL is still repaid in full with no cap.`}
            </p>
            <div className="figures-row-actions">
              <CopyNoteButton
                text={[
                  "ACA APTC payback check (zero PII)",
                  `Household size: ${Math.floor(sizeVal!)}; 400% FPL limit (48 states/DC): ${dollars(result.threshold400Fpl)}`,
                  `MAGI: ${dollars(magiVal!)} (${result.percentOfFpl}% FPL); APTC received: ${dollars(aptcVal!)}`,
                  result.exceeds400Cliff
                    ? `Over cliff by ${dollars(result.dollarsOverCliff)}. Max IRA/HSA mitigation: ${dollars(result.maxCombinedMitigation)}.`
                    : "Below 400% FPL; remember 2026 has no APTC repayment cap for excess advance credit.",
                ].join("\n")}
                label="Copy note"
              />
              <StartOver onClick={reset} />
            </div>
          </div>
        )}
      </div>
      <p className="hint">
        Source:{" "}
        <External href="https://www.irs.gov/pub/irs-dft/i8962--dft.pdf">
          IRS draft 2026 Form 8962 instructions
        </External>{" "}
        · <Link href="/guides/marketplace-form-1095a-and-form-8962/">Marketplace 1095-A &amp; 8962 guide</Link>
      </p>
    </div>
  );
}

function GigScheduleCTool({ taxYear }: { taxYear: number }) {
  const figures = useSiteFigures();
  const [gross, setGross] = useState("");
  const [h1Miles, setH1Miles] = useState("0");
  const [h2Miles, setH2Miles] = useState("0");
  const [otherExpenses, setOtherExpenses] = useState("0");
  const [flags, setFlags] = useState<ScheduleCOutOfScopeFlags>({
    inventoryOrCogs: false,
    employeesOrContractLabor: false,
    homeOffice: false,
    actualVehicleOrDepreciation: false,
    multipleBusinessesOverLimit: false,
  });

  const num = (key: string, fallback: number) => {
    const match = figures.data?.parameters.find(
      (p) => p.parameterKey === key && p.taxYear === taxYear,
    );
    return typeof match?.valueNumeric === "number" ? match.valueNumeric : fallback;
  };
  const params = {
    firstHalfCentsPerMile: num(
      "mileage_business_first_half",
      DEFAULT_SCHEDULE_C_PARAMS_2026.firstHalfCentsPerMile,
    ),
    secondHalfCentsPerMile: num(
      "mileage_business_second_half",
      DEFAULT_SCHEDULE_C_PARAMS_2026.secondHalfCentsPerMile,
    ),
    expenseLimit: num("vita_schedule_c_expense_limit", DEFAULT_SCHEDULE_C_PARAMS_2026.expenseLimit),
  };

  const grossVal = parseAmount(gross);
  const result =
    grossVal !== null
      ? evaluateScheduleC(
          {
            grossReceipts: grossVal,
            firstHalfMiles: parseAmount(h1Miles) ?? 0,
            secondHalfMiles: parseAmount(h2Miles) ?? 0,
            otherExpenses: parseAmount(otherExpenses) ?? 0,
            flags,
          },
          params,
        )
      : null;

  const toggleFlag = (key: keyof ScheduleCOutOfScopeFlags) =>
    setFlags((prev) => ({ ...prev, [key]: !prev[key] }));

  const reset = () => {
    setGross("");
    setH1Miles("0");
    setH2Miles("0");
    setOtherExpenses("0");
    setFlags({
      inventoryOrCogs: false,
      employeesOrContractLabor: false,
      homeOffice: false,
      actualVehicleOrDepreciation: false,
      multipleBusinessesOverLimit: false,
    });
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Gig, cash and rideshare Schedule C scope &amp; 2026 mileage</h2>
        <p className="hint">
          Uses the split 2026 business mileage rates ({params.firstHalfCentsPerMile}¢ Jan to Jun,{" "}
          {params.secondHalfCentsPerMile}¢ Jul to Dec) and checks Pub. 4012 VITA scope (limit{" "}
          {dollars(params.expenseLimit)}, no net loss). Never enter client names or EINs.
        </p>
      </div>
      <div className="grid-2">
        <NumberField
          label="Gross receipts (1099-NEC, 1099-K, cash) ($)"
          hint="Example: 12,000"
          value={gross}
          onChange={setGross}
        />
        <NumberField
          label="Other ordinary expenses ($)"
          hint="Example: 500"
          value={otherExpenses}
          onChange={setOtherExpenses}
        />
        <NumberField
          label={`Jan to Jun ${taxYear} business miles (${params.firstHalfCentsPerMile}¢/mi)`}
          hint="Miles driven Jan 1 to Jun 30"
          value={h1Miles}
          onChange={setH1Miles}
        />
        <NumberField
          label={`Jul to Dec ${taxYear} business miles (${params.secondHalfCentsPerMile}¢/mi)`}
          hint="Miles driven Jul 1 to Dec 31"
          value={h2Miles}
          onChange={setH2Miles}
        />
      </div>
      <fieldset className="choice-group">
        <legend className="label">Check any that apply to this business</legend>
        <ul className="reject-checklist">
          {(
            [
              ["inventoryOrCogs", "Inventory or cost of goods sold (COGS)"],
              ["employeesOrContractLabor", "Employees or contract labor (1099-NEC issued)"],
              ["homeOffice", "Home office / business use of home deduction"],
              ["actualVehicleOrDepreciation", "Actual vehicle expenses or depreciation"],
              ["multipleBusinessesOverLimit", "Multiple businesses over combined expense limit"],
            ] as const
          ).map(([key, label]) => (
            <li key={key}>
              <label>
                <input
                  type="checkbox"
                  checked={flags[key]}
                  onChange={() => toggleFlag(key)}
                />
                <span>{label}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div role="status" aria-live="polite">
        {result && (
          <div className={`check-result ${result.inScope ? "is-eligible" : "is-restricted"}`}>
            <div className="check-result-title">
              {result.inScope ? (
                <CheckCircle2 size={20} aria-hidden="true" />
              ) : (
                <AlertCircle size={20} aria-hidden="true" />
              )}
              <strong>
                {result.inScope
                  ? "In scope (Advanced certification required)"
                  : "Out of scope for VITA/TCE"}
              </strong>
            </div>
            <p className="check-result-text">
              Mileage: {cents(result.firstHalfMileageDeduction)} (Jan to Jun) +{" "}
              {cents(result.secondHalfMileageDeduction)} (Jul to Dec) ={" "}
              <strong>{cents(result.totalMileageDeduction)}</strong>. Total expenses:{" "}
              <strong>{cents(result.totalExpenses)}</strong>. Estimated net profit/loss:{" "}
              <strong>{cents(result.netProfitOrLoss)}</strong>.
            </p>
            {result.reasonsOutOfScope.length > 0 && (
              <ul>
                {result.reasonsOutOfScope.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            <div className="figures-row-actions">
              <CopyNoteButton
                text={[
                  `Schedule C Scope Check (${taxYear}, zero PII)`,
                  `Jan-Jun mileage: ${cents(result.firstHalfMileageDeduction)}; Jul-Dec mileage: ${cents(result.secondHalfMileageDeduction)}`,
                  `Total expenses: ${cents(result.totalExpenses)}; Est. net: ${cents(result.netProfitOrLoss)}`,
                  result.inScope
                    ? "Status: In scope (Advanced certification)."
                    : `Status: Out of scope (${result.reasonsOutOfScope.join(" ")})`,
                ].join("\n")}
                label="Copy note"
              />
              <StartOver onClick={reset} />
            </div>
          </div>
        )}
      </div>
      <p className="hint">
        Source:{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p4012.pdf">
          IRS Pub. 4012 (Tab D)
        </External>{" "}
        ·{" "}
        <External href="https://www.irs.gov/pub/irs-irbs/irb26-29.pdf">
          IRS Announcement 2026-11
        </External>
      </p>
    </div>
  );
}

function UnbankedRefundTool() {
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

function IntakeQrSlipTool() {
  const [flags, setFlags] = useState<IntakeSituationFlags>(EMPTY_INTAKE_FLAGS);
  const slip = buildIntakeQrSlip(flags);

  const toggle = (key: keyof IntakeSituationFlags) =>
    setFlags((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="card tools-panel">
      <div>
        <h2>Form 13614-C &amp; Form 8867 intake / QR workpaper slip</h2>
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
              ["claimingRefundableCreditsOrHoh", "Claiming EITC, CTC, AOTC, or Head of Household (Form 8867)"],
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
        <h3>Quality Review / Form 8867 checkpoints</h3>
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

function QualityReviewRunnerTool() {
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
        <h2>Form 15373 quality review checklist runner</h2>
        <p className="hint">
          Walk through all 18 IRS Pub. 5838 / Form 15373 quality review items before taxpayer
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
        <External href="https://www.irs.gov/pub/irs-pdf/f15373.pdf">IRS Form 15373</External> ·{" "}
        <Link href="/handouts/quality-review-checklist/">Printable QR checklist</Link>
      </p>
    </div>
  );
}

function FilingStatusTreeTool() {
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

function EducationCreditsTool({ taxYear }: { taxYear: number }) {
  const figures = useSiteFigures();
  const baseId = useId();
  const [filingStatus, setFilingStatus] = useState<EducationFilingStatus>("single");
  const [magi, setMagi] = useState("");
  const [expenses, setExpenses] = useState("");
  const [checks, setChecks] = useState({
    atLeastHalfTimeFirst4Years: true,
    hasDegreeProgram: true,
    noPrior4YearsAotc: true,
    noFelonyDrugConviction: true,
    hasWorkValidSsn: true,
  });

  const num = (key: string, fallback: number) => {
    const match = figures.data?.parameters.find(
      (p) => p.parameterKey === key && p.taxYear === taxYear,
    );
    return typeof match?.valueNumeric === "number" ? match.valueNumeric : fallback;
  };
  const str = (key: string) =>
    figures.data?.parameters.find((p) => p.parameterKey === key && p.taxYear === taxYear)
      ?.valueText ?? undefined;

  const [singleStart, singleEnd] = parseDollarRange(
    str("education_credit_phaseout_single"),
    [DEFAULT_EDUCATION_PARAMS_2026.phaseoutSingleStart, DEFAULT_EDUCATION_PARAMS_2026.phaseoutSingleEnd],
  );
  const [jointStart, jointEnd] = parseDollarRange(
    str("education_credit_phaseout_joint"),
    [DEFAULT_EDUCATION_PARAMS_2026.phaseoutJointStart, DEFAULT_EDUCATION_PARAMS_2026.phaseoutJointEnd],
  );
  const params = {
    aotcMax: num("american_opportunity_credit_max", DEFAULT_EDUCATION_PARAMS_2026.aotcMax),
    aotcRefundableMax: num(
      "american_opportunity_refundable_max",
      DEFAULT_EDUCATION_PARAMS_2026.aotcRefundableMax,
    ),
    llcMax: num("lifetime_learning_credit_max", DEFAULT_EDUCATION_PARAMS_2026.llcMax),
    phaseoutSingleStart: singleStart,
    phaseoutSingleEnd: singleEnd,
    phaseoutJointStart: jointStart,
    phaseoutJointEnd: jointEnd,
  };

  const magiVal = parseAmount(magi);
  const expVal = parseAmount(expenses);
  const ready = magiVal !== null && expVal !== null;
  const result = ready
    ? estimateEducationCredits(
        {
          filingStatus,
          magi: magiVal,
          qualifiedExpenses: expVal,
          ...checks,
        },
        params,
      )
    : null;

  const toggle = (key: keyof typeof checks) =>
    setChecks((prev) => ({ ...prev, [key]: !prev[key] }));

  const reset = () => {
    setFilingStatus("single");
    setMagi("");
    setExpenses("");
    setChecks({
      atLeastHalfTimeFirst4Years: true,
      hasDegreeProgram: true,
      noPrior4YearsAotc: true,
      noFelonyDrugConviction: true,
      hasWorkValidSsn: true,
    });
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Education credits estimator (Form 8863: AOTC vs. LLC)</h2>
        <p className="hint">
          Compare the American Opportunity Tax Credit (up to {dollars(params.aotcMax)}, refundable
          up to {dollars(params.aotcRefundableMax)}) and the Lifetime Learning Credit (up to{" "}
          {dollars(params.llcMax)}). Uses {taxYear} phaseouts ({dollars(singleStart)} to{" "}
          {dollars(singleEnd)} single, {dollars(jointStart)} to {dollars(jointEnd)} joint). Enter
          amounts only, no student names or SSNs.
        </p>
      </div>

      <ChoiceGroup
        legend="Filing status"
        choices={[
          { value: "single", label: "Single, HOH, or QSS" },
          { value: "joint", label: "Married filing jointly" },
          { value: "mfs", label: "Married filing separately" },
        ]}
        value={filingStatus}
        onChange={setFilingStatus}
      />

      <div className="grid-2">
        <NumberField
          label="Modified adjusted gross income (MAGI) ($)"
          hint="Example: 45,000"
          value={magi}
          onChange={setMagi}
        />
        <NumberField
          label="Adjusted qualified education expenses ($)"
          hint="After scholarships and grants"
          value={expenses}
          onChange={setExpenses}
        />
      </div>

      <fieldset className="choice-group">
        <legend className="label">Student eligibility checks (Form 8863)</legend>
        <ul className="reject-checklist">
          {(
            [
              ["atLeastHalfTimeFirst4Years", "Enrolled at least half-time and in the first 4 years of college (AOTC)"],
              ["hasDegreeProgram", "Pursuing a degree or recognized education credential (AOTC)"],
              ["noPrior4YearsAotc", "AOTC not already claimed for 4 prior tax years (AOTC)"],
              ["noFelonyDrugConviction", "No felony drug conviction by the end of the tax year (AOTC)"],
              ["hasWorkValidSsn", "Filer (or spouse on MFJ) and student have work-valid SSN by return due date (2026 rule)"],
            ] as const
          ).map(([key, label]) => {
            const checkboxId = `${baseId}-${key}`;
            return (
              <li key={key}>
                <label htmlFor={checkboxId}>
                  <input
                    id={checkboxId}
                    name={key}
                    type="checkbox"
                    checked={checks[key]}
                    onChange={() => toggle(key)}
                  />
                  <span>{label}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div role="status" aria-live="polite">
        {result && (
          <div className={`check-result ${result.recommended === "none" ? "is-restricted" : "is-eligible"}`}>
            <div className="check-result-bar">
              <div className="check-result-title">
                {result.recommended === "none" ? (
                  <AlertCircle size={20} aria-hidden="true" />
                ) : (
                  <BookOpen size={20} aria-hidden="true" />
                )}
                <strong>
                  {result.mfsBlocked
                    ? "Not allowed for Married Filing Separately"
                    : result.recommended === "aotc"
                      ? `AOTC gives the higher estimate: ${cents(result.aotcTotal)}`
                      : result.recommended === "llc"
                        ? `LLC gives the higher estimate: ${cents(result.llcTotal)}`
                        : "Estimated credit: $0.00"}
                </strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton
                  text={[
                    `Form 8863 Education Credits (${taxYear}, zero PII)`,
                    `AOTC estimate: ${cents(result.aotcTotal)} (${cents(result.aotcRefundable)} refundable / ${cents(result.aotcNonrefundable)} nonrefundable)`,
                    `LLC estimate: ${cents(result.llcTotal)} (nonrefundable)`,
                    result.ssnNote,
                  ].join("\n")}
                  label="Copy note"
                />
                <StartOver onClick={reset} />
              </div>
            </div>
            <dl className="tools-breakdown">
              <div>
                <dt>AOTC total</dt>
                <dd>{cents(result.aotcTotal)}</dd>
              </div>
              <div>
                <dt>AOTC refundable (max 40%)</dt>
                <dd>{cents(result.aotcRefundable)}</dd>
              </div>
              <div>
                <dt>AOTC nonrefundable</dt>
                <dd>{cents(result.aotcNonrefundable)}</dd>
              </div>
              <div>
                <dt>LLC total (nonrefundable)</dt>
                <dd>{cents(result.llcTotal)}</dd>
              </div>
            </dl>
            {result.aotcReasonsBlocked.length > 0 && (
              <ul>
                {result.aotcReasonsBlocked.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            <p className="check-result-text">
              {result.ssnNote}{" "}
              <Link href="/prwora/">Check refundable credit SSN rules</Link>.
            </p>
          </div>
        )}
      </div>

      <p className="hint">
        Source:{" "}
        <External href="https://www.irs.gov/forms-pubs/about-form-8863">IRS Form 8863</External> ·{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p970.pdf">IRS Pub. 970</External>
      </p>
    </div>
  );
}

function SocialSecurityTaxTool({ taxYear }: { taxYear: number }) {
  const figures = useSiteFigures();
  const [filingStatus, setFilingStatus] = useState<SsFilingStatus>("single");
  const [ssBenefits, setSsBenefits] = useState("");
  const [otherIncome, setOtherIncome] = useState("0");
  const [exemptInterest, setExemptInterest] = useState("0");

  const num = (key: string, fallback: number) => {
    const match = figures.data?.parameters.find(
      (p) => p.parameterKey === key && p.taxYear === taxYear,
    );
    return typeof match?.valueNumeric === "number" ? match.valueNumeric : fallback;
  };
  const params = {
    baseSingle: num("social_security_base_single", DEFAULT_SS_TAX_PARAMS_2026.baseSingle),
    upperSingle: num("social_security_upper_single", DEFAULT_SS_TAX_PARAMS_2026.upperSingle),
    baseJoint: num("social_security_base_joint", DEFAULT_SS_TAX_PARAMS_2026.baseJoint),
    upperJoint: num("social_security_upper_joint", DEFAULT_SS_TAX_PARAMS_2026.upperJoint),
  };

  const ssVal = parseAmount(ssBenefits);
  const ready = ssVal !== null;
  const result = ready
    ? estimateSocialSecurityTaxable(
        {
          filingStatus,
          totalSsBenefits: ssVal,
          otherTaxableIncome: parseAmount(otherIncome) ?? 0,
          taxExemptInterest: parseAmount(exemptInterest) ?? 0,
        },
        params,
      )
    : null;

  const reset = () => {
    setFilingStatus("single");
    setSsBenefits("");
    setOtherIncome("0");
    setExemptInterest("0");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Social Security benefits taxation estimator (SSA-1099 / line 6b)</h2>
        <p className="hint">
          Uses the IRS Pub. 915 worksheet thresholds ({dollars(params.baseSingle)} /{" "}
          {dollars(params.upperSingle)} single, {dollars(params.baseJoint)} /{" "}
          {dollars(params.upperJoint)} joint). Enter dollar totals only, never client names or SSNs.
        </p>
      </div>

      <ChoiceGroup
        legend="Filing status"
        choices={[
          { value: "single", label: "Single, HOH, or QSS" },
          { value: "joint", label: "Married filing jointly" },
          { value: "mfs-apart", label: "MFS (lived apart all year)" },
          { value: "mfs-together", label: "MFS (lived together any time)" },
        ]}
        value={filingStatus}
        onChange={setFilingStatus}
      />

      <div className="tools-num-grid">
        <NumberField
          label="Total SSA-1099 box 5 benefits ($)"
          hint="Combined if married filing jointly"
          value={ssBenefits}
          onChange={setSsBenefits}
        />
        <NumberField
          label="Other taxable income ($)"
          hint="Wages, pension, IRA, interest, dividends"
          value={otherIncome}
          onChange={setOtherIncome}
        />
        <NumberField
          label="Tax-exempt interest ($)"
          hint="Form 1040 line 2a"
          value={exemptInterest}
          onChange={setExemptInterest}
        />
      </div>

      <div role="status" aria-live="polite">
        {result && (
          <div className="check-result is-eligible">
            <div className="check-result-bar">
              <div className="check-result-title">
                <Landmark size={20} aria-hidden="true" />
                <strong>
                  Estimated taxable amount (line 6b): {cents(result.taxableAmount)} ({result.percentTaxable}%)
                </strong>
              </div>
              <div className="figures-row-actions">
                <CopyNoteButton
                  text={[
                    `SSA-1099 Taxation Estimate (${taxYear}, zero PII)`,
                    `Provisional income: ${cents(result.provisionalIncome)}`,
                    `Tier: ${result.tier} (base ${dollars(result.baseAmount)}, upper ${dollars(result.upperAmount)})`,
                    `Estimated taxable benefits (line 6b): ${cents(result.taxableAmount)} (${result.percentTaxable}%)`,
                  ].join("\n")}
                  label="Copy note"
                />
                <StartOver onClick={reset} />
              </div>
            </div>
            <dl className="tools-breakdown">
              <div>
                <dt>Half of SSA-1099 box 5</dt>
                <dd>{cents(result.halfBenefits)}</dd>
              </div>
              <div>
                <dt>Provisional income</dt>
                <dd>{cents(result.provisionalIncome)}</dd>
              </div>
              <div>
                <dt>Taxability tier</dt>
                <dd>{result.tier}</dd>
              </div>
              <div>
                <dt>Threshold band</dt>
                <dd>
                  {dollars(result.baseAmount)} / {dollars(result.upperAmount)}
                </dd>
              </div>
            </dl>
            {filingStatus === "mfs-together" && (
              <p className="check-result-text">
                Because the spouses lived together at any time during the year, the base amount is
                $0 and up to 85% of Social Security benefits are taxable from the first dollar.
              </p>
            )}
          </div>
        )}
      </div>

      <p className="hint">
        Source:{" "}
        <External href="https://www.irs.gov/pub/irs-pdf/p915.pdf">IRS Pub. 915</External> ·{" "}
        <Link href="/figures/">Tax-year figures</Link>
      </p>
    </div>
  );
}

type ToolCategory = "all" | "intake" | "credits" | "income";

const TOOL_CATEGORIES: Array<{ id: ToolCategory; label: string }> = [
  { id: "all", label: "All tools" },
  { id: "intake", label: "Intake and scope" },
  { id: "credits", label: "Family and credits" },
  { id: "income", label: "Income and deductions" },
];

const TOOL_TABS: Array<{
  id: ToolTab;
  label: string;
  category: Exclude<ToolCategory, "all">;
  Icon: typeof Car;
}> = [
  { id: "triage", label: "Can we prepare it?", category: "intake", Icon: Compass },
  { id: "intake-qr-slip", label: "13614-C / QR slip", category: "intake", Icon: ClipboardCheck },
  { id: "qr-runner", label: "Form 15373 QR runner", category: "intake", Icon: ShieldCheck },
  { id: "filing-status", label: "Filing status tree", category: "intake", Icon: GitBranch },
  { id: "unbanked-refund", label: "Unbanked / Form 8888", category: "intake", Icon: Wallet },
  { id: "refund-cutoff", label: "Old refund deadline", category: "intake", Icon: Clock },
  { id: "spt", label: "1040 or 1040-NR", category: "intake", Icon: Globe2 },
  { id: "dependent", label: "Can they claim a dependent?", category: "credits", Icon: Users },
  { id: "education-credits", label: "Education credits (8863)", category: "credits", Icon: BookOpen },
  { id: "aca-payback", label: "ACA 1095-A payback", category: "credits", Icon: HeartPulse },
  { id: "w4-step3", label: "2027 W-4 Step 3", category: "credits", Icon: FileSpreadsheet },
  { id: "530a", label: "Child account and $1,000", category: "credits", Icon: Baby },
  { id: "ss-tax", label: "Social Security tax", category: "income", Icon: Landmark },
  { id: "gig-schedule-c", label: "Gig / Schedule C & miles", category: "income", Icon: Receipt },
  { id: "1099r", label: "Pension tax-free part (1099-R)", category: "income", Icon: Landmark },
  { id: "obbba", label: "Tips, overtime, age 65", category: "income", Icon: Calculator },
  { id: "tipped-jobs", label: "Tipped jobs (TTOC)", category: "income", Icon: Briefcase },
  { id: "vin", label: "Car assembly check", category: "income", Icon: Car },
];

function ToolsPageContent({ data }: { data: SiteShellData }) {
  const [activeTab, setActiveTab] = useState<ToolTab>(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    return TOOL_TABS.find((tab) => tab.id === param)?.id ?? "triage";
  });
  const [category, setCategory] = useState<ToolCategory>("all");

  const visibleTabs =
    category === "all" ? TOOL_TABS : TOOL_TABS.filter((tab) => tab.category === category);

  function activateTab(tab: ToolTab, { focus = false }: { focus?: boolean } = {}) {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    const button = document.getElementById(`tool-tab-${tab}`);
    if (focus) button?.focus();
    button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  function selectTab(tab: ToolTab) {
    const target = TOOL_TABS.find((item) => item.id === tab);
    if (target && category !== "all" && target.category !== category) {
      setCategory("all");
    }
    activateTab(tab, { focus: true });
  }

  function selectCategory(next: ToolCategory) {
    setCategory(next);
    const nextTabs = next === "all" ? TOOL_TABS : TOOL_TABS.filter((tab) => tab.category === next);
    if (nextTabs.length > 0 && !nextTabs.some((tab) => tab.id === activeTab)) {
      activateTab(nextTabs[0].id);
    }
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const currentIndex = visibleTabs.findIndex((t) => t.id === activeTab);
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % visibleTabs.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + visibleTabs.length) % visibleTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = visibleTabs.length - 1;
    if (nextIndex >= 0) {
      event.preventDefault();
      activateTab(visibleTabs[nextIndex].id, { focus: true });
    }
  }

  return (
    <SiteShell section="guides">
      <div className="wrap page">
        <Breadcrumbs
          trail={[
            { label: "Home", href: "/" },
            { label: "Tax prep reference", href: "/guides/" },
            { label: "Calculators & checks" },
          ]}
        />
        <PrepReferenceSubnav active="tools" />
        <h1>Calculators and checks</h1>
        <p className="lead">
          Quick checks for the front desk and quality review. Never enter a client's name or Social
          Security number. Also see the <Link href="/prwora/">Refundable credits check</Link>.
        </p>

        <div className="tools-category-row" role="group" aria-label="Filter calculators by category">
          {TOOL_CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              aria-pressed={category === item.id}
              onClick={() => selectCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          className="tools-tab-list tools-tabs"
          role="tablist"
          aria-label="Volunteer calculators and checks"
          onKeyDown={handleTabKeyDown}
        >
          {visibleTabs.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                id={`tool-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`tool-panel-${id}`}
                tabIndex={selected ? 0 : -1}
                className={`tools-tab ${selected ? "is-active" : ""}`}
                onClick={() => activateTab(id)}
              >
                <Icon size={15} aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>

        {(
          [
            { id: "triage", node: <FreeFilingTool data={data} /> },
            { id: "intake-qr-slip", node: <IntakeQrSlipTool /> },
            { id: "qr-runner", node: <QualityReviewRunnerTool /> },
            { id: "filing-status", node: <FilingStatusTreeTool /> },
            { id: "dependent", node: <DependentQualifierTool data={data} /> },
            { id: "education-credits", node: <EducationCreditsTool taxYear={data.activeTaxYear} /> },
            { id: "ss-tax", node: <SocialSecurityTaxTool taxYear={data.activeTaxYear} /> },
            { id: "aca-payback", node: <AcaPaybackTool taxYear={data.activeTaxYear} /> },
            { id: "gig-schedule-c", node: <GigScheduleCTool taxYear={data.activeTaxYear} /> },
            { id: "unbanked-refund", node: <UnbankedRefundTool /> },
            { id: "1099r", node: <SimplifiedMethodTool /> },
            {
              id: "obbba",
              node: (
                <Schedule1AEstimator taxYear={data.activeTaxYear} onSelectTab={selectTab} />
              ),
            },
            { id: "tipped-jobs", node: <TippedOccupationsTool /> },
            { id: "w4-step3", node: <W4Step3Tool /> },
            { id: "vin", node: <VinDecoderTool /> },
            { id: "refund-cutoff", node: <RefundDeadlineTool activeTaxYear={data.activeTaxYear} /> },
            { id: "spt", node: <SubstantialPresenceTool taxYear={data.activeTaxYear} /> },
            { id: "530a", node: <ChildAccountTool /> },
          ] as const
        ).map(({ id, node }) => (
          <div
            key={id}
            id={`tool-panel-${id}`}
            role="tabpanel"
            aria-labelledby={`tool-tab-${id}`}
            {...(activeTab !== id ? ({ hidden: "until-found" } as Record<string, unknown>) : {})}
            ref={(el) => {
              if (!el) return;
              el.onbeforematch = () => activateTab(id);
            }}
          >
            {node}
          </div>
        ))}
      </div>
    </SiteShell>
  );
}

export function ToolsPage() {
  return <SiteDataGate section="guides">{(data) => <ToolsPageContent data={data} />}</SiteDataGate>;
}
