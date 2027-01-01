import type { LlmRequest } from "./llm-provider";
import {
  buildGroundedPrompt,
  isNotCovered,
  orderByTaxYear,
  quoteChosenSentences,
  verifyQuotedLines,
  type AssistantHistoryTurn,
  type EvidenceRecord,
  type VerificationResult,
} from "./assistant-verification";

export interface CheckedAnswer {
  answer: string;
  notCovered: boolean;
  verification: VerificationResult;
  attempts: number;
}

/** What to tell the model about a reply that failed. Never includes the reply itself. */
function describeFailure(result: VerificationResult): string {
  return result.rejectionReasons.includes("unknown_sentence")
    ? "it gave sentence numbers that are not in the evidence"
    : "it gave no sentence numbers";
}

/** Checks an answer and retries one failure; callers only show answers that pass. */
export async function generateCheckedAnswer({
  question,
  taxYear,
  evidence,
  history = [],
  generate,
  retry = generate,
}: {
  question: string;
  taxYear?: number;
  evidence: EvidenceRecord[];
  history?: AssistantHistoryTurn[];
  generate: (request: LlmRequest) => Promise<string>;
  /** Used for the second try. The stream route passes one that does not stream. */
  retry?: (request: LlmRequest) => Promise<string>;
}): Promise<CheckedAnswer> {
  const prompt = buildGroundedPrompt(question, evidence, history);
  let stop = "";
  const request = {
    ...prompt,
    maxOutputTokens: 4096,
    temperature: 0,
    onStop: (reason: string) => {
      stop = reason;
    },
  };
  const check = (reply: string, attempts: number): CheckedAnswer => {
    const { answer: quoted, unknown } = quoteChosenSentences(reply, evidence);
    const answer = orderByTaxYear(quoted, evidence, question, taxYear);
    const notCovered = isNotCovered(reply);
    const verification = verifyQuotedLines(answer, evidence, question);
    if (unknown.length > 0) {
      verification.passed = false;
      verification.rejectionReasons.push("unknown_sentence");
    } else if (!answer && reply.trim()) {
      verification.rejectionReasons = ["no_sentence_chosen"];
    }
    // Only a short code is kept, never text a model could put a question or draft into.
    if (!reply.trim() && /^[A-Z_]{1,40}$/.test(stop)) {
      verification.rejectionReasons.push(`stopped_${stop.toLowerCase()}`);
    }
    stop = "";
    return { answer: notCovered ? reply : answer, notCovered, verification, attempts };
  };

  const first = check(await generate(request), 1);
  if (first.notCovered || first.verification.passed) return first;
  try {
    const answer = await retry({
      ...request,
      system: `${prompt.system}\n\nAn earlier reply was rejected because ${describeFailure(first.verification)}. Choose again and reply with sentence numbers only.`,
    });
    return check(answer, 2);
  } catch {
    // The first draft already failed its checks, so it stays withheld.
    return { ...first, attempts: 2 };
  }
}

export async function generateCheckedStreamAnswer({
  question,
  taxYear,
  evidence,
  history = [],
  generateStream,
  retry,
  onVerifiedAnswer,
}: {
  question: string;
  taxYear?: number;
  evidence: EvidenceRecord[];
  history?: AssistantHistoryTurn[];
  generateStream: (
    request: LlmRequest,
    onDraftChunk: (chunk: string) => void,
  ) => Promise<string>;
  retry: (request: LlmRequest) => Promise<string>;
  onVerifiedAnswer: (answer: string) => void;
}): Promise<CheckedAnswer> {
  const checked = await generateCheckedAnswer({
    question,
    taxYear,
    evidence,
    history,
    generate: (request) => generateStream(request, () => undefined),
    retry,
  });

  if (!checked.notCovered && checked.verification.passed) {
    onVerifiedAnswer(checked.answer);
  }

  return checked;
}
