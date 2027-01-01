import { useState } from "react";
import { GitBranch, MessageSquare } from "lucide-react";
import { useSearch } from "wouter";
import { AssistantChat } from "@/components/assistant-chat";
import { Breadcrumbs, SiteDataGate, SiteShell } from "@/components/content-ui";
import { RuleProofSimulator } from "@/components/rule-proof-simulator";
import type { RuleId } from "@/lib/site-data";
import { PERSONAL_DETAILS_GUIDANCE } from "@/privacy/find-taxpayer-id-numbers";

type AssistantMode = "chat" | "simulator";

const VALID_RULE_IDS = new Set<RuleId>([
  "vita_scope",
  "standard_deduction",
  "eitc",
  "ctc",
  "social_security",
  "spt_residency",
  "hardship_fpl",
  "tax_court_post_filing",
]);

export function AssistantPage() {
  const searchString = useSearch();
  const initialParams = new URLSearchParams(searchString);
  const initialMode: AssistantMode =
    initialParams.get("mode") === "simulator" ? "simulator" : "chat";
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
      if (nextMode === "simulator") url.searchParams.set("mode", "simulator");
      else url.searchParams.delete("mode");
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
                Ask a tax-prep question or inspect statutory rule proof trees and exceptions against
                live tax-year numbers. Not an official IRS service.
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
                  <span>Rule proof simulator</span>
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
            ) : (
              <AssistantChat variant="page" data={data} />
            )}
          </div>
        </SiteShell>
      )}
    </SiteDataGate>
  );
}
