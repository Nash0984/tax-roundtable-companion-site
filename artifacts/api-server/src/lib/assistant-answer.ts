import type { LlmRequest } from "./llm-provider";
import {
  buildGroundedPrompt,
  isNotCovered,
  orderByTaxYear,
  splitGroupedCitations,
  verifyGroundedAnswer,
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

/** What to tell the model about a draft that failed. Never includes the draft itself. */
function describeFailure(result: VerificationResult): string {
  return [
    result.uncitedSentenceCount > 0 && "some sentences had no citation label",
    result.unknownCitations.length > 0 &&
      "it used labels that are not in the evidence",
    result.unverifiedFigures.length > 0 &&
      "it gave amounts or percentages that are not in the cited records",
    result.failedQuotes.length > 0 &&
      "a quotation did not match its source word for word",
    result.unsupportedSentenceCount > 0 &&
      "some sentences were not copied exactly from a cited source",
    result.citationCount === 0 && "it cited no evidence",
  ]
    .filter(Boolean)
    .join("; ");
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
  const check = (draft: string, attempts: number): CheckedAnswer => {
    const answer = orderByTaxYear(splitGroupedCitations(draft), evidence, question, taxYear);
    const verification = verifyGroundedAnswer(answer, evidence, question);
    // Only a short code is kept, never text a model could put a question or draft into.
    if (!answer.trim() && /^[A-Z_]{1,40}$/.test(stop)) {
      verification.rejectionReasons.push(`stopped_${stop.toLowerCase()}`);
    }
    stop = "";
    return { answer, notCovered: isNotCovered(answer), verification, attempts };
  };

  const first = check(await generate(request), 1);
  if (first.notCovered || first.verification.passed) return first;
  try {
    const answer = await retry({
      ...request,
      system: `${prompt.system}\n\nAn earlier draft was rejected because ${describeFailure(first.verification)}. Write the answer again and follow every rule.`,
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
