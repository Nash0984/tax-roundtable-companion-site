import { createContext, useContext, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type {
  Correction,
  CorrectionsSyncStatus,
  Guide,
  GuideSuggestion,
  SharedFile,
  SiteLink,
  TopicSignalRow,
} from "@/site-content/site-content-types";

export interface TaxSeasonRecord {
  taxYear: number;
  filingSeasonYear: number;
  isActive: boolean;
  seasonOpensOn: string;
  filingDeadlineOn: string;
  annualReviewOn: string;
  notes: string;
}

export interface TopicAreaRecord {
  id: string;
  name: string;
  description: string;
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
}

export interface SitePromptRecord {
  id: string;
  placement: "home_task" | "assistant_starter" | string;
  label: string;
  href: string;
  iconName: string;
}

export interface LiveCorrection extends Correction {
  publicationId?: string | null;
  taxYear: number;
}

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
  prompts: SitePromptRecord[];
  settings: Record<string, string>;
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

export interface SiteSettingRecord {
  settingKey: string;
  valueText: string;
  description: string;
}

export interface ModeratorApiData {
  isSample: boolean;
  source: string;
  publishedGuides: LiveGuide[];
  drafts: LiveGuide[];
  guidesNeedingReview: LiveGuide[];
  corrections: LiveCorrection[];
  topicSignals: (TopicSignalRow & { subgroupName?: string; topSubTags?: string[] })[];
  suggestions: GuideSuggestion[];
  syncState: SyncStateRecord[];
  siteSettings?: SiteSettingRecord[];
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export function apiUrl(path: string): string {
  const base = import.meta.env.BASE_URL.endsWith("/")
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  const clean = path.replace(/^\/+/, "");
  return `${base}${clean}`;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      (payload && typeof payload.error === "string" && payload.error) ||
      `Request failed with status ${res.status}`;
    const code = (payload && typeof payload.code === "string" && payload.code) || "API_ERROR";
    throw new ApiRequestError(message, res.status, code);
  }
  return payload as T;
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
  embeddingProviderConfigured: boolean;
  embeddingModel: string | null;
  pgvectorEnabled: boolean;
}

export interface AssistantEvidenceItemData {
  label: string;
  id: string;
  kind:
    | "tax_parameter"
    | "shared_rule"
    | "guide"
    | "correction"
    | "publication"
    | "irs_publication_chunk";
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
  citationCount: number;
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
}

export interface UnifiedSearchData {
  query: string;
  taxYear: number | null;
  total: number;
  results: AssistantEvidenceItemData[];
}

export async function fetchUnifiedSearch(payload: {
  q: string;
  taxYear?: number;
  limit?: number;
}): Promise<UnifiedSearchData> {
  const params = new URLSearchParams({ q: payload.q });
  if (payload.taxYear !== undefined) params.set("taxYear", String(payload.taxYear));
  if (payload.limit !== undefined) params.set("limit", String(payload.limit));
  return fetchJson(`api/search?${params.toString()}`);
}

export async function fetchAssistantStatus(): Promise<AssistantStatusData> {
  return fetchJson("api/assistant/status");
}

export async function askGroundedAssistant(payload: {
  question: string;
  taxYear?: number;
}): Promise<AssistantAnswerData> {
  return fetchJson("api/assistant/ask", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getSearchAskLabel(settings?: Record<string, string>): string {
  if (settings?.dear_brad_mode === "true") return "Dear Brad";
  return settings?.search_tab_label?.trim() || "Search";
}

export async function updateDearBradMode(
  enabled: boolean,
): Promise<{ enabled: boolean; label: string }> {
  const result = await fetchJson<{ enabled: boolean; label: string }>(
    "api/site/settings/dear-brad",
    {
      method: "POST",
      body: JSON.stringify({ enabled }),
    },
  );
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["site-bootstrap"] }),
    queryClient.invalidateQueries({ queryKey: ["site-moderator"] }),
  ]);
  return result;
}

export async function updateSiteSetting(
  settingKey: string,
  valueText: string,
): Promise<SiteSettingRecord> {
  const result = await fetchJson<SiteSettingRecord>("api/site/settings", {
    method: "POST",
    body: JSON.stringify({ settingKey, valueText }),
  });
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["site-bootstrap"] }),
    queryClient.invalidateQueries({ queryKey: ["site-moderator"] }),
  ]);
  return result;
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

type SiteDataContextValue = {
  data: SiteBootstrapData | undefined;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
};

const SiteDataContext = createContext<SiteDataContextValue | null>(null);

function SiteDataInner({ children }: { children: ReactNode }) {
  const query = useQuery<SiteBootstrapData, Error>({
    queryKey: ["site-bootstrap"],
    queryFn: () => fetchJson<SiteBootstrapData>("api/site/bootstrap"),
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

export function useModeratorData() {
  return useQuery<ModeratorApiData, Error>({
    queryKey: ["site-moderator"],
    queryFn: () => fetchJson<ModeratorApiData>("api/site/moderator"),
  });
}

export const FILE_TAGS = [
  "Current tax year",
  "Evergreen",
  "Prior tax year",
  "Coordinator example",
] as const;

export const plain = (text: string) =>
  text.replace(/`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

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

export const textMatch = (text: string, query: string) => {
  const terms = query
    .toLowerCase()
    .replace(/["'‘’“”]/g, "")
    .split(/[\s,]+/)
    .filter(Boolean);
  return terms.length > 0 && terms.every((term) => text.toLowerCase().includes(term));
};

export function formatTaxYearsRange(seasons: TaxSeasonRecord[]): string {
  const years = seasons.map((s) => s.taxYear);
  if (years.length === 0) return "all tax years";
  if (years.length === 1) return `${years[0]} returns`;
  if (years.length === 2) return `${years[0]} or ${years[1]} returns`;
  return `${years.slice(0, -1).join(", ")}, or ${years[years.length - 1]} returns`;
}
