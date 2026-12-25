import type { LlmRequest } from "./llm-provider";
import {
  buildGroundedPrompt,
  isNotCovered,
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
    result.unknownCitations.length > 0 && "it used labels that are not in the evidence",
    result.unverifiedFigures.length > 0 && "it gave amounts or percentages that are not in the cited records",
    result.failedQuotes.length > 0 && "a quotation did not match its source word for word",
    result.citationCount === 0 && "it cited no evidence",
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * Asks for an answer and checks it. A draft that fails gets one more try, because
 * most failures are a missing label and not a wrong fact. The second try passes the same checks.
 */
export async function generateCheckedAnswer({
  question,
  evidence,
  history = [],
  generate,
  retry = generate,
}: {
  question: string;
  evidence: EvidenceRecord[];
  history?: AssistantHistoryTurn[];
  generate: (request: LlmRequest) => Promise<string>;
  /** Used for the second try. The stream route passes one that does not stream. */
  retry?: (request: LlmRequest) => Promise<string>;
}): Promise<CheckedAnswer> {
  const prompt = buildGroundedPrompt(question, evidence, history);
  const request = { ...prompt, maxOutputTokens: 4096, temperature: 0 };
  const check = (answer: string, attempts: number): CheckedAnswer => ({
    answer,
    notCovered: isNotCovered(answer),
    verification: verifyGroundedAnswer(answer, evidence, question),
    attempts,
  });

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
