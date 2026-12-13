import { requireEnvironmentValue } from "@/google-cloud/google-api-clients";

// Calls Cloudflare Workers AI through its OpenAI-compatible REST endpoint.
// Model: @cf/openai/gpt-oss-120b. The account id and API token come from environment
// settings (the token is kept in Secret Manager). Only scrubbed text is ever sent.

export const WORKERS_AI_MODEL = "@cf/openai/gpt-oss-120b";

export interface WorkersAiMessage {
  role: "system" | "user";
  content: string;
}

export async function askWorkersAi(messages: WorkersAiMessage[], options: { maxTokens?: number; fetchImpl?: typeof fetch } = {}): Promise<string> {
  const accountId = requireEnvironmentValue("CLOUDFLARE_ACCOUNT_ID");
  const apiToken = requireEnvironmentValue("CLOUDFLARE_API_TOKEN");
  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: WORKERS_AI_MODEL, messages, max_tokens: options.maxTokens ?? 800, temperature: 0.2 }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Workers AI answered with status ${response.status}.`);
  const body = (await response.json()) as { choices?: { message?: { content?: string | null } }[] };
  return body.choices?.[0]?.message?.content?.trim() ?? "";
}

/** Pulls the first JSON object out of a model's answer, which may have words around it. */
export function readJsonObject(answer: string): Record<string, unknown> | null {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(answer.slice(start, end + 1));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
