import { closeNeonPool, getNeonPool } from "@workspace/db/neon";
import {
  formatPgVector,
  isGeminiEmbedding2Model,
  resolveConfiguredEmbeddingProvider,
} from "../lib/embedding-provider";

/**
 * Idempotent, checkpointed vector backfill for public.rag_chunks.
 *
 * - Targets `rag_chunks.embedding` (768 dims) for openai:text-embedding-3-small / gemini:gemini-embedding-001.
 * - Targets `public.rag_chunk_embeddings_v2` (1536 dims) for gemini:gemini-embedding-2.
 * - Reuses existing embeddings when another row shares the same content_sha256 + embedding_model.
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
  const batchSize = isGeminiEmbedding2Model(provider.model)
    ? GEMINI_V2_BATCH_SIZE
    : DEFAULT_BATCH_SIZE;
  const dims = provider.dimensions;
  const pool = getNeonPool();

  try {
    console.log(
      `Starting ${useV2 ? "rag_chunk_embeddings_v2" : "rag_chunks.embedding"} backfill with ${provider.id} (${dims} dims, batch ${batchSize})...`,
    );

    if (useV2) {
      const reusedRes = await pool.query<{ chunk_id: string }>(
        `INSERT INTO public.rag_chunk_embeddings_v2 (chunk_id, content_sha256, embedding, embedding_model, embedded_at)
         SELECT c.id, c.content_sha256, src.embedding, src.embedding_model, now()
         FROM public.rag_chunks c
         JOIN (
           SELECT DISTINCT ON (content_sha256) content_sha256, embedding, embedding_model
           FROM public.rag_chunk_embeddings_v2
           WHERE embedding_model = $1
         ) src ON src.content_sha256 = c.content_sha256
         LEFT JOIN public.rag_chunk_embeddings_v2 existing ON existing.chunk_id = c.id
         WHERE existing.chunk_id IS NULL
         ON CONFLICT (chunk_id) DO NOTHING
         RETURNING chunk_id`,
        [provider.id],
      );
      if (reusedRes.rowCount && reusedRes.rowCount > 0) {
        console.log(`Reused ${reusedRes.rowCount} existing v2 embeddings by content SHA-256.`);
      }

      const totalPendingRes = await pool.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
         FROM public.rag_chunks c
         LEFT JOIN public.rag_chunk_embeddings_v2 v ON v.chunk_id = c.id
         WHERE v.chunk_id IS NULL`,
      );
      const totalPending = Number(totalPendingRes.rows[0]?.cnt ?? 0);
      if (totalPending === 0) {
        console.log("All rag_chunks already have rag_chunk_embeddings_v2 embeddings.");
        return;
      }
      console.log(`Embedding ${totalPending} pending chunks in batches of ${batchSize}...`);

      let processed = 0;
      while (true) {
        const pendingRes = await pool.query<PendingChunk>(
          `SELECT c.id, c.pub_code, c.source_title, c.section_heading, c.content, c.content_sha256
           FROM public.rag_chunks c
           LEFT JOIN public.rag_chunk_embeddings_v2 v ON v.chunk_id = c.id
           WHERE v.chunk_id IS NULL
           ORDER BY c.created_at ASC, c.id ASC
           LIMIT $1`,
          [batchSize],
        );
        if (pendingRes.rows.length === 0) break;

        const texts = pendingRes.rows.map((row) => buildEmbeddingInput(row, true));
        const vectors = await embedWithRetry(() => provider.embed(texts, "document"));
        const ids = pendingRes.rows.map((row) => row.id);
        const hashes = pendingRes.rows.map((row) => row.content_sha256);
        const vecLiterals = vectors.map((vector) => formatPgVector(vector, dims));

        await pool.query(
          `INSERT INTO public.rag_chunk_embeddings_v2 (chunk_id, content_sha256, embedding, embedding_model, embedded_at)
           SELECT batch.id, batch.sha, batch.vec::vector, $1, now()
           FROM unnest($2::uuid[], $3::text[], $4::text[]) AS batch(id, sha, vec)
           ON CONFLICT (chunk_id) DO UPDATE
             SET content_sha256 = EXCLUDED.content_sha256,
                 embedding = EXCLUDED.embedding,
                 embedding_model = EXCLUDED.embedding_model,
                 embedded_at = now()`,
          [provider.id, ids, hashes, vecLiterals],
        );

        processed += pendingRes.rows.length;
        console.log(`Embedded ${processed}/${totalPending} chunks into rag_chunk_embeddings_v2...`);
      }

      const summaryRes = await pool.query<{ total: number; embedded: number }>(
        `SELECT (SELECT count(*)::int FROM public.rag_chunks) AS total,
                count(*)::int AS embedded
         FROM public.rag_chunk_embeddings_v2`,
      );
      console.log(
        `Done. rag_chunk_embeddings_v2 now has ${summaryRes.rows[0]?.embedded ?? 0}/${summaryRes.rows[0]?.total ?? 0} embedded chunks.`,
      );
      return;
    }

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
      [provider.id, dims],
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
    console.log(`Embedding ${totalPending} pending chunks in batches of ${batchSize}...`);

    let processed = 0;
    while (true) {
      const pendingRes = await pool.query<PendingChunk>(
        `SELECT id, pub_code, source_title, section_heading, content, content_sha256
         FROM public.rag_chunks
         WHERE embedding IS NULL
         ORDER BY created_at ASC, id ASC
         LIMIT $1`,
        [batchSize],
      );
      if (pendingRes.rows.length === 0) break;

      const texts = pendingRes.rows.map((row) => buildEmbeddingInput(row, false));
      const vectors = await embedWithRetry(() => provider.embed(texts, "document"));

      const client = await pool.connect();
      try {
        const ids = pendingRes.rows.map((row) => row.id);
        const vecLiterals = vectors.map((vector) => formatPgVector(vector, dims));
        const hashes = pendingRes.rows.map((row) => row.content_sha256);

        await client.query("BEGIN");
        await client.query(
          `UPDATE public.rag_chunks AS target
           SET embedding = batch.vec::vector,
               embedding_model = $1,
               embedded_at = now(),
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
