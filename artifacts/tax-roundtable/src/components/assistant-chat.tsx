import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUp,
  ChevronDown,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Link } from "wouter";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import {
  fetchAssistantStatus,
  formatApiError,
  streamGroundedAssistant,
  useSiteData,
  type AssistantAnswerData,
  type AssistantEvidenceItemData,
  type SiteBootstrapData,
} from "@/lib/site-data";

interface ChatTurn {
  id: string;
  question: string;
  stage: "retrieving" | "generating" | "done" | "error";
  streamedText: string;
  evidence: AssistantEvidenceItemData[];
  response: AssistantAnswerData | null;
  errorMessage?: string;
}

const EVIDENCE_KIND_LABEL: Record<AssistantEvidenceItemData["kind"], string> = {
  tax_parameter: "Tax parameter",
  shared_rule: "Shared rule",
  guide: "Volunteer guide",
  correction: "Verified Pub correction",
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
          {evidence.length} {evidence.length === 1 ? "IRS source" : "IRS sources"}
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
                  <Link href={item.url}>Open guide</Link>
                )}
                {item.primarySources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {src.label}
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
  data: SiteBootstrapData;
}) {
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

  const [question, setQuestion] = useState("");
  const [selectedYear, setSelectedYear] = useState<number | undefined>(data.activeTaxYear);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [openSourcesByTurn, setOpenSourcesByTurn] = useState<Record<string, boolean>>({});
  const [highlightedSource, setHighlightedSource] = useState<{ turnId: string; index: number } | null>(null);
  const [warning, setWarning] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const availableYears = useMemo(() => {
    const years = data.taxSeasons.map((s) => s.taxYear).sort((a, b) => b - a);
    return years.length ? years : [data.activeTaxYear];
  }, [data.activeTaxYear, data.taxSeasons]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function stopStreaming() {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }

  async function ask(value = question) {
    const text = value.trim();
    if (!text || isStreaming) return;

    if (containsPersonalDetails(text)) {
      setWarning(
        "A taxpayer-ID, email, or phone pattern was flagged. Remove all personal details before asking.",
      );
      return;
    }

    setWarning("");
    setQuestion("");
    setIsStreaming(true);

    const turnId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setTurns((prev) => [
      ...prev,
      {
        id: turnId,
        question: text,
        stage: "retrieving",
        streamedText: "",
        evidence: [],
        response: null,
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamGroundedAssistant(
        { question: text, taxYear: selectedYear },
        {
          onStage: (stage) => {
            setTurns((prev) =>
              prev.map((t) => (t.id === turnId ? { ...t, stage } : t)),
            );
          },
          onEvidence: (evidence) => {
            setTurns((prev) =>
              prev.map((t) => (t.id === turnId ? { ...t, evidence } : t)),
            );
          },
          onDelta: (delta) => {
            setTurns((prev) =>
              prev.map((t) =>
                t.id === turnId
                  ? { ...t, stage: "generating", streamedText: t.streamedText + delta }
                  : t,
              ),
            );
          },
          onDone: (response) => {
            setTurns((prev) =>
              prev.map((t) =>
                t.id === turnId
                  ? {
                      ...t,
                      stage: "done",
                      evidence: response.evidence,
                      response,
                      streamedText: response.answer ?? t.streamedText,
                    }
                  : t,
              ),
            );
            if (response.status !== "verified_answer" && response.evidence.length > 0) {
              setOpenSourcesByTurn((prev) => ({ ...prev, [turnId]: true }));
            }
          },
        },
        controller.signal,
      );
    } catch (err) {
      if (controller.signal.aborted) {
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? {
                  ...t,
                  stage: "done",
                  errorMessage: t.streamedText ? undefined : "Stopped.",
                }
              : t,
          ),
        );
      } else {
        const apiError = formatApiError(err, "assistant");
        setTurns((prev) =>
          prev.map((t) =>
            t.id === turnId
              ? { ...t, stage: "error", errorMessage: apiError.message }
              : t,
          ),
        );
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void ask();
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
                ? "Ask about IRS rules, tax-year figures, or VITA/TCE procedures. Every answer streams with verified IRS citations."
                : "Ask about VITA/TCE volunteer rules, Form 1040 instructions, or Pub 17 guidance. Answers stream live and are verified against IRS citations before finalizing."}
            </p>
            <div className="chat-starters">
              {visibleStarters.map((starter, index) => (
                <button
                  key={starter}
                  type="button"
                  className="chat-starter-chip"
                  data-testid={`button-assistant-starter-${index + 1}`}
                  disabled={isStreaming}
                  onClick={() => void ask(starter)}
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

              return (
                <li className="chat-turn" key={turn.id}>
                  <div className="chat-user-msg">{turn.question}</div>

                  <div className="chat-assistant-msg">
                    {(turn.stage === "retrieving" || (turn.stage === "generating" && !displayAnswer)) && (
                      <div className="chat-stage" role="status">
                        <span className="chat-pulse" aria-hidden="true" />
                        {turn.stage === "retrieving"
                          ? "Searching IRS publications & tax rules…"
                          : "Writing cited answer…"}
                      </div>
                    )}

                    {displayAnswer && (
                      <div
                        className="chat-answer-body"
                        data-testid={`result-assistant-answer-${turnIndex + 1}`}
                      >
                        {displayAnswer.split(/\n{2,}/).map((paragraph, pIdx) => (
                          <p key={pIdx}>
                            {renderParagraphWithCitations(
                              paragraph,
                              turn.id,
                              turn.evidence.length,
                              (srcIdx) => selectCitation(turn.id, srcIdx),
                            )}
                            {turn.stage === "generating" &&
                              pIdx === displayAnswer.split(/\n{2,}/).length - 1 && (
                                <span className="chat-cursor" aria-hidden="true" />
                              )}
                          </p>
                        ))}
                      </div>
                    )}

                    {turn.stage === "done" && isVerified && turn.response && (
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
        <div className="chat-input-box">
          <label className="sr-only" htmlFor={`chat-input-${variant}`}>
            Ask Tax Law Assistant
          </label>
          <textarea
            ref={inputRef}
            id={`chat-input-${variant}`}
            data-testid="input-assistant-question"
            className="chat-textarea"
            rows={variant === "drawer" ? 2 : 2}
            maxLength={1500}
            placeholder="Ask a tax rule, threshold, or VITA/TCE question…"
            value={question}
            disabled={isStreaming}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void ask();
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
                <span className="chat-corpus-pill" title="Verified IRS passages indexed with vector search">
                  <span
                    className={`chat-dot${status.providerConfigured ? " is-ok" : " is-warn"}`}
                    aria-hidden="true"
                  />
                  {status.ragChunksCount.toLocaleString()} IRS passages
                </span>
              )}
            </div>
            <div className="chat-composer-actions">
              {turns.length > 0 && !isStreaming && (
                <button
                  type="button"
                  className="chat-icon-btn"
                  data-testid="button-assistant-clear"
                  onClick={() => setTurns([])}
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
                  disabled={!question.trim()}
                  aria-label="Send question"
                >
                  <ArrowUp size={17} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
        <details className="chat-privacy-footnote">
          <summary>No taxpayer details · Privacy &amp; provider info</summary>
          <p>
            Questions are not stored in the Roundtable database. To search passages and stream an
            answer, your question is sent to the configured embedding and answer providers. Do not
            enter taxpayer names, SSNs, or personal details.
          </p>
        </details>
      </form>
    </div>
  );
}

export function FloatingAssistant() {
  const { data } = useSiteData();
  const [open, setOpen] = useState(false);
  const launcherRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!data) return null;

  return (
    <div className="floating-assistant">
      {open && (
        <section
          className="floating-assistant-panel"
          role="dialog"
          aria-label="Tax Law Assistant"
          data-testid="panel-floating-assistant"
        >
          <header className="floating-assistant-header">
            <div className="floating-assistant-title">
              <Sparkles size={16} aria-hidden="true" />
              <strong>Tax Law Assistant</strong>
            </div>
            <div className="floating-assistant-controls">
              <Link
                href="/assistant/"
                className="chat-icon-btn"
                aria-label="Open full-page Tax Law Assistant"
                title="Open full page"
                onClick={() => setOpen(false)}
              >
                <Maximize2 size={15} aria-hidden="true" />
              </Link>
              <button
                type="button"
                className="chat-icon-btn"
                aria-label="Close Tax Law Assistant"
                onClick={() => {
                  setOpen(false);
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
        className={`floating-assistant-launcher${open ? " is-open" : ""}`}
        data-testid="button-floating-assistant"
        aria-expanded={open}
        aria-label={open ? "Close Tax Law Assistant" : "Open Tax Law Assistant"}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X size={18} aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
        <span>Tax Law Assistant</span>
      </button>
    </div>
  );
}
