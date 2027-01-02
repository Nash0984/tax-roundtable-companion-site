import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, HelpCircle, Play, XCircle } from "lucide-react";
import {
  fetchDslTemplates,
  formatApiError,
  runDslRule,
  type DslRunResultData,
  type DslTemplateData,
  type SiteShellData,
} from "@/lib/site-data";
import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  containsPersonalDetails,
} from "@/privacy/find-taxpayer-id-numbers";

function statusToneClass(status: string): string {
  if (status === "pass" || status === "applies" || status === "computed") return "is-pass";
  if (status === "fail") return "is-fail";
  return "is-unknown";
}

function VerdictBadge({ verdict }: { verdict: "pass" | "fail" | "unknown" }) {
  if (verdict === "pass") {
    return (
      <span className="rule-verdict-tag is-pass">
        <CheckCircle2 size={15} aria-hidden="true" />
        <span>PASS</span>
      </span>
    );
  }
  if (verdict === "fail") {
    return (
      <span className="rule-verdict-tag is-fail">
        <XCircle size={15} aria-hidden="true" />
        <span>FAIL</span>
      </span>
    );
  }
  return (
    <span className="rule-verdict-tag is-unknown">
      <HelpCircle size={15} aria-hidden="true" />
      <span>UNKNOWN (missing facts)</span>
    </span>
  );
}

export function RulesDslWorkbench({ data }: { data: SiteShellData }) {
  const templatesQuery = useQuery({
    queryKey: ["assistant-dsl-templates"],
    queryFn: fetchDslTemplates,
    staleTime: 300_000,
    retry: 1,
  });

  const templates = templatesQuery.data?.templates ?? [];
  const availableYears = useMemo(() => {
    const yrs = templatesQuery.data?.taxYears?.length
      ? templatesQuery.data.taxYears
      : data.taxSeasons.map((s) => s.taxYear);
    return [...new Set(yrs)].sort((a, b) => b - a);
  }, [data.taxSeasons, templatesQuery.data?.taxYears]);

  const [selectedId, setSelectedId] = useState<string>("eitc_dsl");
  const [selectedYear, setSelectedYear] = useState<number>(data.activeTaxYear);
  const [source, setSource] = useState<string>("");
  const [inputs, setInputs] = useState<Record<string, string | number | boolean>>({});
  const [result, setResult] = useState<DslRunResultData | null>(null);
  const [running, setRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0],
    [templates, selectedId],
  );

  useEffect(() => {
    if (!activeTemplate) return;
    setSource(activeTemplate.source);
    setInputs({ ...activeTemplate.defaultInputs });
    void execute(activeTemplate.source, selectedYear, activeTemplate.defaultInputs);
    // Run once when switching templates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTemplate?.id]);

  async function execute(
    code: string,
    taxYear: number,
    inputMap: Record<string, string | number | boolean>,
  ) {
    const textVals = [
      code,
      ...Object.values(inputMap).filter((v): v is string => typeof v === "string"),
    ];
    if (textVals.some(containsPersonalDetails)) {
      setErrorMessage(ASSISTANT_PRIVACY_BLOCKED_MESSAGE);
      return;
    }

    setRunning(true);
    setErrorMessage("");
    try {
      const cleaned: Record<string, string | number | boolean | null> = {};
      for (const [k, v] of Object.entries(inputMap)) {
        if (v === "") cleaned[k] = null;
        else cleaned[k] = v;
      }
      const res = await runDslRule({ source: code, taxYear, inputs: cleaned });
      setResult(res);
    } catch (err) {
      setErrorMessage(formatApiError(err, "assistant").message);
    } finally {
      setRunning(false);
    }
  }

  function handleSelectTemplate(tpl: DslTemplateData) {
    setSelectedId(tpl.id);
    setResult(null);
  }

  function handleYearChange(yr: number) {
    setSelectedYear(yr);
    if (source.trim()) void execute(source, yr, inputs);
  }

  if (templatesQuery.isLoading && templates.length === 0) {
    return (
      <div className="card" role="status">
        <p>Loading declarative rule templates…</p>
      </div>
    );
  }

  if (templatesQuery.error && templates.length === 0) {
    const apiErr = formatApiError(templatesQuery.error, "assistant");
    return (
      <div className="alert alert-warn" role="alert">
        <strong>{apiErr.title}.</strong> {apiErr.message}
      </div>
    );
  }

  return (
    <div className="rule-sim-layout" data-testid="rules-dsl-workbench">
      <aside className="rule-sim-sidebar" aria-label="Declarative rule templates">
        <div className="rule-sim-year-bar">
          <span className="rule-sim-side-label">Bind DB parameters for</span>
          <div className="chat-year-pills" role="group" aria-label="DSL tax year">
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                className={`chat-year-pill${selectedYear === yr ? " is-active" : ""}`}
                onClick={() => handleYearChange(yr)}
              >
                TY {yr}
              </button>
            ))}
          </div>
        </div>
        <nav className="rule-sim-nav" aria-label="Built-in rules-as-code specs">
          <span className="rule-sim-group-label">
            Built-in templates ({templates.length})
          </span>
          {templates.map((tpl) => {
            const active = activeTemplate?.id === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                className={`rule-sim-nav-btn${active ? " is-active" : ""}`}
                aria-current={active ? "true" : undefined}
                onClick={() => handleSelectTemplate(tpl)}
              >
                <strong>{tpl.title}</strong>
                <span>{tpl.statuteSummary}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="rule-sim-main">
        <section className="rule-sim-form">
          <div className="rule-sim-form-head">
            <div>
              <h2>Declarative rules-as-code editor</h2>
              <p>
                Author and test plain-English rules using three-valued logic (pass, fail, or unknown).
                Uses a safe declarative parser with zero dynamic code execution, bound strictly to
                live PostgreSQL tax parameters.
              </p>
            </div>
          </div>

          <label className="rule-sim-side-label" htmlFor="dsl-source-editor">
            Rule specification
          </label>
          <textarea
            id="dsl-source-editor"
            className="dsl-editor"
            rows={16}
            value={source}
            spellCheck={false}
            onChange={(e) => setSource(e.target.value)}
          />

          <div className="dsl-inputs-grid">
            {Object.entries(inputs).map(([key, val]) => (
              <div className="rule-sim-field" key={key}>
                <label htmlFor={`dsl-inp-${key}`}>{key}</label>
                {typeof val === "boolean" ? (
                  <select
                    id={`dsl-inp-${key}`}
                    className="input"
                    value={String(val)}
                    onChange={(e) => {
                      const next = e.target.value === "true";
                      setInputs((prev) => ({ ...prev, [key]: next }));
                    }}
                  >
                    <option value="true">true</option>
                    <option value="false">false</option>
                  </select>
                ) : (
                  <input
                    id={`dsl-inp-${key}`}
                    type="number"
                    className="input"
                    value={String(val)}
                    placeholder="unknown"
                    onChange={(e) => {
                      const raw = e.target.value;
                      setInputs((prev) => ({
                        ...prev,
                        [key]: raw === "" ? "" : Number(raw),
                      }));
                    }}
                  />
                )}
              </div>
            ))}
          </div>

          {errorMessage && (
            <div className="alert alert-warn" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="rule-sim-submit-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={running}
              data-testid="button-run-dsl"
              onClick={() => void execute(source, selectedYear, inputs)}
            >
              <Play size={15} aria-hidden="true" />
              <span>{running ? "Evaluating…" : "Run rule & test suite"}</span>
            </button>
            <span className="rule-sim-hint">
              Clear any input box to test three-valued unknown propagation.
            </span>
          </div>
        </section>

        {result && (
          <section className="rule-trace-card" data-testid="dsl-run-result">
            {!result.ok ? (
              <div className="alert alert-warn" role="alert">
                <strong>Rule syntax error:</strong>
                <ul>
                  {result.errors.map((err, idx) => (
                    <li key={idx}>
                      Line {err.line}: {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <>
                <div className="rule-trace-header">
                  <div className="rule-trace-meta-row">
                    <VerdictBadge verdict={result.verdict} />
                    <span className="rule-trace-context">
                      TY {result.taxYear} · {result.citation}
                    </span>
                  </div>
                  <h3 className="rule-trace-headline">{result.ruleTitle}</h3>
                  {result.testsSummary.total > 0 && (
                    <p className="rule-trace-summary">
                      Built-in assertions: {result.testsSummary.passed} of {result.testsSummary.total} passed.
                    </p>
                  )}
                </div>

                {result.parametersBound.length > 0 && (
                  <div className="rule-trace-section">
                    <h4 className="rule-trace-subhead">Bound PostgreSQL parameters (TY {result.taxYear})</h4>
                    <ul className="rule-trace-params">
                      {result.parametersBound.map((p) => (
                        <li key={p.alias}>
                          <div className="rule-trace-param-top">
                            <span>
                              <code>{p.alias}</code> ({p.parameterKey})
                            </span>
                            <strong>{p.valueText}</strong>
                          </div>
                          <div className="rule-trace-param-sub">{p.authorityCitation}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="rule-trace-section">
                  <h4 className="rule-trace-subhead">Evaluation trace</h4>
                  <ol className="rule-trace-steps">
                    {result.steps.map((s, idx) => (
                      <li key={idx} className={`rule-step ${statusToneClass(s.status)}`}>
                        <div className="rule-step-top">
                          <span className={`rule-step-status ${statusToneClass(s.status)}`}>
                            {s.value}
                          </span>
                          <strong>
                            {s.kind === "compute" ? `compute ${s.label}` : s.label}
                          </strong>
                        </div>
                        <p className="rule-step-calc">
                          <code>{s.expression}</code>
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>

                {result.tests.length > 0 && (
                  <div className="rule-trace-section">
                    <h4 className="rule-trace-subhead">
                      Inline assertion tests ({result.testsSummary.passed}/{result.testsSummary.total})
                    </h4>
                    <ul className="dsl-test-list">
                      {result.tests.map((t, idx) => (
                        <li key={idx} className={t.passed ? "is-pass" : "is-fail"}>
                          <strong>{t.passed ? "PASS" : "FAIL"}</strong> · {t.name} (expected{" "}
                          <code>{t.expected}</code>, got <code>{t.actual}</code>)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
