// Reads the Google service account key from the FIREBASE_SERVICE_ACCOUNT_JSON setting.
// Hosts outside Google Cloud (such as Railway) have no built-in Google identity, so the
// server signs in to Firebase Authentication with this key. On Cloud Run the setting stays
// empty and the service's own identity is used.

export interface ServiceAccountKey {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const REQUIRED_FIELDS = ["project_id", "client_email", "private_key"] as const;

const isNonEmptyString = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** Returns the key, or undefined when the setting is empty. Errors never include the key's text. */
export function readServiceAccountKey(setting: string | undefined): ServiceAccountKey | undefined {
  if (!setting || setting.trim() === "") return undefined;
  const parsed = parseObject(setting);
  const missing = REQUIRED_FIELDS.filter((field) => !isNonEmptyString(parsed[field]));
  if (missing.length > 0) throw new Error(`FIREBASE_SERVICE_ACCOUNT_JSON is missing: ${missing.join(", ")}.`);
  return { projectId: String(parsed.project_id), clientEmail: String(parsed.client_email), privateKey: String(parsed.private_key) };
}

function parseObject(setting: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(setting);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Fall through to the one error below, which never repeats the setting's text.
  }
  throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not a JSON service account key.");
}
