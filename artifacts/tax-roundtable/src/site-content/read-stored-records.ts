import { isTopicAreaId } from "@/topic-areas/topic-areas";
import type {
  Correction,
  CorrectionSource,
  CorrectionStatus,
  Guide,
  GuideBlock,
  GuideOption,
  GuideSection,
  GuideSource,
  GuideSuggestion,
  SharedFile,
  SharedFileTag,
  SiteLink,
  TopicSignalRow,
} from "./site-content-types";

// Turns stored records (Firestore documents or the sample JSON file) into typed objects.
// Missing or wrong-typed fields get safe defaults, so one bad record cannot break a page.

type StoredRecord = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
const httpsUrl = (value: unknown): string => {
  try {
    const url = new URL(text(value));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
};
const textList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const recordList = (value: unknown): StoredRecord[] =>
  Array.isArray(value) ? value.filter((item): item is StoredRecord => typeof item === "object" && item !== null) : [];

function readBlock(record: StoredRecord): GuideBlock | null {
  if (record.kind === "paragraph") return { kind: "paragraph", text: text(record.text) };
  if (record.kind === "steps") return { kind: "steps", items: textList(record.items) };
  if (record.kind === "table") {
    return {
      kind: "table",
      caption: text(record.caption),
      columns: textList(record.columns),
      rows: Array.isArray(record.rows) ? record.rows.map(textList) : [],
    };
  }
  return null;
}

function readSection(record: StoredRecord): GuideSection {
  return {
    heading: text(record.heading),
    blocks: recordList(record.blocks)
      .map(readBlock)
      .filter((block): block is GuideBlock => block !== null),
  };
}

const readSource = (record: StoredRecord): GuideSource => ({ label: text(record.label), url: httpsUrl(record.url), why: text(record.why) });
const readOption = (record: StoredRecord): GuideOption => ({
  title: text(record.title),
  bestFor: text(record.bestFor),
  whatToDo: text(record.whatToDo),
  downside: text(record.downside),
});

export function readGuide(record: StoredRecord, fallbackSlug = ""): Guide | null {
  const slug = text(record.slug) || fallbackSlug;
  const topicArea = record.topicArea;
  if (!slug || !isTopicAreaId(topicArea)) return null;
  const helpful = (typeof record.helpful === "object" && record.helpful !== null ? record.helpful : {}) as StoredRecord;
  const options = recordList(record.options).map(readOption);
  return {
    slug,
    title: text(record.title),
    topicArea,
    taxYear: count(record.taxYear),
    status: record.status === "published" ? "published" : "draft",
    summary: text(record.summary),
    shortAnswer: text(record.shortAnswer),
    scope: text(record.scope),
    sourceLine: text(record.sourceLine),
    atYourSite: text(record.atYourSite),
    optionsHeading: text(record.optionsHeading) || undefined,
    options: options.length > 0 ? options : undefined,
    sections: recordList(record.sections).map(readSection),
    sources: recordList(record.sources).map(readSource),
    references: textList(record.references),
    starterSets: textList(record.starterSets),
    keywords: textList(record.keywords),
    lastReviewedOn: text(record.lastReviewedOn),
    nextReviewOn: text(record.nextReviewOn),
    reviewDue: record.reviewDue === true,
    sourceChangedUrls: textList(record.sourceChangedUrls),
    helpful: { yes: count(helpful.yes), no: count(helpful.no) },
  };
}

const CORRECTION_STATUSES: readonly CorrectionStatus[] = ["Reported", "Source checked", "Verified"];

export function readCorrectionStatus(value: unknown): CorrectionStatus {
  const match = CORRECTION_STATUSES.find((status) => status.toLowerCase() === text(value).trim().toLowerCase());
  return match ?? "Reported";
}

export function readCorrection(record: StoredRecord, fallbackId = ""): Correction | null {
  const id = text(record.id) || fallbackId;
  if (!id) return null;
  return {
    id,
    publication: text(record.publication),
    page: text(record.page),
    alsoAffects: text(record.alsoAffects),
    whatIsWrong: text(record.whatIsWrong),
    whatToDoInstead: text(record.whatToDoInstead),
    relatedGuideSlug: text(record.relatedGuideSlug),
    status: readCorrectionStatus(record.status),
    showOnSite: record.showOnSite === true,
    verifiedOn: text(record.verifiedOn),
    primarySources: recordList(record.primarySources).map((source): CorrectionSource => ({ label: text(source.label), url: httpsUrl(source.url) })),
    reportedBy: text(record.reportedBy),
    reportedOn: text(record.reportedOn),
  };
}

const FILE_TAGS: readonly SharedFileTag[] = ["Current tax year", "Evergreen", "Prior tax year", "Coordinator example"];

export function readFileTag(value: unknown): SharedFileTag {
  return FILE_TAGS.find((tag) => tag === value) ?? "Evergreen";
}

export function readSharedFile(record: StoredRecord, fallbackId = ""): SharedFile | null {
  const id = text(record.id) || fallbackId;
  if (!id) return null;
  return {
    id,
    title: text(record.title),
    tag: readFileTag(record.tag),
    note: text(record.note),
    hasDownload: record.hasDownload === true || Boolean(text(record.storagePath)),
    externalUrl: httpsUrl(record.externalUrl) || undefined,
    contentType: text(record.contentType),
    sizeBytes: count(record.sizeBytes),
  };
}

export function readSiteLink(record: StoredRecord, fallbackId = ""): SiteLink | null {
  const id = text(record.id) || fallbackId;
  if (!id) return null;
  return {
    id,
    title: text(record.title),
    kind:
      record.kind === "tool" || record.kind === "training"
        ? record.kind
        : "starter-link",
    url: httpsUrl(record.url),
    description: text(record.description),
  };
}

export function readTopicSignal(record: StoredRecord): TopicSignalRow | null {
  if (!isTopicAreaId(record.topicArea)) return null;
  return {
    topicArea: record.topicArea,
    month: text(record.month),
    messages: count(record.messages),
    formsAndPublicationsNamed: count(record.formsAndPublicationsNamed),
    possibleGuideErrors: count(record.possibleGuideErrors),
  };
}

export function readGuideSuggestion(record: StoredRecord, id: string): GuideSuggestion | null {
  if (!isTopicAreaId(record.topicArea)) return null;
  return {
    id,
    topicArea: record.topicArea,
    month: text(record.month),
    messageCount: count(record.messageCount),
    topSubTags: textList(record.topSubTags),
    namedReferences: textList(record.namedReferences),
    status: record.status === "closed" ? "closed" : "open",
    draftOutline: text(record.draftOutline),
    createdAt: text(record.createdAt),
  };
}
