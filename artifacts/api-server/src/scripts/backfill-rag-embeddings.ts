import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import {
  formatPgVector,
  isGeminiEmbedding2Model,
  resolveConfiguredEmbeddingProvider,
} from "../lib/embedding-provider";

/**
 * Idempotent, checkpointed vector backfill for public.rag_chunks.
 *
 * - Targets `embedding` (768 dims) for openai:text-embedding-3-small / gemini:gemini-embedding-001.
 * - Targets `embedding_v2` (1536 dims) for gemini:gemini-embedding-2.
 * - Reuses existing embeddings when another row shares the same content_sha256 + embedding_model.
 * - Records every embedded or reused chunk in public.rag_embedding_checkpoints inside a transaction.
 */

const DEFAULT_BATCH_SIZE = 50;
const GEMINI_V2_BATCH_SIZE = 20;
const MAX_RETRIES = 3;

interface PendingChunk {
  id: string;
  pub_code: string;
  source_title: string;
  section_heading: string;
  content: string;
  content_sha256: string;
}

function buildEmbeddingInput(chunk: PendingChunk, useV2Format: boolean): string {
  const header = [chunk.pub_code, chunk.source_title, chunk.section_heading]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" — ");
  if (useV2Format) {
    const title = header || "IRS guidance";
    return `title: ${title} | text: ${chunk.content}`.slice(0, 6_000);
  }
  const combined = header ? `${header}\n\n${chunk.content}` : chunk.content;
  return combined.slice(0, 6_000);
}

async function embedWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        const delayMs = 1_000 * attempt * attempt;
        console.warn(`Embedding batch attempt ${attempt} failed; retrying in ${delayMs}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

async function main(): Promise<void> {
  const provider = resolveConfiguredEmbeddingProvider();
  if (!provider) {
    console.error(
      "No embedding provider key is configured. Add OPENAI_API_KEY or GEMINI_API_KEY first.",
    );
    process.exitCode = 1;
    return;
  }

  const useV2 = provider.vectorColumn === "embedding_v2";
  const vecCol = useV2 ? "embedding_v2" : "embedding";
  const modelCol = useV2 ? "embedding_v2_model" : "embedding_model";
  const embeddedAtCol = useV2 ? "embedded_v2_at" : "embedded_at";
  const batchSize = isGeminiEmbedding2Model(provider.model)
    ? GEMINI_V2_BATCH_SIZE
    : DEFAULT_BATCH_SIZE;
  const dims = provider.dimensions;

  const pool = getNeonPool();
  try {
    console.log(
      `Starting rag_chunks ${vecCol} backfill with ${provider.id} (${dims} dims, batch ${batchSize})...`,
    );

    const reusedRes = await pool.query<{ id: string }>(
      `WITH reused AS (
         UPDATE public.rag_chunks target
         SET ${vecCol} = src.${vecCol},
             ${modelCol} = src.${modelCol},
             ${embeddedAtCol} = now(),
             updated_at = now()
         FROM (
           SELECT DISTINCT ON (content_sha256) content_sha256, ${vecCol}, ${modelCol}
           FROM public.rag_chunks
           WHERE ${vecCol} IS NOT NULL AND ${modelCol} = $1
         ) src
         WHERE target.${vecCol} IS NULL
           AND target.content_sha256 = src.content_sha256
         RETURNING target.id, target.content_sha256
       )
       INSERT INTO public.rag_embedding_checkpoints (chunk_id, embedding_model, dimensions, content_sha256, outcome)
       SELECT id, $1, $2, content_sha256, 'reused'
       FROM reused
       ON CONFLICT (chunk_id, embedding_model) DO NOTHING
       RETURNING chunk_id AS id`,
      [provider.id, dims],
    );
    if (reusedRes.rowCount && reusedRes.rowCount > 0) {
      console.log(`Reused ${reusedRes.rowCount} existing embeddings by content SHA-256.`);
    }

    const totalPendingRes = await pool.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM public.rag_chunks WHERE ${vecCol} IS NULL`,
    );
    const totalPending = Number(totalPendingRes.rows[0]?.cnt ?? 0);
    if (totalPending === 0) {
      console.log(`All rag_chunks already have ${vecCol} embeddings.`);
      return;
    }
    console.log(`Embedding ${totalPending} pending chunks in batches of ${batchSize}...`);

    let processed = 0;
    while (true) {
      const pendingRes = await pool.query<PendingChunk>(
        `SELECT id, pub_code, source_title, section_heading, content, content_sha256
         FROM public.rag_chunks
         WHERE ${vecCol} IS NULL
         ORDER BY created_at ASC, id ASC
         LIMIT $1`,
        [batchSize],
      );
      if (pendingRes.rows.length === 0) break;

      const texts = pendingRes.rows.map((row) =>
        buildEmbeddingInput(row, isGeminiEmbedding2Model(provider.model)),
      );
      const vectors = await embedWithRetry(() => provider.embed(texts, "document"));

      const client = await pool.connect();
      try {
        const ids = pendingRes.rows.map((row) => row.id);
        const vecLiterals = vectors.map((vector) => formatPgVector(vector, dims));
        const hashes = pendingRes.rows.map((row) => row.content_sha256);

        await client.query("BEGIN");
        await client.query(
          `UPDATE public.rag_chunks AS target
           SET ${vecCol} = batch.vec::vector,
               ${modelCol} = $1,
               ${embeddedAtCol} = now(),
               updated_at = now()
           FROM unnest($2::uuid[], $3::text[]) AS batch(id, vec)
           WHERE target.id = batch.id`,
          [provider.id, ids, vecLiterals],
        );
        await client.query(
          `INSERT INTO public.rag_embedding_checkpoints
             (chunk_id, embedding_model, dimensions, content_sha256, outcome)
           SELECT batch.id, $1, $2, batch.sha, 'embedded'
           FROM unnest($3::uuid[], $4::text[]) AS batch(id, sha)
           ON CONFLICT (chunk_id, embedding_model) DO UPDATE
             SET content_sha256 = EXCLUDED.content_sha256,
                 outcome = EXCLUDED.outcome,
                 completed_at = now()`,
          [provider.id, dims, ids, hashes],
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      processed += pendingRes.rows.length;
      console.log(`Embedded ${processed}/${totalPending} chunks into ${vecCol}...`);
    }

    const summaryRes = await pool.query<{ total: number; embedded: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE ${vecCol} IS NOT NULL)::int AS embedded
       FROM public.rag_chunks`,
    );
    console.log(
      `Done. rag_chunks now has ${summaryRes.rows[0]?.embedded ?? 0}/${summaryRes.rows[0]?.total ?? 0} ${vecCol} embeddings.`,
    );
  } finally {
    await closeNeonPool();
  }
}

main().catch((err) => {
  console.error("Embedding backfill failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
