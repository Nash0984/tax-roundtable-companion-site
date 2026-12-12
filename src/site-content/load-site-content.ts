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

/**
 * How long one read of the public content is reused. Each read costs one Firestore read per
 * guide, correction and file, and Firestore's free tier allows 50,000 reads a day. Reusing a
 * read for 15 minutes caps a busy day at 96 reads of the whole site per server: with 400
 * guides, corrections and files, about 38,000 reads.
 */
export const PUBLIC_CONTENT_REUSE_MS = 15 * 60 * 1000;

let publicContentRead: { loadedAt: number; content: Promise<PublicSiteContent> } | undefined;

/** Makes the next page view read fresh content. Moderator actions call this. */
export function forgetCachedPublicContent(): void {
  publicContentRead = undefined;
}

export async function loadPublicSiteContent(now: () => number = Date.now): Promise<PublicSiteContent> {
  if (usesSampleContent()) return loadSamplePublicSiteContent();
  // Live content changes, so these pages are rendered for each request.
  await connection();
  if (!publicContentRead || now() - publicContentRead.loadedAt >= PUBLIC_CONTENT_REUSE_MS) {
    const { loadFirestorePublicSiteContent } = await import("./firestore-site-content");
    const content = loadFirestorePublicSiteContent();
    publicContentRead = { loadedAt: now(), content };
    // A failed read is not reused: the next page view tries again.
    content.catch(() => {
      if (publicContentRead?.content === content) publicContentRead = undefined;
    });
  }
  return publicContentRead.content;
}

export async function loadModeratorDeskContent(moderatorEmail: string): Promise<ModeratorDeskContent> {
  if (usesSampleContent()) return loadSampleModeratorDeskContent();
  await connection();
  const { loadFirestoreModeratorDeskContent } = await import("./firestore-site-content");
  return loadFirestoreModeratorDeskContent(moderatorEmail);
}
