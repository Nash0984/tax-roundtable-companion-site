import { assertOutboundHostAllowed, normalizeProviderBaseUrl } from "./llm-provider";

/**
 * Vendor-neutral embedding provider for pgvector retrieval and backfill.
 *
 * Uses direct vendor API keys (portable across Cloud Run, Replit, or any Node host):
 * - OPENAI_API_KEY -> OpenAI text-embedding-3-small (dimensions: 768, column: embedding)
 * - GEMINI_API_KEY -> Google Gemini:
 *     - gemini-embedding-001 (default; outputDimensionality: 768, column: embedding)
 *     - gemini-embedding-2   (multimodal; outputDimensionality: 1536, column: embedding_v2)
 *
 * Optional overrides:
 * - EMBEDDING_PROVIDER ("openai" | "gemini")
 * - EMBEDDING_MODEL
 */

export const RAG_EMBEDDING_DIMENSIONS = 768;
export const RAG_EMBEDDING_V2_DIMENSIONS = 1536;

export type EmbeddingProviderName = "openai" | "gemini";
export type RagVectorColumn = "embedding" | "embedding_v2";

export interface MultimodalPart {
  mimeType: string;
  base64Data: string;
}

export interface EmbeddingProviderConfig {
  provider: EmbeddingProviderName;
  model: string;
  id: string;
  dimensions: number;
  vectorColumn: RagVectorColumn;
  embed(texts: string[], taskType?: "query" | "document"): Promise<number[][]>;
  embedMultimodal?(parts: MultimodalPart[], caption?: string): Promise<number[]>;
}

const DEFAULT_OPENAI_EMBEDDING_MODEL = "text-embedding-3-small";
const DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
const OPENAI_BASE_URL = "https://api.openai.com/v1";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

const EMBEDDING_REQUEST_TIMEOUT_MS = 30_000;
const GEMINI_V2_MAX_CONCURRENCY = 5;

export function isGeminiEmbedding2Model(model: string): boolean {
  return model.toLowerCase().includes("gemini-embedding-2");
}

function formatGemini2Text(text: string, taskType: "query" | "document"): string {
  const trimmed = text.trim();
  if (taskType === "query") {
    return trimmed.startsWith("task:") ? trimmed : `task: question answering | query: ${trimmed}`;
  }
  return trimmed.startsWith("title:") ? trimmed : `title: IRS guidance | text: ${trimmed}`;
}

function validateEmbeddingVector(
  vector: unknown,
  label: string,
  expectedDimensions: number = RAG_EMBEDDING_DIMENSIONS,
): number[] {
  if (!Array.isArray(vector) || vector.length !== expectedDimensions) {
    throw new Error(
      `${label} returned an invalid embedding length (expected ${expectedDimensions}, got ${Array.isArray(vector) ? vector.length : typeof vector}).`,
    );
  }
  const normalized: number[] = new Array(expectedDimensions);
  for (let i = 0; i < expectedDimensions; i++) {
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

export function formatPgVector(
  vector: number[],
  expectedDimensions: number = RAG_EMBEDDING_DIMENSIONS,
): string {
  const checked = validateEmbeddingVector(vector, "pgvector", expectedDimensions);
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
    vectorColumn: "embedding",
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
        validateEmbeddingVector(item.embedding, `OpenAI embedding[${idx}]`, RAG_EMBEDDING_DIMENSIONS),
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

  const isV2 = isGeminiEmbedding2Model(model);
  const dimensions = isV2 ? RAG_EMBEDDING_V2_DIMENSIONS : RAG_EMBEDDING_DIMENSIONS;
  const vectorColumn: RagVectorColumn = isV2 ? "embedding_v2" : "embedding";
  const modelPath = model.startsWith("models/") ? model : `models/${model}`;

  async function embedSingleV2(parts: Array<Record<string, unknown>>, label: string): Promise<number[]> {
    const url = `${baseUrl}/${modelPath}:embedContent`;
    assertOutboundHostAllowed(url, allowedHosts);
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model: modelPath,
        content: { parts },
        outputDimensionality: dimensions,
      }),
      signal: AbortSignal.timeout(EMBEDDING_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Gemini embeddings returned HTTP ${res.status}: ${body.slice(0, 240)}`);
    }
    const data = (await res.json()) as { embedding?: { values?: unknown } };
    // API-requested gemini-embedding-2 dimensions are already unit-normalized.
    return validateEmbeddingVector(data.embedding?.values, label, dimensions);
  }

  return {
    provider: "gemini",
    model,
    id: `gemini:${model}`,
    dimensions,
    vectorColumn,
    async embed(texts: string[], taskType: "query" | "document" = "document"): Promise<number[][]> {
      if (texts.length === 0) return [];

      if (isV2) {
        // gemini-embedding-2 aggregates multiple supplied inputs into a single embedding,
        // so embed each chunk individually with bounded concurrency.
        const maxBatchSize = 100;
        const batch = texts.slice(0, maxBatchSize);
        const results: number[][] = new Array(batch.length);
        let cursor = 0;
        const workerCount = Math.min(GEMINI_V2_MAX_CONCURRENCY, batch.length);
        const workers: Array<Promise<void>> = [];
        for (let w = 0; w < workerCount; w++) {
          workers.push(
            (async () => {
              for (let step = 0; step < maxBatchSize; step++) {
                const idx = cursor++;
                if (idx >= batch.length) break;
                const formatted = formatGemini2Text(batch[idx]!, taskType);
                results[idx] = await embedSingleV2(
                  [{ text: formatted }],
                  `Gemini embedding[${idx}]`,
                );
              }
            })(),
          );
        }
        await Promise.all(workers);
        return results;
      }

      const geminiTaskType = taskType === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";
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
        l2NormalizeEmbedding(
          validateEmbeddingVector(item.values, `Gemini embedding[${idx}]`, RAG_EMBEDDING_DIMENSIONS),
        ),
      );
    },
    ...(isV2
      ? {
          async embedMultimodal(parts: MultimodalPart[], caption?: string): Promise<number[]> {
            const payloadParts: Array<Record<string, unknown>> = [];
            if (caption && caption.trim()) {
              payloadParts.push({ text: formatGemini2Text(caption, "document") });
            }
            for (const part of parts) {
              payloadParts.push({
                inlineData: {
                  mimeType: part.mimeType,
                  data: part.base64Data,
                },
              });
            }
            if (payloadParts.length === 0) {
              throw new Error("embedMultimodal requires at least one part or caption.");
            }
            return embedSingleV2(payloadParts, "Gemini multimodal embedding");
          },
        }
      : {}),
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
