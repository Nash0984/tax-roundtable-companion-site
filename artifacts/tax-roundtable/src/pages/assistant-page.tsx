import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearch } from "wouter";
import { Breadcrumbs, External, SiteDataGate, SiteShell } from "@/components/content-ui";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import {
  ApiRequestError,
  askGroundedAssistant,
  fetchAssistantStatus,
  getSearchAskLabel,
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
  publication: "Forms & desk aids",
  irs_publication_chunk: "Official IRS publication page",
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

  const searchString = useSearch();
  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(searchString);
    return (params.get("q") ?? "").trim();
  }, [searchString]);
  const ranInitialQuery = useRef("");

  const [question, setQuestion] = useState(initialQuery);
  const [history, setHistory] = useState<Turn[]>([]);
  const [warning, setWarning] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialQuery && ranInitialQuery.current !== initialQuery) {
      ranInitialQuery.current = initialQuery;
      void ask(initialQuery);
    }
  }, [initialQuery]);

  async function ask(value = question) {
    const text = value.trim();
    if (!text || isSubmitting) return;
    if (containsPersonalDetails(text)) {
      setWarning(
        "This looks like an SSN, ITIN, EIN, email address, or phone number. Remove it before asking.",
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
      if (err instanceof ApiRequestError) {
        setWarning(err.message);
      } else {
        setWarning("Could not reach the assistant server. Try again in a moment.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask();
  }

  const status = statusQuery.data;
  const pageTitle = getSearchAskLabel(data.settings);

  return (
    <SiteShell section="assistant">
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: pageTitle }]} />
        <h1>{pageTitle}</h1>
        <p className="lead">
          Grounded tax and VITA reference answers backed by effective-dated tax parameters,
          published guides, verified Pub corrections, and a provider-neutral LLM adapter. Questions
          are not saved.
        </p>

        <div
          className={`alert ${status?.providerConfigured ? "alert-ok" : "alert-warn"}`}
          data-testid="status-assistant-library"
        >
          {status ? (
            <>
              <strong>
                {status.providerConfigured
                  ? `Provider active: ${status.provider} (${status.model}).`
                  : "No LLM provider key configured yet."}
              </strong>{" "}
              Checks {status.taxParametersCount} verified tax{" "}
              {status.taxParametersCount === 1 ? "parameter" : "parameters"},{" "}
              {status.publishedGuidesCount} published{" "}
              {status.publishedGuidesCount === 1 ? "guide" : "guides"},{" "}
              {status.verifiedCorrectionsCount} verified{" "}
              {status.verifiedCorrectionsCount === 1 ? "correction" : "corrections"}, and{" "}
              {status.ragChunksCount.toLocaleString()} official IRS publication{" "}
              {status.ragChunksCount === 1 ? "passage" : "passages"}
              {status.pgvectorEnabled
                ? status.embeddedChunksCount > 0 && status.embeddingProviderConfigured
                  ? ` (${status.embeddedChunksCount.toLocaleString()} pgvector-indexed with ${status.embeddingModel}).`
                  : " (PostgreSQL full-text active; pgvector ready for embeddings)."
                : "."}
              {status.rulesApiConnected
                ? " Shared rules API connected."
                : ""}
              {!status.providerConfigured && (
                <>
                  {" "}
                  Until a server-side provider secret ({status.supportedProviders.join(", ")}) is
                  configured, this page shows matched tax parameters and verified sources directly
                  rather than fabricating a generated answer.
                </>
              )}
            </>
          ) : statusQuery.isError ? (
            <>
              <strong>Assistant status unavailable.</strong> Could not load live provider and rules
              status from the API server.
            </>
          ) : (
            <>Checking live tax parameters, rules connection, and LLM provider status...</>
          )}
        </div>

        <div className="assistant">
          <section className="assistant-main" aria-label="Grounded tax and VITA assistant">
            {!history.length && (
              <div className="assistant-starters">
                <p>
                  Ask a question about a tax rule, threshold, or VITA site procedure. Every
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
                            <strong>Verified grounded answer</strong>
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
                Do not type an SSN, ITIN, EIN, email, phone number, name, or address.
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
                  {isSubmitting ? "Checking rules & sources..." : "Ask the assistant"}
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
