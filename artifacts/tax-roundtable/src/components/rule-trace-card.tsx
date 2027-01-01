import { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  HelpCircle,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Link } from "wouter";
import { safeHttpsHref } from "@/components/content-ui";
import type {
  RuleConditionStatus,
  RuleEvaluationTrace,
  RuleExceptionCheckData,
  RuleVerdictStatus,
} from "@/lib/site-data";

const VERDICT_META: Record<
  RuleVerdictStatus,
  { label: string; toneClass: string }
> = {
  determined_pass: { label: "Rule check passed", toneClass: "is-pass" },
  determined_fail: { label: "Out of range or ineligible", toneClass: "is-fail" },
  conditional: { label: "Conditional", toneClass: "is-warn" },
  needs_facts: { label: "Needs more facts", toneClass: "is-unknown" },
};

const STEP_STATUS_LABEL: Record<RuleConditionStatus, string> = {
  pass: "PASS",
  fail: "FAIL",
  unknown: "UNKNOWN",
};

const EXCEPTION_STATUS_LABEL: Record<RuleExceptionCheckData["status"], string> = {
  applies: "Applies",
  not_applicable: "Not triggered",
  check_needed: "Verify exception",
};

function VerdictIcon({ status }: { status: RuleVerdictStatus }) {
  if (status === "determined_pass") return <CheckCircle2 size={16} aria-hidden="true" />;
  if (status === "determined_fail") return <XCircle size={16} aria-hidden="true" />;
  if (status === "conditional") return <AlertCircle size={16} aria-hidden="true" />;
  return <HelpCircle size={16} aria-hidden="true" />;
}

function StepIcon({ status }: { status: RuleConditionStatus }) {
  if (status === "pass") return <CheckCircle2 size={14} aria-hidden="true" />;
  if (status === "fail") return <XCircle size={14} aria-hidden="true" />;
  return <HelpCircle size={14} aria-hidden="true" />;
}

function formatTracePlainText(trace: RuleEvaluationTrace): string {
  const lines: string[] = [
    `${trace.ruleTitle} (Tax Year ${trace.taxYear})`,
    `Verdict: ${VERDICT_META[trace.verdictStatus].label} | ${trace.headline}`,
    trace.summary,
  ];
  if (trace.parametersUsed.length > 0) {
    lines.push("", "Database parameters applied:");
    for (const p of trace.parametersUsed) {
      lines.push(`- ${p.label}: ${p.valueText} (${p.authorityCitation})`);
    }
  }
  lines.push("", "Statutory check steps:");
  for (const s of trace.steps) {
    const calc = s.calculation ? ` [${s.calculation}]` : "";
    lines.push(`- [${STEP_STATUS_LABEL[s.status]}] ${s.label}: ${s.ruleText}${calc} (${s.authorityCitation})`);
  }
  if (trace.exceptionsChecked.length > 0) {
    lines.push("", "Exceptions checked:");
    for (const ex of trace.exceptionsChecked) {
      lines.push(`- [${EXCEPTION_STATUS_LABEL[ex.status]}] ${ex.label}: ${ex.detail}`);
    }
  }
  return lines.join("\n");
}

export function RuleTraceCard({
  trace,
  compact = false,
  onSelectFollowUp,
  onExplainInChat,
}: {
  trace: RuleEvaluationTrace;
  compact?: boolean;
  onSelectFollowUp?: (question: string) => void;
  onExplainInChat?: (trace: RuleEvaluationTrace) => void;
}) {
  const [copied, setCopied] = useState(false);
  const verdict = VERDICT_META[trace.verdictStatus];

  function copyTrace() {
    void navigator.clipboard?.writeText(formatTracePlainText(trace));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section
      className={`rule-trace-card${compact ? " is-compact" : ""}`}
      aria-label={`Rule check: ${trace.ruleTitle}`}
      data-testid={`rule-trace-${trace.ruleId}`}
    >
      <div className="rule-trace-header">
        <div className="rule-trace-meta-row">
          <span className={`rule-verdict-tag ${verdict.toneClass}`}>
            <VerdictIcon status={trace.verdictStatus} />
            <span>{verdict.label}</span>
          </span>
          <span className="rule-trace-context">
            TY {trace.taxYear} · {trace.ruleTitle}
          </span>
        </div>
        <h3 className="rule-trace-headline">{trace.headline}</h3>
        <p className="rule-trace-summary">{trace.summary}</p>
      </div>

      {trace.parametersUsed.length > 0 && (
        <div className="rule-trace-section">
          <h4 className="rule-trace-subhead">Live tax numbers applied (TY {trace.taxYear})</h4>
          <ul className="rule-trace-params">
            {trace.parametersUsed.map((param) => {
              const href = safeHttpsHref(param.authorityUrl);
              return (
                <li key={`${param.parameterKey}-${param.taxYear}`}>
                  <div className="rule-trace-param-top">
                    <span className="rule-trace-param-label">{param.label}</span>
                    <strong className="rule-trace-param-val">{param.valueText}</strong>
                  </div>
                  <div className="rule-trace-param-sub">
                    {param.effectiveFrom ? <span>Effective {param.effectiveFrom} · </span> : null}
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {param.authorityCitation} <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    ) : (
                      <span>{param.authorityCitation}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="rule-trace-section">
        <h4 className="rule-trace-subhead">Rule proof tree</h4>
        <ol className="rule-trace-steps">
          {trace.steps.map((step) => {
            const href = safeHttpsHref(step.authorityUrl);
            return (
              <li key={step.id} className={`rule-step is-${step.status}`}>
                <div className="rule-step-top">
                  <span className={`rule-step-status is-${step.status}`}>
                    <StepIcon status={step.status} />
                    <span>{STEP_STATUS_LABEL[step.status]}</span>
                  </span>
                  <strong>{step.label}</strong>
                </div>
                <p className="rule-step-text">{step.ruleText}</p>
                {step.calculation && (
                  <p className="rule-step-calc">{step.calculation}</p>
                )}
                <p className="rule-step-cite">
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {step.authorityCitation} <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  ) : (
                    step.authorityCitation
                  )}
                </p>
              </li>
            );
          })}
        </ol>
      </div>

      {trace.exceptionsChecked.length > 0 && (
        <details className="rule-trace-details" open={!compact}>
          <summary>
            <span>Defeasible exceptions checked ({trace.exceptionsChecked.length})</span>
          </summary>
          <ul className="rule-trace-exceptions">
            {trace.exceptionsChecked.map((ex) => (
              <li key={ex.id} className={`is-${ex.status}`}>
                <div className="rule-exception-head">
                  <strong>{ex.label}</strong>
                  <span className="rule-exception-status">{EXCEPTION_STATUS_LABEL[ex.status]}</span>
                </div>
                <p>{ex.detail}</p>
                <span className="rule-exception-cite">{ex.authorityCitation}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {trace.missingFacts.length > 0 && (
        <div className="rule-trace-section">
          <h4 className="rule-trace-subhead">Missing facts needed to complete proof</h4>
          <ul className="rule-trace-missing">
            {trace.missingFacts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          {onSelectFollowUp && trace.quickFollowUps.length > 0 && (
            <div className="rule-trace-followups" role="group" aria-label="Provide missing fact">
              {trace.quickFollowUps.map((followUp) => (
                <button
                  key={followUp}
                  type="button"
                  className="figures-action-btn"
                  onClick={() => onSelectFollowUp(followUp)}
                >
                  {followUp}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rule-trace-actions">
        <button type="button" className="figures-action-btn" onClick={copyTrace}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          <span>{copied ? "Copied proof" : "Copy proof"}</span>
        </button>
        {trace.calculatorTab && trace.calculatorLabel && (
          <Link className="figures-action-btn" href={`/tools/?tab=${trace.calculatorTab}`}>
            <GitBranch size={14} aria-hidden="true" />
            <span>{trace.calculatorLabel}</span>
          </Link>
        )}
        {onExplainInChat && (
          <button
            type="button"
            className="figures-action-btn is-ai"
            onClick={() => onExplainInChat(trace)}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Explain in chat</span>
          </button>
        )}
      </div>
    </section>
  );
}
