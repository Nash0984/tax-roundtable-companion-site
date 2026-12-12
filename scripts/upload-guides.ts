// Uploads guides written in a JSON file (same format as content/sample-site-content.json)
// to Cloud Firestore. Run from your computer after "gcloud auth application-default login":
//
//   GOOGLE_CLOUD_PROJECT=your-project npm run guides:upload -- content/sample-site-content.json
//
// Each guide keeps the status in the file ("published" or "draft"). Existing Yes/No counts
// are kept. Moderators can publish drafts later from /admin.

import { readFileSync } from "node:fs";
import path from "node:path";
import { COLLECTIONS, getDatabase } from "../src/google-cloud/firestore-database";
import { readGuide } from "../src/site-content/read-stored-records";

async function main() {
  const file = guidesFileInContentFolder(process.argv[2] ?? "");
  const records = (JSON.parse(readFileSync(file, "utf8")) as { guides?: Record<string, unknown>[] }).guides ?? [];
  const database = getDatabase();
  let uploaded = 0;
  for (const record of records) {
    const guide = readGuide(record);
    if (!guide) {
      console.warn(`Skipped a guide with no slug or an unknown topic area: ${String(record.title ?? "")}`);
      continue;
    }
    const reference = database.collection(COLLECTIONS.guides).doc(guide.slug);
    const existing = await reference.get();
    const { helpful, ...rest } = guide;
    await reference.set(
      { ...rest, sourceUrls: guide.sources.map((source) => source.url), ...(existing.exists ? {} : { helpful }) },
      { merge: true },
    );
    uploaded += 1;
  }
  console.log(`Uploaded ${uploaded} guides.`);
}

/** The guides file must be a .json file inside this repository's content/ folder. */
function guidesFileInContentFolder(name: string): string {
  if (!name) throw new Error("Name the JSON file with the guides, for example content/sample-site-content.json.");
  const contentFolder = path.resolve("content");
  const file = path.resolve(name);
  const inside = path.relative(contentFolder, file);
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside) || path.extname(file) !== ".json") {
    throw new Error("The guides file must be a .json file in the content folder, for example content/sample-site-content.json.");
  }
  return file;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
