import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import type { Correction } from "@/site-content/site-content-types";
import { belongsOnPublicSite } from "./corrections-sheet-layout";
import { readAllCorrectionRows } from "./corrections-sheet-store";

// Copies the rows that belong on the public site from Errata_Master into Firestore.
// Runs on a schedule (Cloud Run job "corrections-sync") and from "Sync now" on /admin.
// If reading the sheet fails, the saved copy in Firestore stays, and the Guide updates
// page shows a notice that the list may be out of date.

export interface CorrectionsSyncResult {
  succeeded: boolean;
  shownOnSite: number;
  rowsInSheet: number;
}

export async function syncCorrectionsToSite(
  readRows: () => Promise<Correction[]> = readAllCorrectionRows,
  now: Date = new Date(),
): Promise<CorrectionsSyncResult> {
  const database = getDatabase();
  const statusDocument = database.collection(COLLECTIONS.siteStatus).doc("correctionsSync");
  const attemptAt = now.toISOString();

  let rows: Correction[];
  try {
    rows = await readRows();
  } catch (error) {
    await statusDocument.set({ lastAttemptAt: attemptAt, lastAttemptSucceeded: false }, { merge: true });
    console.error("Corrections sync could not read the sheet.", error instanceof Error ? error.message : "Unknown error");
    return { succeeded: false, shownOnSite: 0, rowsInSheet: 0 };
  }

  const publicRows = rows.filter(belongsOnPublicSite);
  const publicIds = new Set(publicRows.map((row) => row.id));
  const errata = database.collection(COLLECTIONS.errata);
  const existing = await errata.select().get();

  // BulkWriter has no 500-write limit, unlike a single batch.
  const writer = database.bulkWriter();
  for (const row of publicRows) void writer.set(errata.doc(row.id), { ...row, showOnSite: true });
  for (const document of existing.docs) if (!publicIds.has(document.id)) void writer.delete(document.ref);
  await writer.close();
  await statusDocument.set({ lastAttemptAt: attemptAt, lastSuccessAt: attemptAt, lastAttemptSucceeded: true });

  return { succeeded: true, shownOnSite: publicRows.length, rowsInSheet: rows.length };
}
