import sampleContentFile from "../../content/sample-site-content.json";
import { readCorrection, readGuide, readSharedFile, readSiteLink } from "../site-content/read-stored-records.ts";
import type { PublicSiteContent } from "../site-content/site-content-types.ts";

// Offline test fixture loader only — never imported by production runtime code.

const allGuides = sampleContentFile.guides.map((record) => readGuide(record)).filter((guide) => guide !== null);
const allCorrections = sampleContentFile.corrections.map((record) => readCorrection(record)).filter((correction) => correction !== null);

export function loadSamplePublicSiteContent(): PublicSiteContent {
  return {
    isSample: true,
    contentAsOf: sampleContentFile.contentAsOf,
    guides: allGuides.filter((guide) => guide.status === "published"),
    corrections: allCorrections.filter((correction) => correction.showOnSite),
    correctionsSync: sampleContentFile.correctionsSync,
    files: sampleContentFile.files.map((record) => readSharedFile(record)).filter((file) => file !== null),
    links: sampleContentFile.links.map((record) => readSiteLink(record)).filter((link) => link !== null),
  };
}
