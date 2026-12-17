import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import {
  formatPgVector,
  RAG_EMBEDDING_DIMENSIONS,
  resolveConfiguredEmbeddingProvider,
} from "../lib/embedding-provider";

/**
 * Idempotent, checkpointed 768-dimension vector backfill for public.rag_chunks.
 *
 * - Reuses existing embeddings when another row shares the same content_sha256 + embedding_model.
 * - Embeds remaining rows in batches using OPENAI_API_KEY (text-embedding-3-small, 768 dims)
 *   or GEMINI_API_KEY (gemini-embedding-001, 768 dims).
 * - Records every embedded or reused chunk in public.rag_embedding_checkpoints inside a transaction.
 */

const BATCH_SIZE = 50;
const MAX_RETRIES = 3;

interface PendingChunk {
  id: string;
  pub_code: string;
  source_title: string;
  section_heading: string;
  content: string;
  content_sha256: string;
}

function buildEmbeddingInput(chunk: PendingChunk): string {
  const header = [chunk.pub_code, chunk.source_title, chunk.section_heading]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" — ");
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

  const pool = getNeonPool();
  try {
    console.log(
      `Starting rag_chunks embedding backfill with ${provider.id} (${RAG_EMBEDDING_DIMENSIONS} dims)...`,
    );

    const reusedRes = await pool.query<{ id: string }>(
      `WITH reused AS (
         UPDATE public.rag_chunks target
         SET embedding = src.embedding,
             embedding_model = src.embedding_model,
             embedded_at = now(),
             updated_at = now()
         FROM (
           SELECT DISTINCT ON (content_sha256) content_sha256, embedding, embedding_model
           FROM public.rag_chunks
           WHERE embedding IS NOT NULL AND embedding_model = $1
         ) src
         WHERE target.embedding IS NULL
           AND target.content_sha256 = src.content_sha256
         RETURNING target.id, target.content_sha256
       )
       INSERT INTO public.rag_embedding_checkpoints (chunk_id, embedding_model, dimensions, content_sha256, outcome)
       SELECT id, $1, $2, content_sha256, 'reused'
       FROM reused
       ON CONFLICT (chunk_id, embedding_model) DO NOTHING
       RETURNING chunk_id AS id`,
      [provider.id, RAG_EMBEDDING_DIMENSIONS],
    );
    if (reusedRes.rowCount && reusedRes.rowCount > 0) {
      console.log(`Reused ${reusedRes.rowCount} existing embeddings by content SHA-256.`);
    }

    const totalPendingRes = await pool.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM public.rag_chunks WHERE embedding IS NULL`,
    );
    const totalPending = Number(totalPendingRes.rows[0]?.cnt ?? 0);
    if (totalPending === 0) {
      console.log("All rag_chunks already have embeddings.");
      return;
    }
    console.log(`Embedding ${totalPending} pending chunks in batches of ${BATCH_SIZE}...`);

    let processed = 0;
    while (true) {
      const pendingRes = await pool.query<PendingChunk>(
        `SELECT id, pub_code, source_title, section_heading, content, content_sha256
         FROM public.rag_chunks
         WHERE embedding IS NULL
         ORDER BY created_at ASC, id ASC
         LIMIT $1`,
        [BATCH_SIZE],
      );
      if (pendingRes.rows.length === 0) break;

      const texts = pendingRes.rows.map(buildEmbeddingInput);
      const vectors = await embedWithRetry(() => provider.embed(texts, "document"));

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (let i = 0; i < pendingRes.rows.length; i++) {
          const row = pendingRes.rows[i];
          const vecLiteral = formatPgVector(vectors[i]);
          await client.query(
            `UPDATE public.rag_chunks
             SET embedding = $1::vector,
                 embedding_model = $2,
                 embedded_at = now(),
                 updated_at = now()
             WHERE id = $3`,
            [vecLiteral, provider.id, row.id],
          );
          await client.query(
            `INSERT INTO public.rag_embedding_checkpoints
               (chunk_id, embedding_model, dimensions, content_sha256, outcome)
             VALUES ($1, $2, $3, $4, 'embedded')
             ON CONFLICT (chunk_id, embedding_model) DO UPDATE
               SET content_sha256 = EXCLUDED.content_sha256,
                   outcome = EXCLUDED.outcome,
                   completed_at = now()`,
            [row.id, provider.id, RAG_EMBEDDING_DIMENSIONS, row.content_sha256],
          );
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      processed += pendingRes.rows.length;
      console.log(`Embedded ${processed}/${totalPending} chunks...`);
    }

    const summaryRes = await pool.query<{ total: number; embedded: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE embedding IS NOT NULL)::int AS embedded
       FROM public.rag_chunks`,
    );
    console.log(
      `Done. rag_chunks now has ${summaryRes.rows[0]?.embedded ?? 0}/${summaryRes.rows[0]?.total ?? 0} embedded chunks.`,
    );
  } finally {
    await closeNeonPool();
  }
}

main().catch((err) => {
  console.error("Embedding backfill failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
