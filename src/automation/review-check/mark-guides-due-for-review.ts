import { todayInSiteTimeZone } from "@/dates/format-dates";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";

// The review check job. Each published guide has a next review date, set for October, when
// the IRS releases the new Pub 4012. Once that date arrives, the guide is marked review due:
// it shows a notice to readers and appears on the moderator desk until a moderator reviews it.

export function isPastReviewDate(nextReviewOn: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(nextReviewOn) && nextReviewOn <= today;
}

export async function markGuidesDueForReview(now = new Date()): Promise<{ guidesChecked: number; guidesMarked: number }> {
  const today = todayInSiteTimeZone(now);
  const published = await getDatabase().collection(COLLECTIONS.guides).where("status", "==", "published").get();
  let guidesMarked = 0;
  for (const guide of published.docs) {
    if (guide.get("reviewDue") === true) continue;
    if (isPastReviewDate(String(guide.get("nextReviewOn") ?? ""), today)) {
      await guide.ref.update({ reviewDue: true });
      guidesMarked += 1;
    }
  }
  return { guidesChecked: published.size, guidesMarked };
}
