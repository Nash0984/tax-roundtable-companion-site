import { Platform } from "react-native";
import Constants from "expo-constants";
import { fetch as expoFetch } from "expo/fetch";
import { getAssistantDelta } from "./assistant-stream";

export interface TaxParameterItem {
  id: string;
  parameterKey: string;
  label: string;
  taxYear: number;
  valueText: string;
  valueNumeric: number | null;
  authorityCitation: string;
  authorityUrl: string;
  verifiedOn: string;
  notes: string;
  valueType: string;
  sortOrder: number;
}

export interface RejectCodeItem {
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

export interface IrsLetterItem {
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

export interface HotTopicItem {
  topicAreaId: string;
  topicName: string;
  topicDescription: string;
  latestMonth: string;
  messagesCount: number;
  possibleErrorsCount: number;
  topSubTags: string[];
  namedReferences: string[];
}

export interface GuideSummary {
  slug: string;
  title: string;
  topicArea: string;
  taxYear: number;
  summary: string;
  shortAnswer: string;
  lastReviewedOn: string;
}

export interface MobilePromptItem {
  id: string;
  placement: string;
  label: string;
  href: string;
}

export interface MobileTaxSeasonItem {
  taxYear: number;
  isActive: boolean;
}

export interface MobileBootstrapData {
  contentAsOf: string;
  activeTaxYear: number;
  taxSeasons: MobileTaxSeasonItem[];
  prompts: MobilePromptItem[];
  parameters: TaxParameterItem[];
  letters: IrsLetterItem[];
  rejectCodes: RejectCodeItem[];
  hotTopics: HotTopicItem[];
  guides: GuideSummary[];
  settings: Record<string, string>;
}

export interface AssistantCitation {
  label: string;
  title: string;
  section: string;
  url: string | null;
}

export interface AssistantStreamResult {
  status: string;
  answer: string | null;
  message: string;
  evidence: AssistantCitation[];
}

const DEFAULT_PRODUCTION_API_URL = "https://tax-roundtable.cloud.run";

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

function getConfiguredProductionUrl(): string {
  const extra = Constants.expoConfig?.extra as { productionApiUrl?: unknown } | undefined;
  const fromConfig = typeof extra?.productionApiUrl === "string" ? extra.productionApiUrl.trim() : "";
  return stripTrailingSlashes(fromConfig || DEFAULT_PRODUCTION_API_URL);
}

function normalizeUrl(raw: string): string {
  const trimmed = stripTrailingSlashes(raw.trim());
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `https://${trimmed}`;
}

export function getApiBaseUrl(): string {
  const explicitApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (explicitApiUrl) {
    return normalizeUrl(explicitApiUrl);
  }

  const productionUrl = getConfiguredProductionUrl();
  const isDev = typeof __DEV__ !== "undefined" ? __DEV__ : process.env.NODE_ENV !== "production";

  // Production native builds always target the Cloud Run production service
  // rather than any temporary development domain.
  if (!isDev && Platform.OS !== "web") {
    return productionUrl;
  }

  const envDomain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  if (envDomain) {
    return normalizeUrl(envDomain);
  }

  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }

  return productionUrl;
}

export function getApiEnvironmentInfo(): { baseUrl: string; isProduction: boolean } {
  const baseUrl = getApiBaseUrl();
  const productionUrl = getConfiguredProductionUrl();
  return {
    baseUrl,
    isProduction:
      baseUrl === productionUrl ||
      (!baseUrl.includes("localhost") && !baseUrl.includes("127.0.0.1")),
  };
}

export async function submitMobileErrataReport(payload: {
  publication: string;
  page: string;
  whatIsWrong: string;
  primarySourceUrl?: string;
}): Promise<{ id: string; status: string; message: string }> {
  const baseUrl = getApiBaseUrl();
  const res = await expoFetch(`${baseUrl}/api/errata/reports`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => null)) as
    | { id?: string; status?: string; message?: string; error?: string }
    | null;
  if (!res.ok) {
    throw new Error(json?.error || `Could not save report (HTTP ${res.status}).`);
  }
  return {
    id: json?.id ?? "",
    status: json?.status ?? "Reported",
    message:
      json?.message ??
      "Report saved to the moderator queue for verification against IRS sources.",
  };
}

async function fetchBootstrapJson<T>(url: string): Promise<Partial<T>> {
  const res = await expoFetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Could not load live reference data (HTTP ${res.status}).`);
  }
  return (await res.json()) as Partial<T>;
}

export async function fetchMobileBootstrap(): Promise<MobileBootstrapData> {
  const baseUrl = getApiBaseUrl();
  const [shell, figures, lettersAndRejects, hotTopics] = await Promise.all([
    fetchBootstrapJson<
      Pick<
        MobileBootstrapData,
        "contentAsOf" | "activeTaxYear" | "taxSeasons" | "prompts" | "guides" | "settings"
      >
    >(`${baseUrl}/api/site/shell`),
    fetchBootstrapJson<Pick<MobileBootstrapData, "parameters">>(
      `${baseUrl}/api/site/figures`
    ),
    fetchBootstrapJson<Pick<MobileBootstrapData, "letters" | "rejectCodes">>(
      `${baseUrl}/api/site/letters-and-rejects`
    ),
    fetchBootstrapJson<Pick<MobileBootstrapData, "hotTopics"> | HotTopicItem[]>(
      `${baseUrl}/api/hot-topics`
    ),
  ]);
  const hotTopicsRes = hotTopics as Partial<Pick<MobileBootstrapData, "hotTopics">> | HotTopicItem[];
  const hotTopicsList: HotTopicItem[] = Array.isArray(hotTopicsRes)
    ? hotTopicsRes
    : Array.isArray(hotTopicsRes.hotTopics)
      ? hotTopicsRes.hotTopics
      : [];
  return {
    contentAsOf: shell.contentAsOf ?? "",
    activeTaxYear: shell.activeTaxYear ?? new Date().getFullYear(),
    taxSeasons: Array.isArray(shell.taxSeasons) ? shell.taxSeasons : [],
    prompts: Array.isArray(shell.prompts) ? shell.prompts : [],
    parameters: Array.isArray(figures.parameters) ? figures.parameters : [],
    letters: Array.isArray(lettersAndRejects.letters) ? lettersAndRejects.letters : [],
    rejectCodes: Array.isArray(lettersAndRejects.rejectCodes) ? lettersAndRejects.rejectCodes : [],
    hotTopics: hotTopicsList,
    guides: Array.isArray(shell.guides) ? shell.guides : [],
    settings: shell.settings ?? {},
  };
}

export async function streamAssistantAnswer(options: {
  question: string;
  taxYear?: number;
  history: Array<{ question: string; answer: string }>;
  onDelta: (text: string) => void;
  onEvidence?: (items: AssistantCitation[]) => void;
  signal?: AbortSignal;
}): Promise<AssistantStreamResult> {
  const baseUrl = getApiBaseUrl();
  const response = await expoFetch(`${baseUrl}/api/assistant/ask/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      question: options.question,
      ...(options.taxYear ? { taxYear: options.taxYear } : {}),
      ...(options.history.length > 0 ? { history: options.history.slice(-3) } : {}),
    }),
    signal: options.signal,
  });

  if (!response.ok) {
    let errText = `Assistant request failed (HTTP ${response.status}).`;
    try {
      const errJson = (await response.json()) as { error?: string };
      if (errJson.error) errText = errJson.error;
    } catch {}
    throw new Error(errText);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("Streaming response unavailable on this device.");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "message";
  let finalResult: AssistantStreamResult | null = null;
  let accumulated = "";
  let evidence: AssistantCitation[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
        continue;
      }
      if (!line.startsWith("data:")) continue;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") continue;

      try {
        const parsed = JSON.parse(dataStr) as Record<string, unknown>;
        const delta = getAssistantDelta(currentEvent, parsed);
        if (delta !== null) {
          accumulated += delta;
          options.onDelta(delta);
        } else if (currentEvent === "evidence" && Array.isArray(parsed.evidence)) {
          evidence = parsed.evidence as AssistantCitation[];
          options.onEvidence?.(evidence);
        } else if (currentEvent === "done") {
          finalResult = {
            status: String(parsed.status ?? "verified_answer"),
            answer: typeof parsed.answer === "string" ? parsed.answer : accumulated || null,
            message: String(parsed.message ?? ""),
            evidence: Array.isArray(parsed.evidence)
              ? (parsed.evidence as AssistantCitation[])
              : evidence,
          };
        } else if (currentEvent === "error") {
          throw new Error(String(parsed.error ?? "Assistant error"));
        }
      } catch (e) {
        if (currentEvent === "error" && e instanceof Error) throw e;
      }
    }
  }

  return (
    finalResult ?? {
      status: accumulated ? "verified_answer" : "provider_error",
      answer: accumulated || null,
      message: accumulated ? "" : "No answer received. Please try again.",
      evidence,
    }
  );
}
