import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Layers, Play, RotateCcw } from "lucide-react";
import { Link } from "wouter";
import { safeHttpsHref } from "@/components/content-ui";
import { RuleTraceCard } from "@/components/rule-trace-card";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  evaluateAssistantRule,
  evaluateHouseholdGraphApi,
  fetchAssistantRules,
  formatApiError,
  type EvaluateRuleResponseData,
  type HouseholdGraphEvaluationData,
  type RuleCatalogEntry,
  type RuleId,
  type SiteShellData,
} from "@/lib/site-data";
import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  containsPersonalDetails,
} from "@/privacy/find-taxpayer-id-numbers";

const CORE_RULE_IDS = new Set<RuleId>([
  "vita_scope",
  "standard_deduction",
  "eitc",
  "ctc",
  "social_security",
  "spt_residency",
  "hardship_fpl",
  "tax_court_post_filing",
]);

const ADVANCED_NUMBER_FIELDS: { id: string; key: string; label: string }[] = [
  { id: "hh-spouse-age", key: "spouseAge", label: "Spouse age" },
  { id: "hh-other-deps", key: "otherDependents", label: "Other dependents (ODC)" },
  { id: "hh-exempt-int", key: "taxExemptInterest", label: "Tax-exempt interest" },
  { id: "hh-qdcg", key: "qualifiedDividendsAndLtcg", label: "Qual. dividends & LTCG" },
  { id: "hh-tips", key: "qualifiedTips", label: "Qualified tips (Sch. 1-A)" },
  { id: "hh-ot", key: "qualifiedOvertime", label: "Qualified overtime (Sch. 1-A)" },
  { id: "hh-car", key: "carLoanInterest", label: "Car loan interest (Sch. 1-A)" },
  { id: "hh-sc-gross", key: "scheduleCGrossReceipts", label: "Schedule C gross receipts" },
  { id: "hh-sc-m1", key: "scheduleCFirstHalfMiles", label: "Sch. C miles (Jan-Jun)" },
  { id: "hh-sc-m2", key: "scheduleCSecondHalfMiles", label: "Sch. C miles (Jul-Dec)" },
  { id: "hh-sc-exp", key: "scheduleCOtherExpenses", label: "Schedule C other expenses" },
  { id: "hh-ira", key: "traditionalIraContribution", label: "Traditional IRA deduction" },
  { id: "hh-hsa", key: "hsaContribution", label: "HSA deduction" },
  { id: "hh-1099r-g", key: "pensionGross", label: "1099-R gross distribution" },
  { id: "hh-1099r-c", key: "pensionPlanCost", label: "1099-R employee cost (9b)" },
  { id: "hh-1099r-prev", key: "pensionPreviouslyRecovered", label: "1099-R previously recovered" },
  { id: "hh-1099r-age", key: "pensionStartAge", label: "1099-R annuity start age" },
  { id: "hh-1099r-mo", key: "pensionMonthsPaid", label: "1099-R months paid (1-12)" },
  { id: "hh-edu", key: "educationExpenses", label: "Education expenses (8863)" },
  { id: "hh-savers", key: "retirementContributionForSavers", label: "Saver's contrib. (8880)" },
  { id: "hh-cdcc", key: "dependentCareExpenses", label: "Dependent care exp. (2441)" },
  { id: "hh-cdcc-n", key: "dependentCareCount", label: "Qualifying care persons" },
  { id: "hh-hhsize", key: "householdSize", label: "ACA household size" },
  { id: "hh-aptc", key: "annualAptc", label: "Annual APTC (1095-A)" },
  { id: "hh-withheld", key: "federalTaxWithheld", label: "Federal tax withheld" },
  { id: "hh-estpay", key: "estimatedTaxPayments", label: "Estimated tax payments" },
];

const ADVANCED_BOOL_FIELDS: { id: string; key: string; label: string }[] = [
  { id: "hh-blind", key: "isBlind", label: "Primary filer blind" },
  { id: "hh-spouse-blind", key: "spouseBlind", label: "Spouse blind" },
  { id: "hh-dep", key: "isDependent", label: "Claimed as dependent" },
  { id: "hh-mfs-apart", key: "mfsLivedApart", label: "MFS lived apart 6+ mo" },
  { id: "hh-1099r-joint", key: "pensionJoint", label: "1099-R joint & survivor" },
  { id: "hh-aotc", key: "aotcEligible", label: "AOTC eligible (first 4 yrs)" },
];

const HOUSEHOLD_DEFAULT_FACTS: Record<string, string | number | boolean> = {
  filingStatus: "mfj",
  age: 42,
  spouseAge: 40,
  earnedIncome: 46000,
  otherIncome: 0,
  investmentIncome: 400,
  socialSecurityBenefits: 0,
  qualifyingChildren: 2,
  qualifyingChildrenUnder17: 2,
  otherDependents: 0,
  hasValidSsn: true,
  filerOrSpouseHasWorkSsn: true,
  childHasWorkSsn: true,
  scheduleCExpenses: 0,
  hasNetLoss: false,
};

function sanitizeInitialFacts(
  rule: RuleCatalogEntry | undefined,
): Record<string, string | number | boolean> {
  if (!rule?.presets.length) return {};
  return { ...rule.presets[0].facts };
}

export function RuleProofSimulator({
  data,
  initialRuleId,
  onSwitchToChat,
}: {
  data: SiteShellData;
  initialRuleId?: RuleId;
  onSwitchToChat: () => void;
}) {
  const { askQuestion, mergeFacts, setSelectedYear: setChatYear } = useAssistantChat();
  const rulesQuery = useQuery({
    queryKey: ["assistant-rules"],
    queryFn: fetchAssistantRules,
    staleTime: 300_000,
    retry: 1,
  });

  const catalog = rulesQuery.data?.rules ?? [];
  const availableYears = useMemo(() => {
    const yrs = rulesQuery.data?.taxYears?.length
      ? rulesQuery.data.taxYears
      : data.taxSeasons.map((s) => s.taxYear);
    return [...new Set(yrs)].sort((a, b) => b - a);
  }, [data.taxSeasons, rulesQuery.data?.taxYears]);

  const [graphMode, setGraphMode] = useState(false);
  const [selectedRuleId, setSelectedRuleId] = useState<RuleId>(
    initialRuleId ?? "vita_scope",
  );
  const [selectedTaxYear, setSelectedTaxYear] = useState<number>(data.activeTaxYear);
  const [facts, setFacts] = useState<Record<string, string | number | boolean>>({});
  const [result, setResult] = useState<EvaluateRuleResponseData | null>(null);
  const [householdResult, setHouseholdResult] = useState<HouseholdGraphEvaluationData | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [lastPresetId, setLastPresetId] = useState<string | null>(null);
  const [ruleSearch, setRuleSearch] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<
    "all" | "determined_pass" | "conditional" | "determined_fail" | "needs_facts"
  >("all");

  const filteredCatalog = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.statuteSummary.toLowerCase().includes(q) ||
        r.shortDescription.toLowerCase().includes(q),
    );
  }, [catalog, ruleSearch]);
  const coreRules = useMemo(
    () => filteredCatalog.filter((r) => CORE_RULE_IDS.has(r.id)),
    [filteredCatalog],
  );
  const extendedRules = useMemo(
    () => filteredCatalog.filter((r) => !CORE_RULE_IDS.has(r.id)),
    [filteredCatalog],
  );

  const activeRule = useMemo(
    () => catalog.find((r) => r.id === selectedRuleId) ?? catalog[0],
    [catalog, selectedRuleId],
  );

  useEffect(() => {
    if (initialRuleId && catalog.some((r) => r.id === initialRuleId)) {
      setGraphMode(false);
      setSelectedRuleId(initialRuleId);
    }
  }, [catalog, initialRuleId]);

  useEffect(() => {
    if (graphMode || !activeRule) return;
    const defaultFacts = sanitizeInitialFacts(activeRule);
    setFacts(defaultFacts);
    setLastPresetId(activeRule.presets[0]?.id ?? null);
    void runEvaluation(activeRule.id, selectedTaxYear, defaultFacts);
    // Run once when switching rules cleanly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRule?.id, graphMode]);

  async function runHousehold(
    taxYear: number,
    factValues: Record<string, string | number | boolean>,
  ) {
    const stringValues = Object.values(factValues).filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0,
    );
    if (stringValues.some(containsPersonalDetails)) {
      setErrorMessage(ASSISTANT_PRIVACY_BLOCKED_MESSAGE);
      return;
    }
    setEvaluating(true);
    setErrorMessage("");
    try {
      const cleaned: Record<string, string | number | boolean | null> = {};
      for (const [k, v] of Object.entries(factValues)) {
        if (v === "" || v === undefined) continue;
        cleaned[k] = v;
      }
      const res = await evaluateHouseholdGraphApi({ taxYear, facts: cleaned });
      setHouseholdResult(res);
      mergeFacts(cleaned);
    } catch (err) {
      setErrorMessage(formatApiError(err, "assistant").message);
    } finally {
      setEvaluating(false);
    }
  }

  async function runEvaluation(
    ruleId: RuleId,
    taxYear: number,
    factValues: Record<string, string | number | boolean>,
  ) {
    const stringValues = Object.values(factValues).filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0,
    );
    if (stringValues.some(containsPersonalDetails)) {
      setErrorMessage(ASSISTANT_PRIVACY_BLOCKED_MESSAGE);
      return;
    }

    setEvaluating(true);
    setErrorMessage("");
    try {
      const cleaned: Record<string, string | number | boolean | null> = {};
      for (const [k, v] of Object.entries(factValues)) {
        if (v === "" || v === undefined) continue;
        cleaned[k] = v;
      }
      const res = await evaluateAssistantRule({
        ruleId,
        taxYear,
        facts: cleaned,
      });
      setResult(res);
      mergeFacts(cleaned);
    } catch (err) {
      const formatted = formatApiError(err, "assistant");
      setErrorMessage(formatted.message);
    } finally {
      setEvaluating(false);
    }
  }

  function handleSelectGraphMode() {
    setGraphMode(true);
    setFacts({ ...HOUSEHOLD_DEFAULT_FACTS });
    void runHousehold(selectedTaxYear, HOUSEHOLD_DEFAULT_FACTS);
  }

  function handleSelectRule(rule: RuleCatalogEntry) {
    setGraphMode(false);
    setSelectedRuleId(rule.id);
    setResult(null);
  }

  function handleSelectYear(nextYear: number) {
    setSelectedTaxYear(nextYear);
    if (graphMode) {
      void runHousehold(nextYear, facts);
    } else if (activeRule) {
      void runEvaluation(activeRule.id, nextYear, facts);
    }
  }

  function handleLoadPreset(presetId: string) {
    if (!activeRule) return;
    const preset = activeRule.presets.find((p) => p.id === presetId);
    if (!preset) return;
    const nextFacts = { ...preset.facts };
    setFacts(nextFacts);
    setLastPresetId(preset.id);
    void runEvaluation(activeRule.id, selectedTaxYear, nextFacts);
  }

  function handleClearFacts() {
    setFacts({});
    setLastPresetId(null);
    if (graphMode) {
      void runHousehold(selectedTaxYear, {});
    } else if (activeRule) {
      void runEvaluation(activeRule.id, selectedTaxYear, {});
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (graphMode) {
      void runHousehold(selectedTaxYear, facts);
    } else if (activeRule) {
      void runEvaluation(activeRule.id, selectedTaxYear, facts);
    }
  }

  function handleExplainInChat() {
    if (!result) return;
    const t = result.ruleTrace;
    const factParts = t.factsUsed.map((f) => `${f.label}: ${f.value}`).join("; ");
    const prompt = factParts
      ? `Explain the tax year ${t.taxYear} statutory rules, exceptions, and result (${t.headline}) for ${t.ruleTitle} given: ${factParts}.`
      : `Explain the tax year ${t.taxYear} statutory rules, income thresholds, and defeasible exceptions for ${t.ruleTitle}.`;
    setChatYear(t.taxYear);
    onSwitchToChat();
    void askQuestion(prompt);
  }

  if (rulesQuery.isLoading && !catalog.length) {
    return (
      <div className="card" role="status" aria-live="polite">
        <p>Loading statutory rule modules…</p>
      </div>
    );
  }

  if (rulesQuery.error && !catalog.length) {
    const apiErr = formatApiError(rulesQuery.error, "assistant");
    return (
      <div className="alert alert-warn" role="alert">
        <strong>{apiErr.title}.</strong> {apiErr.message}
      </div>
    );
  }

  if (!activeRule) return null;

  const est = householdResult?.taxEstimate;

  return (
    <div className="rule-sim-layout" data-testid="rule-proof-simulator">
      <aside className="rule-sim-sidebar" aria-label="Rule modules">
        <div className="rule-sim-year-bar">
          <span className="rule-sim-side-label">Tax year</span>
          <div className="chat-year-pills" role="group" aria-label="Simulator tax year">
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                className={`chat-year-pill${selectedTaxYear === yr ? " is-active" : ""}`}
                onClick={() => handleSelectYear(yr)}
              >
                TY {yr}
              </button>
            ))}
          </div>
        </div>

        <nav className="rule-sim-nav" aria-label="Available statutory rule checks">
          <button
            type="button"
            className={`rule-sim-nav-btn is-household${graphMode ? " is-active" : ""}`}
            aria-current={graphMode ? "true" : undefined}
            data-testid="button-sim-household"
            onClick={handleSelectGraphMode}
          >
            <strong>
              <Layers size={14} aria-hidden="true" /> Household graph (all {catalog.length} rules)
            </strong>
            <span>Cascading Form 1040, credits &amp; scope</span>
          </button>

          <input
            type="search"
            className="input rule-sim-search"
            aria-label="Filter statutory rule modules"
            placeholder={`Filter ${catalog.length} rules...`}
            value={ruleSearch}
            onChange={(e) => setRuleSearch(e.target.value)}
          />

          {coreRules.length > 0 && (
            <>
              <span className="rule-sim-group-label">
                Core gates &amp; credits ({coreRules.length})
              </span>
              {coreRules.map((rule) => {
                const active = !graphMode && rule.id === activeRule.id;
                return (
                  <button
                    key={rule.id}
                    type="button"
                    className={`rule-sim-nav-btn${active ? " is-active" : ""}`}
                    aria-current={active ? "true" : undefined}
                    data-testid={`button-sim-rule-${rule.id}`}
                    onClick={() => handleSelectRule(rule)}
                  >
                    <strong>{rule.title}</strong>
                    <span>{rule.statuteSummary}</span>
                  </button>
                );
              })}
            </>
          )}

          {extendedRules.length > 0 && (
            <>
              <span className="rule-sim-group-label">
                Calculator-parity rules ({extendedRules.length})
              </span>
              {extendedRules.map((rule) => {
                const active = !graphMode && rule.id === activeRule.id;
                return (
                  <button
                    key={rule.id}
                    type="button"
                    className={`rule-sim-nav-btn${active ? " is-active" : ""}`}
                    aria-current={active ? "true" : undefined}
                    data-testid={`button-sim-rule-${rule.id}`}
                    onClick={() => handleSelectRule(rule)}
                  >
                    <strong>{rule.title}</strong>
                    <span>{rule.statuteSummary}</span>
                  </button>
                );
              })}
            </>
          )}
        </nav>
      </aside>

      <div className="rule-sim-main">
        {graphMode ? (
          <>
            <form className="rule-sim-form" onSubmit={handleSubmit}>
              <div className="rule-sim-form-head">
                <div>
                  <h2>Unified Household Fact Graph &amp; Form 1040 estimate</h2>
                  <p>
                    Enter shared non-identifying facts once. Schedule C/SE tax, 1099-R Simplified
                    Method, taxable Social Security, above-the-line deductions, AGI, standard and
                    Schedule 1-A deductions, LTCG/NIIT, CTC/ACTC, EITC, education, Saver&apos;s,
                    CDCC, ACA Form 8962, withholding, and all 18 statutory gates update together.
                  </p>
                </div>
                <button type="button" className="figures-action-btn" onClick={handleClearFacts}>
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Clear facts</span>
                </button>
              </div>

              <div className="rule-sim-fields">
                <div className="rule-sim-field">
                  <label htmlFor="hh-filing">Filing status</label>
                  <select
                    id="hh-filing"
                    className="input"
                    value={String(facts.filingStatus ?? "")}
                    onChange={(e) =>
                      setFacts((p) => ({ ...p, filingStatus: e.target.value }))
                    }
                  >
                    <option value="">Unknown</option>
                    <option value="single">Single</option>
                    <option value="mfj">Married Filing Jointly</option>
                    <option value="hoh">Head of Household</option>
                    <option value="qss">Qualifying Surviving Spouse</option>
                    <option value="mfs">Married Filing Separately</option>
                  </select>
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-earned">Earned income (USD)</label>
                  <input
                    id="hh-earned"
                    type="number"
                    className="input"
                    value={facts.earnedIncome === undefined ? "" : String(facts.earnedIncome)}
                    onChange={(e) =>
                      setFacts((p) => ({
                        ...p,
                        earnedIncome: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-other">Other taxable income (USD)</label>
                  <input
                    id="hh-other"
                    type="number"
                    className="input"
                    value={facts.otherIncome === undefined ? "" : String(facts.otherIncome)}
                    onChange={(e) =>
                      setFacts((p) => ({
                        ...p,
                        otherIncome: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-ss">Social Security benefits (SSA-1099)</label>
                  <input
                    id="hh-ss"
                    type="number"
                    className="input"
                    value={
                      facts.socialSecurityBenefits === undefined
                        ? ""
                        : String(facts.socialSecurityBenefits)
                    }
                    onChange={(e) =>
                      setFacts((p) => ({
                        ...p,
                        socialSecurityBenefits: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-invest">Investment income (USD)</label>
                  <input
                    id="hh-invest"
                    type="number"
                    className="input"
                    value={facts.investmentIncome === undefined ? "" : String(facts.investmentIncome)}
                    onChange={(e) =>
                      setFacts((p) => ({
                        ...p,
                        investmentIncome: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-kids">Qualifying children under 17</label>
                  <input
                    id="hh-kids"
                    type="number"
                    className="input"
                    value={facts.qualifyingChildren === undefined ? "" : String(facts.qualifyingChildren)}
                    onChange={(e) => {
                      const n = e.target.value === "" ? "" : Number(e.target.value);
                      setFacts((p) => ({
                        ...p,
                        qualifyingChildren: n,
                        qualifyingChildrenUnder17: n,
                      }));
                    }}
                  />
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-age">Primary filer age</label>
                  <input
                    id="hh-age"
                    type="number"
                    className="input"
                    value={facts.age === undefined ? "" : String(facts.age)}
                    onChange={(e) =>
                      setFacts((p) => ({
                        ...p,
                        age: e.target.value === "" ? "" : Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="rule-sim-field">
                  <label htmlFor="hh-ssn">Work-valid SSNs present</label>
                  <select
                    id="hh-ssn"
                    className="input"
                    value={
                      facts.hasValidSsn === true
                        ? "true"
                        : facts.hasValidSsn === false
                          ? "false"
                          : ""
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "") {
                        setFacts((p) => {
                          const next = { ...p };
                          delete next.hasValidSsn;
                          delete next.filerOrSpouseHasWorkSsn;
                          delete next.childHasWorkSsn;
                          return next;
                        });
                      } else {
                        const b = v === "true";
                        setFacts((p) => ({
                          ...p,
                          hasValidSsn: b,
                          filerOrSpouseHasWorkSsn: b,
                          childHasWorkSsn: b,
                        }));
                      }
                    }}
                  >
                    <option value="">Unknown</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </div>
              </div>

              <details className="rule-sim-advanced">
                <summary>
                  Additional income, deductions, credits, status &amp; withholding
                </summary>
                <div className="rule-sim-fields rule-sim-fields--nested">
                  {ADVANCED_NUMBER_FIELDS.map((f) => (
                    <div className="rule-sim-field" key={f.key}>
                      <label htmlFor={f.id}>{f.label}</label>
                      <input
                        id={f.id}
                        type="number"
                        className="input"
                        placeholder="0"
                        value={facts[f.key] === undefined ? "" : String(facts[f.key])}
                        onChange={(e) =>
                          setFacts((p) => {
                            const next = { ...p };
                            if (e.target.value === "") delete next[f.key];
                            else next[f.key] = Number(e.target.value);
                            return next;
                          })
                        }
                      />
                    </div>
                  ))}
                  {ADVANCED_BOOL_FIELDS.map((f) => (
                    <div className="rule-sim-field" key={f.key}>
                      <label htmlFor={f.id}>{f.label}</label>
                      <select
                        id={f.id}
                        className="input"
                        value={
                          facts[f.key] === true
                            ? "true"
                            : facts[f.key] === false
                              ? "false"
                              : ""
                        }
                        onChange={(e) => {
                          const v = e.target.value;
                          setFacts((p) => {
                            const next = { ...p };
                            if (v === "") delete next[f.key];
                            else next[f.key] = v === "true";
                            return next;
                          });
                        }}
                      >
                        <option value="">Unknown</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                      </select>
                    </div>
                  ))}
                </div>
              </details>

              {errorMessage && (
                <div className="alert alert-warn" role="alert">
                  {errorMessage}
                </div>
              )}

              <div className="rule-sim-submit-row">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={evaluating}
                  data-testid="button-run-household"
                >
                  <Play size={15} aria-hidden="true" />
                  <span>{evaluating ? "Evaluating graph…" : "Evaluate household graph"}</span>
                </button>
              </div>
            </form>

            {householdResult && (
              <div className="household-results" data-testid="household-results">
                <div className="household-summary-grid">
                  <div className="hh-kpi">
                    <span>Rules passed</span>
                    <strong>{householdResult.verdictSummary.passedCount}</strong>
                  </div>
                  <div className="hh-kpi">
                    <span>Conditional</span>
                    <strong>{householdResult.verdictSummary.conditionalCount}</strong>
                  </div>
                  <div className="hh-kpi">
                    <span>Ineligible / out</span>
                    <strong>{householdResult.verdictSummary.failedCount}</strong>
                  </div>
                  <div className="hh-kpi">
                    <span>Needs facts</span>
                    <strong>{householdResult.verdictSummary.needsFactsCount}</strong>
                  </div>
                </div>

                {est?.ready && (
                  <section className="rule-trace-card" aria-label="Form 1040 computation">
                    <h3 className="rule-trace-headline">
                      Estimated TY {est.taxYear} Form 1040 summary
                    </h3>
                    <p className="rule-trace-summary">
                      Marginal bracket: {Math.round((est.marginalRate ?? 0) * 100)}% · Effective
                      rate: {est.effectiveRate ?? 0}% of AGI · {est.bracketSourceCitation}
                    </p>
                    <div className="household-summary-grid hh-form1040-kpis">
                      <div className="hh-kpi">
                        <span>Estimated AGI</span>
                        <strong>
                          {est.estimatedAgi !== null
                            ? `$${Math.round(est.estimatedAgi).toLocaleString("en-US")}`
                            : "N/A"}
                        </strong>
                      </div>
                      <div className="hh-kpi">
                        <span>Total tax before payments</span>
                        <strong>
                          {est.totalTaxBeforePayments != null
                            ? `$${Math.round(est.totalTaxBeforePayments).toLocaleString("en-US")}`
                            : `$${Math.round(est.taxAfterNonrefundableCredits ?? 0).toLocaleString("en-US")}`}
                        </strong>
                      </div>
                      <div className="hh-kpi">
                        <span>Credits &amp; payments</span>
                        <strong>
                          $
                          {Math.round(
                            (est.totalRefundableCredits ?? 0) + (est.totalPayments ?? 0),
                          ).toLocaleString("en-US")}
                        </strong>
                      </div>
                      <div className="hh-kpi">
                        <span>
                          {(est.netTaxOrRefund ?? 0) < 0 ? "Estimated refund" : "Balance due"}
                        </span>
                        <strong>
                          {est.netTaxOrRefund !== null
                            ? `$${Math.abs(Math.round(est.netTaxOrRefund)).toLocaleString("en-US")}`
                            : "N/A"}
                        </strong>
                      </div>
                    </div>
                    <div className="tbl-wrap">
                      <table className="tbl numbers-table">
                        <thead>
                          <tr>
                            <th scope="col">Line</th>
                            <th scope="col" className="num">Amount</th>
                            <th scope="col">Basis</th>
                          </tr>
                        </thead>
                        <tbody>
                          {est.lines.map((line) => (
                            <tr key={line.id}>
                              <th scope="row">
                                {line.label}
                                <span className="credits-note">{line.detail}</span>
                              </th>
                              <td className="num numbers-now">
                                {line.amount !== null
                                  ? `${line.amount < 0 ? "-" : ""}$${Math.abs(line.amount).toLocaleString("en-US")}`
                                  : "N/A"}
                              </td>
                              <td>{line.authorityCitation}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {householdResult.priorityMissingFacts.length > 0 && (
                  <section className="rule-trace-card" aria-label="Highest-impact missing facts">
                    <h3 className="rule-trace-subhead">
                      Top missing facts unlocking multiple rules
                    </h3>
                    <ul className="hh-priority-missing">
                      {householdResult.priorityMissingFacts.map((item) => (
                        <li key={item.fact}>
                          <strong>{item.fact}</strong> ({item.unlocksRules.length}{" "}
                          {item.unlocksRules.length === 1 ? "rule" : "rules"}:{" "}
                          {item.unlocksRules.slice(0, 3).join(", ")}
                          {item.unlocksRules.length > 3
                            ? ` +${item.unlocksRules.length - 3} more`
                            : ""}
                          )
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {householdResult.cascadeEdges.length > 0 && (
                  <section className="rule-trace-card" aria-label="Fact dependency cascade">
                    <h3 className="rule-trace-subhead">Cascaded dependencies</h3>
                    <ul className="hh-cascade-list">
                      {householdResult.cascadeEdges.map((edge, idx) => (
                        <li key={idx}>
                          <strong>{edge.from}</strong> <ArrowRight size={12} aria-hidden="true" />{" "}
                          <strong>{edge.to}</strong>: {edge.effect}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <div className="hh-filter-bar" role="group" aria-label="Filter rule traces by verdict">
                  {(
                    [
                      { id: "all", label: `All (${householdResult.ruleTraces.length})` },
                      { id: "determined_pass", label: `Passed (${householdResult.verdictSummary.passedCount})` },
                      { id: "conditional", label: `Conditional (${householdResult.verdictSummary.conditionalCount})` },
                      { id: "determined_fail", label: `Ineligible / out (${householdResult.verdictSummary.failedCount})` },
                      { id: "needs_facts", label: `Needs facts (${householdResult.verdictSummary.needsFactsCount})` },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`chat-year-pill${verdictFilter === chip.id ? " is-active" : ""}`}
                      onClick={() => setVerdictFilter(chip.id)}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="hh-traces-stack">
                  {householdResult.ruleTraces
                    .filter((trace) =>
                      verdictFilter === "all" ? true : trace.verdictStatus === verdictFilter,
                    )
                    .map((trace) => (
                      <RuleTraceCard key={trace.ruleId} trace={trace} compact />
                    ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <form className="rule-sim-form" onSubmit={handleSubmit}>
              <div className="rule-sim-form-head">
                <div>
                  <h2>{activeRule.title}</h2>
                  <p>{activeRule.shortDescription}</p>
                </div>
                {activeRule.calculatorTab && activeRule.calculatorLabel && (
                  <Link
                    className="figures-action-btn"
                    href={`/tools/?tab=${activeRule.calculatorTab}`}
                  >
                    {activeRule.calculatorLabel}
                  </Link>
                )}
              </div>

              {activeRule.presets.length > 0 && (
                <div className="rule-sim-presets">
                  <span className="rule-sim-side-label">Sample non-PII scenarios:</span>
                  <div className="rule-sim-preset-row">
                    {activeRule.presets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className={`chat-year-pill${lastPresetId === preset.id ? " is-active" : ""}`}
                        onClick={() => handleLoadPreset(preset.id)}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="figures-action-btn"
                      onClick={handleClearFacts}
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>Test incomplete facts</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="rule-sim-fields">
                {activeRule.fields.map((field) => {
                  const inputId = `sim-field-${activeRule.id}-${field.key}`;
                  const rawVal = facts[field.key];
                  if (field.type === "boolean") {
                    const boolVal =
                      rawVal === true ? "true" : rawVal === false ? "false" : "";
                    return (
                      <div className="rule-sim-field" key={field.key}>
                        <label htmlFor={inputId}>{field.label}</label>
                        <select
                          id={inputId}
                          className="input"
                          value={boolVal}
                          onChange={(e) => {
                            const v = e.target.value;
                            setLastPresetId(null);
                            setFacts((prev) => {
                              const next = { ...prev };
                              if (v === "") delete next[field.key];
                              else next[field.key] = v === "true";
                              return next;
                            });
                          }}
                        >
                          <option value="">Unknown / not entered</option>
                          <option value="true">Yes</option>
                          <option value="false">No</option>
                        </select>
                        {field.hint && <span className="rule-sim-hint">{field.hint}</span>}
                      </div>
                    );
                  }

                  if (field.type === "select") {
                    return (
                      <div className="rule-sim-field" key={field.key}>
                        <label htmlFor={inputId}>{field.label}</label>
                        <select
                          id={inputId}
                          className="input"
                          value={typeof rawVal === "string" || typeof rawVal === "number" ? String(rawVal) : ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            setLastPresetId(null);
                            setFacts((prev) => {
                              const next = { ...prev };
                              if (v === "") delete next[field.key];
                              else next[field.key] = v;
                              return next;
                            });
                          }}
                        >
                          <option value="">Unknown / not selected</option>
                          {(field.options ?? []).map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {field.hint && <span className="rule-sim-hint">{field.hint}</span>}
                      </div>
                    );
                  }

                  return (
                    <div className="rule-sim-field" key={field.key}>
                      <label htmlFor={inputId}>{field.label}</label>
                      <input
                        id={inputId}
                        type="number"
                        className="input"
                        placeholder={field.placeholder || "Unknown"}
                        value={typeof rawVal === "number" || typeof rawVal === "string" ? String(rawVal) : ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setLastPresetId(null);
                          setFacts((prev) => {
                            const next = { ...prev };
                            if (v === "") delete next[field.key];
                            else next[field.key] = Number(v);
                            return next;
                          });
                        }}
                      />
                      {field.hint && <span className="rule-sim-hint">{field.hint}</span>}
                    </div>
                  );
                })}
              </div>

              {errorMessage && (
                <div className="alert alert-warn" role="alert">
                  {errorMessage}
                </div>
              )}

              <div className="rule-sim-submit-row">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={evaluating}
                  data-testid="button-evaluate-rule"
                >
                  <Play size={15} aria-hidden="true" />
                  <span>{evaluating ? "Evaluating…" : "Run rule proof"}</span>
                </button>
                <span className="rule-sim-hint">
                  Leave any field blank to inspect Fact Graph unknown branches and required follow-up questions.
                </span>
              </div>
            </form>

            {result?.ruleTrace && (
              <RuleTraceCard
                trace={result.ruleTrace}
                onExplainInChat={handleExplainInChat}
              />
            )}

            {result?.evidence && result.evidence.length > 0 && (
              <section className="rule-sim-evidence" aria-label="Matched site guides and IRS references">
                <h3>Matched references ({result.evidence.length})</h3>
                <ul className="rule-sim-evidence-list">
                  {result.evidence.map((item) => {
                    const primaryHref = safeHttpsHref(item.primarySources[0]?.url ?? "");
                    return (
                      <li key={item.id}>
                        <strong>{item.title}</strong>
                        {item.section ? ` · ${item.section}` : ""}
                        <p>{item.text}</p>
                        <div className="chat-source-links">
                          {item.url && item.url.startsWith("/") && <Link href={item.url}>Open guide</Link>}
                          {primaryHref && (
                            <a href={primaryHref} target="_blank" rel="noopener noreferrer">
                              {item.primarySources[0]?.label || "IRS source"}{" "}
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
