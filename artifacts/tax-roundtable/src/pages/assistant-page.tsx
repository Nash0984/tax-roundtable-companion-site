import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Breadcrumbs, External, SiteShell } from "@/components/content-ui";
import { buildPassages } from "@/assistant/passages";
import { searchPassages } from "@/assistant/search-passages";
import { composeFromPassages } from "@/assistant/compose-answer";
import { checkAnswer } from "@/assistant/check-answer";
import { containsPersonalDetails } from "@/privacy/find-taxpayer-id-numbers";
import { CONTENT } from "@/lib/sample-content";

type Turn = { question: string; text: string; passages: ReturnType<typeof buildPassages> };
const STARTERS = [
  "What is the qualifying relative gross income limit?",
  "What is the educator expense deduction for 2026?",
  "What does the guide say about 2025 returns?",
];
const EMPTY_RESULT = "No approved sample passage was found for that question. Check an IRS source or ask a qualified site coordinator.";

export function AssistantPage() {
  const passages = useMemo(() => buildPassages(CONTENT), []);
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [warning, setWarning] = useState("");

  function ask(value = question) {
    const text = value.trim();
    if (!text) return;
    if (containsPersonalDetails(text)) {
      setWarning("This looks like an SSN, ITIN, EIN, email address or phone number. Remove it before asking.");
      return;
    }
    const ranked = searchPassages(passages, text, 8);
    const composed = composeFromPassages(ranked);
    const checked = composed && checkAnswer(composed.text, composed.used, [text]);
    const safeText = composed && checked?.passed ? composed.text : "";
    setHistory((current) => [...current, { question: text, text: safeText, passages: safeText && composed ? composed.used : [] }]);
    setQuestion("");
    setWarning("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    ask();
  }

  return <SiteShell section="assistant"><div className="wrap page">
    <Breadcrumbs trail={[{ label: "Home", href: "/" }, { label: "Ask the guides" }]} />
    <h1>Ask the guides</h1>
    <p className="lead">Plain answers with source citations. This local helper searches only the included published sample guides. Your question stays in this page and is not saved or sent to a model or network service.</p>
    <div className="alert alert-warn" data-testid="status-assistant-library"><strong>Limited sample library.</strong> This helper searches published bundled guides only; linked IRS PDFs are not indexed. The two sample correction entries are source-checked but not marked Verified, so they are not included in answers.</div>
    <div className="assistant"><section className="assistant-main" aria-label="Local guide search">
      {!history.length && <div className="assistant-starters"><p>Ask a question about a rule or a number. Answers quote only passages that clear the local relevance and source checks. If the included guides do not cover it, no answer is shown.</p>{STARTERS.map((starter) => <button data-testid={`button-assistant-starter-${STARTERS.indexOf(starter) + 1}`} className="chip" type="button" key={starter} onClick={() => ask(starter)}>{starter}</button>)}</div>}
      {!!history.length && <ol className="assistant-thread" aria-live="polite">{history.map((turn, index) => <li className="turn" key={`${turn.question}-${index}`}><p className="turn-question"><strong>Your question:</strong> {turn.question}</p>{turn.text ? <div data-testid={`result-assistant-answer-${index + 1}`}><div className="answer-copy">{turn.text.split("\n\n").map((paragraph, paragraphIndex) => {
        const citation = paragraph.match(/\[S(\d+)\]$/);
        const passageIndex = citation ? Number(citation[1]) - 1 : -1;
        const passage = turn.passages[passageIndex];
        return <p key={paragraphIndex}>{paragraph.replace(/\s*\[S\d+\]$/, "")} {passage && <a className="citation" href={`#assistant-source-${index}-${passageIndex}`} aria-label={`Source ${passageIndex + 1}`}>[S{passageIndex + 1}]</a>}</p>;
      })}</div><h2>Sources</h2><ol className="sources">{turn.passages.map((passage, passageIndex) => <li id={`assistant-source-${index}-${passageIndex}`} key={passage.id}><p><strong>[S{passageIndex + 1}] {passage.path.join(" — ")}</strong></p><p><Link href={passage.url}>Read this guide passage</Link></p>{passage.primarySources.map((source) => <p key={source.url}><External href={source.url}>{source.label}</External></p>)}</li>)}</ol></div> : <div className="alert alert-warn" data-testid={`status-assistant-no-passage-${index + 1}`} role="status">{EMPTY_RESULT}</div>}</li>)}</ol>}
      <form className="assistant-form" onSubmit={submit}><label className="label" htmlFor="assistant-question">Your question</label><p className="hint" id="assistant-hint">Do not type an SSN, ITIN, EIN, email, phone number, name or address.</p><textarea data-testid="input-assistant-question" className="input" id="assistant-question" rows={3} maxLength={1500} value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); ask(); } }} /><div className="btn-row"><button data-testid="button-assistant-search" type="submit" className="btn" disabled={!question.trim()}>Search included guides</button>{!!history.length && <button data-testid="button-assistant-clear" type="button" className="btn btn-outline" onClick={() => setHistory([])}>Clear conversation</button>}</div>{warning && <p role="alert" data-testid="status-assistant-privacy">{warning}</p>}</form>
    </section></div>
  </div></SiteShell>;
}
