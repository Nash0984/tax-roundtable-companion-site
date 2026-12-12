import { nextOctoberReviewDate, todayInSiteTimeZone } from "@/dates/format-dates";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import { readGuide } from "@/site-content/read-stored-records";
import type { Guide } from "@/site-content/site-content-types";

// Moderator actions on guides: publish, move back to drafts, mark reviewed.

/** A guide can go public only with a short answer and at least one primary source. */
export function isReadyToPublish(guide: Guide): boolean {
  return Boolean(guide.shortAnswer.trim()) && guide.sources.some((source) => /^https:\/\//.test(source.url));
}

export type PublishResult = "guide-published" | "guide-unpublished" | "guide-not-ready" | "action-failed";

export async function setGuidePublished(slug: string, publish: boolean, now = new Date()): Promise<PublishResult> {
  const reference = getDatabase().collection(COLLECTIONS.guides).doc(slug);
  const snapshot = await reference.get();
  const guide = snapshot.exists ? readGuide(snapshot.data() ?? {}, slug) : null;
  if (!guide) return "action-failed";
  if (!publish) {
    await reference.update({ status: "draft" });
    return "guide-unpublished";
  }
  if (!isReadyToPublish(guide)) return "guide-not-ready";
  const today = todayInSiteTimeZone(now);
  await reference.update({
    status: "published",
    lastReviewedOn: guide.lastReviewedOn || today,
    nextReviewOn: guide.nextReviewOn || nextOctoberReviewDate(today),
    sourceUrls: guide.sources.map((source) => source.url),
  });
  return "guide-published";
}

export async function markGuideReviewed(slug: string, now = new Date()): Promise<boolean> {
  const reference = getDatabase().collection(COLLECTIONS.guides).doc(slug);
  const snapshot = await reference.get();
  if (!snapshot.exists) return false;
  const today = todayInSiteTimeZone(now);
  await reference.update({ lastReviewedOn: today, nextReviewOn: nextOctoberReviewDate(today), reviewDue: false, sourceChangedUrls: [] });
  return true;
}
