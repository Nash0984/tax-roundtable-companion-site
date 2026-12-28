export interface AssistantHistoryMessage {
  role: "user" | "assistant";
  content: string;
  verified?: boolean;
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
