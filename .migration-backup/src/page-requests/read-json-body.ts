/** The largest form or JSON body a reader's form may send: far more than any real form needs. */
export const MAX_FORM_BYTES = 64_000;

/**
 * Reads at most maxBytes of a request body as text. Returns null when the body is larger,
 * so a huge post cannot fill the server's memory.
 */
export async function readLimitedText(request: Request, maxBytes = MAX_FORM_BYTES): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Reads a JSON request body as an object. Anything else (bad JSON, null, a list) becomes {}. */
export async function readJsonBody(request: Request, maxBytes = MAX_FORM_BYTES): Promise<Record<string, unknown>> {
  const text = await readLimitedText(request, maxBytes);
  if (text === null) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Reads a reader's form post, sent as JSON (with JavaScript) or as a plain form (without it).
 * Returns "too-large" when the body is over maxBytes.
 */
export async function readFormFields(request: Request, maxBytes = MAX_FORM_BYTES): Promise<Record<string, unknown> | "too-large"> {
  const text = await readLimitedText(request, maxBytes);
  if (text === null) return "too-large";
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const parsed: unknown = JSON.parse(text);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(text));
}
