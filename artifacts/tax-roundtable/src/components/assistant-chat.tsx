import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Flag,
  Maximize2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Link } from "wouter";
import { RuleTraceCard } from "@/components/rule-trace-card";
import { SourceInfoTooltip } from "@/components/source-info-tooltip";
import { useAssistantChat } from "@/lib/assistant-context";
import {
  buildReportCorrectionHref,
  fetchAssistantStatus,
  useSiteData,
  type AssistantEvidenceItemData,
  type AssistantSourceScope,
  type SiteShellData,
} from "@/lib/site-data";

const SOURCE_SCOPE_OPTIONS: Array<{ id: AssistantSourceScope; label: string }> = [
  { id: "all", label: "All sources" },
  { id: "guides_and_numbers", label: "Guides & numbers" },
  { id: "irs_pubs", label: "IRS pubs" },
  { id: "letters_and_rejects", label: "Letters & rejects" },
  { id: "corrections", label: "Corrections" },
];

const EVIDENCE_KIND_LABEL: Record<AssistantEvidenceItemData["kind"], string> = {
  tax_parameter: "Tax parameter",
  shared_rule: "Shared rule",
  guide: "Volunteer guide",
  correction: "Publication correction",
  irs_publication: "IRS publication",
};

function renderParagraphWithCitations(
  paragraph: string,
  turnId: string,
  evidenceCount: number,
  onSelectCitation: (sourceIndex: number) => void,
) {
  const parts = paragraph.split(/(\[S\d{1,2}\])/g);
  return parts.map((part, partIndex) => {
    const match = part.match(/^\[S(\d{1,2})\]$/);
    if (!match) return <span key={partIndex}>{part}</span>;
    const num = Number(match[1]);
    if (num < 1 || num > evidenceCount) return <span key={partIndex}>{part}</span>;
    return (
      <button
        key={`${turnId}-${partIndex}`}
        type="button"
        className="chat-citation-pill"
        onClick={() => onSelectCitation(num - 1)}
        aria-label={`View source ${num}`}
      >
        {num}
      </button>
    );
  });
}

function TurnSources({
  turnId,
  evidence,
  open,
  highlightedIndex,
  onToggle,
}: {
  turnId: string;
  evidence: AssistantEvidenceItemData[];
  open: boolean;
  highlightedIndex: number | null;
  onToggle: () => void;
}) {
  if (!evidence.length) return null;
  return (
    <div className="chat-sources">
      <button
        type="button"
        className="chat-sources-toggle"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span>
          {evidence.length} {evidence.length === 1 ? "cited reference" : "cited references"}
        </span>
        <ChevronDown
          size={15}
          className={open ? "is-rotated" : undefined}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ol className="chat-sources-list">
          {evidence.map((item, idx) => (
            <li
              key={item.id}
              id={`source-${turnId}-${idx}`}
              className={highlightedIndex === idx ? "is-highlighted" : undefined}
            >
              <div className="chat-source-head">
                <span className="chat-source-num">{idx + 1}</span>
                <strong>{item.title}</strong>
                <span className="chat-source-kind">{EVIDENCE_KIND_LABEL[item.kind]}</span>
              </div>
              <p className="chat-source-meta">
                {item.section}
                {item.taxYear ? ` · Tax Year ${item.taxYear}` : ""}
              </p>
              <p className="chat-source-excerpt">{item.text}</p>
              <div className="chat-source-links">
                {item.url && item.url.startsWith("/") && (
                  <Link href={item.url}>Open page</Link>
                )}
                {item.primarySources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {src.label} <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function AssistantChat({
  variant,
  data,
}: {
  variant: "page" | "drawer";
  data: SiteShellData;
}) {
  const {
    turns,
    isStreaming,
    warning,
    selectedYear,
    sourceScope,
    activeFacts,
    setSelectedYear,
    setSourceScope,
    removeFact,
    clearTurns,
    stopStreaming,
    askQuestion,
    draftQuestion,
    setDraftQuestion,
  } = useAssistantChat();

  const statusQuery = useQuery({
    queryKey: ["assistant-status"],
    queryFn: fetchAssistantStatus,
    staleTime: 60_000,
    retry: 1,
  });

  const starters = useMemo(
    () =>
      data.prompts
        .filter((prompt) => prompt.placement === "assistant_starter")
        .map((prompt) => prompt.label),
    [data.prompts],
  );

  const [openSourcesByTurn, setOpenSourcesByTurn] = useState<Record<string, boolean>>({});
  const [highlightedSource, setHighlightedSource] = useState<{ turnId: string; index: number } | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [printTurn, setPrintTurn] = useState<{
    question: string;
    answer: string;
    evidence: AssistantEvidenceItemData[];
  } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    function handleAfterPrint() {
      document.body.classList.remove("printing-assistant-sheet");
      setPrintTurn(null);
    }
    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      window.removeEventListener("afterprint", handleAfterPrint);
      document.body.classList.remove("printing-assistant-sheet");
    };
  }, []);

  function printTurnSheet(question: string, answer: string, evidence: AssistantEvidenceItemData[]) {
    setPrintTurn({ question, answer: answer.trim(), evidence });
    document.body.classList.add("printing-assistant-sheet");
    window.setTimeout(() => {
      window.print();
    }, 60);
  }

  function copyTurnAnswer(turnId: string, answer: string, evidence: AssistantEvidenceItemData[]) {
    const cleanText = answer.trim();
    const sources = evidence
      .map((item, idx) => `[S${idx + 1}] ${item.title}${item.primarySources[0] ? ` (${item.primarySources[0].url})` : ""}`)
      .join("\n");
    const payload = sources ? `${cleanText}\n\nSources:\n${sources}` : cleanText;
    void navigator.clipboard?.writeText(payload);
    setCopiedTurnId(turnId);
    window.setTimeout(() => setCopiedTurnId((prev) => (prev === turnId ? null : prev)), 2000);
  }

  const availableYears = useMemo(() => {
    const years = data.taxSeasons.map((s) => s.taxYear).sort((a, b) => b - a);
    return years.length ? years : [data.activeTaxYear];
  }, [data.activeTaxYear, data.taxSeasons]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  useEffect(() => {
    if (variant !== "drawer") return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [variant]);

  useEffect(() => {
    const latest = turns[turns.length - 1];
    if (
      latest &&
      latest.stage === "done" &&
      latest.response &&
      latest.response.status !== "verified_answer" &&
      latest.evidence.length > 0
    ) {
      setOpenSourcesByTurn((prev) => (prev[latest.id] ? prev : { ...prev, [latest.id]: true }));
    }
  }, [turns]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void askQuestion(draftQuestion);
  }

  function selectCitation(turnId: string, sourceIndex: number) {
    setOpenSourcesByTurn((prev) => ({ ...prev, [turnId]: true }));
    setHighlightedSource({ turnId, index: sourceIndex });
    window.setTimeout(() => {
      document.getElementById(`source-${turnId}-${sourceIndex}`)?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 40);
  }

  const status = statusQuery.data;
  const visibleStarters = variant === "drawer" ? starters.slice(0, 4) : starters;

  return (
    <div className={`chat-shell chat-shell-${variant}`}>
      <div className="chat-thread" aria-live="polite">
        {turns.length === 0 ? (
          <div className="chat-empty">
            <p className="chat-empty-lead">
              {variant === "drawer"
                ? "Ask about IRS rules, tax-year figures, or VITA/TCE procedures. Follow-ups stay in context, with cited sources on every answer."
                : "Ask about VITA/TCE procedures, forms, or IRS guidance. Your conversation carries over from the floating drawer, with cited sources on every answer."}
            </p>
            <div className="chat-starters">
              {visibleStarters.map((starter, index) => (
                <button
                  key={starter}
                  type="button"
                  className="chat-starter-chip"
                  data-testid={`button-assistant-starter-${index + 1}`}
                  disabled={isStreaming}
                  onClick={() => void askQuestion(starter)}
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="chat-turns">
            {turns.map((turn, turnIndex) => {
              const isVerified = turn.response?.status === "verified_answer";
              const displayAnswer =
                turn.stage === "done"
                  ? isVerified
                    ? turn.response?.answer ?? ""
                    : ""
                  : turn.streamedText;
              const paragraphs = displayAnswer
                ? displayAnswer
                    .split(/\n+/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                : [];

              return (
                <li className="chat-turn" key={turn.id}>
                  <div className="chat-user-msg">{turn.question}</div>

                  <div className="chat-assistant-msg">
                    {(turn.stage === "retrieving" || (turn.stage === "generating" && !displayAnswer)) && (
                      <div className="chat-stage" role="status">
                        <span className="chat-pulse" aria-hidden="true" />
                        {turn.stage === "retrieving"
                          ? "Finding relevant reference passages…"
                          : "Preparing an answer with citations…"}
                      </div>
                    )}

                    {paragraphs.length > 0 && (
                      <div
                        className="chat-answer-body"
                        data-testid={`result-assistant-answer-${turnIndex + 1}`}
                      >
                        {paragraphs.map((paragraph, pIdx) => (
                          <p key={pIdx}>
                            {renderParagraphWithCitations(
                              paragraph,
                              turn.id,
                              turn.evidence.length,
                              (srcIdx) => selectCitation(turn.id, srcIdx),
                            )}
                            {turn.stage === "generating" &&
                              pIdx === paragraphs.length - 1 && (
                                <span className="chat-cursor" aria-hidden="true" />
                              )}
                          </p>
                        ))}
                      </div>
                    )}

                    {turn.stage === "done" && isVerified && turn.response && (
                      <div className="chat-verified-row">
                        <div className="chat-verified-badge" role="status">
                          <ShieldCheck size={14} aria-hidden="true" />
                          <span>
                            Verified · {turn.response.verification.citationCount}{" "}
                            {turn.response.verification.citationCount === 1 ? "citation" : "citations"}
                            {turn.response.verification.checkedFigures.length > 0
                              ? ` · ${turn.response.verification.checkedFigures.length} checked ${
                                  turn.response.verification.checkedFigures.length === 1
                                    ? "figure"
                                    : "figures"
                                }`
                              : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="figures-action-btn"
                          onClick={() => copyTurnAnswer(turn.id, displayAnswer, turn.evidence)}
                        >
                          {copiedTurnId === turn.id ? (
                            <>
                              <Check size={14} aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={14} aria-hidden="true" />
                              <span>Copy answer</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="figures-action-btn"
                          onClick={() => printTurnSheet(turn.question, displayAnswer, turn.evidence)}
                        >
                          <Printer size={14} aria-hidden="true" />
                          <span>Print sheet</span>
                        </button>
                        <Link
                          className="figures-action-btn"
                          href={buildReportCorrectionHref({
                            pub: turn.evidence[0]?.title ?? "Tax law assistant answer",
                            note: `Assistant question: ${turn.question.slice(0, 180)}`,
                            source: turn.evidence[0]?.primarySources[0]?.url,
                          })}
                        >
                          <Flag size={14} aria-hidden="true" />
                          <span>Flag citation</span>
                        </Link>
                      </div>
                    )}

                    {turn.ruleTrace && (
                      <RuleTraceCard
                        trace={turn.ruleTrace}
                        compact={variant === "drawer"}
                        onSelectFollowUp={(followUp) => void askQuestion(followUp)}
                      />
                    )}

                    {turn.stage === "done" && turn.response && !isVerified && (
                      <div
                        className="chat-withheld"
                        data-testid={`status-assistant-no-passage-${turnIndex + 1}`}
                        role="status"
                      >
                        {turn.response.message}
                      </div>
                    )}

                    {turn.errorMessage && (
                      <div className="chat-withheld" role="alert">
                        {turn.errorMessage}
                      </div>
                    )}

                    <TurnSources
                      turnId={turn.id}
                      evidence={turn.evidence}
                      open={Boolean(openSourcesByTurn[turn.id])}
                      highlightedIndex={
                        highlightedSource?.turnId === turn.id ? highlightedSource.index : null
                      }
                      onToggle={() =>
                        setOpenSourcesByTurn((prev) => ({
                          ...prev,
                          [turn.id]: !prev[turn.id],
                        }))
                      }
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <form className="chat-composer" onSubmit={handleSubmit}>
        {warning && (
          <p className="chat-warning" role="alert" data-testid="status-assistant-privacy">
            {warning}
          </p>
        )}
        {statusQuery.error && (
          <p className="chat-warning" role="status">
            Live assistant status is unavailable. You can still ask a question: if a cited answer isn&apos;t available, we&apos;ll let you know.
          </p>
        )}
        {activeFacts.length > 0 && (
          <div className="chat-active-facts" role="region" aria-label="Active household facts carried across turns" data-testid="chat-active-facts">
            <span className="chat-active-facts-label">Household facts:</span>
            <div className="chat-fact-pills">
              {activeFacts.map((fact) => (
                <button
                  key={fact.key}
                  type="button"
                  className="chat-fact-pill"
                  title={`Remove ${fact.label}`}
                  onClick={() => removeFact(fact.key)}
                >
                  <span>
                    {fact.label}: <strong>{fact.value}</strong>
                  </span>
                  <X size={12} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="chat-scope-bar" role="group" aria-label="Reference source filter">
          {SOURCE_SCOPE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`chat-scope-btn${sourceScope === opt.id ? " is-active" : ""}`}
              aria-pressed={sourceScope === opt.id}
              data-testid={`button-scope-${opt.id}`}
              onClick={() => setSourceScope(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="chat-input-box">
          <label className="sr-only" htmlFor={`chat-input-${variant}`}>
            Ask the Tax law assistant
          </label>
          <textarea
            ref={inputRef}
            id={`chat-input-${variant}`}
            name="question"
            data-testid="input-assistant-question"
            className="chat-textarea"
            rows={2}
            maxLength={1500}
            placeholder={
              turns.length > 0
                ? "Ask a follow-up question…"
                : "Ask about an IRS rule, threshold, or VITA/TCE procedure…"
            }
            value={draftQuestion}
            disabled={isStreaming}
            onChange={(event) => setDraftQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                if (event.nativeEvent.isComposing || event.keyCode === 229) {
                  return;
                }
                event.preventDefault();
                void askQuestion(draftQuestion);
              }
            }}
          />
          <div className="chat-composer-bar">
            <div className="chat-composer-meta">
              <div className="chat-year-pills" role="group" aria-label="Tax year">
                {availableYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    className={`chat-year-pill${selectedYear === yr ? " is-active" : ""}`}
                    onClick={() => setSelectedYear(yr)}
                  >
                    TY {yr}
                  </button>
                ))}
                <button
                  type="button"
                  className={`chat-year-pill${selectedYear === undefined ? " is-active" : ""}`}
                  onClick={() => setSelectedYear(undefined)}
                >
                  All
                </button>
              </div>
              {status && (
                <span className="chat-corpus-pill" title="Reference passages available for citation checks">
                  <span
                    className={`chat-dot${status.providerConfigured ? " is-ok" : " is-warn"}`}
                    aria-hidden="true"
                  />
                  {status.ragChunksCount.toLocaleString()} reference passages
                </span>
              )}
            </div>
            <div className="chat-composer-actions">
              {turns.length > 0 && !isStreaming && (
                <button
                  type="button"
                  className="chat-icon-btn"
                  data-testid="button-assistant-clear"
                  onClick={clearTurns}
                  aria-label="Clear conversation"
                  title="Clear conversation"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
              )}
              {isStreaming ? (
                <button
                  type="button"
                  className="chat-send-btn is-stop"
                  onClick={stopStreaming}
                  aria-label="Stop response"
                >
                  <Square size={14} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  className="chat-send-btn"
                  data-testid="button-assistant-search"
                  disabled={!draftQuestion.trim()}
                  aria-label="Send question"
                >
                  <ArrowUp size={17} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="chat-privacy-footnote">
          <SourceInfoTooltip variant="privacy" />
        </div>
      </form>
      {printTurn &&
        typeof document !== "undefined" &&
        createPortal(
          <article className="assistant-print-sheet" aria-hidden="true">
            <h2>Free Tax Prep Navigator: Cited reference sheet</h2>
            <p>
              <strong>Question:</strong> {printTurn.question}
            </p>
            <h3>Answer</h3>
            {printTurn.answer
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            {printTurn.evidence.length > 0 && (
              <>
                <h3>Sources</h3>
                <ol>
                  {printTurn.evidence.map((item) => (
                    <li key={item.id}>
                      <strong>{item.title}</strong>
                      {item.section ? ` (${item.section})` : ""}
                      {item.taxYear ? `, Tax Year ${item.taxYear}` : ""}
                      {item.primarySources[0]?.url ? ` | ${item.primarySources[0].url}` : ""}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <p className="assistant-print-privacy">
              Zero-PII reference sheet. Do not write client names, SSNs, ITINs, or bank numbers.
            </p>
          </article>,
          document.body,
        )}
    </div>
  );
}

export function FloatingAssistant() {
  const { data } = useSiteData();
  const { drawerOpen, setDrawerOpen, turns } = useAssistantChat();
  const launcherRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        launcherRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, setDrawerOpen]);

  if (!data) return null;

  return (
    <aside className="floating-assistant" aria-label="Tax law assistant">
      {drawerOpen && (
        <section
          className="floating-assistant-panel"
          role="dialog"
          aria-labelledby="floating-assistant-title"
          data-testid="panel-floating-assistant"
        >
          <header className="floating-assistant-header">
            <div className="floating-assistant-title">
              <Sparkles size={16} aria-hidden="true" />
              <h2 id="floating-assistant-title">Tax law assistant</h2>
            </div>
            <div className="floating-assistant-controls">
              <Link
                href="/assistant/"
                className="chat-icon-btn"
                aria-label="Open the full-page Tax law assistant"
                title="Open full page; keep this conversation"
                onClick={() => setDrawerOpen(false)}
              >
                <Maximize2 size={15} aria-hidden="true" />
              </Link>
              <button
                type="button"
                className="chat-icon-btn"
                aria-label="Close the Tax law assistant"
                onClick={() => {
                  setDrawerOpen(false);
                  launcherRef.current?.focus();
                }}
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>
          </header>
          <AssistantChat variant="drawer" data={data} />
        </section>
      )}
      <button
        ref={launcherRef}
        type="button"
        className={`floating-assistant-launcher${drawerOpen ? " is-open" : ""}`}
        data-testid="button-floating-assistant"
        aria-expanded={drawerOpen}
        aria-label={drawerOpen ? "Close the Tax law assistant" : "Ask the Tax law assistant"}
        onClick={() => setDrawerOpen(!drawerOpen)}
      >
        {drawerOpen ? <X size={18} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
        <span className="floating-assistant-full-label">Tax law assistant</span>
        <span className="floating-assistant-short-label" aria-hidden="true">Ask</span>
        {!drawerOpen && turns.length > 0 && (
          <span className="floating-assistant-badge" aria-label={`${turns.length} messages in thread`}>
            {turns.length}
          </span>
        )}
      </button>
    </aside>
  );
}
