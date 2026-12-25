import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatPgVector,
  l2NormalizeEmbedding,
  RAG_EMBEDDING_DIMENSIONS,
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
  });

  it("selects Gemini gemini-embedding-001 (768 dims) when GEMINI_API_KEY is present", () => {
    const provider = resolveConfiguredEmbeddingProvider({ GEMINI_API_KEY: "test-key" });
    assert.ok(provider);
    assert.equal(provider.provider, "gemini");
    assert.equal(provider.model, "gemini-embedding-001");
    assert.equal(provider.dimensions, RAG_EMBEDDING_DIMENSIONS);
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

  it("formats a 768-dimension vector for pgvector and rejects wrong lengths or non-finite values", () => {
    const valid = Array.from({ length: RAG_EMBEDDING_DIMENSIONS }, (_, i) => i * 0.001);
    const formatted = formatPgVector(valid);
    assert.ok(formatted.startsWith("[0,0.001,"));
    assert.ok(formatted.endsWith("]"));

    assert.throws(() => formatPgVector([0.1, 0.2]), /invalid embedding length/i);
    const withNaN = [...valid];
    withNaN[10] = Number.NaN;
    assert.throws(() => formatPgVector(withNaN), /non-finite/i);
  });

  it("L2-normalizes truncated embedding vectors to unit length", () => {
    const normalized = l2NormalizeEmbedding([3, 4]);
    assert.ok(Math.abs(normalized[0]! - 0.6) < 1e-9);
    assert.ok(Math.abs(normalized[1]! - 0.8) < 1e-9);
  });
});
