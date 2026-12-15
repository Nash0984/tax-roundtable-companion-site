import type { getNeonPool } from "@workspace/db/neon";

type NeonPool = ReturnType<typeof getNeonPool>;

export const GROUPS_IO_DEFAULT_ORIGIN = "https://groups.io";
export const GROUPS_IO_GET_TOPICS_PATH = "/api/v1/gettopics";

export const FIXED_TOPIC_AREAS = [
  "tax-law-and-forms",
  "training-cert-and-errata",
  "software-and-efile",
  "notices-transcripts-and-litc",
  "itin-caa-and-immigrant-support",
  "virtual-diy-and-scope",
  "grants-compliance-and-spec",
  "site-ops-events-and-admin",
] as const;

export type TopicAreaId = (typeof FIXED_TOPIC_AREAS)[number];

export interface GroupsIoRawHashtag {
  name?: string;
}

export interface GroupsIoRawTopic {
  id: string | number;
  created?: string;
  updated?: string;
  most_recent_message?: string;
  subject?: string;
  summary?: string;
  num_messages?: number;
  hashtags?: Array<string | GroupsIoRawHashtag> | null;
  // Explicitly ignored for privacy: name, profile_photo_url
}

export interface GroupsIoTopicListResponse {
  object?: string;
  total_count?: number;
  has_more?: boolean;
  next_page_token?: string | number | null;
  data?: GroupsIoRawTopic[] | null;
  type?: string;
  extra?: string;
}

export class GroupsIoApiError extends Error {
  readonly status: number;
  readonly errorType: string;
  readonly extra: string;

  constructor(status: number, errorType: string, extra: string, message?: string) {
    super(
      message ??
        `Groups.io API error (${errorType || `HTTP ${status}`})${extra ? `: ${extra}` : ""}`,
    );
    this.name = "GroupsIoApiError";
    this.status = status;
    this.errorType = errorType;
    this.extra = extra;
  }
}

export interface FetchTopicsOptions {
  apiKey: string;
  groupName?: string;
  groupId?: string;
  origin?: string;
  limit?: number;
  maxPages?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

export interface FetchTopicsResult {
  topics: GroupsIoRawTopic[];
  pagesFetched: number;
  paginationComplete: boolean;
  lastCursor: string;
  totalCount: number | null;
}

export interface TopicAnalysis {
  month: string;
  topicArea: TopicAreaId;
  messageCount: number;
  namedReferences: string[];
  subTags: string[];
  possiblePubError: boolean;
}

export interface AggregatedTopicSignal {
  month: string;
  topicArea: TopicAreaId;
  subgroupName: string;
  messagesCount: number;
  namedReferencesCount: number;
  possibleErrorsCount: number;
  topSubTags: string[];
  namedReferences: string[];
}

export interface SyncGroupsIoTopicsSummary {
  origin: string;
  endpoint: string;
  groupName: string;
  subgroupName: string;
  pagesFetched: number;
  paginationComplete: boolean;
  topicsRead: number;
  messagesCounted: number;
  signalRowsUpserted: number;
  suggestionsUpserted: number;
  dryRun: boolean;
}

const SSN_DASHED = /\b\d{3}-\d{2}-\d{4}\b/g;
const SSN_SPACED = /\b\d{3}\s\d{2}\s\d{4}\b/g;
const EIN_PATTERN = /\b\d{2}-\d{7}\b/g;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN = /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g;
const LONG_ACCOUNT_DIGITS = /\b\d{9,17}\b/g;

export function scrubPersonalDetails(text: string): string {
  return text
    .replace(SSN_DASHED, "[redacted-id]")
    .replace(SSN_SPACED, "[redacted-id]")
    .replace(EIN_PATTERN, "[redacted-ein]")
    .replace(EMAIL_PATTERN, "[redacted-email]")
    .replace(PHONE_PATTERN, "[redacted-phone]")
    .replace(LONG_ACCOUNT_DIGITS, "[redacted-number]");
}

/**
 * Derive a Groups.io group_name from a group URL such as:
 * - https://taxroundtable.groups.io/g/main -> "taxroundtable"
 * - https://taxroundtable.groups.io/g/sub -> "taxroundtable+sub"
 * - https://groups.io/g/taxroundtable -> "taxroundtable"
 */
export function parseGroupNameFromUrl(targetUrl: string): string | null {
  try {
    const url = new URL(targetUrl);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    const segments = url.pathname.split("/").filter(Boolean);

    if (host === "groups.io" || host === "www.groups.io") {
      if (segments[0] === "g" && segments[1]) {
        return segments[1].trim();
      }
      return null;
    }

    if (host.endsWith(".groups.io")) {
      const parent = host.slice(0, -".groups.io".length);
      if (!parent || parent.includes(".")) return null;
      if (segments[0] === "g" && segments[1] && segments[1] !== "main") {
        return `${parent}+${segments[1]}`;
      }
      return parent;
    }

    return null;
  } catch {
    return null;
  }
}

function normalizeIsoMonth(raw?: string): string | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 7);
}

const REFERENCE_PATTERNS: Array<{ regex: RegExp; format: (m: RegExpMatchArray) => string }> = [
  {
    regex: /\b(?:pub(?:lication)?\.?\s*)(\d{2,4}[a-z]?)\b/gi,
    format: (m) => `Pub ${m[1].toUpperCase()}`,
  },
  {
    regex: /\b(?:form\s+)(\d{3,5}(?:-[a-z0-9]+)?|w-\d[a-z]?|ss-\d)\b/gi,
    format: (m) => `Form ${m[1].toUpperCase()}`,
  },
  {
    regex: /\b(1099-[a-z]{1,4}|1098-[a-z]{1,2}|1095-[a-c]|w-2g?|w-7|13614-[a-z])\b/gi,
    format: (m) => `Form ${m[1].toUpperCase()}`,
  },
  {
    regex: /\b(schedule\s+(?:[a-f]|1|2|3|8812|eic|se))\b/gi,
    format: (m) =>
      `Schedule ${m[1].replace(/^schedule\s+/i, "").toUpperCase()}`,
  },
  {
    regex: /\b(vta\s+\d{4}-\d{2})\b/gi,
    format: (m) => m[1].replace(/\s+/g, " ").toUpperCase(),
  },
  {
    regex: /\b([A-Z]{2,4}-\d{3}(?:-\d{2})?)\b/g,
    format: (m) => m[1].toUpperCase(),
  },
];

export function extractNamedReferences(scrubbedText: string): string[] {
  const found = new Set<string>();
  for (const { regex, format } of REFERENCE_PATTERNS) {
    regex.lastIndex = 0;
    for (const match of scrubbedText.matchAll(regex)) {
      const formatted = format(match).trim();
      if (formatted.length >= 4 && formatted.length <= 40) {
        found.add(formatted);
      }
    }
  }
  return Array.from(found).sort();
}

const TOPIC_KEYWORDS: Array<{ area: TopicAreaId; patterns: RegExp[]; subTag: string }> = [
  {
    area: "itin-caa-and-immigrant-support",
    subTag: "itin-immigration",
    patterns: [
      /\bitin\b/i,
      /\bw-7\b/i,
      /\bcaa\b/i,
      /\bcertifying acceptance agent\b/i,
      /\bnonresident\b/i,
      /\b1040-?nr\b/i,
      /\bimmigrant\b/i,
      /\bvisa\b/i,
      /\bdaca\b/i,
    ],
  },
  {
    area: "software-and-efile",
    subTag: "taxslayer-efile",
    patterns: [
      /\btaxslayer\b/i,
      /\be-?file\b/i,
      /\breject(?:ed|ion|s)?\b/i,
      /\backnowledg(?:e)?ment\b/i,
      /\bpractice lab\b/i,
      /\b[A-Z]{2,4}-\d{3}(?:-\d{2})?\b/,
      /\bspringboard\b/i,
    ],
  },
  {
    area: "notices-transcripts-and-litc",
    subTag: "notices-litc",
    patterns: [
      /\blitc\b/i,
      /\btranscripts?\b/i,
      /\bip\s*pin\b/i,
      /\bid\.me\b/i,
      /\birs\s+(?:letter|notice)\b/i,
      /\bcp\d{2,4}\b/i,
      /\bltr\s*\d{3,4}\b/i,
      /\bidentity\s+(?:theft|verification)\b/i,
    ],
  },
  {
    area: "training-cert-and-errata",
    subTag: "cert-errata",
    patterns: [
      /\blink\s*&?\s*learn\b/i,
      /\bcert(?:ification)?\s+(?:exam|test|retest)\b/i,
      /\b6744\b/i,
      /\berrata\b/i,
      /\bpub\.?\s*4012\b.*\b(wrong|error|typo|incorrect|conflict|mismatch)\b/i,
      /\bpub\.?\s*4491\b.*\b(wrong|error|typo|incorrect|conflict|mismatch)\b/i,
      /\bvolunteer tax alert\b/i,
      /\bvta\s+\d{4}/i,
    ],
  },
  {
    area: "virtual-diy-and-scope",
    subTag: "virtual-scope",
    patterns: [
      /\bout of scope\b/i,
      /\bin scope\b/i,
      /\bscope\b/i,
      /\bvirtual\b/i,
      /\bdrop-?off\b/i,
      /\bgetyourrefund\b/i,
      /\bmyfreetaxes\b/i,
      /\bself-?prep\b/i,
      /\bfsa\b/i,
    ],
  },
  {
    area: "grants-compliance-and-spec",
    subTag: "grants-spec",
    patterns: [
      /\bspec\b/i,
      /\bgrant(?:s)?\b/i,
      /\bquality\s+review\b/i,
      /\bsite\s+review\b/i,
      /\b13615\b/i,
      /\b5683\b/i,
      /\bcompliance\b/i,
      /\bmemorandum of understanding\b/i,
    ],
  },
  {
    area: "site-ops-events-and-admin",
    subTag: "site-operations",
    patterns: [
      /\b13614-?c\b/i,
      /\bintake\b/i,
      /\bscheduling\b/i,
      /\bappointment(?:s)?\b/i,
      /\bstaffing\b/i,
      /\bvolunteer\s+recruit/i,
      /\bsite\s+coordinator\b/i,
      /\bprinter\b/i,
      /\bchromebook\b/i,
    ],
  },
];

const ERROR_SIGNAL_REGEX =
  /\b(wrong|error|errata|typo|incorrect|conflict(?:s|ing)?|mismatch|mistake|outdated|discrepancy)\b/i;

function normalizeSubTag(raw: string): string | null {
  const cleaned = scrubPersonalDetails(raw)
    .toLowerCase()
    .replace(/^#/, "")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  if (cleaned.length < 2 || cleaned.includes("redacted")) return null;
  return cleaned;
}

export function classifyTopicArea(scrubbedText: string): {
  topicArea: TopicAreaId;
  matchedTag: string;
} {
  let bestArea: TopicAreaId = "tax-law-and-forms";
  let bestTag = "tax-rules-forms";
  let bestScore = 0;

  for (const rule of TOPIC_KEYWORDS) {
    let score = 0;
    for (const pattern of rule.patterns) {
      if (pattern.test(scrubbedText)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestArea = rule.area;
      bestTag = rule.subTag;
    }
  }

  return { topicArea: bestArea, matchedTag: bestTag };
}

export function analyzeTopicForSignals(topic: GroupsIoRawTopic): TopicAnalysis | null {
  const month =
    normalizeIsoMonth(topic.created) ??
    normalizeIsoMonth(topic.most_recent_message) ??
    normalizeIsoMonth(topic.updated);
  if (!month) return null;

  const rawText = `${topic.subject ?? ""} ${topic.summary ?? ""}`.trim();
  const scrubbedText = scrubPersonalDetails(rawText);
  const namedReferences = extractNamedReferences(scrubbedText);
  const { topicArea, matchedTag } = classifyTopicArea(scrubbedText);

  const subTags = new Set<string>([matchedTag]);
  if (Array.isArray(topic.hashtags)) {
    for (const item of topic.hashtags) {
      const label = typeof item === "string" ? item : item?.name ?? "";
      const normalized = normalizeSubTag(label);
      if (normalized) subTags.add(normalized);
    }
  }

  const hasPubOrFormRef = namedReferences.some(
    (ref) => ref.startsWith("Pub ") || ref.startsWith("Form ") || ref.startsWith("VTA "),
  );
  const possiblePubError = hasPubOrFormRef && ERROR_SIGNAL_REGEX.test(scrubbedText);
  const messageCount = Math.max(1, Number.isFinite(topic.num_messages) ? Number(topic.num_messages) : 1);

  return {
    month,
    topicArea,
    messageCount,
    namedReferences,
    subTags: Array.from(subTags).slice(0, 8),
    possiblePubError,
  };
}

export function aggregateTopicAnalyses(
  analyses: TopicAnalysis[],
  subgroupName = "main",
): AggregatedTopicSignal[] {
  const buckets = new Map<
    string,
    {
      month: string;
      topicArea: TopicAreaId;
      subgroupName: string;
      messagesCount: number;
      namedReferencesCount: number;
      possibleErrorsCount: number;
      tagCounts: Map<string, number>;
      refCounts: Map<string, number>;
    }
  >();

  for (const analysis of analyses) {
    const key = `${analysis.month}::${analysis.topicArea}::${subgroupName}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        month: analysis.month,
        topicArea: analysis.topicArea,
        subgroupName,
        messagesCount: 0,
        namedReferencesCount: 0,
        possibleErrorsCount: 0,
        tagCounts: new Map(),
        refCounts: new Map(),
      };
      buckets.set(key, bucket);
    }

    bucket.messagesCount += analysis.messageCount;
    bucket.namedReferencesCount += analysis.namedReferences.length;
    if (analysis.possiblePubError) {
      bucket.possibleErrorsCount += 1;
    }

    for (const tag of analysis.subTags) {
      bucket.tagCounts.set(tag, (bucket.tagCounts.get(tag) ?? 0) + 1);
    }
    for (const ref of analysis.namedReferences) {
      bucket.refCounts.set(ref, (bucket.refCounts.get(ref) ?? 0) + 1);
    }
  }

  return Array.from(buckets.values())
    .map((bucket) => ({
      month: bucket.month,
      topicArea: bucket.topicArea,
      subgroupName: bucket.subgroupName,
      messagesCount: bucket.messagesCount,
      namedReferencesCount: bucket.namedReferencesCount,
      possibleErrorsCount: bucket.possibleErrorsCount,
      topSubTags: Array.from(bucket.tagCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 6)
        .map(([tag]) => tag),
      namedReferences: Array.from(bucket.refCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 10)
        .map(([ref]) => ref),
    }))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        b.messagesCount - a.messagesCount ||
        a.topicArea.localeCompare(b.topicArea),
    );
}

async function defaultSleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchGroupsIoTopics(
  options: FetchTopicsOptions,
): Promise<FetchTopicsResult> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new GroupsIoApiError(
      401,
      "missing_api_key",
      "",
      "GROUPS_IO_API_KEY is not set. Add your personal Groups.io API key to Replit Secrets.",
    );
  }

  const origin = (options.origin ?? GROUPS_IO_DEFAULT_ORIGIN).replace(/\/$/, "");
  const limit = Math.min(Math.max(1, options.limit ?? 100), 100);
  const maxPages = Math.min(Math.max(1, options.maxPages ?? 100), 500);
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleepImpl = options.sleepImpl ?? defaultSleep;

  const topics: GroupsIoRawTopic[] = [];
  let pageToken: string | null = null;
  let pagesFetched = 0;
  let paginationComplete = false;
  let lastCursor = "";
  let totalCount: number | null = null;

  while (pagesFetched < maxPages) {
    const url = new URL(`${origin}${GROUPS_IO_GET_TOPICS_PATH}`);
    if (options.groupId) {
      url.searchParams.set("group_id", options.groupId);
    } else if (options.groupName) {
      url.searchParams.set("group_name", options.groupName);
    }
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("sort_field", "recentpostdate/sticky");
    url.searchParams.set("sort_dir", "desc");
    if (pageToken) {
      url.searchParams.set("page_token", pageToken);
    }

    let response: Response | null = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      response = await fetchImpl(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(30_000),
      });

      if (response.status === 429) {
        if (attempt === 3) {
          throw new GroupsIoApiError(
            429,
            "rate_limited",
            "",
            "Groups.io rate limited the request (HTTP 429) after retries.",
          );
        }
        const backoffMs = 500 * Math.pow(2, attempt) + Math.floor(Math.random() * 250);
        await sleepImpl(backoffMs);
        continue;
      }

      break;
    }

    if (!response) {
      throw new GroupsIoApiError(500, "network_error", "", "No response from Groups.io.");
    }

    const bodyText = await response.text();
    let payload: GroupsIoTopicListResponse | null = null;
    if (bodyText) {
      try {
        payload = JSON.parse(bodyText) as GroupsIoTopicListResponse;
      } catch {
        payload = null;
      }
    }

    if (!response.ok || payload?.object === "error") {
      const errorType = payload?.type ?? `http_${response.status}`;
      const extra = payload?.extra ?? "";
      throw new GroupsIoApiError(response.status, errorType, extra);
    }

    pagesFetched += 1;
    if (typeof payload?.total_count === "number") {
      totalCount = payload.total_count;
    }

    const pageItems = Array.isArray(payload?.data) ? payload.data : [];
    topics.push(...pageItems);

    const hasMore = Boolean(payload?.has_more);
    const nextToken =
      payload?.next_page_token !== undefined && payload?.next_page_token !== null
        ? String(payload.next_page_token)
        : "";

    if (!hasMore || !nextToken) {
      paginationComplete = true;
      break;
    }

    lastCursor = nextToken;
    pageToken = nextToken;
  }

  return {
    topics,
    pagesFetched,
    paginationComplete,
    lastCursor,
    totalCount,
  };
}

export async function syncGroupsIoTopicSignals(
  pool: NeonPool,
  options: {
    apiKey: string;
    groupName?: string;
    groupId?: string;
    subgroupName?: string;
    sourceKey?: string;
    maxPages?: number;
    suggestionThreshold?: number;
    dryRun?: boolean;
    fetchImpl?: typeof fetch;
    sleepImpl?: (ms: number) => Promise<void>;
  },
): Promise<SyncGroupsIoTopicsSummary> {
  const sourceKey = options.sourceKey ?? "groupsio-main";
  const subgroupName = options.subgroupName ?? "main";
  const suggestionThreshold = Math.max(1, options.suggestionThreshold ?? 10);
  const dryRun = Boolean(options.dryRun);

  let resolvedGroupName = options.groupName?.trim() || "";
  if (!resolvedGroupName && !options.groupId) {
    const syncRow = await pool.query<{ target_url: string }>(
      `SELECT target_url FROM sync_state WHERE source_key = $1`,
      [sourceKey],
    );
    const parsedFromDb = syncRow.rows[0]?.target_url
      ? parseGroupNameFromUrl(syncRow.rows[0].target_url)
      : null;
    if (parsedFromDb) {
      resolvedGroupName = parsedFromDb;
    }
  }

  if (!resolvedGroupName && !options.groupId) {
    throw new Error(
      `Could not determine Groups.io group name from sync_state (${sourceKey}). Pass --group-name=<name> or update sync_state.target_url.`,
    );
  }

  if (!dryRun) {
    await pool.query(
      `UPDATE sync_state
       SET last_attempt_at = now(), last_status = 'running', last_error = '', updated_at = now()
       WHERE source_key = $1`,
      [sourceKey],
    );
  }

  try {
    const fetched = await fetchGroupsIoTopics({
      apiKey: options.apiKey,
      groupName: resolvedGroupName || undefined,
      groupId: options.groupId,
      maxPages: options.maxPages,
      fetchImpl: options.fetchImpl,
      sleepImpl: options.sleepImpl,
    });

    const analyses = fetched.topics
      .map(analyzeTopicForSignals)
      .filter((item): item is TopicAnalysis => item !== null);
    const signals = aggregateTopicAnalyses(analyses, subgroupName);
    const messagesCounted = signals.reduce((sum, item) => sum + item.messagesCount, 0);

    let suggestionsUpserted = 0;

    if (!dryRun) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        for (const signal of signals) {
          await client.query(
            `INSERT INTO topic_signals (
               month, topic_area, subgroup_name, messages_count,
               named_references_count, possible_errors_count, top_sub_tags, updated_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, now())
             ON CONFLICT (month, topic_area, subgroup_name) DO UPDATE SET
               messages_count = EXCLUDED.messages_count,
               named_references_count = EXCLUDED.named_references_count,
               possible_errors_count = EXCLUDED.possible_errors_count,
               top_sub_tags = EXCLUDED.top_sub_tags,
               updated_at = now()`,
            [
              signal.month,
              signal.topicArea,
              signal.subgroupName,
              signal.messagesCount,
              signal.namedReferencesCount,
              signal.possibleErrorsCount,
              signal.topSubTags,
            ],
          );

          if (signal.messagesCount >= suggestionThreshold) {
            const existing = await client.query<{ id: string }>(
              `SELECT id FROM guide_suggestions
               WHERE month = $1 AND topic_area = $2 AND status = 'open'
               LIMIT 1`,
              [signal.month, signal.topicArea],
            );

            if (existing.rows[0]?.id) {
              await client.query(
                `UPDATE guide_suggestions
                 SET message_count = $1, top_sub_tags = $2, named_references = $3, updated_at = now()
                 WHERE id = $4`,
                [
                  signal.messagesCount,
                  signal.topSubTags,
                  signal.namedReferences,
                  existing.rows[0].id,
                ],
              );
            } else {
              await client.query(
                `INSERT INTO guide_suggestions (
                   month, topic_area, message_count, top_sub_tags, named_references, status
                 )
                 VALUES ($1, $2, $3, $4, $5, 'open')`,
                [
                  signal.month,
                  signal.topicArea,
                  signal.messagesCount,
                  signal.topSubTags,
                  signal.namedReferences,
                ],
              );
            }
            suggestionsUpserted += 1;
          }
        }

        await client.query(
          `UPDATE sync_state
           SET last_cursor = $2,
               last_success_at = now(),
               last_status = 'ok',
               last_error = '',
               updated_at = now()
           WHERE source_key = $1`,
          [sourceKey, fetched.lastCursor],
        );

        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    return {
      origin: GROUPS_IO_DEFAULT_ORIGIN,
      endpoint: GROUPS_IO_GET_TOPICS_PATH,
      groupName: resolvedGroupName || `group_id:${options.groupId}`,
      subgroupName,
      pagesFetched: fetched.pagesFetched,
      paginationComplete: fetched.paginationComplete,
      topicsRead: fetched.topics.length,
      messagesCounted,
      signalRowsUpserted: signals.length,
      suggestionsUpserted,
      dryRun,
    };
  } catch (err) {
    const safeError =
      err instanceof GroupsIoApiError
        ? `${err.errorType}${err.extra ? `: ${err.extra}` : ""}`
        : err instanceof Error
          ? err.message
          : "Unknown Groups.io sync error";

    if (!dryRun) {
      await pool
        .query(
          `UPDATE sync_state
           SET last_status = 'error', last_error = $2, updated_at = now()
           WHERE source_key = $1`,
          [sourceKey, safeError.slice(0, 400)],
        )
        .catch(() => undefined);
    }

    throw err;
  }
}
