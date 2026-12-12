import type { gmail_v1 } from "@googleapis/gmail";
import { getGmailClient } from "@/google-cloud/google-api-clients";

// Reads new Roundtable list messages from Gmail, one at a time, as text in memory.
// Nothing here writes a message anywhere. The caller counts each message's topic and lets
// the text go out of scope.

export interface ListMessage {
  receivedAtMs: number;
  text: string; // subject and body, with quoted replies and list footers removed
}

/** The list's own address marks its messages. Change GMAIL_LIST_QUERY if the list moves. */
const DEFAULT_LIST_QUERY = "list:main.taxroundtable.groups.io";

function decodeBase64Url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

function findBodyText(part: gmail_v1.Schema$MessagePart | undefined): { plain: string; html: string } {
  if (!part) return { plain: "", html: "" };
  const own = part.body?.data ? decodeBase64Url(part.body.data) : "";
  const found = { plain: part.mimeType === "text/plain" ? own : "", html: part.mimeType === "text/html" ? own : "" };
  for (const child of part.parts ?? []) {
    const inner = findBodyText(child);
    found.plain ||= inner.plain;
    found.html ||= inner.html;
  }
  return found;
}

export function htmlToText(html: string): string {
  return removeElements(html, ["script", "style"])
    .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, "\n")
    .replace(/<[^<>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

/** Keeps only the new words in a reply: drops quoted lines, signatures and the Groups.io footer. */
export function keepNewWordsOnly(body: string): string {
  const lines: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    if (/^-- ?$/.test(line) || /^_{5,}/.test(line) || /^_\._,_\._,_/.test(line) || /^Groups\.io Links:/i.test(line)) break;
    if (/^On .{5,200} wrote:$/.test(line.trim())) break;
    if (line.trim().startsWith(">")) continue;
    lines.push(line);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function messageToText(message: gmail_v1.Schema$Message): string {
  const subject = message.payload?.headers?.find((header) => header.name?.toLowerCase() === "subject")?.value ?? "";
  const { plain, html } = findBodyText(message.payload);
  const body = keepNewWordsOnly(plain || htmlToText(html));
  return `${subject.replace(/^\[[^\]]+\]\s*/, "")}\n\n${body}`.trim();
}

/** Yields messages received after the given time, oldest first. */
export async function* readListMessagesSince(afterMs: number, maximum = 500): AsyncGenerator<ListMessage> {
  const gmail = getGmailClient();
  const query = `${process.env.GMAIL_LIST_QUERY || DEFAULT_LIST_QUERY} after:${Math.floor(afterMs / 1000)}`;
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await gmail.users.messages.list({ userId: "me", q: query, maxResults: 100, pageToken });
    for (const message of page.data.messages ?? []) if (message.id) ids.push(message.id);
    pageToken = page.data.nextPageToken ?? undefined;
  } while (pageToken && ids.length < maximum);

  const messages: { id: string; receivedAtMs: number }[] = [];
  for (const id of ids.slice(0, maximum)) {
    const meta = await gmail.users.messages.get({ userId: "me", id, format: "minimal" });
    messages.push({ id, receivedAtMs: Number(meta.data.internalDate ?? 0) });
  }
  messages.sort((a, b) => a.receivedAtMs - b.receivedAtMs);

  for (const { id, receivedAtMs } of messages) {
    if (receivedAtMs <= afterMs) continue;
    const full = await gmail.users.messages.get({ userId: "me", id, format: "full" });
    yield { receivedAtMs, text: messageToText(full.data) };
  }
}

/**
 * Removes whole elements such as <script>...</script>, contents included.
 * Uses plain text search, so long or broken HTML cannot make it slow.
 */
function removeElements(html: string, tagNames: readonly string[]): string {
  const lower = html.toLowerCase();
  let kept = "";
  let position = 0;
  while (position < html.length) {
    let nextStart = -1;
    let nextTag = "";
    for (const tag of tagNames) {
      const found = lower.indexOf(`<${tag}`, position);
      if (found !== -1 && (nextStart === -1 || found < nextStart)) {
        nextStart = found;
        nextTag = tag;
      }
    }
    if (nextStart === -1) break;
    const closing = lower.indexOf(`</${nextTag}>`, nextStart);
    kept += html.slice(position, nextStart) + " ";
    position = closing === -1 ? html.length : closing + nextTag.length + 3;
  }
  return kept + html.slice(position);
}
