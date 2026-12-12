import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";

// Adds one to a guide's Yes or No count. Only the count changes: no IP address,
// no cookie, no time stamp and no free text is stored.

export type HelpfulAnswer = "yes" | "no";

export function readHelpfulAnswer(value: unknown): HelpfulAnswer | null {
  return value === "yes" || value === "no" ? value : null;
}

export async function recordHelpfulAnswer(slug: string, answer: HelpfulAnswer): Promise<boolean> {
  const guide = getDatabase().collection(COLLECTIONS.guides).doc(slug);
  return getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(guide);
    if (!snapshot.exists || snapshot.get("status") !== "published") return false;
    transaction.update(guide, { [`helpful.${answer}`]: FieldValue.increment(1) });
    return true;
  });
}
