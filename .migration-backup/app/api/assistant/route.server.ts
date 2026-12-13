import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { NextResponse } from "next/server";
import type { ChatMessage } from "@/assistant/assistant-types";
import { buildPassages } from "@/assistant/passages";
import { runAssistantTurn } from "@/assistant/run-turn";
import { comesFromThisSite } from "@/moderators/moderator-requests";
import { looksLikeTaxpayerIdNumber, TAXPAYER_ID_FORM_MESSAGE } from "@/privacy/find-taxpayer-id-numbers";
import { assistantLimiter, senderAddress } from "@/page-requests/limit-requests";
import { readJsonBody } from "@/page-requests/read-json-body";
import { loadPublicSiteContent } from "@/site-content/load-site-content";

// The chat. It streams steps, sources and the checked answer. It stores no question and no answer.
// Allow time for a model to search and write.
export const maxDuration = 120;

const MAX_REQUEST_BYTES = 60_000;
const MAX_QUESTION_CHARACTERS = 1_500;
const MAX_MESSAGES_KEPT = 12;

/** A model id such as anthropic/claude-fable-5.2. Set ASSISTANT_MODEL, then ASSISTANT_WRITING=on, to let a model write answers. */
function writingModel(): string | null {
  const model = process.env.ASSISTANT_MODEL?.trim();
  return model && process.env.ASSISTANT_WRITING === "on" ? model : null;
}

const textOf = (message: ChatMessage): string => message.parts.map((part) => (part.type === "text" ? part.text : "")).join(" ");

export async function POST(request: Request) {
  if (!comesFromThisSite(request)) return new NextResponse(null, { status: 403 });
  if (!assistantLimiter.allow(senderAddress(request))) return NextResponse.json({ error: "Too many questions in a short time. Try again in a few minutes." }, { status: 429 });

  const body = await readJsonBody(request, MAX_REQUEST_BYTES);
  const messages = (Array.isArray(body.messages) ? (body.messages as ChatMessage[]) : []).filter((message) => message?.role === "user" || message?.role === "assistant").slice(-MAX_MESSAGES_KEPT);
  const userMessages = messages.filter((message) => message.role === "user");
  const question = userMessages.at(-1) ? textOf(userMessages.at(-1) as ChatMessage).trim() : "";
  if (!question) return NextResponse.json({ error: "Type a question first." }, { status: 400 });
  if (question.length > MAX_QUESTION_CHARACTERS) return NextResponse.json({ error: "Keep the question under 1,500 characters." }, { status: 400 });
  if (userMessages.some((message) => looksLikeTaxpayerIdNumber(textOf(message)))) return NextResponse.json({ error: TAXPAYER_ID_FORM_MESSAGE }, { status: 422 });

  const passages = buildPassages(await loadPublicSiteContent());
  const stream = createUIMessageStream<ChatMessage>({
    execute: ({ writer }) => runAssistantTurn({ writer, messages, passages, model: writingModel() }),
    onError: () => "The assistant hit a problem. Try again in a few minutes.",
  });
  return createUIMessageStreamResponse({ stream });
}
