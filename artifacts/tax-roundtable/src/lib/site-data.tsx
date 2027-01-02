import { createContext, useContext, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  ApiRequestError,
  formatApiError,
  getApiErrorMessage,
  isRetryableApiError,
  type ApiErrorCode,
  type ApiErrorContext,
  type UserFacingApiError,
} from "@/lib/api-errors";
import { getAuthIdToken } from "@/lib/auth";
import type {
  Correction,
  CorrectionsSyncStatus,
  Guide,
  GuideSection,
  GuideSuggestion,
  SharedFile,
  SiteLink,
  TopicSignalRow,
} from "@/site-content/site-content-types";

export {
  ApiRequestError,
  formatApiError,
  getApiErrorMessage,
  isRetryableApiError,
  type ApiErrorCode,
  type ApiErrorContext,
  type UserFacingApiError,
};

export interface IrsCalendarMilestone {
  id: string;
  taxYear: number;
  title: string;
  milestoneDate: string;
  dateDisplay: string;
  category: string;
  description: string;
  sourceLabel: string;
  sourceUrl: string;
  verifiedOn: string;
}

export interface AdminIrsCalendarMilestone extends IrsCalendarMilestone {
  sortOrder: number;
  isActive: boolean;
}

export interface AdminIrsCalendarMilestonesData {
  taxYears: number[];
  milestones: AdminIrsCalendarMilestone[];
}

export interface IrsCalendarMilestoneInput {
  taxYear: number;
  title: string;
  milestoneDate: string | null;
  dateDisplay: string;
  category: string;
  description: string;
  sourceLabel: string;
  sourceUrl: string;
  verifiedOn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface TaxSeasonRecord {
  taxYear: number;
  filingSeasonYear: number;
  isActive: boolean;
  seasonOpensOn: string;
  filingDeadlineOn: string;
  annualReviewOn: string;
  notes: string;
  milestones?: IrsCalendarMilestone[];
}

export type TopicSection = "tax_prep_reference" | "site_ops" | "both";

export interface TopicAreaRecord {
  id: string;
  name: string;
  description: string;
  section: TopicSection;
}

export interface StarterSetRecord {
  id: string;
  label: string;
}

export interface TaxParameterRecord {
  id: string;
  parameterKey: string;
  label: string;
  jurisdiction: string;
  taxYear: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  valueType: string;
  valueNumeric: number | null;
  valueText: string;
  unit: string;
  authorityCitation: string;
  authorityUrl: string;
  status: string;
  verifiedOn: string;
  notes: string;
  topic: string;
  sortOrder: number;
}

export interface SitePromptRecord {
  id: string;
  placement: "home_task" | "assistant_starter" | string;
  label: string;
  href: string;
  iconName: string;
  sortOrder?: number;
}

export interface HomeTaskPromptRecord {
  id: string;
  label: string;
  href: string;
  iconName: string;
  sortOrder: number;
}

export interface TrainingStepResource {
  id: string;
  title: string;
  url: string;
  description: string;
  sourceType: "official_irs" | "partner" | "software" | "other";
  sourceLabel: string;
  topic: string;
  taxYear: number | null;
}

export interface TrainingStepRecord {
  id: string;
  title: string;
  description: string;
  topic: string;
  stage: "universal" | "role-orientation" | "task-learning" | "practice" | "self-check" | "certification" | "handoff";
  stageLabel: string;
  isUniversal: boolean;
  taxYear: number | null;
  resources: TrainingStepResource[];
}

export interface TrainingRoleRecord {
  id: string;
  title: string;
  duties: string;
  certificationGuidance: string;
  guideLabel: string;
  guideHref: string;
  steps: TrainingStepRecord[];
  resources: TrainingStepResource[];
}

export interface TrainingTrackRecord {
  id: string;
  kicker: string;
  title: string;
  description: string;
  guideLabel: string;
  guideHref: string;
}

export interface LiveCorrection extends Correction {
  publicationId?: string | null;
  taxYear: number;
}

export type LiveGuideSummary = Pick<
  Guide,
  | "slug"
  | "title"
  | "topicArea"
  | "taxYear"
  | "status"
  | "summary"
  | "references"
  | "starterSets"
  | "keywords"
  | "lastReviewedOn"
  | "nextReviewOn"
  | "reviewDue"
  | "sourceChangedUrls"
  | "helpful"
>;

export interface LiveGuide extends Guide {
  reviewTrigger?: string;
}

export interface LiveSharedFile extends SharedFile {
  pubCode?: string;
  taxYear?: number | null;
  revisionLabel?: string;
  publishedOn?: string;
  isCurrent?: boolean;
}

export interface RejectCodeRecord {
  code: string;
  title: string;
  category: string;
  severity: string;
  summary: string;
  fixSteps: string[];
  taxslayerPath: string;
  authorityCitation: string;
  authorityUrl: string;
  relatedForms: string[];
  taxYear: number;
  verifiedOn: string;
}

export interface IrsLetterRecord {
  id: string;
  codes: string[];
  title: string;
  summary: string;
  replyNeeded: boolean;
  deadline: string;
  steps: string[];
  papers: string[];
  siteNote: string;
  keywords: string[];
  sources: { label: string; url: string }[];
  verifiedOn: string;
}

export interface AdminRejectCodeRecord extends RejectCodeRecord {
  isActive: boolean;
  updatedAt: string | null;
}

export interface AdminRejectCodesData {
  taxYears: number[];
  rejectCodes: AdminRejectCodeRecord[];
}

export interface RejectCodeInput {
  code: string;
  title: string;
  category: string;
  severity: "very-common" | "common" | "situational";
  summary: string;
  fixSteps: string[];
  taxslayerPath: string;
  authorityCitation: string;
  authorityUrl: string;
  relatedForms: string[];
  taxYear: number;
  verifiedOn: string;
  isActive: boolean;
}

export function buildReportCorrectionHref(params: {
  pub: string;
  page?: string;
  note?: string;
  source?: string;
}): string {
  const sp = new URLSearchParams();
  if (params.pub.trim()) sp.set("pub", params.pub.trim().slice(0, 120));
  if (params.page?.trim()) sp.set("page", params.page.trim().slice(0, 40));
  if (params.note?.trim()) sp.set("note", params.note.trim().slice(0, 600));
  if (params.source?.trim() && params.source.trim().startsWith("https://")) {
    sp.set("source", params.source.trim().slice(0, 500));
  }
  const qs = sp.toString();
  return qs ? `/errata/?${qs}#report-correction` : "/errata/#report-correction";
}

export interface HotTopicRecord {
  topicAreaId: string;
  topicName: string;
  topicDescription: string;
  latestMonth: string;
  messagesCount: number;
  possibleErrorsCount: number;
  topSubTags: string[];
  namedReferences: string[];
}

export interface SiteBootstrapData {
  isSample: boolean;
  source: string;
  contentAsOf: string;
  activeTaxYear: number;
  taxSeasons: TaxSeasonRecord[];
  topics: TopicAreaRecord[];
  starterSets: StarterSetRecord[];
  parameters: TaxParameterRecord[];
  files: LiveSharedFile[];
  guides: LiveGuide[];
  corrections: LiveCorrection[];
  correctionsSync: CorrectionsSyncStatus;
  links: SiteLink[];
  trainingRoleOptions: { id: string; title: string }[];
  prompts: SitePromptRecord[];
  settings: Record<string, string>;
  rejectCodes?: RejectCodeRecord[];
  letters: IrsLetterRecord[];
  /** Everyday words, and the site's words for the same thing. */
  searchSynonyms: { phrase: string; means: string[] }[];
  hotTopics?: HotTopicRecord[];
}

export interface SiteShellData {
  isSample: boolean;
  source: string;
  contentAsOf: string;
  activeTaxYear: number;
  taxSeasons: TaxSeasonRecord[];
  topics: TopicAreaRecord[];
  starterSets: StarterSetRecord[];
  files: LiveSharedFile[];
  guides: LiveGuideSummary[];
  corrections: LiveCorrection[];
  correctionsSync: CorrectionsSyncStatus;
  links: SiteLink[];
  trainingRoleOptions: { id: string; title: string }[];
  prompts: SitePromptRecord[];
  settings: Record<string, string>;
}

export interface SiteFiguresData {
  parameters: TaxParameterRecord[];
  searchSynonyms: { phrase: string; means: string[] }[];
}

export interface LettersAndRejectsData {
  letters: IrsLetterRecord[];
  rejectCodes: RejectCodeRecord[];
}

export interface SiteTrainingData {
  trainingSteps: TrainingStepRecord[];
  trainingReady: boolean;
  trainingRoles: TrainingRoleRecord[];
  trainingTracks: TrainingTrackRecord[];
}

export type HandoutSection =
  | { heading: string; kind: "steps" | "bullets" | "checklist" | "fields"; items: string[] }
  | { heading: string; kind: "table"; columns: string[]; rows: string[][] };

export interface HandoutRecord {
  id: string;
  title: string;
  audience: "client" | "letter" | "site";
  summary: string;
  volunteerNote: string;
  intro: string;
  sections: HandoutSection[];
  sources: { label: string; url: string }[];
  reviewedOn: string;
}

export interface ImmigrationStatusRecord {
  id: string;
  name: string;
  documents: string;
  codes: string[];
  codeFamilies: string[];
  refundedPart: "yes" | "no" | "conditions" | "unsettled";
  note: string;
  authorityCitation: string;
  authorityUrl: string;
  verifiedOn: string;
}

export interface TippedOccupationRecord {
  code: string;
  category: string;
  title: string;
  description: string;
  examples: string;
  socCodes: string;
  authorityCitation: string;
  authorityUrl: string;
  verifiedOn: string;
}

export interface SitePageRecord {
  id: string;
  title: string;
  intro: string;
  sections: GuideSection[];
  updatedOn: string;
}

export interface SyncStateRecord {
  sourceKey: string;
  sourceType: string;
  targetUrl: string;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastStatus: string;
  lastError: string;
}

export interface SourceChecksRecord {
  lastRunAt: string | null;
  items: {
    url: string;
    status: "changed" | "unreachable" | "too_large";
    changedAt: string | null;
    figures: string[];
    guides: string[];
    corrections: string[];
    missingNumbers: string[];
  }[];
}

export interface ModeratorApiData {
  sourceChecks: SourceChecksRecord;
  isSample: boolean;
  source: string;
  publishedGuides: LiveGuide[];
  drafts: LiveGuide[];
  guidesNeedingReview: LiveGuide[];
  corrections: LiveCorrection[];
  homeTasks: HomeTaskPromptRecord[];
  topicSignals: (TopicSignalRow & { subgroupName?: string; topSubTags?: string[] })[];
  suggestions: GuideSuggestion[];
  syncState: SyncStateRecord[];
}

export function apiUrl(path: string): string {
  const base = import.meta.env.BASE_URL.endsWith("/")
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  const clean = path.replace(/^\/+/, "");
  return `${base}${clean}`;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const idToken = await getAuthIdToken();
  const res = await fetch(apiUrl(path), {
    credentials: "include",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      ...init?.headers,
    },
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      (payload && typeof payload.error === "string" && payload.error) ||
      `Request failed with status ${res.status}`;
    const code = (payload && typeof payload.code === "string" && payload.code) || "API_ERROR";
    const details = payload && "details" in payload ? payload.details : undefined;
    throw new ApiRequestError(message, res.status, code, details);
  }
  return payload as T;
}

export type AssistantSourceScope =
  | "all"
  | "guides_and_numbers"
  | "irs_pubs"
  | "letters_and_rejects"
  | "corrections";

export type RuleId =
  | "vita_scope"
  | "standard_deduction"
  | "eitc"
  | "ctc"
  | "social_security"
  | "spt_residency"
  | "hardship_fpl"
  | "tax_court_post_filing"
  | "schedule_1a"
  | "schedule_c_se"
  | "education_credits"
  | "aca_ptc"
  | "pension_1099r"
  | "filing_status"
  | "dependent_qualifier"
  | "prwora_credits"
  | "refund_deadlines"
  | "w4_withholding";

export type RuleVerdictStatus =
  | "determined_pass"
  | "determined_fail"
  | "needs_facts"
  | "conditional";

export type RuleConditionStatus = "pass" | "fail" | "unknown";

export interface RuleStepData {
  id: string;
  label: string;
  ruleText: string;
  status: RuleConditionStatus;
  calculation?: string;
  authorityCitation: string;
  authorityUrl: string;
}

export interface RuleExceptionCheckData {
  id: string;
  label: string;
  status: "applies" | "not_applicable" | "check_needed";
  detail: string;
  authorityCitation: string;
}

export interface RuleParameterUsedData {
  parameterKey: string;
  label: string;
  valueText: string;
  valueNumeric: number | null;
  taxYear: number;
  effectiveFrom: string | null;
  authorityCitation: string;
  authorityUrl: string;
}

export interface RuleFactInputData {
  key: string;
  label: string;
  value: string;
  origin: "extracted" | "user_input";
}

export interface RuleEvaluationTrace {
  ruleId: RuleId;
  ruleTitle: string;
  taxYear: number;
  verdictStatus: RuleVerdictStatus;
  headline: string;
  summary: string;
  calculatorTab: string | null;
  calculatorLabel: string | null;
  factsUsed: RuleFactInputData[];
  missingFacts: string[];
  quickFollowUps: string[];
  steps: RuleStepData[];
  exceptionsChecked: RuleExceptionCheckData[];
  parametersUsed: RuleParameterUsedData[];
  citations: { label: string; url: string }[];
}

export interface RuleFieldSpec {
  key: string;
  label: string;
  type: "number" | "boolean" | "select";
  placeholder?: string;
  hint?: string;
  options?: { value: string; label: string }[];
}

export interface RulePresetScenario {
  id: string;
  label: string;
  facts: Record<string, string | number | boolean>;
}

export interface RuleCatalogEntry {
  id: RuleId;
  title: string;
  shortDescription: string;
  statuteSummary: string;
  calculatorTab: string | null;
  calculatorLabel: string | null;
  parameterKeys: string[];
  fields: RuleFieldSpec[];
  presets: RulePresetScenario[];
}

export interface AssistantRulesCatalogData {
  activeTaxYear: number;
  taxYears: number[];
  rules: RuleCatalogEntry[];
}

export interface EvaluateRuleResponseData {
  ruleTrace: RuleEvaluationTrace;
  evidence: AssistantEvidenceItemData[];
}

export interface AssistantStatusData {
  providerConfigured: boolean;
  provider: string | null;
  model: string | null;
  supportedProviders: string[];
  rulesApiConnected: boolean;
  rulesSource: string;
  activeTaxYear: number;
  publishedGuidesCount: number;
  verifiedCorrectionsCount: number;
  taxParametersCount: number;
  ragChunksCount: number;
  embeddedChunksCount: number;
}

export interface AssistantEvidenceItemData {
  label: string;
  id: string;
  kind: "tax_parameter" | "shared_rule" | "guide" | "correction" | "irs_publication";
  title: string;
  section: string;
  text: string;
  url: string | null;
  taxYear: number | null;
  effectiveFrom: string | null;
  asOf: string;
  primarySources: { label: string; url: string }[];
}

export interface AssistantVerificationData {
  passed: boolean;
  checkedFigures: string[];
  unverifiedFigures: string[];
  unknownCitations: string[];
  failedQuotes: string[];
  uncitedSentenceCount: number;
  citationCount: number;
}

export interface FactStateEntryData {
  key: string;
  label: string;
  value: string;
  rawValue: string | number | boolean;
  origin: "extracted" | "user_input";
}

export interface HouseholdTaxEstimateData {
  taxYear: number;
  filingStatus: string | null;
  ready: boolean;
  missingForEstimate: string[];
  grossEarnedAndOtherIncome: number | null;
  scheduleCSe?: {
    firstHalfMileageDeduction: number;
    secondHalfMileageDeduction: number;
    totalMileageDeduction: number;
    totalExpenses: number;
    netProfitOrLoss: number;
    seTaxableEarnings: number;
    totalSeTax: number;
    halfSeDeduction: number;
    inScope: boolean;
    citation: string;
  } | null;
  pensionSimplified?: {
    tableUsed: string;
    expectedPayments: number;
    monthlyTaxFree: number;
    taxFreeThisYear: number;
    taxableAmount: number;
    citation: string;
  } | null;
  aboveTheLineDeductions?: number;
  estimatedAgi: number | null;
  standardDeduction: number | null;
  additionalAgeBlindDeduction: number;
  schedule1a?: {
    tips: number;
    overtime: number;
    carLoanInterest: number;
    seniors: number;
    total: number;
    citation: string;
  };
  schedule1aSeniorDeduction: number;
  totalDeductions: number | null;
  taxableIncome: number | null;
  ordinaryIncomeTax: number | null;
  capitalGains?: {
    preferentialIncome: number;
    taxedAt0: number;
    taxedAt15: number;
    taxedAt20: number;
    preferentialTax: number;
    niitTax: number;
    citation: string;
  } | null;
  totalIncomeTaxBeforeCredits?: number | null;
  marginalRate: number | null;
  effectiveRate: number | null;
  bracketSourceCitation: string;
  taxAfterNonrefundableCredits: number | null;
  selfEmploymentAndNiitTax?: number;
  excessAptcRepayment?: number;
  totalTaxBeforePayments?: number | null;
  totalRefundableCredits: number | null;
  totalPayments?: number;
  netTaxOrRefund: number | null;
  lines: {
    id: string;
    label: string;
    amount: number | null;
    detail: string;
    authorityCitation: string;
  }[];
  socialSecurity: {
    provisionalIncome: number;
    tier: string;
    taxableAmount: number;
    percentTaxable: number;
  } | null;
  eitc: {
    eligible: boolean | null;
    estimatedCredit: number | null;
    maxCredit: number;
    incomeLimit: number;
    disqualifyingReason: string | null;
  } | null;
  ctc: {
    estimatedTotalCredit: number;
    nonrefundableApplied: number | null;
    estimatedActc: number;
    phaseoutReduction: number;
  } | null;
  education?: {
    mfsBlocked: boolean;
    aotcEligible: boolean;
    aotcTotal: number;
    aotcRefundable: number;
    aotcNonrefundable: number;
    llcTotal: number;
    recommended: "aotc" | "llc" | "none";
    phaseoutFactor: number;
    citation: string;
  } | null;
  saversCredit?: {
    rate: number;
    incomeLimit: number;
    contributionConsidered: number;
    nonrefundableCredit: number;
    citation: string;
  } | null;
  cdcc?: {
    rate: number;
    qualifyingExpensesCap: number;
    nonrefundableCredit: number;
    citation: string;
  } | null;
  acaReconciliation?: {
    threshold400Fpl: number;
    percentOfFpl: number;
    exceeds400Cliff: boolean;
    dollarsOverCliff: number;
    excessAptcRepayment: number;
    citation: string;
  } | null;
}

export interface HouseholdGraphEvaluationData {
  taxYear: number;
  activeFacts: FactStateEntryData[];
  taxEstimate: HouseholdTaxEstimateData;
  ruleTraces: RuleEvaluationTrace[];
  cascadeEdges: { from: string; to: string; effect: string }[];
  priorityMissingFacts: { fact: string; unlocksRules: string[] }[];
  verdictSummary: {
    passedCount: number;
    failedCount: number;
    conditionalCount: number;
    needsFactsCount: number;
  };
}

export interface DslTemplateData {
  id: string;
  title: string;
  description: string;
  statuteSummary: string;
  source: string;
  defaultInputs: Record<string, string | number | boolean>;
}

export interface DslRunResultData {
  ok: boolean;
  errors: { line: number; message: string }[];
  ruleId: string;
  ruleTitle: string;
  citation: string;
  taxYear: number;
  verdict: "pass" | "fail" | "unknown";
  parametersBound: {
    alias: string;
    parameterKey: string;
    resolved: boolean;
    valueText: string;
    valueNumeric: number | null;
    authorityCitation: string;
  }[];
  missingInputs: string[];
  computed: Record<string, string | number | boolean | null>;
  steps: {
    kind: "require" | "exception" | "compute";
    label: string;
    expression: string;
    status: string;
    value: string;
    citation: string;
  }[];
  tests: {
    name: string;
    expected: string;
    actual: string;
    passed: boolean;
  }[];
  testsSummary: { passed: number; total: number };
}

export interface AuthoritySearchResultData {
  query: string;
  total: number;
  scopeDisclosure: string;
  authorities: {
    entry: {
      id: string;
      citation: string;
      title: string;
      type: string;
      hierarchyRank: number;
      status: string;
      summary: string;
      keyHoldingOrRule: string;
      url: string;
      relatedRuleIds: RuleId[];
      relatedTopics: string[];
      parameterKeys: string[];
      keywords: string[];
    };
    typeLabel: string;
    matchingParameters: { parameterKey: string; label: string; valueText: string; taxYear: number }[];
    correctionCount: number;
  }[];
}

export interface DraftedMemoData {
  title: string;
  taxYear: number;
  generatedOn: string;
  issueSummary: string;
  shortConclusion: string;
  markdown: string;
  authoritiesCited: { citation: string; url: string }[];
  correctionsFlagged: {
    publication: string;
    page: string;
    status: string;
    whatToDoInstead: string;
  }[];
  household: HouseholdGraphEvaluationData;
}

export interface AssistantAnswerData {
  status:
    | "verified_answer"
    | "provider_not_configured"
    | "verification_failed"
    | "no_matching_evidence"
    | "provider_error";
  answer: string | null;
  providerId: string | null;
  message: string;
  verification: AssistantVerificationData;
  evidence: AssistantEvidenceItemData[];
  ruleTrace?: RuleEvaluationTrace | null;
  activeFacts?: FactStateEntryData[];
}

export async function fetchAssistantStatus(): Promise<AssistantStatusData> {
  return fetchJson("api/assistant/status");
}

export async function fetchAssistantRules(): Promise<AssistantRulesCatalogData> {
  return fetchJson("api/assistant/rules");
}

export async function evaluateAssistantRule(payload: {
  ruleId: RuleId;
  taxYear?: number;
  facts?: Record<string, string | number | boolean | null>;
}): Promise<EvaluateRuleResponseData> {
  return fetchJson("api/assistant/evaluate-rule", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function evaluateHouseholdGraphApi(payload: {
  taxYear?: number;
  facts?: Record<string, string | number | boolean | null>;
}): Promise<HouseholdGraphEvaluationData> {
  return fetchJson("api/assistant/evaluate-household", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchDslTemplates(): Promise<{
  activeTaxYear: number;
  taxYears: number[];
  templates: DslTemplateData[];
}> {
  return fetchJson("api/assistant/dsl/templates");
}

export async function runDslRule(payload: {
  source: string;
  taxYear?: number;
  inputs?: Record<string, string | number | boolean | null>;
}): Promise<DslRunResultData> {
  return fetchJson("api/assistant/dsl/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function searchFederalAuthoritiesApi(
  query: string,
  typeFilter = "all",
): Promise<AuthoritySearchResultData> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (typeFilter && typeFilter !== "all") params.set("type", typeFilter);
  const qs = params.toString();
  return fetchJson(`api/assistant/authorities${qs ? `?${qs}` : ""}`);
}

export async function draftTechnicalMemoApi(payload: {
  issueTitle?: string;
  noticeCode?: string;
  focusRuleId?: RuleId;
  taxYear?: number;
  facts?: Record<string, string | number | boolean | null>;
}): Promise<DraftedMemoData> {
  return fetchJson("api/assistant/draft-memo", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function askGroundedAssistant(payload: {
  question: string;
  taxYear?: number;
  sourceScope?: AssistantSourceScope;
  factState?: Record<string, string | number | boolean | null>;
}): Promise<AssistantAnswerData> {
  return fetchJson("api/assistant/ask", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface AssistantStreamHandlers {
  onStage?: (stage: "retrieving" | "generating", providerId?: string) => void;
  onEvidence?: (evidence: AssistantEvidenceItemData[]) => void;
  onFactState?: (activeFacts: FactStateEntryData[]) => void;
  onRuleTrace?: (ruleTrace: RuleEvaluationTrace) => void;
  onDelta?: (delta: string) => void;
  onDone?: (response: AssistantAnswerData) => void;
}

export async function streamGroundedAssistant(
  payload: {
    question: string;
    taxYear?: number;
    sourceScope?: AssistantSourceScope;
    factState?: Record<string, string | number | boolean | null>;
    history?: { question: string; answer: string }[];
  },
  handlers: AssistantStreamHandlers,
  signal?: AbortSignal,
): Promise<AssistantAnswerData | null> {
  const res = await fetch(apiUrl("api/assistant/ask/stream"), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const errPayload = await res.json().catch(() => null);
    const message =
      (errPayload && typeof errPayload.error === "string" && errPayload.error) ||
      `Request failed with status ${res.status}`;
    const code = (errPayload && typeof errPayload.code === "string" && errPayload.code) || "API_ERROR";
    throw new ApiRequestError(message, res.status, code);
  }

  if (!res.body) {
    throw new ApiRequestError("Streaming response body was unavailable.", 500, "STREAM_ERROR");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResponse: AssistantAnswerData | null = null;

  const processBlock = (block: string) => {
    let eventName = "message";
    const dataLines: string[] = [];
    for (const rawLine of block.split(/\r?\n/)) {
      if (rawLine.startsWith("event:")) {
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith("data:")) {
        dataLines.push(rawLine.slice(5).trim());
      }
    }
    if (!dataLines.length) return;
    const data = JSON.parse(dataLines.join("\n"));
    if (eventName === "stage") {
      handlers.onStage?.(data.stage, data.providerId);
    } else if (eventName === "evidence") {
      handlers.onEvidence?.(data.evidence ?? []);
    } else if (eventName === "fact_state") {
      if (Array.isArray(data.activeFacts)) {
        handlers.onFactState?.(data.activeFacts as FactStateEntryData[]);
      }
    } else if (eventName === "rule_trace") {
      if (data.ruleTrace) handlers.onRuleTrace?.(data.ruleTrace as RuleEvaluationTrace);
    } else if (eventName === "delta") {
      if (typeof data.text === "string") handlers.onDelta?.(data.text);
    } else if (eventName === "done") {
      finalResponse = data as AssistantAnswerData;
      handlers.onDone?.(finalResponse);
    } else if (eventName === "error") {
      throw new ApiRequestError(
        typeof data.error === "string" ? data.error : "Assistant request failed.",
        503,
        typeof data.code === "string" ? data.code : "DB_ERROR",
      );
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sepIndex = buffer.indexOf("\n\n");
      while (sepIndex !== -1) {
        const block = buffer.slice(0, sepIndex).trim();
        buffer = buffer.slice(sepIndex + 2);
        if (block) processBlock(block);
        sepIndex = buffer.indexOf("\n\n");
      }
    }
    if (buffer.trim()) processBlock(buffer.trim());
  } finally {
    reader.releaseLock();
  }

  return finalResponse;
}

export async function submitGuideHelpful(
  slug: string,
  helpful: boolean,
): Promise<{ slug: string; helpful: { yes: number; no: number } }> {
  return fetchJson(`api/guides/${encodeURIComponent(slug)}/helpful`, {
    method: "POST",
    body: JSON.stringify({ helpful }),
  });
}

export async function submitErrataReport(payload: {
  publication: string;
  page: string;
  whatIsWrong: string;
  primarySourceUrl?: string;
}): Promise<{ id: string; status: string; message: string }> {
  return fetchJson("api/errata/reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface PartnerCalendarEvent {
  id: string;
  title: string;
  organizationName: string;
  organizationDomain: string;
  description: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  format: "online" | "in_person" | "hybrid";
  location: string | null;
  eventUrl: string;
  intendedRoles: string[];
  status: "pending" | "approved" | "rejected";
  reviewReason?: string;
  createdAt: string;
  reviewedAt: string | null;
}

export interface CalendarData {
  taxSeasons: TaxSeasonRecord[];
  partnerEvents: PartnerCalendarEvent[];
  locatorUrl: string | null;
}

export interface PartnerMemberAccess {
  verifiedMember: boolean;
  role: "member" | "moderator" | "admin" | null;
  organizationDomain: string | null;
  message: string;
}

export interface PartnerEventInput {
  title: string;
  organizationName: string;
  description: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  format: "online" | "in_person" | "hybrid";
  location: string;
  eventUrl: string;
  intendedRoleIds: string[];
}

export interface EventReviewInput {
  decision: "approve" | "reject";
  reason: string;
}

export async function submitPartnerEvent(
  payload: PartnerEventInput,
): Promise<PartnerCalendarEvent> {
  return fetchJson("api/partner-events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function reviewPartnerEvent(
  id: string,
  payload: EventReviewInput,
): Promise<PartnerCalendarEvent> {
  return fetchJson(`api/admin/partner-events/${encodeURIComponent(id)}/review`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createIrsCalendarMilestone(
  payload: IrsCalendarMilestoneInput,
): Promise<AdminIrsCalendarMilestone> {
  return fetchJson("api/admin/irs-calendar-milestones", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function checkOffSource(url: string, changedAt: string): Promise<void> {
  await fetchJson("api/admin/source-checks/check-off", {
    method: "POST",
    body: JSON.stringify({ url, changedAt }),
  });
}

export async function updateHomeTaskOrder(
  taskIds: string[],
): Promise<{ homeTasks: HomeTaskPromptRecord[] }> {
  return fetchJson("api/admin/home-tasks/order", {
    method: "PUT",
    body: JSON.stringify({ taskIds }),
  });
}

export async function updateIrsCalendarMilestone(
  id: string,
  payload: IrsCalendarMilestoneInput,
): Promise<AdminIrsCalendarMilestone> {
  return fetchJson(`api/admin/irs-calendar-milestones/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deactivateIrsCalendarMilestone(
  id: string,
): Promise<AdminIrsCalendarMilestone> {
  return fetchJson(
    `api/admin/irs-calendar-milestones/${encodeURIComponent(id)}/deactivate`,
    { method: "POST" },
  );
}

export async function createAdminRejectCode(
  payload: RejectCodeInput,
): Promise<AdminRejectCodeRecord> {
  return fetchJson("api/admin/reject-codes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateAdminRejectCode(
  code: string,
  payload: RejectCodeInput,
): Promise<AdminRejectCodeRecord> {
  return fetchJson(`api/admin/reject-codes/${encodeURIComponent(code)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deactivateAdminRejectCode(
  code: string,
): Promise<AdminRejectCodeRecord> {
  return fetchJson(`api/admin/reject-codes/${encodeURIComponent(code)}/deactivate`, {
    method: "POST",
  });
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (!isRetryableApiError(error)) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

type SiteDataContextValue = {
  data: SiteShellData | undefined;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
};

const SiteDataContext = createContext<SiteDataContextValue | null>(null);

function SiteDataInner({ children }: { children: ReactNode }) {
  const query = useQuery<SiteShellData, Error>({
    queryKey: ["site-shell"],
    queryFn: () => fetchJson<SiteShellData>("api/site/shell"),
  });

  return (
    <SiteDataContext.Provider
      value={{
        data: query.data,
        isLoading: query.isLoading,
        error: query.error ?? null,
        refetch: () => {
          void query.refetch();
        },
      }}
    >
      {children}
    </SiteDataContext.Provider>
  );
}

export function SiteDataProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SiteDataInner>{children}</SiteDataInner>
    </QueryClientProvider>
  );
}

export function useSiteData(): SiteDataContextValue {
  const ctx = useContext(SiteDataContext);
  if (!ctx) {
    throw new Error("useSiteData must be used inside SiteDataProvider");
  }
  return ctx;
}

export function useFullSiteBootstrap(enabled = true) {
  return useQuery<SiteBootstrapData, Error>({
    enabled,
    queryKey: ["site-bootstrap"],
    queryFn: () => fetchJson<SiteBootstrapData>("api/site/bootstrap"),
  });
}

export function useGuide(slug: string | undefined, enabled = true) {
  return useQuery<{ guide: LiveGuide }, Error>({
    enabled: Boolean(enabled && slug),
    queryKey: ["site-guide", slug],
    queryFn: () => fetchJson<{ guide: LiveGuide }>(`api/guides/${encodeURIComponent(slug!)}`),
  });
}

export function useSiteFigures(enabled = true) {
  return useQuery<SiteFiguresData, Error>({
    enabled,
    queryKey: ["site-figures"],
    queryFn: () => fetchJson<SiteFiguresData>("api/site/figures"),
  });
}

export function useLettersAndRejects(enabled = true) {
  return useQuery<LettersAndRejectsData, Error>({
    enabled,
    queryKey: ["site-letters-and-rejects"],
    queryFn: () => fetchJson<LettersAndRejectsData>("api/site/letters-and-rejects"),
  });
}

export function useTrainingData(enabled = true) {
  return useQuery<SiteTrainingData, Error>({
    enabled,
    queryKey: ["site-training"],
    queryFn: () => fetchJson<SiteTrainingData>("api/site/training"),
  });
}

export function useHandouts(enabled = true) {
  return useQuery<{ handouts: HandoutRecord[] }, Error>({
    enabled,
    queryKey: ["handouts"],
    queryFn: () => fetchJson<{ handouts: HandoutRecord[] }>("api/handouts"),
  });
}

export function useImmigrationStatuses() {
  return useQuery<{ statuses: ImmigrationStatusRecord[] }, Error>({
    queryKey: ["immigration-statuses"],
    queryFn: () => fetchJson<{ statuses: ImmigrationStatusRecord[] }>("api/immigration-statuses"),
  });
}

export function useTippedOccupations() {
  return useQuery<{ occupations: TippedOccupationRecord[] }, Error>({
    queryKey: ["tipped-occupations"],
    queryFn: () => fetchJson<{ occupations: TippedOccupationRecord[] }>("api/tipped-occupations"),
  });
}

export function useSitePages() {
  return useQuery<{ pages: SitePageRecord[] }, Error>({
    queryKey: ["site-pages"],
    queryFn: () => fetchJson<{ pages: SitePageRecord[] }>("api/pages"),
  });
}

export function useModeratorData(enabled = true) {
  return useQuery<ModeratorApiData, Error>({
    queryKey: ["site-moderator"],
    queryFn: () => fetchJson<ModeratorApiData>("api/site/moderator"),
    enabled,
  });
}

export function useCalendarData() {
  return useQuery<CalendarData, Error>({
    queryKey: ["site-calendar"],
    queryFn: () => fetchJson<CalendarData>("api/calendar"),
  });
}

export function usePartnerAccess() {
  return useQuery<PartnerMemberAccess, Error>({
    queryKey: ["partner-access"],
    queryFn: () => fetchJson<PartnerMemberAccess>("api/partner-events/access"),
    staleTime: 15_000,
  });
}

export function useMyPartnerEvents(enabled = true) {
  return useQuery<PartnerCalendarEvent[], Error>({
    queryKey: ["partner-events-mine"],
    queryFn: () => fetchJson<PartnerCalendarEvent[]>("api/partner-events/mine"),
    enabled,
  });
}

export function usePartnerEventQueue(enabled = true) {
  return useQuery<PartnerCalendarEvent[], Error>({
    queryKey: ["partner-events-queue"],
    queryFn: () => fetchJson<PartnerCalendarEvent[]>("api/admin/partner-events"),
    enabled,
  });
}

export function useAdminIrsCalendarMilestones(enabled = true) {
  return useQuery<AdminIrsCalendarMilestonesData, Error>({
    queryKey: ["admin-irs-calendar-milestones"],
    queryFn: () => fetchJson<AdminIrsCalendarMilestonesData>("api/admin/irs-calendar-milestones"),
    enabled,
  });
}

export function useAdminRejectCodes(enabled = true) {
  return useQuery<AdminRejectCodesData, Error>({
    queryKey: ["admin-reject-codes"],
    queryFn: () => fetchJson<AdminRejectCodesData>("api/admin/reject-codes"),
    enabled,
  });
}

export { plainText as plain } from "../components/page-metadata";

export const formatDate = (iso: string) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

export const topicNameFromList = (topics: TopicAreaRecord[], id: string) =>
  topics.find((topic) => topic.id === id)?.name ?? id;

export function formatTaxYearsRange(seasons: TaxSeasonRecord[]): string {
  const years = seasons.map((s) => s.taxYear);
  if (years.length === 0) return "all tax years";
  if (years.length === 1) return `${years[0]} returns`;
  if (years.length === 2) return `${years[0]} or ${years[1]} returns`;
  return `${years.slice(0, -1).join(", ")}, or ${years[years.length - 1]} returns`;
}
