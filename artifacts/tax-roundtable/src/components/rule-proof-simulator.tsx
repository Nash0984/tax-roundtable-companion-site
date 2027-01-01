import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Play, RotateCcw } from "lucide-react";
import { Link } from "wouter";
import { safeHttpsHref } from "@/components/content-ui";
import { RuleTraceCard } from "@/components/rule-trace-card";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  evaluateAssistantRule,
  fetchAssistantRules,
  formatApiError,
  type EvaluateRuleResponseData,
  type RuleCatalogEntry,
  type RuleId,
  type SiteShellData,
} from "@/lib/site-data";
import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  containsPersonalDetails,
} from "@/privacy/find-taxpayer-id-numbers";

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
  const { askQuestion, setSelectedYear: setChatYear } = useAssistantChat();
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

  const [selectedRuleId, setSelectedRuleId] = useState<RuleId>(
    initialRuleId ?? "vita_scope",
  );
  const [selectedTaxYear, setSelectedTaxYear] = useState<number>(data.activeTaxYear);
  const [facts, setFacts] = useState<Record<string, string | number | boolean>>({});
  const [result, setResult] = useState<EvaluateRuleResponseData | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [lastPresetId, setLastPresetId] = useState<string | null>(null);

  const activeRule = useMemo(
    () => catalog.find((r) => r.id === selectedRuleId) ?? catalog[0],
    [catalog, selectedRuleId],
  );

  useEffect(() => {
    if (initialRuleId && catalog.some((r) => r.id === initialRuleId)) {
      setSelectedRuleId(initialRuleId);
    }
  }, [catalog, initialRuleId]);

  useEffect(() => {
    if (!activeRule) return;
    const defaultFacts = sanitizeInitialFacts(activeRule);
    setFacts(defaultFacts);
    setLastPresetId(activeRule.presets[0]?.id ?? null);
    void runEvaluation(activeRule.id, selectedTaxYear, defaultFacts);
    // Run once when switching rules cleanly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRule?.id]);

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
    } catch (err) {
      const formatted = formatApiError(err, "assistant");
      setErrorMessage(formatted.message);
    } finally {
      setEvaluating(false);
    }
  }

  function handleSelectRule(rule: RuleCatalogEntry) {
    setSelectedRuleId(rule.id);
    setResult(null);
  }

  function handleSelectYear(nextYear: number) {
    setSelectedTaxYear(nextYear);
    if (activeRule) {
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
    if (!activeRule) return;
    setFacts({});
    setLastPresetId(null);
    void runEvaluation(activeRule.id, selectedTaxYear, {});
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeRule) return;
    void runEvaluation(activeRule.id, selectedTaxYear, facts);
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
          {catalog.map((rule) => {
            const active = rule.id === activeRule.id;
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
        </nav>
      </aside>

      <div className="rule-sim-main">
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
      </div>
    </div>
  );
}
