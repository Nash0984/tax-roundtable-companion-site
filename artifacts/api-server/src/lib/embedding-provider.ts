import { assertOutboundHostAllowed, normalizeProviderBaseUrl } from "./llm-provider";

/**
 * Vendor-neutral 768-dimension embedding provider for pgvector retrieval and backfill.
 *
 * Uses direct vendor API keys (portable across Replit, Cloud Run, or any Node host):
 * - OPENAI_API_KEY -> OpenAI text-embedding-3-small (dimensions: 768)
 * - GEMINI_API_KEY -> Google Gemini gemini-embedding-001 (outputDimensionality: 768)
 *
 * Optional overrides:
 * - EMBEDDING_PROVIDER ("openai" | "gemini")
 * - EMBEDDING_MODEL
 */

export const RAG_EMBEDDING_DIMENSIONS = 768;

export type EmbeddingProviderName = "openai" | "gemini";

export interface EmbeddingProviderConfig {
  provider: EmbeddingProviderName;
  model: string;
  id: string;
  dimensions: number;
  embed(texts: string[], taskType?: "query" | "document"): Promise<number[][]>;
}

const DEFAULT_OPENAI_EMBEDDING_MODEL = "text-embedding-3-small";
const DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
const OPENAI_BASE_URL = "https://api.openai.com/v1";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

const EMBEDDING_REQUEST_TIMEOUT_MS = 30_000;

function validateEmbeddingVector(vector: unknown, label: string): number[] {
  if (!Array.isArray(vector) || vector.length !== RAG_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `${label} returned an invalid embedding length (expected ${RAG_EMBEDDING_DIMENSIONS}, got ${Array.isArray(vector) ? vector.length : typeof vector}).`,
    );
  }
  const normalized: number[] = new Array(RAG_EMBEDDING_DIMENSIONS);
  for (let i = 0; i < RAG_EMBEDDING_DIMENSIONS; i++) {
    const value = Number(vector[i]);
    if (!Number.isFinite(value)) {
      throw new Error(`${label} returned a non-finite embedding value at index ${i}.`);
    }
    normalized[i] = value;
  }
  return normalized;
}

export function l2NormalizeEmbedding(vector: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i]!;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm <= 0) {
    return vector;
  }
  return vector.map((v) => v / norm);
}

export function formatPgVector(vector: number[]): string {
  const checked = validateEmbeddingVector(vector, "pgvector");
  return `[${checked.join(",")}]`;
}

function buildOpenAiEmbeddingProvider(
  apiKey: string,
  model: string,
  baseUrlOverride?: string,
): EmbeddingProviderConfig {
  const baseUrl = normalizeProviderBaseUrl(baseUrlOverride || OPENAI_BASE_URL);
  const allowedHosts = ["api.openai.com"];
  if (baseUrlOverride) {
    allowedHosts.push(new URL(baseUrl).hostname);
  }
  assertOutboundHostAllowed(baseUrl, allowedHosts);

  return {
    provider: "openai",
    model,
    id: `openai:${model}`,
    dimensions: RAG_EMBEDDING_DIMENSIONS,
    async embed(texts: string[]): Promise<number[][]> {
      if (texts.length === 0) return [];
      const url = `${baseUrl}/embeddings`;
      assertOutboundHostAllowed(url, allowedHosts);
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          input: texts,
          dimensions: RAG_EMBEDDING_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(EMBEDDING_REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`OpenAI embeddings returned HTTP ${res.status}: ${body.slice(0, 240)}`);
      }
      const data = (await res.json()) as {
        data?: Array<{ index?: number; embedding?: unknown }>;
      };
      const items = Array.isArray(data.data) ? data.data : [];
      if (items.length !== texts.length) {
        throw new Error(
          `OpenAI embeddings returned ${items.length} vectors for ${texts.length} inputs.`,
        );
      }
      const ordered = [...items].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      return ordered.map((item, idx) =>
        validateEmbeddingVector(item.embedding, `OpenAI embedding[${idx}]`),
      );
    },
  };
}

function buildGeminiEmbeddingProvider(
  apiKey: string,
  model: string,
  baseUrlOverride?: string,
): EmbeddingProviderConfig {
  const baseUrl = normalizeProviderBaseUrl(baseUrlOverride || GEMINI_BASE_URL);
  const allowedHosts = ["generativelanguage.googleapis.com"];
  if (baseUrlOverride) {
    allowedHosts.push(new URL(baseUrl).hostname);
  }
  assertOutboundHostAllowed(baseUrl, allowedHosts);

  return {
    provider: "gemini",
    model,
    id: `gemini:${model}`,
    dimensions: RAG_EMBEDDING_DIMENSIONS,
    async embed(texts: string[], taskType: "query" | "document" = "document"): Promise<number[][]> {
      if (texts.length === 0) return [];
      const geminiTaskType = taskType === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";
      const modelPath = model.startsWith("models/") ? model : `models/${model}`;
      const url = `${baseUrl}/${modelPath}:batchEmbedContents`;
      assertOutboundHostAllowed(url, allowedHosts);

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: modelPath,
            content: { parts: [{ text }] },
            taskType: geminiTaskType,
            outputDimensionality: RAG_EMBEDDING_DIMENSIONS,
          })),
        }),
        signal: AbortSignal.timeout(EMBEDDING_REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Gemini embeddings returned HTTP ${res.status}: ${body.slice(0, 240)}`);
      }
      const data = (await res.json()) as {
        embeddings?: Array<{ values?: unknown }>;
      };
      const items = Array.isArray(data.embeddings) ? data.embeddings : [];
      if (items.length !== texts.length) {
        throw new Error(
          `Gemini embeddings returned ${items.length} vectors for ${texts.length} inputs.`,
        );
      }
      return items.map((item, idx) =>
        l2NormalizeEmbedding(validateEmbeddingVector(item.values, `Gemini embedding[${idx}]`)),
      );
    },
  };
}

export function resolveConfiguredEmbeddingProvider(
  env: NodeJS.ProcessEnv = process.env,
): EmbeddingProviderConfig | null {
  const preferred = env["EMBEDDING_PROVIDER"]?.trim().toLowerCase() as
    | EmbeddingProviderName
    | undefined;
  const modelOverride = env["EMBEDDING_MODEL"]?.trim();
  const openaiKey = env["OPENAI_API_KEY"]?.trim();
  const geminiKey = env["GEMINI_API_KEY"]?.trim();

  if (preferred === "openai") {
    return openaiKey
      ? buildOpenAiEmbeddingProvider(
          openaiKey,
          modelOverride || DEFAULT_OPENAI_EMBEDDING_MODEL,
          env["OPENAI_BASE_URL"]?.trim(),
        )
      : null;
  }

  if (preferred === "gemini") {
    return geminiKey
      ? buildGeminiEmbeddingProvider(
          geminiKey,
          modelOverride || DEFAULT_GEMINI_EMBEDDING_MODEL,
          env["GEMINI_BASE_URL"]?.trim(),
        )
      : null;
  }

  if (openaiKey) {
    return buildOpenAiEmbeddingProvider(
      openaiKey,
      modelOverride || DEFAULT_OPENAI_EMBEDDING_MODEL,
      env["OPENAI_BASE_URL"]?.trim(),
    );
  }

  if (geminiKey) {
    return buildGeminiEmbeddingProvider(
      geminiKey,
      modelOverride || DEFAULT_GEMINI_EMBEDDING_MODEL,
      env["GEMINI_BASE_URL"]?.trim(),
    );
  }

  return null;
}
