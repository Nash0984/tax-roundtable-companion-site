import { useId, useState } from "react";
import { AlertCircle, BookOpen, CheckCircle2, FileSpreadsheet } from "lucide-react";
import { Link } from "wouter";
import { ChoiceGroup } from "@/components/choice-group";
import { External } from "@/components/content-ui";
import { CopyNoteButton } from "@/components/copy-note-button";
import { formatApiError, formatDate, useSiteFigures, type SiteShellData } from "@/lib/site-data";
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
import { calculateW4Step3 } from "@/tools/w4-step3-credits";
import { cents, dollars, NumberField, parseAmount, StartOver } from "./shared";

export function ChildAccountTool() {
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
          Form 4547 opens a Trump Account, a savings account for a child under age 18 at the end of
          the calendar year (IRC &sect; 530A(b)(1)(A)). The Treasury adds $1,000 for some children.
        </p>
      </div>

      <ChoiceGroup
        legend="When was the child born?"
        choices={[
          { value: "2025-2028", label: "2025 to 2028" },
          { value: "under-18", label: "Before 2025, and under 18 at year-end" },
          { value: "adult", label: "Turns 18 or older during the calendar year" },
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
                  : "The child must be under age 18 at the end of the calendar year and have a Social Security number before the form is filed."}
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
          , the account is excluded from SSI resources during the growth period, but the entire
          withdrawable balance becomes a countable SSI resource on January 1 of the calendar year
          the child turns 18 (even without taking a withdrawal). For eligible children with
          disabilities, ask a benefits navigator about the Age-17 ABLE account rollover option,
          which must occur during the calendar year the child turns 17 (IRC &sect; 529A /
          &sect; 530A). Separately, under 26 U.S.C. &sect; 6409, federal tax refunds are excluded
          from income, and from resources for 12 months, for federally funded programs (SNAP,
          Medicaid, SSI, TANF, and others).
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

export function DependentQualifierTool({ data }: { data: SiteShellData }) {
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
                    ? `Must be less than ${dollars(qrLimit)} for tax year ${data.activeTaxYear} (taxable gross income only).`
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

export function W4Step3Tool({ data }: { data: SiteShellData }) {
  const figures = useSiteFigures();
  const [joint, setJoint] = useState<"no" | "yes">("no");
  const [income, setIncome] = useState("");
  const [children, setChildren] = useState("0");
  const [otherDeps, setOtherDeps] = useState("0");
  const [otherCredits, setOtherCredits] = useState("0");

  const ctcYears = (figures.data?.parameters ?? [])
    .filter((p) => p.parameterKey === "child_tax_credit_max")
    .map((p) => p.taxYear);
  const w4Year =
    ctcYears.length > 0
      ? Math.max(...ctcYears)
      : Math.max(...data.taxSeasons.map((s) => s.taxYear), data.activeTaxYear + 1);

  const paramForW4 = (key: string) =>
    figures.data?.parameters.find((p) => p.parameterKey === key && p.taxYear === w4Year);
  const ctcW4 = paramForW4("child_tax_credit_max");
  const odcW4 = paramForW4("credit_for_other_dependents_max");
  const figuresError =
    figures.error && !figures.data ? formatApiError(figures.error, "bootstrap") : null;

  const ready =
    income.trim() !== "" &&
    Number.isFinite(parseFloat(income)) &&
    typeof ctcW4?.valueNumeric === "number" &&
    typeof odcW4?.valueNumeric === "number";

  const result = ready
    ? calculateW4Step3({
        isJointReturn: joint === "yes",
        totalIncome: Number(income),
        qualifyingChildrenUnder17: Number(children),
        otherDependents: Number(otherDeps),
        childTaxCreditPerChild: ctcW4.valueNumeric!,
        otherDependentCredit: odcW4.valueNumeric!,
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
        <h2>{w4Year} Form W-4 Step 3 (Credits)</h2>
        <p className="hint">
          Helps workers estimate Step 3 on the 8-page {w4Year} Form W-4. Nothing entered here leaves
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
          { value: "no", label: "No (Single, HoH, QSS, or MFS — $200,000 limit)" },
          { value: "yes", label: "Yes (Married Filing Jointly — $400,000 limit)" },
        ]}
        value={joint}
        onChange={setJoint}
      />

      <div className="tools-num-grid">
        <NumberField
          label={`Expected ${w4Year} total income ($)`}
          value={income}
          onChange={setIncome}
        />
        <NumberField
          label="Qualifying children under age 17"
          hint={
            ctcW4
              ? `${dollars(ctcW4.valueNumeric ?? 0)} per child on ${w4Year} Form W-4 Step 3(a).`
              : `Loading ${w4Year} amount…`
          }
          value={children}
          onChange={setChildren}
        />
        <NumberField
          label="Other dependents"
          hint={
            odcW4
              ? `${dollars(odcW4.valueNumeric ?? 0)} per dependent on ${w4Year} Form W-4 Step 3(b).`
              : `Loading ${w4Year} amount…`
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
        {!figuresError && !figures.data && <p>Loading {w4Year} credit amounts…</p>}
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
                    `${w4Year} Form W-4 Step 3 total: ${dollars(result.step3Total)}`,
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
        Source: <External href="https://www.irs.gov/pub/irs-pdf/fw4.pdf">IRS Form W-4 ({w4Year})</External>{" "}
        · <Link href="/guides/form-w4-2027-withholding-and-credits-worksheet/">Form W-4 guide</Link>
        {ctcW4 && (
          <>
            {" "}
            · Checked {formatDate(ctcW4.verifiedOn)}.
          </>
        )}
      </p>
    </div>
  );
}

export function AcaPaybackTool({ taxYear }: { taxYear: number }) {
  const figures = useSiteFigures();
  const [householdSize, setHouseholdSize] = useState("1");
  const [magi, setMagi] = useState("");
  const [aptc, setAptc] = useState("");
  const [age50, setAge50] = useState<"no" | "yes">("no");
  const [hsaCoverage, setHsaCoverage] = useState<HsaCoverage>("none");
  const [age55ForHsa, setAge55ForHsa] = useState<"no" | "yes">("no");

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
    hsaCatchUp55Plus: DEFAULT_ACA_PAYBACK_PARAMS_2026.hsaCatchUp55Plus,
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
          age55OrOlderForHsa: hsaCoverage !== "none" && age55ForHsa === "yes",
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
    setAge55ForHsa("no");
  };

  return (
    <div className="card tools-panel">
      <div>
        <h2>Form 1095-A and {taxYear} APTC payback check</h2>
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
        onChange={(next) => {
          setHsaCoverage(next);
          if (next === "none") setAge55ForHsa("no");
        }}
      />
      {hsaCoverage !== "none" && (
        <ChoiceGroup
          legend="Is the HSA-eligible individual age 55 or older at year-end?"
          choices={[
            { value: "no", label: "No" },
            { value: "yes", label: `Yes (+${dollars(params.hsaCatchUp55Plus ?? 1_000)} catch-up)` },
          ]}
          value={age55ForHsa}
          onChange={setAge55ForHsa}
        />
      )}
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
                : `400% FPL limit for size ${Math.floor(sizeVal!)}: ${dollars(result.threshold400Fpl)}. ${taxYear >= 2026 ? `Note: in ${taxYear}, any excess advance credit below 400% FPL is still repaid in full with no cap.` : `Check Form 8962 repayment caps for ${taxYear}.`}`}
            </p>
            <p className="hint">
              Important: Traditional IRA deductibility phases out for filers (or spouses) covered by
              a workplace retirement plan above IRS MAGI limits, and HSA contributions require
              eligible HDHP coverage during {taxYear} (no disqualifying coverage).
            </p>
            <div className="figures-row-actions">
              <CopyNoteButton
                text={[
                  `ACA APTC payback check (${taxYear}, zero PII)`,
                  `Household size: ${Math.floor(sizeVal!)}; 400% FPL limit (48 states/DC): ${dollars(result.threshold400Fpl)}`,
                  `MAGI: ${dollars(magiVal!)} (${result.percentOfFpl}% FPL); APTC received: ${dollars(aptcVal!)}`,
                  result.exceeds400Cliff
                    ? `Over cliff by ${dollars(result.dollarsOverCliff)}. Max IRA/HSA mitigation: ${dollars(result.maxCombinedMitigation)}.`
                    : taxYear >= 2026
                      ? `Below 400% FPL; remember ${taxYear} has no APTC repayment cap for excess advance credit.`
                      : `Below 400% FPL; check Form 8962 repayment caps for ${taxYear}.`,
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
        <External href="https://www.irs.gov/forms-pubs/about-form-8962">
          IRS Form 8962 and instructions
        </External>{" "}
        · <Link href="/guides/marketplace-form-1095a-and-form-8962/">Marketplace 1095-A &amp; 8962 guide</Link>
      </p>
    </div>
  );
}

export function EducationCreditsTool({ taxYear }: { taxYear: number }) {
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
