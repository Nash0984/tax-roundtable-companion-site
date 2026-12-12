/** Reads a JSON request body as an object. Anything else (bad JSON, null, a list) becomes {}. */
export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const parsed: unknown = await request.json().catch(() => null);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}
