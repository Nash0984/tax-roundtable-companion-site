import { Platform } from "react-native";
import { fetch as expoFetch } from "expo/fetch";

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

export interface MobileBootstrapData {
  contentAsOf: string;
  activeTaxYear: number;
  parameters: TaxParameterItem[];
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

export function getApiBaseUrl(): string {
  const envDomain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  if (envDomain) {
    if (envDomain.startsWith("http://") || envDomain.startsWith("https://")) {
      return envDomain.replace(/\/+$/, "");
    }
    return `https://${envDomain.replace(/\/+$/, "")}`;
  }
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "https://tax-roundtable-production.up.railway.app";
}

export async function fetchMobileBootstrap(): Promise<MobileBootstrapData> {
  const baseUrl = getApiBaseUrl();
  const res = await expoFetch(`${baseUrl}/api/site/bootstrap`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Could not load live reference data (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as Partial<MobileBootstrapData>;
  return {
    contentAsOf: json.contentAsOf ?? "",
    activeTaxYear: json.activeTaxYear ?? 2026,
    parameters: Array.isArray(json.parameters) ? json.parameters : [],
    rejectCodes: Array.isArray(json.rejectCodes) ? json.rejectCodes : [],
    hotTopics: Array.isArray(json.hotTopics) ? json.hotTopics : [],
    guides: Array.isArray(json.guides) ? json.guides : [],
    settings: json.settings ?? {},
  };
}

export async function streamAssistantAnswer(options: {
  question: string;
  taxYear?: number;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  onToken: (delta: string) => void;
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
      ...(options.history.length > 0 ? { history: options.history.slice(-6) } : {}),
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
        if (currentEvent === "token" && typeof parsed.delta === "string") {
          accumulated += parsed.delta;
          options.onToken(parsed.delta);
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
