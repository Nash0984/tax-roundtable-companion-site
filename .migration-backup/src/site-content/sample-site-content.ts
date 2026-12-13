import sampleContentFile from "../../content/sample-site-content.json";
import { readCorrection, readGuide, readSharedFile, readSiteLink, readTopicSignal } from "./read-stored-records";
import type { ModeratorDeskContent, PublicSiteContent, TopicSignalRow } from "./site-content-types";

// The demo copy of the site reads everything from content/sample-site-content.json.

const allGuides = sampleContentFile.guides.map((record) => readGuide(record)).filter((guide) => guide !== null);
const allCorrections = sampleContentFile.corrections.map((record) => readCorrection(record)).filter((correction) => correction !== null);
const topicSignals = sampleContentFile.topicSignals.map(readTopicSignal).filter((row): row is TopicSignalRow => row !== null);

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

export function loadSampleModeratorDeskContent(): ModeratorDeskContent {
  const publishedGuides = allGuides.filter((guide) => guide.status === "published");
  return {
    isSample: true,
    moderatorEmail: "",
    correctionsSheetUrl: "",
    corrections: allCorrections,
    correctionsSync: sampleContentFile.correctionsSync,
    drafts: allGuides.filter((guide) => guide.status === "draft"),
    guidesNeedingReview: publishedGuides.filter((guide) => guide.reviewDue || guide.sourceChangedUrls.length > 0),
    publishedGuides,
    suggestions: [],
    topicSignals,
    topicSignalsMonth: sampleContentFile.topicSignalsMonth,
    unpublishedFiles: [],
  };
}
