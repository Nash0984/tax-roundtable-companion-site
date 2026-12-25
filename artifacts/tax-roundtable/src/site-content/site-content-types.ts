import type { TopicAreaId } from "@/topic-areas/topic-areas";

// Text fields in guides and corrections may use two small marks:
//   `Pub 4012`          shows a form or publication number in a monospace font.
//   [Pub corrections](/errata/)  makes a link. Links starting with http open in a new tab.
// Nothing else is treated as markup, so stored text can never inject HTML.

export type GuideStatus = "published" | "draft";

export interface GuideSource {
  label: string;
  url: string;
  why: string;
}

export type GuideBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "table"; caption: string; columns: string[]; rows: string[][] }
  | { kind: "steps"; items: string[] }
  | { kind: "bullets"; items: string[] };

export interface GuideSection {
  heading: string;
  blocks: GuideBlock[];
}

export interface GuideOption {
  title: string;
  bestFor: string;
  whatToDo: string;
  downside: string;
}

export interface HelpfulTally {
  yes: number;
  no: number;
}

export interface Guide {
  slug: string;
  title: string;
  topicArea: TopicAreaId;
  taxYear: number;
  status: GuideStatus;
  summary: string;
  shortAnswer: string;
  scope: string;
  sourceLine: string;
  atYourSite: string;
  optionsHeading?: string;
  options?: GuideOption[];
  sections: GuideSection[];
  sources: GuideSource[];
  references: string[];
  starterSets: string[];
  keywords: string[];
  lastReviewedOn: string; // YYYY-MM-DD
  nextReviewOn: string; // YYYY-MM-DD
  reviewDue: boolean;
  sourceChangedUrls: string[];
  helpful: HelpfulTally;
}

export type CorrectionStatus = "Reported" | "Source checked" | "Verified";

export interface CorrectionSource {
  label: string;
  url: string;
}

export interface Correction {
  id: string;
  publication: string;
  page: string;
  alsoAffects: string;
  whatIsWrong: string;
  whatToDoInstead: string;
  relatedGuideSlug: string;
  status: CorrectionStatus;
  showOnSite: boolean;
  verifiedOn: string; // YYYY-MM-DD or ""
  primarySources: CorrectionSource[];
  reportedBy: string; // "Member form", "Topic reader" or "Moderator". Never a person's name.
  reportedOn: string; // YYYY-MM-DD or ""
}

export interface CorrectionsSyncStatus {
  lastSuccessAt: string | null; // ISO date-time
  lastAttemptAt: string | null;
  lastAttemptSucceeded: boolean;
}

export type SharedFileTag = "Current tax year" | "Evergreen" | "Prior tax year" | "Coordinator example";

export interface SharedFile {
  id: string;
  title: string;
  tag: SharedFileTag;
  note: string;
  hasDownload: boolean;
  externalUrl?: string;
  contentType: string;
  sizeBytes: number;
}

export interface SiteLink {
  id: string;
  title: string;
  kind: "starter-link" | "tool" | "training";
  url: string; // "" when no link has been added yet
  description: string;
  sourceType?: "official_irs" | "partner" | "software" | "other";
  sourceLabel?: string;
  topic?: string;
  taxYear?: number | null;
  isCoreTrainingReference?: boolean;
}

export interface PublicSiteContent {
  isSample: boolean;
  contentAsOf: string; // YYYY-MM-DD
  guides: Guide[]; // published guides only
  corrections: Correction[]; // rows a moderator chose to show
  correctionsSync: CorrectionsSyncStatus;
  files: SharedFile[]; // published files that passed the PII scan
  links: SiteLink[];
}

export interface TopicSignalRow {
  topicArea: TopicAreaId;
  month: string; // YYYY-MM
  messages: number;
  formsAndPublicationsNamed: number;
  possibleGuideErrors: number;
}

export interface GuideSuggestion {
  id: string;
  topicArea: TopicAreaId;
  month: string;
  messageCount: number;
  topSubTags: string[];
  namedReferences: string[];
  status: "open" | "closed";
  draftOutline: string;
  createdAt: string;
}

export interface UnpublishedFile {
  id: string;
  title: string;
  tag: SharedFileTag;
  piiScanResult: string;
}

export interface ModeratorDeskContent {
  isSample: boolean;
  moderatorEmail: string;
  correctionsSheetUrl: string;
  corrections: Correction[]; // every row, including rows not shown on the site
  correctionsSync: CorrectionsSyncStatus;
  drafts: Guide[];
  guidesNeedingReview: Guide[];
  publishedGuides: Guide[];
  suggestions: GuideSuggestion[];
  topicSignals: TopicSignalRow[];
  topicSignalsMonth: string;
  unpublishedFiles: UnpublishedFile[];
}
