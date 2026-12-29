import { useId, useState } from "react";
import { AlertCircle, Calculator, CheckCircle2, Landmark } from "lucide-react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import { External } from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import {
  formatApiError,
  formatDate,
  useSiteFigures,
  useTippedOccupations,
} from "@/lib/site-data";
import {
  containsPersonalDetails,
  TAXPAYER_ID_SEARCH_MESSAGE,
} from "@/privacy/find-taxpayer-id-numbers";
import {
  DEFAULT_SCHEDULE_C_PARAMS_2026,
  evaluateScheduleC,
  type ScheduleCOutOfScopeFlags,
} from "@/tools/gig-schedule-c";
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
import {
  filterTippedOccupations,
  tippedOccupationCategories,
} from "@/tools/tipped-occupations";
import { cleanVin, vinProblem } from "@/tools/vin";
import { cents, dollars, NumberField, parseAmount, StartOver, type ToolTab } from "./shared";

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

export function VinDecoderTool() {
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

export function Schedule1AEstimator({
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
        <NumberField label="Modified adjusted gross income (MAGI) ($)" hint="Usually Form 1040, line 11b (add back certain excluded foreign income if applicable)" value={entries.modifiedAgi} onChange={enter("modifiedAgi")} />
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
            hint="Only the FLSA half-time premium is deductible: 1/3 of time-and-a-half (1.5x) pay, or 1/4 of double-time (2x) pay."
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
                : "Tips and overtime require an SSN valid for employment; the age 65 or older deduction requires a valid Social Security number."}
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

export function SimplifiedMethodTool() {
  const [startPeriod, setStartPeriod] = useState<AnnuityStartPeriod>("after-1997");
  const [planType, setPlanType] = useState<AnnuityPlanType>("single");
  const [primaryAge75, setPrimaryAge75] = useState<"no" | "yes">("no");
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
        primaryAge75OrOlder: isJointAfter1997 ? primaryAge75 === "yes" : undefined,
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
    setPrimaryAge75("no");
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

      {isJointAfter1997 && (
        <ChoiceGroup<"no" | "yes">
          legend="Was the primary annuitant age 75 or older when payments started?"
          hint="Used only to check whether the General Rule scope warning applies."
          choices={[
            { value: "no", label: "No (under age 75)" },
            { value: "yes", label: "Yes (age 75 or older)" },
          ]}
          value={primaryAge75}
          onChange={setPrimaryAge75}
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

export function TippedOccupationsTool() {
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

export function GigScheduleCTool({ taxYear }: { taxYear: number }) {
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
        <h2>Gig, cash and rideshare Schedule C scope &amp; {taxYear} mileage</h2>
        <p className="hint">
          Uses the split {taxYear} business mileage rates ({params.firstHalfCentsPerMile}¢ Jan to Jun,{" "}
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

export function SocialSecurityTaxTool({ taxYear }: { taxYear: number }) {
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
