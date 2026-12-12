import { correctionsSheetUrl, readAllCorrectionRows } from "@/corrections/corrections-sheet-store";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import { monthInSiteTimeZone } from "@/dates/format-dates";
import { readCorrection, readGuide, readGuideSuggestion, readSharedFile, readSiteLink, readTopicSignal } from "./read-stored-records";
import type {
  Correction,
  CorrectionsSyncStatus,
  Guide,
  GuideSuggestion,
  ModeratorDeskContent,
  PublicSiteContent,
  SharedFile,
  SiteLink,
  TopicSignalRow,
  UnpublishedFile,
} from "./site-content-types";

// Reads the live site's content from Cloud Firestore with the Admin SDK.
// Public pages only ask for public records: published guides, corrections chosen for the
// site, and published files that passed the PII scan. firestore.rules says the same.

async function readCorrectionsSyncStatus(): Promise<CorrectionsSyncStatus> {
  const snapshot = await getDatabase().collection(COLLECTIONS.siteStatus).doc("correctionsSync").get();
  const data = snapshot.data() ?? {};
  return {
    lastSuccessAt: typeof data.lastSuccessAt === "string" ? data.lastSuccessAt : null,
    lastAttemptAt: typeof data.lastAttemptAt === "string" ? data.lastAttemptAt : null,
    lastAttemptSucceeded: data.lastAttemptSucceeded !== false,
  };
}

async function readGuidesWithStatus(status: "published" | "draft"): Promise<Guide[]> {
  const snapshot = await getDatabase().collection(COLLECTIONS.guides).where("status", "==", status).get();
  return snapshot.docs.map((document) => readGuide(document.data(), document.id)).filter((guide): guide is Guide => guide !== null);
}

export async function loadFirestorePublicSiteContent(): Promise<PublicSiteContent> {
  const database = getDatabase();
  const [guides, errataSnapshot, filesSnapshot, correctionsSync] = await Promise.all([
    readGuidesWithStatus("published"),
    database.collection(COLLECTIONS.errata).where("showOnSite", "==", true).get(),
    database.collection(COLLECTIONS.files).where("published", "==", true).get(),
    readCorrectionsSyncStatus(),
  ]);

  const corrections = errataSnapshot.docs
    .map((document) => readCorrection(document.data(), document.id))
    .filter((correction): correction is Correction => correction !== null);

  const files: SharedFile[] = [];
  const links: SiteLink[] = [];
  for (const document of filesSnapshot.docs) {
    const data = document.data();
    if (data.kind === "starter-link" || data.kind === "tool") {
      const link = readSiteLink(data, document.id);
      if (link) links.push(link);
    } else if (data.piiScan === "clear") {
      const file = readSharedFile(data, document.id);
      if (file) files.push(file);
    }
  }

  const reviewDates = guides.map((guide) => guide.lastReviewedOn).filter(Boolean);
  const syncDate = correctionsSync.lastSuccessAt?.slice(0, 10);
  const contentAsOf = [...reviewDates, syncDate ?? ""].sort((a, b) => a.localeCompare(b)).at(-1) || new Date().toISOString().slice(0, 10);

  return { isSample: false, contentAsOf, guides, corrections, correctionsSync, files, links };
}

export async function loadFirestoreModeratorDeskContent(moderatorEmail: string): Promise<ModeratorDeskContent> {
  const database = getDatabase();
  const month = monthInSiteTimeZone();
  const [published, drafts, suggestionsSnapshot, signalsSnapshot, unpublishedSnapshot, correctionsSync, corrections] = await Promise.all([
    readGuidesWithStatus("published"),
    readGuidesWithStatus("draft"),
    database.collection(COLLECTIONS.guideSuggestions).where("status", "==", "open").get(),
    database.collection(COLLECTIONS.topicSignals).where("month", "==", month).get(),
    database.collection(COLLECTIONS.files).where("published", "==", false).get(),
    readCorrectionsSyncStatus(),
    readAllCorrectionRows().catch((error: unknown) => {
      console.error("The moderator desk could not read the corrections sheet.", error instanceof Error ? error.message : "Unknown error");
      return [] as Correction[];
    }),
  ]);

  const suggestions = suggestionsSnapshot.docs
    .map((document) => readGuideSuggestion(document.data(), document.id))
    .filter((suggestion): suggestion is GuideSuggestion => suggestion !== null);
  const topicSignals = signalsSnapshot.docs.map((document) => readTopicSignal(document.data())).filter((row): row is TopicSignalRow => row !== null);
  const unpublishedFiles: UnpublishedFile[] = unpublishedSnapshot.docs
    .filter((document) => document.data().kind === "file")
    .map((document) => {
      const data = document.data();
      return {
        id: document.id,
        title: typeof data.title === "string" ? data.title : "",
        tag: readSharedFile(data, document.id)?.tag ?? "Evergreen",
        piiScanResult: typeof data.piiScanResult === "string" ? data.piiScanResult : "",
      };
    });

  return {
    isSample: false,
    moderatorEmail,
    correctionsSheetUrl: correctionsSheetUrl(),
    corrections,
    correctionsSync,
    drafts,
    guidesNeedingReview: published.filter((guide) => guide.reviewDue || guide.sourceChangedUrls.length > 0),
    publishedGuides: published,
    suggestions,
    topicSignals,
    topicSignalsMonth: month,
    unpublishedFiles,
  };
}
