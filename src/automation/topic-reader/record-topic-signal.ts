import { FieldValue } from "firebase-admin/firestore";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import type { TopicAreaId } from "@/topic-areas/topic-areas";

// Adds one message to a topic's monthly counts (admin-only "topicSignals").
// Stored: counts, the fixed sub-tags and the names of forms and publications. Nothing else.

export interface TopicSignal {
  month: string; // YYYY-MM
  topicArea: TopicAreaId;
  subTags: string[];
  references: string[];
  possibleGuideError: boolean;
}

const safeKey = (key: string) => key.replace(/[.~*/[\]`]/g, "").slice(0, 60);

export async function recordTopicSignal(signal: TopicSignal): Promise<number> {
  const reference = getDatabase().collection(COLLECTIONS.topicSignals).doc(`${signal.month}_${signal.topicArea}`);
  await reference.set(
    {
      month: signal.month,
      topicArea: signal.topicArea,
      messages: FieldValue.increment(1),
      formsAndPublicationsNamed: FieldValue.increment(signal.references.length > 0 ? 1 : 0),
      possibleGuideErrors: FieldValue.increment(signal.possibleGuideError ? 1 : 0),
      subTagCounts: Object.fromEntries(signal.subTags.map((tag) => [safeKey(tag), FieldValue.increment(1)])),
      referenceCounts: Object.fromEntries(signal.references.map((name) => [safeKey(name), FieldValue.increment(1)])),
    },
    { merge: true },
  );
  const updated = await reference.get();
  return Number(updated.get("messages") ?? 0);
}

const topEntries = (counts: unknown, howMany: number) =>
  Object.entries(typeof counts === "object" && counts !== null ? (counts as Record<string, number>) : {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, howMany)
    .map(([name]) => name);

/**
 * When a topic passes the monthly threshold, adds one guide idea for the moderators.
 * One idea per topic per month at most.
 */
export async function suggestGuideIfBusy(month: string, topicArea: TopicAreaId, messageCount: number, threshold: number): Promise<boolean> {
  if (messageCount < threshold) return false;
  const database = getDatabase();
  const signal = await database.collection(COLLECTIONS.topicSignals).doc(`${month}_${topicArea}`).get();
  try {
    await database
      .collection(COLLECTIONS.guideSuggestions)
      .doc(`${month}_${topicArea}`)
      .create({
        month,
        topicArea,
        messageCount,
        topSubTags: topEntries(signal.get("subTagCounts"), 3),
        namedReferences: topEntries(signal.get("referenceCounts"), 5),
        status: "open",
        draftOutline: "",
        createdAt: new Date().toISOString(),
      });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === 6) return false; // Already suggested this month.
    throw error;
  }
}
