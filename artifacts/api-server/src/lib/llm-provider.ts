/**
 * Provider-neutral, server-side LLM adapter following the shared adapter pattern
 * (anthropic, openai, gemini, openai-compatible).
 *
 * Security boundaries:
 * - Credentials and base URLs are read only from trusted server environment/secrets,
 *   never from browser or API request payloads.
 * - Outbound URLs are validated against an explicit host allowlist (SSRF protection).
 * - The adapter has no tool access, no database access, and never logs prompts or keys.
 */

import { GoogleGenAI, type ThinkingLevel } from "@google/genai";

export const SUPPORTED_LLM_PROVIDERS = [
  "anthropic",
  "openai",
  "gemini",
  "openai-compatible",
] as const;

export type LlmProviderName = (typeof SUPPORTED_LLM_PROVIDERS)[number];

export const DEFAULT_LLM_MODELS: Record<LlmProviderName, string> = {
  anthropic: "claude-haiku-5-5",
  openai: "gpt-6-luna",
  gemini: "gemini-4-hydrogen",
  "openai-compatible": "default",
};

const DEFAULT_BASE_URLS: Partial<Record<LlmProviderName, string>> = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com",
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface LlmRequest {
  system: string;
  user: string;
  maxOutputTokens?: number;
  temperature?: number;
  /** Told why the model stopped, such as "RECITATION" or "MAX_TOKENS". Gemini only. */
  onStop?: (reason: string) => void;
}

export interface LlmProvider {
  readonly id: string;
  readonly provider: LlmProviderName;
  readonly model: string;
  configured(): boolean;
  generate(request: LlmRequest): Promise<string>;
  generateStream(
    request: LlmRequest,
    onDelta: (chunk: string) => void,
    signal?: AbortSignal,
  ): Promise<string>;
}

export interface LlmProviderOptions {
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
  allowedHosts?: readonly string[];
}

interface ProviderSpec {
  keyName: string;
  defaultBase?: string;
  endpoint(base: string, model: string): string;
  streamEndpoint(base: string, model: string): string;
  headers(key: string): Record<string, string>;
  body(model: string, request: LlmRequest, stream?: boolean): unknown;
  extractText(response: unknown): string;
  extractStreamDelta(event: unknown): string;
}

/** Why Gemini stopped writing, or why it refused the request. */
function reportStop(request: LlmRequest, response: unknown): void {
  const { candidates, promptFeedback } = (response ?? {}) as {
    candidates?: { finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  const reason = candidates?.[0]?.finishReason ?? promptFeedback?.blockReason;
  if (reason) request.onStop?.(reason);
}

// Gemini 3 and later think before writing, and the thinking counts against the output limit.
const GEMINI_THINKING_MODEL = /^gemini-(?:[34]\b|[34][.-]|helium)/;
const THINKING_LEVELS = ["LOW", "MEDIUM", "HIGH", "XHIGH"];
const THINKING_OUTPUT_TOKENS = 65_536;

/**
 * Output limit and thinking level for Gemini, both Google's defaults for these models.
 * At "low" the assistant changed quotes and dropped labels: 14 of 28 evaluation
 * questions passed, against 17 or 18 at "high". LLM_THINKING_LEVEL overrides it.
 */
function geminiLimits(model: string, request: LlmRequest) {
  if (!GEMINI_THINKING_MODEL.test(model)) return { maxOutputTokens: request.maxOutputTokens ?? 1200 };
  const wanted = process.env["LLM_THINKING_LEVEL"]?.trim().toUpperCase() ?? "";
  const thinkingLevel = (THINKING_LEVELS.includes(wanted) ? wanted : "HIGH") as ThinkingLevel;
  return { maxOutputTokens: THINKING_OUTPUT_TOKENS, thinkingConfig: { thinkingLevel } };
}

/** How long one reply may take. Thinking at "high" needs more than the usual 30 seconds. */
export function generationTimeoutMs(model: string): number {
  return GEMINI_THINKING_MODEL.test(model) ? 60_000 : 30_000;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function validateRequest(request: LlmRequest): void {
  if (
    !request ||
    typeof request.system !== "string" ||
    typeof request.user !== "string" ||
    request.system.length === 0 ||
    request.user.length === 0 ||
    request.system.length > 100_000 ||
    request.user.length > 500_000 ||
    (request.maxOutputTokens !== undefined &&
      (!Number.isInteger(request.maxOutputTokens) ||
        request.maxOutputTokens < 1 ||
        request.maxOutputTokens > 8192)) ||
    (request.temperature !== undefined &&
      (!Number.isFinite(request.temperature) ||
        request.temperature < 0 ||
        request.temperature > 2))
  ) {
    throw new Error("Invalid LLM request payload");
  }
}

export function normalizeProviderBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid LLM provider base URL");
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)))
  ) {
    throw new Error("LLM provider base URL must use HTTPS (or localhost for local models)");
  }
  let href = url.href;
  while (href.endsWith("/")) {
    href = href.slice(0, -1);
  }
  return href;
}

function isBlockedPrivateIp(hostname: string): boolean {
  if (LOCAL_HOSTS.has(hostname)) return false;
  if (/^169\.254\./.test(hostname)) return true;
  if (/^10\./.test(hostname)) return true;
  if (/^192\.168\./.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true;
  if (/^0\./.test(hostname)) return true;
  return false;
}

export function assertOutboundHostAllowed(
  targetUrl: string,
  allowedHosts: readonly string[],
): void {
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    throw new Error("Invalid outbound URL");
  }
  const host = parsed.hostname.toLowerCase();
  if (isBlockedPrivateIp(host)) {
    throw new Error(`Outbound host ${host} is blocked`);
  }
  const normalizedAllowlist = new Set(
    allowedHosts.map((entry) => entry.trim().toLowerCase()).filter(Boolean),
  );
  if (!normalizedAllowlist.has(host)) {
    throw new Error(`Outbound host ${host} is not in the approved provider allowlist`);
  }
}

const PROVIDER_SPECS: Record<LlmProviderName, ProviderSpec> = {
  anthropic: {
    keyName: "ANTHROPIC_API_KEY",
    defaultBase: DEFAULT_BASE_URLS.anthropic,
    endpoint: (base) => `${base}/v1/messages`,
    streamEndpoint: (base) => `${base}/v1/messages`,
    headers: (key) => ({
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    }),
    // Anthropic 5.5 models reject explicit temperature/top_p parameters.
    body: (model, r, stream) => ({
      model,
      max_tokens: r.maxOutputTokens ?? 1200,
      system: r.system,
      messages: [{ role: "user", content: r.user }],
      ...(stream ? { stream: true } : {}),
    }),
    extractText: (response) =>
      ((response as { content?: { type: string; text?: string }[] }).content ?? [])
        .filter((part) => part.type === "text" && typeof part.text === "string")
        .map((part) => part.text ?? "")
        .join(""),
    extractStreamDelta: (event) => {
      const e = event as { type?: string; delta?: { type?: string; text?: string } };
      return e.type === "content_block_delta" && e.delta?.type === "text_delta"
        ? asString(e.delta.text)
        : "";
    },
  },
  openai: {
    keyName: "OPENAI_API_KEY",
    defaultBase: DEFAULT_BASE_URLS.openai,
    endpoint: (base) => `${base}/chat/completions`,
    streamEndpoint: (base) => `${base}/chat/completions`,
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    body: (model, r, stream) => ({
      model,
      temperature: r.temperature ?? 0,
      max_completion_tokens: r.maxOutputTokens ?? 1200,
      messages: [
        { role: "system", content: r.system },
        { role: "user", content: r.user },
      ],
      ...(stream ? { stream: true } : {}),
    }),
    extractText: (response) =>
      asString(
        (response as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]
          ?.message?.content,
      ),
    extractStreamDelta: (event) =>
      asString(
        (event as { choices?: { delta?: { content?: unknown } }[] }).choices?.[0]?.delta?.content,
      ),
  },
  gemini: {
    keyName: "GEMINI_API_KEY",
    defaultBase: DEFAULT_BASE_URLS.gemini,
    endpoint: (base, model) =>
      `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    streamEndpoint: (base, model) =>
      `${base}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    headers: (key) => ({ "x-goog-api-key": key }),
    body: (model, r) => ({
      systemInstruction: { parts: [{ text: r.system }] },
      contents: [{ role: "user", parts: [{ text: r.user }] }],
      generationConfig: {
        temperature: r.temperature ?? 0,
        ...geminiLimits(model, r),
      },
    }),
    extractText: (response) =>
      (
        (
          response as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          }
        ).candidates?.[0]?.content?.parts ?? []
      )
        .map((part) => part.text ?? "")
        .join(""),
    extractStreamDelta: (event) =>
      (
        (
          event as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          }
        ).candidates?.[0]?.content?.parts ?? []
      )
        .map((part) => part.text ?? "")
        .join(""),
  },
  "openai-compatible": {
    keyName: "OPENAI_COMPATIBLE_API_KEY",
    endpoint: (base) => `${base}/chat/completions`,
    streamEndpoint: (base) => `${base}/chat/completions`,
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    body: (model, r, stream) => ({
      model,
      temperature: r.temperature ?? 0,
      max_tokens: r.maxOutputTokens ?? 1200,
      messages: [
        { role: "system", content: r.system },
        { role: "user", content: r.user },
      ],
      ...(stream ? { stream: true } : {}),
    }),
    extractText: (response) =>
      asString(
        (response as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]
          ?.message?.content,
      ),
    extractStreamDelta: (event) =>
      asString(
        (event as { choices?: { delta?: { content?: unknown } }[] }).choices?.[0]?.delta?.content,
      ),
  },
};

class HostedLlmProvider implements LlmProvider {
  readonly id: string;
  readonly provider: LlmProviderName;
  readonly model: string;
  private readonly spec: ProviderSpec;

  constructor(
    name: LlmProviderName,
    private readonly options: LlmProviderOptions,
  ) {
    this.provider = name;
    this.spec = PROVIDER_SPECS[name];
    this.model = options.model?.trim() || DEFAULT_LLM_MODELS[name];
    this.id = `${name}:${this.model}`;
  }

  private resolveKey(): string | undefined {
    const explicit = this.options.apiKey?.trim();
    if (explicit) return explicit;
    return process.env[this.spec.keyName]?.trim() || undefined;
  }

  private resolveBaseUrl(): string | undefined {
    return this.options.baseUrl?.trim() || this.spec.defaultBase;
  }

  configured(): boolean {
    return Boolean(this.resolveKey() && this.resolveBaseUrl());
  }

  async generate(request: LlmRequest): Promise<string> {
    const apiKey = this.resolveKey();
    if (!apiKey) {
      throw new Error(`${this.spec.keyName} is not configured`);
    }
    const rawBase = this.resolveBaseUrl();
    if (!rawBase) {
      throw new Error(`Base URL is required for provider ${this.provider}`);
    }
    validateRequest(request);

    const base = normalizeProviderBaseUrl(rawBase);
    const url = this.spec.endpoint(base, this.model);
    const defaultHosts = Object.values(DEFAULT_BASE_URLS)
      .filter((entry): entry is string => Boolean(entry))
      .map((entry) => new URL(entry).hostname);
    const allowedHosts = [...defaultHosts, ...(this.options.allowedHosts ?? [])];
    assertOutboundHostAllowed(url, allowedHosts);

    if (this.provider === "gemini" && !this.options.fetchFn) {
      const ai = new GoogleGenAI({ apiKey, httpOptions: { baseUrl: base } });
      const res = await ai.models.generateContent({
        model: this.model,
        contents: request.user,
        config: {
          systemInstruction: request.system,
          temperature: request.temperature ?? 0,
          ...geminiLimits(this.model, request),
          abortSignal: AbortSignal.timeout(generationTimeoutMs(this.model)),
        },
      });
      reportStop(request, res);
      const text = (res.text ?? "").trim();
      if (text.length > 1_000_000) {
        throw new Error(`${this.provider} response exceeded the size limit`);
      }
      return text;
    }

    const response = await (this.options.fetchFn ?? fetch)(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...this.spec.headers(apiKey),
      },
      body: JSON.stringify(this.spec.body(this.model, request)),
      signal: AbortSignal.timeout(generationTimeoutMs(this.model)),
    });

    if (!response.ok) {
      throw new Error(`${this.provider} returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (this.provider === "gemini") reportStop(request, payload);
    const text = this.spec.extractText(payload).trim();
    if (text.length > 1_000_000) {
      throw new Error(`${this.provider} response exceeded the size limit`);
    }
    return text;
  }

  async generateStream(
    request: LlmRequest,
    onDelta: (chunk: string) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    const apiKey = this.resolveKey();
    if (!apiKey) {
      throw new Error(`${this.spec.keyName} is not configured`);
    }
    const rawBase = this.resolveBaseUrl();
    if (!rawBase) {
      throw new Error(`Base URL is required for provider ${this.provider}`);
    }
    validateRequest(request);

    const base = normalizeProviderBaseUrl(rawBase);
    const url = this.spec.streamEndpoint(base, this.model);
    const defaultHosts = Object.values(DEFAULT_BASE_URLS)
      .filter((entry): entry is string => Boolean(entry))
      .map((entry) => new URL(entry).hostname);
    const allowedHosts = [...defaultHosts, ...(this.options.allowedHosts ?? [])];
    assertOutboundHostAllowed(url, allowedHosts);

    const timeoutSignal = AbortSignal.timeout(Math.max(45_000, generationTimeoutMs(this.model)));
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    if (this.provider === "gemini" && !this.options.fetchFn) {
      const ai = new GoogleGenAI({ apiKey, httpOptions: { baseUrl: base } });
      const stream = await ai.models.generateContentStream({
        model: this.model,
        contents: request.user,
        config: {
          systemInstruction: request.system,
          temperature: request.temperature ?? 0,
          ...geminiLimits(this.model, request),
          abortSignal: combinedSignal,
        },
      });
      let fullText = "";
      for await (const chunk of stream) {
        reportStop(request, chunk);
        const delta = chunk.text ?? "";
        if (delta) {
          fullText += delta;
          if (fullText.length > 1_000_000) {
            throw new Error(`${this.provider} response exceeded the size limit`);
          }
          onDelta(delta);
        }
      }
      return fullText.trim();
    }

    const response = await (this.options.fetchFn ?? fetch)(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        ...this.spec.headers(apiKey),
      },
      body: JSON.stringify(this.spec.body(this.model, request, true)),
      signal: combinedSignal,
    });

    if (!response.ok) {
      throw new Error(`${this.provider} returned HTTP ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!response.body || !contentType.includes("text/event-stream")) {
      const payload = await response.json();
      if (this.provider === "gemini") reportStop(request, payload);
      const text = this.spec.extractText(payload).trim();
      if (text) onDelta(text);
      return text;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";

    const handleLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) return;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") return;
      try {
        const parsed = JSON.parse(dataStr);
        if (this.provider === "gemini") reportStop(request, parsed);
        const delta = this.spec.extractStreamDelta(parsed);
        if (delta) {
          fullText += delta;
          if (fullText.length > 1_000_000) {
            throw new Error(`${this.provider} response exceeded the size limit`);
          }
          onDelta(delta);
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes("size limit")) throw err;
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nlIndex = buffer.indexOf("\n");
        while (nlIndex !== -1) {
          handleLine(buffer.slice(0, nlIndex));
          buffer = buffer.slice(nlIndex + 1);
          nlIndex = buffer.indexOf("\n");
        }
      }
      if (buffer.trim()) handleLine(buffer);
    } finally {
      reader.releaseLock();
    }

    return fullText.trim();
  }
}

export function createLlmProvider(
  name: LlmProviderName,
  options: LlmProviderOptions = {},
): LlmProvider {
  return new HostedLlmProvider(name, options);
}

function parseAllowedHostsEnv(): string[] {
  return (process.env["LLM_ALLOWED_HOSTS"] ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function isSupportedProviderName(value: string): value is LlmProviderName {
  return (SUPPORTED_LLM_PROVIDERS as readonly string[]).includes(value);
}

/**
 * Resolves the active server-side LLM provider from trusted environment configuration.
 * Returns null when no provider credential is configured.
 */
export function resolveConfiguredLlmProvider(): LlmProvider | null {
  const extraAllowedHosts = parseAllowedHostsEnv();
  const explicitProvider = process.env["LLM_PROVIDER"]?.trim().toLowerCase();
  const explicitModel = process.env["LLM_MODEL"]?.trim() || undefined;
  const explicitBaseUrl = process.env["LLM_BASE_URL"]?.trim() || undefined;

  if (explicitProvider) {
    if (!isSupportedProviderName(explicitProvider)) {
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
    const provider = createLlmProvider(explicitProvider, {
      model: explicitModel,
      baseUrl: explicitBaseUrl,
      allowedHosts,
    });
    return provider.configured() ? provider : null;
  }

  // Auto-detect from configured direct vendor API keys (portable across Cloud Run and any Node host).
  if (process.env["GEMINI_API_KEY"]?.trim()) {
    return createLlmProvider("gemini", {
      model: explicitModel,
      allowedHosts: extraAllowedHosts,
    });
  }
  if (process.env["OPENAI_API_KEY"]?.trim()) {
    return createLlmProvider("openai", {
      model: explicitModel,
      allowedHosts: extraAllowedHosts,
    });
  }
  if (process.env["ANTHROPIC_API_KEY"]?.trim()) {
    return createLlmProvider("anthropic", {
      model: explicitModel,
      allowedHosts: extraAllowedHosts,
    });
  }
  if (process.env["OPENAI_COMPATIBLE_API_KEY"]?.trim() && explicitBaseUrl) {
    try {
      const host = new URL(explicitBaseUrl).hostname;
      return createLlmProvider("openai-compatible", {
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
