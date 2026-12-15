/**
 * Provider-neutral, fixed-dimension (768) embedding adapter.
 *
 * Contract:
 * - Fixed 768-dimension vector contract matching `rag_chunks.embedding vector(768)`.
 * - Fail-closed validation: rejects empty, wrong-dimension, non-finite, or all-zero vectors.
 * - Supports `openai`, `gemini`, and `openai-compatible` providers with explicit model
 *   resolution (no silent defaults for `openai-compatible`).
 * - SSRF-protected outbound host allowlist reusing `llm-provider.ts` boundary checks.
 */

import { assertOutboundHostAllowed, normalizeProviderBaseUrl } from "./llm-provider";

export const EMBEDDING_DIMENSIONS = 768;

export const SUPPORTED_EMBEDDING_PROVIDERS = [
  "openai",
  "gemini",
  "openai-compatible",
] as const;

export type EmbeddingProviderName = (typeof SUPPORTED_EMBEDDING_PROVIDERS)[number];

export const DEFAULT_EMBEDDING_MODELS: Partial<Record<EmbeddingProviderName, string>> = {
  openai: "text-embedding-3-small",
  gemini: "gemini-embedding-001",
};

const DEFAULT_EMBEDDING_BASE_URLS: Partial<Record<EmbeddingProviderName, string>> = {
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com",
};

export interface EmbeddingProvider {
  readonly id: string;
  readonly provider: EmbeddingProviderName;
  readonly model: string;
  readonly dimensions: number;
  configured(): boolean;
  embed(text: string): Promise<number[]>;
}

export interface EmbeddingProviderOptions {
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
  allowedHosts?: readonly string[];
}

export function assertEmbeddingDimensions(vector: readonly number[]): void {
  if (!Array.isArray(vector) || vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Embedding vector length ${Array.isArray(vector) ? vector.length : "invalid"} does not match required ${EMBEDDING_DIMENSIONS} dimensions`,
    );
  }
  let hasNonZero = false;
  for (const value of vector) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error("Embedding vector contains non-finite values");
    }
    if (value !== 0) {
      hasNonZero = true;
    }
  }
  if (!hasNonZero) {
    throw new Error("Embedding provider returned an all-zero vector");
  }
}

export function formatPgVectorLiteral(vector: readonly number[]): string {
  assertEmbeddingDimensions(vector);
  return `[${vector.join(",")}]`;
}

interface EmbeddingProviderSpec {
  keyEnvNames: readonly string[];
  defaultBase?: string;
  endpoint(base: string, model: string): string;
  headers(key: string): Record<string, string>;
  body(model: string, text: string): unknown;
  extractVector(response: unknown): number[];
}

const EMBEDDING_SPECS: Record<EmbeddingProviderName, EmbeddingProviderSpec> = {
  openai: {
    keyEnvNames: ["EMBED_API_KEY", "OPENAI_API_KEY"],
    defaultBase: DEFAULT_EMBEDDING_BASE_URLS.openai,
    endpoint: (base) => `${base}/embeddings`,
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    body: (model, text) => ({
      model,
      input: text,
      dimensions: EMBEDDING_DIMENSIONS,
    }),
    extractVector: (response) => {
      const vec = (response as { data?: { embedding?: unknown }[] }).data?.[0]?.embedding;
      return Array.isArray(vec) ? (vec as number[]) : [];
    },
  },
  gemini: {
    keyEnvNames: ["EMBED_API_KEY", "GEMINI_API_KEY"],
    defaultBase: DEFAULT_EMBEDDING_BASE_URLS.gemini,
    endpoint: (base, model) =>
      `${base}/v1beta/models/${encodeURIComponent(model)}:embedContent`,
    headers: (key) => ({ "x-goog-api-key": key }),
    body: (_model, text) => ({
      content: { parts: [{ text }] },
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
    extractVector: (response) => {
      const vec = (response as { embedding?: { values?: unknown } }).embedding?.values;
      return Array.isArray(vec) ? (vec as number[]) : [];
    },
  },
  "openai-compatible": {
    keyEnvNames: ["EMBED_API_KEY", "OPENAI_COMPATIBLE_API_KEY"],
    endpoint: (base) => `${base}/embeddings`,
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    body: (model, text) => ({
      model,
      input: [text],
      dimensions: EMBEDDING_DIMENSIONS,
    }),
    extractVector: (response) => {
      const vec = (response as { data?: { embedding?: unknown }[] }).data?.[0]?.embedding;
      return Array.isArray(vec) ? (vec as number[]) : [];
    },
  },
};

class HostedEmbeddingProvider implements EmbeddingProvider {
  readonly id: string;
  readonly provider: EmbeddingProviderName;
  readonly model: string;
  readonly dimensions = EMBEDDING_DIMENSIONS;
  private readonly spec: EmbeddingProviderSpec;

  constructor(
    name: EmbeddingProviderName,
    private readonly options: EmbeddingProviderOptions,
  ) {
    this.provider = name;
    this.spec = EMBEDDING_SPECS[name];
    const resolvedModel = options.model?.trim() || DEFAULT_EMBEDDING_MODELS[name] || "";
    if (!resolvedModel) {
      throw new Error(`Explicit embedding model is required for provider ${name}`);
    }
    this.model = resolvedModel;
    this.id = `${name}:${this.model}`;
  }

  private resolveKey(): string | undefined {
    const explicit = this.options.apiKey?.trim();
    if (explicit) return explicit;
    for (const envName of this.spec.keyEnvNames) {
      const value = process.env[envName]?.trim();
      if (value) return value;
    }
    return undefined;
  }

  private resolveBaseUrl(): string | undefined {
    return this.options.baseUrl?.trim() || this.spec.defaultBase;
  }

  configured(): boolean {
    return Boolean(this.resolveKey() && this.resolveBaseUrl());
  }

  async embed(text: string): Promise<number[]> {
    const cleaned = text.trim().slice(0, 8000);
    if (!cleaned) {
      throw new Error("Cannot embed empty text");
    }
    const apiKey = this.resolveKey();
    if (!apiKey) {
      throw new Error(`Embedding API key is not configured for provider ${this.provider}`);
    }
    const rawBase = this.resolveBaseUrl();
    if (!rawBase) {
      throw new Error(`Embedding base URL is required for provider ${this.provider}`);
    }

    const base = normalizeProviderBaseUrl(rawBase);
    const url = this.spec.endpoint(base, this.model);
    const defaultHosts = Object.values(DEFAULT_EMBEDDING_BASE_URLS)
      .filter((entry): entry is string => Boolean(entry))
      .map((entry) => new URL(entry).hostname);
    const allowedHosts = [...defaultHosts, ...(this.options.allowedHosts ?? [])];
    assertOutboundHostAllowed(url, allowedHosts);

    const response = await (this.options.fetchFn ?? fetch)(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...this.spec.headers(apiKey),
      },
      body: JSON.stringify(this.spec.body(this.model, cleaned)),
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      throw new Error(`Embedding provider ${this.provider} returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    const vector = this.spec.extractVector(payload);
    assertEmbeddingDimensions(vector);
    return vector;
  }
}

export function createEmbeddingProvider(
  name: EmbeddingProviderName,
  options: EmbeddingProviderOptions = {},
): EmbeddingProvider {
  return new HostedEmbeddingProvider(name, options);
}

function parseAllowedHostsEnv(): string[] {
  return (process.env["EMBED_ALLOWED_HOSTS"] ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function isSupportedEmbeddingProvider(value: string): value is EmbeddingProviderName {
  return (SUPPORTED_EMBEDDING_PROVIDERS as readonly string[]).includes(value);
}

/**
 * Resolves the configured embedding provider from trusted server environment variables.
 * Returns null when no embedding credential is configured.
 * Enforces EMBED_DIMENSIONS === 768 when explicitly set.
 */
export function resolveConfiguredEmbeddingProvider(): EmbeddingProvider | null {
  const configuredDims = process.env["EMBED_DIMENSIONS"]?.trim();
  if (configuredDims && Number(configuredDims) !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `EMBED_DIMENSIONS must be ${EMBEDDING_DIMENSIONS} to match rag_chunks.embedding vector(${EMBEDDING_DIMENSIONS})`,
    );
  }

  const extraAllowedHosts = parseAllowedHostsEnv();
  const explicitProvider = process.env["EMBED_PROVIDER"]?.trim().toLowerCase();
  const explicitModel = process.env["EMBED_MODEL"]?.trim() || undefined;
  const explicitBaseUrl = process.env["EMBED_BASE_URL"]?.trim() || undefined;

  if (explicitProvider) {
    if (!isSupportedEmbeddingProvider(explicitProvider)) {
      return null;
    }
    const allowedHosts = [...extraAllowedHosts];
    if (explicitBaseUrl) {
      try {
        allowedHosts.push(new URL(explicitBaseUrl).hostname);
      } catch {
        return null;
      }
    }
    try {
      const provider = createEmbeddingProvider(explicitProvider, {
        model: explicitModel,
        baseUrl: explicitBaseUrl,
        allowedHosts,
      });
      return provider.configured() ? provider : null;
    } catch {
      return null;
    }
  }

  if (process.env["OPENAI_API_KEY"]?.trim()) {
    return createEmbeddingProvider("openai", {
      model: explicitModel,
      allowedHosts: extraAllowedHosts,
    });
  }
  if (process.env["GEMINI_API_KEY"]?.trim()) {
    return createEmbeddingProvider("gemini", {
      model: explicitModel,
      allowedHosts: extraAllowedHosts,
    });
  }
  if (process.env["EMBED_API_KEY"]?.trim() && explicitBaseUrl && explicitModel) {
    try {
      const host = new URL(explicitBaseUrl).hostname;
      return createEmbeddingProvider("openai-compatible", {
        model: explicitModel,
        baseUrl: explicitBaseUrl,
        allowedHosts: [...extraAllowedHosts, host],
      });
    } catch {
      return null;
    }
  }

  return null;
}
