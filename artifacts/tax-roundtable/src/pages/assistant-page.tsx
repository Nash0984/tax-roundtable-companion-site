import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Breadcrumbs, External, SiteDataGate, SiteShell } from "@/components/content-ui";
import { buildPassages } from "@/assistant/passages";
import { searchPassages } from "@/assistant/search-passages";
import { composeFromPassages } from "@/assistant/compose-answer";
import { checkAnswer } from "@/assistant/check-answer";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import type { SiteBootstrapData } from "@/lib/site-data";

type Turn = { question: string; text: string; passages: ReturnType<typeof buildPassages> };

const EMPTY_RESULT =
  "No approved published passage was found for that question. Check an IRS source or ask a qualified site coordinator.";

function AssistantPageContent({ data }: { data: SiteBootstrapData }) {
  const passages = useMemo(
    () => buildPassages({ guides: data.guides, corrections: data.corrections }),
    [data.guides, data.corrections],
  );
  const starters = useMemo(
    () =>
      data.prompts
        .filter((prompt) => prompt.placement === "assistant_starter")
        .map((prompt) => prompt.label),
    [data.prompts],
  );
  const verifiedCorrectionsCount = useMemo(
    () => data.corrections.filter((item) => item.status === "Verified").length,
    [data.corrections],
  );

  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [warning, setWarning] = useState("");

  function ask(value = question) {
    const text = value.trim();
    if (!text) return;
    if (containsPersonalDetails(text)) {
      setWarning(
        "This looks like an SSN, ITIN, EIN, email address or phone number. Remove it before asking.",
      );
      return;
    }
    const ranked = searchPassages(passages, text, 8);
    const composed = composeFromPassages(ranked);
    const checked = composed && checkAnswer(composed.text, composed.used, [text]);
    const safeText = composed && checked?.passed ? composed.text : "";
    setHistory((current) => [
      ...current,
      { question: text, text: safeText, passages: safeText && composed ? composed.used : [] },
    ]);
    setQuestion("");
    setWarning("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask();
  }

  return (
    <SiteShell section="assistant">
      <div className="wrap page">
        <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Ask the guides" }]} />
        <h1>Ask the guides</h1>
        <p className="lead">
          Plain answers with source citations. This search helper checks published guides and
          verified corrections from the live reference database. Your question stays in this page
          and is not saved.
        </p>
        <div className="alert alert-warn" data-testid="status-assistant-library">
          <strong>Current search scope.</strong> Searches {data.guides.length} published{" "}
          {data.guides.length === 1 ? "guide" : "guides"} and {verifiedCorrectionsCount} verified{" "}
          {verifiedCorrectionsCount === 1 ? "correction" : "corrections"}. Linked IRS PDFs are not
          indexed here yet.
        </div>
        <div className="assistant">
          <section className="assistant-main" aria-label="Guide passage search">
            {!history.length && (
              <div className="assistant-starters">
                <p>
                  Ask a question about a rule or a number. Answers quote only passages that clear
                  the relevance and source checks. If the published guides do not cover it, no
                  answer is shown.
                </p>
                {starters.map((starter, index) => (
                  <button
                    data-testid={`button-assistant-starter-${index + 1}`}
                    className="chip"
                    type="button"
                    key={starter}
                    onClick={() => ask(starter)}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            )}
            {!!history.length && (
              <ol className="assistant-thread" aria-live="polite">
                {history.map((turn, index) => (
                  <li className="turn" key={`${turn.question}-${index}`}>
                    <p className="turn-question">
                      <strong>Your question:</strong> {turn.question}
                    </p>
                    {turn.text ? (
                      <div data-testid={`result-assistant-answer-${index + 1}`}>
                        <div className="answer-copy">
                          {turn.text.split("\n\n").map((paragraph, paragraphIndex) => {
                            const citation = paragraph.match(/\[S(\d+)\]$/);
                            const passageIndex = citation ? Number(citation[1]) - 1 : -1;
                            const passage = turn.passages[passageIndex];
                            return (
                              <p key={paragraphIndex}>
                                {paragraph.replace(/\s*\[S\d+\]$/, "")}{" "}
                                {passage && (
                                  <a
                                    className="citation"
                                    href={`#assistant-source-${index}-${passageIndex}`}
                                    aria-label={`Source ${passageIndex + 1}`}
                                  >
                                    [S{passageIndex + 1}]
                                  </a>
                                )}
                              </p>
                            );
                          })}
                        </div>
                        <h2>Sources</h2>
                        <ol className="sources">
                          {turn.passages.map((passage, passageIndex) => (
                            <li id={`assistant-source-${index}-${passageIndex}`} key={passage.id}>
                              <p>
                                <strong>
                                  [S{passageIndex + 1}] {passage.path.join(" — ")}
                                </strong>
                              </p>
                              <p>
                                <Link href={passage.url}>Read this guide passage</Link>
                              </p>
                              {passage.primarySources.map((source) => (
                                <p key={source.url}>
                                  <External href={source.url}>{source.label}</External>
                                </p>
                              ))}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : (
                      <div
                        className="alert alert-warn"
                        data-testid={`status-assistant-no-passage-${index + 1}`}
                        role="status"
                      >
                        {EMPTY_RESULT}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <form className="assistant-form" onSubmit={submit}>
              <label className="label" htmlFor="assistant-question">
                Your question
              </label>
              <p className="hint" id="assistant-hint">
                Do not type an SSN, ITIN, EIN, email, phone number, name or address.
              </p>
              <textarea
                data-testid="input-assistant-question"
                className="input"
                id="assistant-question"
                rows={3}
                maxLength={1500}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    ask();
                  }
                }}
              />
              <div className="btn-row">
                <button
                  data-testid="button-assistant-search"
                  type="submit"
                  className="btn"
                  disabled={!question.trim()}
                >
                  Search published guides
                </button>
                {!!history.length && (
                  <button
                    data-testid="button-assistant-clear"
                    type="button"
                    className="btn btn-outline"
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
