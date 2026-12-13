import { convertToModelMessages, generateText, isStepCount, tool, type UIMessageStreamWriter } from "ai";
import { z } from "zod";
import { ASSISTANT_INSTRUCTIONS } from "./assistant-prompt";
import { toSourceCard, type ChatMessage, type StepData, type VerdictData } from "./assistant-types";
import { checkAnswer } from "./check-answer";
import { composeFromPassages } from "./compose-answer";
import type { Passage } from "./passages";
import { searchPassages, type ScoredPassage } from "./search-passages";

// One turn of the chat. The order matters and mirrors a careful policy assistant:
//   1. search the approved passages
//   2. write an answer (quoted straight from the passages, or written by a model that must cite)
//   3. check every citation, figure and quotation
//   4. show the answer only if the check passes
// The steps are streamed as they happen, so the person sees the work, not a blank wait.

const SEARCH_RESULTS_SHOWN = 6;
const MODEL_SEARCH_RESULTS = 5;
const MODEL_STEPS = 5;
const MODEL_MAX_WORDS_OUT = 900;
const SHORT_QUESTION_WORDS = 6;
const WORDS_PER_CHUNK = 3;
const PAUSE_BETWEEN_CHUNKS_MS = 18;
const MAX_HISTORY_QUESTIONS = 2;

export const NO_SOURCE_MESSAGE =
  "I could not find this in the approved sources, so I will not guess. Try different words, such as a form number or a Pub page, or ask other volunteers on Groups.io.";
export const CHECK_FAILED_MESSAGE = "The written answer did not pass the check against the sources, so it is not shown. These are the passages that matched instead.";

type Writer = UIMessageStreamWriter<ChatMessage>;

export interface TurnInput {
  writer: Writer;
  messages: ChatMessage[];
  passages: Passage[];
  /** A model id such as anthropic/claude-fable-5.2, or null to quote the sources with no model. */
  model: string | null;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const userTexts = (messages: ChatMessage[]): string[] =>
  messages
    .filter((message) => message.role === "user")
    .map((message) => message.parts.map((part) => (part.type === "text" ? part.text : "")).join(" ").trim())
    .filter(Boolean);

/** A short follow-up such as "and for 2025?" is searched together with the question before it. */
function searchQuestion(questions: string[]): string {
  const last = questions.at(-1) ?? "";
  return last.split(/\s+/).length <= SHORT_QUESTION_WORDS ? questions.slice(-MAX_HISTORY_QUESTIONS).join(" ") : last;
}

const step = (writer: Writer, id: string, data: StepData) => writer.write({ type: "data-step", id, data });

async function streamAnswerText(writer: Writer, text: string): Promise<void> {
  const words = text.split(/(\s+)/);
  const chunks = words.reduce<string[]>((groups, word, index) => {
    const startsGroup = index % (WORDS_PER_CHUNK * 2) === 0;
    return startsGroup ? [...groups, word] : [...groups.slice(0, -1), `${groups.at(-1) ?? ""}${word}`];
  }, []);
  writer.write({ type: "text-start", id: "answer" });
  await chunks.reduce(async (previous, delta) => {
    await previous;
    writer.write({ type: "text-delta", id: "answer", delta });
    await pause(PAUSE_BETWEEN_CHUNKS_MS);
  }, Promise.resolve());
  writer.write({ type: "text-end", id: "answer" });
}

const showSources = (writer: Writer, passages: Passage[]) =>
  writer.write({ type: "data-sources", id: "sources", data: passages.map((passage, index) => toSourceCard(passage, `S${index + 1}`)) });

const verdict = (writer: Writer, data: VerdictData) => writer.write({ type: "data-verdict", id: "verdict", data });

async function showNoSourceAnswer(writer: Writer): Promise<void> {
  step(writer, "search", { label: "Searched the approved sources", state: "failed", detail: "Nothing close enough" });
  await streamAnswerText(writer, NO_SOURCE_MESSAGE);
  verdict(writer, { status: "no-approved-source", mode: "quoted", checkedFigures: [], citations: 0, message: "No approved source covers this question." });
}

async function showQuotedAnswer(writer: Writer, results: ScoredPassage[], status: "verified" | "check-failed", questions: string[]): Promise<void> {
  const composed = composeFromPassages(results);
  if (!composed) return showNoSourceAnswer(writer);
  const check = checkAnswer(composed.text, composed.used, questions);
  step(writer, "check", { label: "Checked every figure and quotation", state: check.passed ? "done" : "failed", detail: `${check.checkedFigures.length} figures matched` });
  showSources(writer, composed.used);
  if (!check.passed) return showNoSourceAnswer(writer);
  await streamAnswerText(writer, status === "check-failed" ? `${CHECK_FAILED_MESSAGE}\n\n${composed.text}` : composed.text);
  verdict(writer, {
    status,
    mode: "quoted",
    checkedFigures: check.checkedFigures,
    citations: check.citedPassages.length,
    message: status === "verified" ? "Quoted from approved sources. Every citation and figure was checked." : CHECK_FAILED_MESSAGE,
  });
}

async function showWrittenAnswer(input: TurnInput, model: string, questions: string[], fallback: ScoredPassage[]): Promise<void> {
  const { writer, messages, passages } = input;
  const shown: Passage[] = [];
  const labelOf = (passage: Passage): string => `S${shown.indexOf(passage) + 1}`;

  const result = await generateText({
    model,
    instructions: ASSISTANT_INSTRUCTIONS,
    messages: await convertToModelMessages(messages),
    maxOutputTokens: MODEL_MAX_WORDS_OUT * 2,
    stopWhen: isStepCount(MODEL_STEPS),
    tools: {
      search_sources: tool({
        description: "Search the approved tax sources (guides and verified Pub corrections). Returns passages labeled S1, S2 and so on.",
        inputSchema: z.object({ query: z.string().min(2).max(300).describe("Plain words, form numbers or Pub pages to look for") }),
        execute: async ({ query }) => {
          step(writer, "search", { label: "Searching the approved sources", state: "working", detail: query });
          const found = searchPassages(passages, query, MODEL_SEARCH_RESULTS).map((item) => item.passage);
          found.filter((passage) => !shown.includes(passage)).forEach((passage) => shown.push(passage));
          return found.map((passage) => ({ label: labelOf(passage), where: passage.path.join(" / "), taxYear: passage.taxYear, asOf: passage.asOf, text: passage.text }));
        },
      }),
    },
  });

  step(writer, "search", { label: "Searched the approved sources", state: "done", detail: `${shown.length} passages` });
  step(writer, "write", { label: "Wrote an answer from them", state: "done" });
  const check = checkAnswer(result.text, shown, questions);
  // The prompt requires a citation after every fact, so an answer that cites nothing fails.
  const passed = check.passed && check.citedPassages.length > 0;
  step(writer, "check", { label: "Checked every figure and quotation", state: passed ? "done" : "failed", detail: passed ? `${check.checkedFigures.length} figures matched` : "Did not pass" });

  if (!passed || shown.length === 0) return showQuotedAnswer(writer, fallback, "check-failed", questions);
  showSources(writer, shown);
  await streamAnswerText(writer, result.text);
  verdict(writer, { status: "verified", mode: "written", checkedFigures: check.checkedFigures, citations: check.citedPassages.length, message: "Written from approved sources. Every citation and figure was checked." });
}

export async function runAssistantTurn(input: TurnInput): Promise<void> {
  const { writer, messages, passages, model } = input;
  const questions = userTexts(messages);
  writer.write({ type: "start" });
  step(writer, "search", { label: "Searching the approved sources", state: "working" });

  const results = searchPassages(passages, searchQuestion(questions), SEARCH_RESULTS_SHOWN);
  if (results.length === 0) {
    await showNoSourceAnswer(writer);
    return;
  }
  if (model === null) {
    step(writer, "search", { label: "Searched the approved sources", state: "done", detail: `${results.length} passages` });
    await showQuotedAnswer(writer, results, "verified", questions);
    return;
  }
  await showWrittenAnswer(input, model, questions, results);
}
