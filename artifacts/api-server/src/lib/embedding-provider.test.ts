import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatPgVector,
  isGeminiEmbedding2Model,
  l2NormalizeEmbedding,
  RAG_EMBEDDING_DIMENSIONS,
  RAG_EMBEDDING_V2_DIMENSIONS,
  resolveConfiguredEmbeddingProvider,
} from "./embedding-provider";

describe("embedding-provider", () => {
  it("returns null when neither OPENAI_API_KEY nor GEMINI_API_KEY is configured", () => {
    const provider = resolveConfiguredEmbeddingProvider({});
    assert.equal(provider, null);
  });

  it("selects OpenAI text-embedding-3-small (768 dims) when OPENAI_API_KEY is present", () => {
    const provider = resolveConfiguredEmbeddingProvider({ OPENAI_API_KEY: "test-key" });
    assert.ok(provider);
    assert.equal(provider.provider, "openai");
    assert.equal(provider.model, "text-embedding-3-small");
    assert.equal(provider.dimensions, RAG_EMBEDDING_DIMENSIONS);
    assert.equal(provider.vectorColumn, "embedding");
  });

  it("selects Gemini gemini-embedding-001 (768 dims) when GEMINI_API_KEY is present", () => {
    const provider = resolveConfiguredEmbeddingProvider({ GEMINI_API_KEY: "test-key" });
    assert.ok(provider);
    assert.equal(provider.provider, "gemini");
    assert.equal(provider.model, "gemini-embedding-001");
    assert.equal(provider.dimensions, RAG_EMBEDDING_DIMENSIONS);
    assert.equal(provider.vectorColumn, "embedding");
    assert.equal(provider.embedMultimodal, undefined);
  });

  it("selects Gemini gemini-embedding-2 (1536 dims, embedding_v2) when EMBEDDING_MODEL specifies it", () => {
    assert.equal(isGeminiEmbedding2Model("gemini-embedding-2"), true);
    assert.equal(isGeminiEmbedding2Model("models/gemini-embedding-2-exp"), true);
    assert.equal(isGeminiEmbedding2Model("gemini-embedding-001"), false);

    const provider = resolveConfiguredEmbeddingProvider({
      GEMINI_API_KEY: "test-key",
      EMBEDDING_PROVIDER: "gemini",
      EMBEDDING_MODEL: "gemini-embedding-2",
    });
    assert.ok(provider);
    assert.equal(provider.provider, "gemini");
    assert.equal(provider.model, "gemini-embedding-2");
    assert.equal(provider.dimensions, RAG_EMBEDDING_V2_DIMENSIONS);
    assert.equal(provider.vectorColumn, "embedding_v2");
    assert.equal(typeof provider.embedMultimodal, "function");
  });

  it("honors EMBEDDING_PROVIDER override when both keys are present", () => {
    const provider = resolveConfiguredEmbeddingProvider({
      OPENAI_API_KEY: "oa-key",
      GEMINI_API_KEY: "gm-key",
      EMBEDDING_PROVIDER: "gemini",
    });
    assert.ok(provider);
    assert.equal(provider.provider, "gemini");
  });

  it("formats 768-dim and 1536-dim vectors for pgvector and rejects wrong lengths or non-finite values", () => {
    const valid768 = Array.from({ length: RAG_EMBEDDING_DIMENSIONS }, (_, i) => i * 0.001);
    const formatted768 = formatPgVector(valid768);
    assert.ok(formatted768.startsWith("[0,0.001,"));
    assert.ok(formatted768.endsWith("]"));

    const valid1536 = Array.from({ length: RAG_EMBEDDING_V2_DIMENSIONS }, (_, i) => i * 0.0001);
    const formatted1536 = formatPgVector(valid1536, RAG_EMBEDDING_V2_DIMENSIONS);
    assert.ok(formatted1536.startsWith("[0,0.0001,"));
    assert.ok(formatted1536.endsWith("]"));
    assert.throws(() => formatPgVector(valid768, RAG_EMBEDDING_V2_DIMENSIONS), /invalid embedding length/i);

    assert.throws(() => formatPgVector([0.1, 0.2]), /invalid embedding length/i);
    const withNaN = [...valid768];
    withNaN[10] = Number.NaN;
    assert.throws(() => formatPgVector(withNaN), /non-finite/i);
  });

  it("L2-normalizes truncated embedding vectors to unit length", () => {
    const normalized = l2NormalizeEmbedding([3, 4]);
    assert.ok(Math.abs(normalized[0]! - 0.6) < 1e-9);
    assert.ok(Math.abs(normalized[1]! - 0.8) < 1e-9);
  });
});
