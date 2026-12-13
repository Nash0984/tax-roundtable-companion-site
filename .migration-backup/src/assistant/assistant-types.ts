import type { UIMessage } from "ai";
import type { Passage, PassageKind } from "./passages";

// What the server streams to the chat page besides the answer text.

/** One line of "what the assistant is doing", shown live and kept after the answer. */
export interface StepData {
  label: string;
  state: "working" | "done" | "failed";
  detail?: string;
}

/** A source the answer may cite, labeled S1, S2 and so on for this turn. */
export interface SourceCard {
  label: string;
  passageId: string;
  kind: PassageKind;
  title: string;
  heading: string;
  text: string;
  url: string;
  taxYear: number | null;
  asOf: string;
  primarySources: Passage["primarySources"];
}

export type VerdictStatus = "verified" | "no-approved-source" | "check-failed" | "blocked";

/** The result of the check that runs before an answer is shown. */
export interface VerdictData {
  status: VerdictStatus;
  /** "quoted": built straight from source text. "written": a model wrote it. */
  mode: "quoted" | "written";
  checkedFigures: string[];
  citations: number;
  message: string;
}

export type ChatMessage = UIMessage<never, { step: StepData; sources: SourceCard[]; verdict: VerdictData }>;

export function toSourceCard(passage: Passage, label: string): SourceCard {
  return {
    label,
    passageId: passage.id,
    kind: passage.kind,
    title: passage.path[0] ?? "",
    heading: passage.path.slice(1).join(" / "),
    text: passage.text,
    url: passage.url,
    taxYear: passage.taxYear,
    asOf: passage.asOf,
    primarySources: passage.primarySources,
  };
}
