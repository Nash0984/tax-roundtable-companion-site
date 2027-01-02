import { useState } from "react";
import { Code2, FileSearch, GitBranch, MessageSquare } from "lucide-react";
import { useSearch } from "wouter";
import { AssistantChat } from "@/components/assistant-chat";
import { Breadcrumbs, SiteDataGate, SiteShell } from "@/components/content-ui";
import { ResearchMemoWorkbench } from "@/components/research-memo-workbench";
import { RuleProofSimulator } from "@/components/rule-proof-simulator";
import { RulesDslWorkbench } from "@/components/rules-dsl-workbench";
import type { RuleId } from "@/lib/site-data";
import { PERSONAL_DETAILS_GUIDANCE } from "@/privacy/find-taxpayer-id-numbers";

type AssistantMode = "chat" | "simulator" | "dsl" | "research";

const VALID_RULE_IDS = new Set<RuleId>([
  "vita_scope",
  "standard_deduction",
  "eitc",
  "ctc",
  "social_security",
  "spt_residency",
  "hardship_fpl",
  "tax_court_post_filing",
  "schedule_1a",
  "schedule_c_se",
  "education_credits",
  "aca_ptc",
  "pension_1099r",
  "filing_status",
  "dependent_qualifier",
  "prwora_credits",
  "refund_deadlines",
  "w4_withholding",
]);

function parseMode(raw: string | null): AssistantMode {
  if (raw === "simulator" || raw === "dsl" || raw === "research") return raw;
  return "chat";
}

export function AssistantPage() {
  const searchString = useSearch();
  const initialParams = new URLSearchParams(searchString);
  const initialMode = parseMode(initialParams.get("mode"));
  const paramRule = initialParams.get("rule");
  const initialRule =
    paramRule && VALID_RULE_IDS.has(paramRule as RuleId)
      ? (paramRule as RuleId)
      : undefined;

  const [mode, setMode] = useState<AssistantMode>(initialMode);

  function selectMode(nextMode: AssistantMode) {
    setMode(nextMode);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextMode === "chat") url.searchParams.delete("mode");
      else url.searchParams.set("mode", nextMode);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }

  return (
    <SiteDataGate section="assistant">
      {(data) => (
        <SiteShell section="assistant">
          <section className="section-intro assistant-page-intro">
            <div className="wrap">
              <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Tax law assistant" }]} />
              <h1>Tax law assistant</h1>
              <p className="lead">
                Ask a cited tax-prep question, run the 18-rule Household Fact Graph and full Form
                1040 estimate, test declarative rules-as-code templates against live tax-year
                numbers, or redact notices and draft zero-PII technical memos. Not an official IRS
                service.
              </p>
              <p className="hint">{PERSONAL_DETAILS_GUIDANCE}</p>
              <div className="assistant-mode-tabs" role="tablist" aria-label="Assistant mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "chat"}
                  className={`assistant-mode-tab${mode === "chat" ? " is-active" : ""}`}
                  data-testid="tab-assistant-chat"
                  onClick={() => selectMode("chat")}
                >
                  <MessageSquare size={16} aria-hidden="true" />
                  <span>Ask assistant</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "simulator"}
                  className={`assistant-mode-tab${mode === "simulator" ? " is-active" : ""}`}
                  data-testid="tab-assistant-simulator"
                  onClick={() => selectMode("simulator")}
                >
                  <GitBranch size={16} aria-hidden="true" />
                  <span>Rule proofs &amp; household</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "dsl"}
                  className={`assistant-mode-tab${mode === "dsl" ? " is-active" : ""}`}
                  data-testid="tab-assistant-dsl"
                  onClick={() => selectMode("dsl")}
                >
                  <Code2 size={16} aria-hidden="true" />
                  <span>Rules DSL</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "research"}
                  className={`assistant-mode-tab${mode === "research" ? " is-active" : ""}`}
                  data-testid="tab-assistant-research"
                  onClick={() => selectMode("research")}
                >
                  <FileSearch size={16} aria-hidden="true" />
                  <span>Research &amp; memo</span>
                </button>
              </div>
            </div>
          </section>
          <div className="wrap page assistant-page-body">
            {mode === "simulator" ? (
              <RuleProofSimulator
                data={data}
                initialRuleId={initialRule}
                onSwitchToChat={() => selectMode("chat")}
              />
            ) : mode === "dsl" ? (
              <RulesDslWorkbench data={data} />
            ) : mode === "research" ? (
              <ResearchMemoWorkbench
                data={data}
                onSwitchToChat={() => selectMode("chat")}
              />
            ) : (
              <AssistantChat variant="page" data={data} />
            )}
          </div>
        </SiteShell>
      )}
    </SiteDataGate>
  );
}
