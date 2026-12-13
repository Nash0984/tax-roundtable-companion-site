"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useMemo, useState, type FormEvent } from "react";
import type { ChatMessage, SourceCard, StepData, VerdictData } from "@/assistant/assistant-types";
import { AnswerText } from "./answer-text";
import { SourcePanel } from "./source-panel";
import { STARTER_GROUPS } from "./starters";

// The chat page. Each answer shows the steps taken, the answer with numbered citations, and a
// line saying whether the check passed. Questions and answers live in this page's memory only.

const MAX_QUESTION_CHARACTERS = 1500;
// A citation label. Matches "[S1]" and "[S12]". Rejects "[1]".
// Test it: https://regex101.com/?regex=%5C%5BS%28%5Cd%7B1%2C2%7D%29%5C%5D&flags=g&testString=%5BS1%5D%20and%20%5BS12%5D%20but%20not%20%5B1%5D
const CITATION_IN_TEXT = /\[S(\d{1,2})\]/g;
const transport = new DefaultChatTransport({ api: "/api/assistant/" });

const textOf = (message: ChatMessage): string => message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");

function dataParts<T extends "step" | "sources" | "verdict">(message: ChatMessage, type: T) {
  return message.parts.filter((part) => part.type === `data-${type}`) as Extract<ChatMessage["parts"][number], { type: `data-${T}` }>[];
}

function Steps({ message }: { message: ChatMessage }) {
  const steps = new Map<string, StepData>();
  dataParts(message, "step").forEach((part) => steps.set(String(part.id), part.data));
  if (steps.size === 0) return null;
  return (
    <ol className="assistant-steps" aria-label="What the assistant did">
      {[...steps.entries()].map(([id, step]) => (
        <li key={id} data-state={step.state}>
          {step.label}
          {step.detail ? <span className="muted">: {step.detail}</span> : null}
        </li>
      ))}
    </ol>
  );
}

function Verdict({ data }: { data: VerdictData }) {
  return (
    <p className="assistant-verdict" data-status={data.status}>
      {data.message}
    </p>
  );
}

export function AssistantChat() {
  const { messages, sendMessage, status, error, stop } = useChat<ChatMessage>({ transport });
  const [draft, setDraft] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const busy = status === "submitted" || status === "streaming";

  const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant");
  const sources: SourceCard[] = useMemo(() => (lastAssistant ? (dataParts(lastAssistant, "sources").at(-1)?.data ?? []) : []), [lastAssistant]);
  const citedLabels = useMemo(() => (lastAssistant ? [...new Set([...textOf(lastAssistant).matchAll(CITATION_IN_TEXT)].map((match) => `S${match[1]}`))] : []), [lastAssistant]);

  const ask = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    sendMessage({ text: trimmed });
    setDraft("");
    setActiveLabel(null);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    ask(draft);
  };
  const openSource = (label: string) => {
    setActiveLabel(label);
    setPanelOpen(true);
  };

  return (
    <div className={`assistant${panelOpen ? " has-panel" : ""}`}>
      <section className="assistant-main" aria-label="Conversation">
        {messages.length === 0 ? (
          <div className="assistant-starters">
            <p>Ask a question about a rule, a number or a Pub page. Answers come only from this site&apos;s guides and checked Pub corrections, and every figure is checked before you see it.</p>
            {STARTER_GROUPS.map((group) => (
              <div key={group.job}>
                <h2>{group.job}</h2>
                <ul className="chips">
                  {group.questions.map((question) => (
                    <li key={question}>
                      <button type="button" className="chip" onClick={() => ask(question)}>
                        {question}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <ol className="assistant-thread" aria-live="polite">
            {messages.map((message) => {
              const verdict = dataParts(message, "verdict").at(-1)?.data;
              const cards = dataParts(message, "sources").at(-1)?.data ?? [];
              return (
                <li key={message.id} className={`turn turn-${message.role}`}>
                  {message.role === "user" ? (
                    <p className="turn-question">{textOf(message)}</p>
                  ) : (
                    <>
                      <Steps message={message} />
                      <AnswerText text={textOf(message)} sources={cards} activeLabel={activeLabel} onOpenSource={openSource} />
                      {verdict ? <Verdict data={verdict} /> : null}
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {error ? <p className="alert-text" role="alert">{error.message || "The assistant hit a problem. Try again in a few minutes."}</p> : null}
        <form className="assistant-form" onSubmit={submit}>
          <label className="label" htmlFor="assistant-question">
            Your question
          </label>
          <p className="hint" id="assistant-hint">
            Do not type an SSN, ITIN, EIN, name or address.
          </p>
          <textarea
            id="assistant-question"
            className="input"
            rows={2}
            maxLength={MAX_QUESTION_CHARACTERS}
            value={draft}
            aria-describedby="assistant-hint"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                ask(draft);
              }
            }}
          />
          <div className="btn-row">
            <button type="submit" className="btn" disabled={busy || draft.trim() === ""}>
              Ask
            </button>
            {busy ? (
              <button type="button" className="btn btn-outline" onClick={() => stop()}>
                Stop
              </button>
            ) : null}
            {sources.length > 0 && !panelOpen ? (
              <button type="button" className="btn btn-outline" onClick={() => setPanelOpen(true)}>
                Show sources ({sources.length})
              </button>
            ) : null}
          </div>
        </form>
      </section>
      {panelOpen ? <SourcePanel sources={sources} citedLabels={citedLabels} activeLabel={activeLabel} onClose={() => setPanelOpen(false)} /> : null}
    </div>
  );
}
