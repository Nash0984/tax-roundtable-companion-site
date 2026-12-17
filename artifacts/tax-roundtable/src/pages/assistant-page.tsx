import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Breadcrumbs,
  CollapsibleNotice,
  External,
  SiteDataGate,
  SiteShell,
} from "@/components/content-ui";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import {
  askGroundedAssistant,
  fetchAssistantStatus,
  formatApiError,
  type AssistantAnswerData,
  type AssistantEvidenceItemData,
  type SiteBootstrapData,
} from "@/lib/site-data";

type Turn = {
  question: string;
  response: AssistantAnswerData;
};

const EVIDENCE_KIND_LABEL: Record<AssistantEvidenceItemData["kind"], string> = {
  tax_parameter: "Effective-dated tax parameter",
  shared_rule: "Shared rule record",
  guide: "Published VITA/TCE guide",
  correction: "Verified Pub correction",
  irs_publication: "Official IRS publication",
};

function renderParagraphWithCitations(
  paragraph: string,
  turnIndex: number,
  evidenceCount: number,
) {
  const parts = paragraph.split(/(\[S\d{1,2}\])/g);
  return parts.map((part, partIndex) => {
    const match = part.match(/^\[S(\d{1,2})\]$/);
    if (!match) return <span key={partIndex}>{part}</span>;
    const num = Number(match[1]);
    if (num < 1 || num > evidenceCount) return <span key={partIndex}>{part}</span>;
    return (
      <a
        key={partIndex}
        className="citation"
        href={`#assistant-source-${turnIndex}-${num - 1}`}
        aria-label={`Source ${num}`}
      >
        {part}
      </a>
    );
  });
}

function AssistantPageContent({ data }: { data: SiteBootstrapData }) {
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
  const [history, setHistory] = useState<Turn[]>([]);
  const [warning, setWarning] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function ask(value = question) {
    const text = value.trim();
    if (!text || isSubmitting) return;
    if (containsPersonalDetails(text)) {
      setWarning(
        "A common taxpayer-ID, email, or phone pattern was flagged. The filter does not reliably identify names, addresses, or every sensitive detail; do not ask with taxpayer information.",
      );
      return;
    }

    setWarning("");
    setIsSubmitting(true);
    try {
      const response = await askGroundedAssistant({
        question: text,
        taxYear: data.activeTaxYear,
      });
      setHistory((current) => [...current, { question: text, response }]);
      setQuestion("");
    } catch (err) {
      const apiError = formatApiError(err, "assistant");
      setWarning(apiError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask();
  }

  const status = statusQuery.data;

  return (
    <SiteShell section="assistant">
      <section className="section-intro">
        <div className="wrap">
          <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Ask a tax question" }]} />
          <p className="eyebrow">Grounded reference lookup</p>
          <h1>Ask a tax question</h1>
          <p className="lead">
            Ask about VITA and TCE volunteer guidance and individual federal tax filing rules from
            official IRS publications, not an individual taxpayer’s personal details.
          </p>
        </div>
      </section>
      <div className="wrap page section-body">
        <CollapsibleNotice
          tone="info"
          title="Privacy notice"
          summary="No taxpayer details; questions go to search and answer providers"
          role="note"
        >
          <p>
            The Roundtable does not store question text in its reference database. To search
            passages and generate an answer, it sends your question to the configured embedding
            provider (for vector search) and sends your question and selected tax year to the
            configured answer provider; this page does not make claims about either provider’s
            retention. Your question and answer remain in this page’s temporary memory until you
            clear the conversation or reload. Automatic checks flag common taxpayer-ID, email, and
            phone patterns, but do not reliably identify names, addresses, or every sensitive
            detail. Do not enter taxpayer or client information.
          </p>
        </CollapsibleNotice>

        <CollapsibleNotice
          tone={status?.providerConfigured ? "ok" : "warn"}
          className={`assistant-status${statusQuery.isLoading ? " assistant-status-loading" : ""}`}
          testId="status-assistant-library"
          role={statusQuery.isError ? "alert" : "status"}
          ariaLive="polite"
          defaultOpen={Boolean(statusQuery.isError || (status && !status.providerConfigured))}
          title={
            status
              ? status.providerConfigured
                ? "Grounded answers are available."
                : "Generated answers are not available yet."
              : statusQuery.isError
                ? `${formatApiError(statusQuery.error, "assistant").title}.`
                : "Checking the current reference library…"
          }
          summary={
            status
              ? `${status.ragChunksCount.toLocaleString()} IRS passages${
                  status.embeddedChunksCount > 0 ? " (vector search)" : " (full-text search)"
                }`
              : undefined
          }
        >
          {status ? (
            <p>
              This reference currently checks {status.taxParametersCount} verified tax{" "}
              {status.taxParametersCount === 1 ? "parameter" : "parameters"},{" "}
              {status.publishedGuidesCount} published{" "}
              {status.publishedGuidesCount === 1 ? "guide" : "guides"},{" "}
              {status.verifiedCorrectionsCount} verified{" "}
              {status.verifiedCorrectionsCount === 1 ? "correction" : "corrections"}, and{" "}
              {status.ragChunksCount.toLocaleString()} official IRS publication{" "}
              {status.ragChunksCount === 1 ? "passage" : "passages"}
              {status.embeddedChunksCount > 0
                ? ` (${status.embeddedChunksCount.toLocaleString()} with vector search)`
                : " (full-text search)"}
              {status.rulesApiConnected ? ", plus the shared rules service." : "."}
              {!status.providerConfigured && (
                <>
                  {" "}
                  Until answer generation is available, this page shows matching reference material
                  directly rather than presenting an unsupported answer.
                </>
              )}
            </p>
          ) : statusQuery.isError ? (
            (() => {
              const statusError = formatApiError(statusQuery.error, "assistant");
              return (
                <p>
                  {statusError.message}{" "}
                  <button className="linkbtn" type="button" onClick={() => void statusQuery.refetch()}>
                    Try again
                  </button>
                </p>
              );
            })()
          ) : (
            <p>Loading the reference library status…</p>
          )}
        </CollapsibleNotice>

        <div className="assistant">
          <section className="assistant-main" aria-label="Volunteer reference question and answer">
            {!history.length && (
              <div className="assistant-starters">
                <p>
                  Ask a question about a tax rule, threshold, or VITA/TCE procedure. Every
                  generated answer is checked deterministically against retrieved tax parameters,
                  citations, figures, and quotations before it is shown.
                </p>
                {starters.map((starter, index) => (
                  <button
                    data-testid={`button-assistant-starter-${index + 1}`}
                    className="chip"
                    type="button"
                    key={starter}
                    disabled={isSubmitting}
                    onClick={() => void ask(starter)}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            )}

            {!!history.length && (
              <ol className="assistant-thread" aria-live="polite">
                {history.map((turn, index) => {
                  const { response } = turn;
                  return (
                    <li className="turn" key={`${turn.question}-${index}`}>
                      <p className="turn-question">
                        <strong>Your question:</strong> {turn.question}
                      </p>

                      {response.status === "verified_answer" && response.answer ? (
                        <div data-testid={`result-assistant-answer-${index + 1}`}>
                          <div className="assistant-verdict" role="status">
                            <strong>Automated checks passed</strong>
                            {response.providerId ? ` (${response.providerId})` : ""} —{" "}
                            {response.verification.citationCount} source{" "}
                            {response.verification.citationCount === 1 ? "citation" : "citations"}
                            {response.verification.checkedFigures.length > 0
                              ? `, ${response.verification.checkedFigures.length} verified ${
                                  response.verification.checkedFigures.length === 1
                                    ? "figure"
                                    : "figures"
                                }`
                              : ""}
                            .
                          </div>
                          <p className="assistant-steps">
                            These checks validate citations, figures, and direct quotes; review the
                            linked guidance to confirm it supports the answer.
                          </p>
                          <div className="answer-copy">
                            {response.answer.split(/\n{2,}/).map((paragraph, pIndex) => (
                              <p key={pIndex}>
                                {renderParagraphWithCitations(
                                  paragraph,
                                  index,
                                  response.evidence.length,
                                )}
                              </p>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div
                          className="alert alert-warn"
                          data-testid={`status-assistant-no-passage-${index + 1}`}
                          role="status"
                        >
                          <p>{response.message}</p>
                          {response.status === "verification_failed" && (
                            <p className="assistant-steps">
                              Failed checks:{" "}
                              {[
                                response.verification.unknownCitations.length > 0
                                  ? `unknown citations (${response.verification.unknownCitations.join(", ")})`
                                  : null,
                                response.verification.unverifiedFigures.length > 0
                                  ? `unverified figures (${response.verification.unverifiedFigures.join(", ")})`
                                  : null,
                                response.verification.failedQuotes.length > 0
                                  ? `${response.verification.failedQuotes.length} unverified quotation(s)`
                                  : null,
                                response.verification.uncitedSentenceCount > 0
                                  ? `${response.verification.uncitedSentenceCount} uncited ${
                                      response.verification.uncitedSentenceCount === 1
                                        ? "sentence"
                                        : "sentences"
                                    }`
                                  : null,
                                response.verification.citationCount === 0
                                  ? "no source citations included"
                                  : null,
                              ]
                                .filter(Boolean)
                                .join("; ")}
                              .
                            </p>
                          )}
                        </div>
                      )}

                      {response.evidence.length > 0 && (
                        <div data-testid={`result-assistant-evidence-${index + 1}`}>
                          <h2>
                            {response.status === "verified_answer"
                              ? "Cited rules & sources"
                              : "Matched rules, parameters & sources"}
                          </h2>
                          <ol className="sources">
                            {response.evidence.map((item, itemIndex) => (
                              <li id={`assistant-source-${index}-${itemIndex}`} key={item.id}>
                                <p>
                                  <strong>
                                    [{item.label}] {item.title} — {item.section}
                                  </strong>{" "}
                                  <span className="tag">{EVIDENCE_KIND_LABEL[item.kind]}</span>
                                </p>
                                <p>{item.text}</p>
                                <p className="assistant-steps">
                                  {item.taxYear ? `Tax Year ${item.taxYear}` : "General"}
                                  {item.effectiveFrom ? ` · Effective ${item.effectiveFrom}` : ""}
                                  {item.asOf ? ` · Verified ${item.asOf}` : ""}
                                </p>
                                {item.url && item.url.startsWith("/") && (
                                  <p>
                                    <Link href={item.url}>Open full guide on this site</Link>
                                  </p>
                                )}
                                {item.primarySources.map((source) => (
                                  <p key={source.url}>
                                    <External href={source.url}>{source.label}</External>
                                  </p>
                                ))}
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            <form className="assistant-form" onSubmit={submit}>
              <label className="label" htmlFor="assistant-question">
                Your question
              </label>
              <p className="hint" id="assistant-hint">
                Do not enter taxpayer or client details. Expand Privacy notice above for details.
              </p>
              <textarea
                data-testid="input-assistant-question"
                className="input"
                id="assistant-question"
                aria-describedby="assistant-hint"
                rows={3}
                maxLength={1500}
                value={question}
                disabled={isSubmitting}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void ask();
                  }
                }}
              />
              <div className="btn-row">
                <button
                  data-testid="button-assistant-search"
                  type="submit"
                  className="btn"
                  disabled={!question.trim() || isSubmitting}
                >
                  {isSubmitting ? "Checking rules & sources..." : "Ask question"}
                </button>
                {!!history.length && (
                  <button
                    data-testid="button-assistant-clear"
                    type="button"
                    className="btn btn-outline"
                    disabled={isSubmitting}
                    onClick={() => setHistory([])}
                  >
                    Clear conversation
                  </button>
                )}
              </div>
              {warning && (
                <p role="alert" data-testid="status-assistant-privacy">
                  {warning}
                </p>
              )}
            </form>
          </section>
        </div>
      </div>
    </SiteShell>
  );
}

export function AssistantPage() {
  return (
    <SiteDataGate section="assistant">
      {(data) => <AssistantPageContent data={data} />}
    </SiteDataGate>
  );
}
