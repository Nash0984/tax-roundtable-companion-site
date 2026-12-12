import { connection } from "next/server";
import { loadSampleModeratorDeskContent, loadSamplePublicSiteContent } from "./sample-site-content";
import type { ModeratorDeskContent, PublicSiteContent } from "./site-content-types";

// Where the site's content comes from:
// - SITE_DATA_SOURCE=sample: content/sample-site-content.json. No cloud accounts needed.
// - Otherwise: Cloud Firestore and the Errata_Master sheet.

export function usesSampleContent(): boolean {
  return process.env.SITE_DATA_SOURCE === "sample" || isStaticExportBuild();
}

/** True while building the demo copy of the site (plain HTML files, no server). */
export function isStaticExportBuild(): boolean {
  return process.env.SITE_BUILD_TARGET === "static-export";
}

export async function loadPublicSiteContent(): Promise<PublicSiteContent> {
  if (usesSampleContent()) return loadSamplePublicSiteContent();
  // Live content changes, so these pages are rendered for each request.
  await connection();
  const { loadFirestorePublicSiteContent } = await import("./firestore-site-content");
  return loadFirestorePublicSiteContent();
}

export async function loadModeratorDeskContent(moderatorEmail: string): Promise<ModeratorDeskContent> {
  if (usesSampleContent()) return loadSampleModeratorDeskContent();
  await connection();
  const { loadFirestoreModeratorDeskContent } = await import("./firestore-site-content");
  return loadFirestoreModeratorDeskContent(moderatorEmail);
}
