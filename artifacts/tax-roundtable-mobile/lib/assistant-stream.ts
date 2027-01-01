import {
  ASSISTANT_PRIVACY_BLOCKED_MESSAGE,
  ASSISTANT_PRIVACY_SCREENING_UNAVAILABLE_MESSAGE,
} from "@workspace/api-zod/privacy";

export interface AssistantHistoryMessage {
  role: "user" | "assistant";
  content: string;
  verified?: boolean;
}

export class AssistantRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "AssistantRequestError";
  }
}

export function assistantRequestError(
  status: number,
  payload: unknown,
): AssistantRequestError {
  const body =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const code = typeof body.code === "string" ? body.code : "API_ERROR";

  if (code === "PRIVACY_BLOCKED") {
    return new AssistantRequestError(ASSISTANT_PRIVACY_BLOCKED_MESSAGE, status, code);
  }
  if (code === "PRIVACY_SCREENING_UNAVAILABLE") {
    return new AssistantRequestError(
      ASSISTANT_PRIVACY_SCREENING_UNAVAILABLE_MESSAGE,
      status,
      code,
    );
  }

  const message =
    typeof body.error === "string" && body.error.trim()
      ? body.error
      : `Assistant request failed (HTTP ${status}).`;
  return new AssistantRequestError(message, status, code);
}

export function buildVerifiedAssistantHistory(
  messages: AssistantHistoryMessage[],
): Array<{ question: string; answer: string }> {
  const history: Array<{ question: string; answer: string }> = [];

  for (let index = 0; index < messages.length - 1; index += 1) {
    const question = messages[index];
    const answer = messages[index + 1];
    if (question.role === "user" && answer.role === "assistant" && answer.verified) {
      history.push({
        question: question.content.slice(0, 400),
        answer: answer.content.slice(0, 1200),
      });
    }
  }

  return history.slice(-3);
}

export function getAssistantDelta(event: string, payload: unknown): string | null {
  if (event !== "delta" || !payload || typeof payload !== "object") return null;
  const text = (payload as Record<string, unknown>).text;
  return typeof text === "string" ? text : null;
}
