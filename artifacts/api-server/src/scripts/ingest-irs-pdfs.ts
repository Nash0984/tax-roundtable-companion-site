/**
 * Official IRS Publication PDF Ingestion & Embedding Backfill CLI
 *
 * Reads official IRS PDF URLs directly from Neon's `publications` table (no hardcoded URLs),
 * downloads each PDF over HTTPS from `www.irs.gov`, extracts page-by-page text with `pdftotext`,
 * splits pages into clean overlapping passages with page numbers and headings, computes SHA-256
 * hashes, and upserts idempotently into `rag_chunks`.
 *
 * When an embedding provider is configured (EMBED_PROVIDER / OPENAI_API_KEY / GEMINI_API_KEY),
 * optionally runs a bounded, checkpointed embedding backfill (`--embed --batch-size=50`) using
 * the fixed 768-dimension contract and `rag_embedding_checkpoints`.
 *
 * Usage:
 *   pnpm --filter @workspace/api-server run ingest:irs-pdfs
 *   pnpm --filter @workspace/api-server run ingest:irs-pdfs -- --pub=pub-5166-evergreen
 *   pnpm --filter @workspace/api-server run ingest:irs-pdfs -- --embed --batch-size=40
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { getNeonPool } from "@workspace/db/neon";
import {
  EMBEDDING_DIMENSIONS,
  formatPgVectorLiteral,
  resolveConfiguredEmbeddingProvider,
} from "../lib/embedding-provider";

const MAX_CHUNK_CHARS = 1200;
const CHUNK_OVERLAP_CHARS = 180;
const MIN_CHUNK_CHARS = 80;
const ALLOWED_PDF_HOSTS = new Set(["www.irs.gov", "irs.gov"]);

interface PublicationRow {
  id: string;
  pub_code: string;
  title: string;
  tax_year: number | null;
  official_url: string;
  published_on: string | null;
}

interface ExtractedChunk {
  sourceKey: string;
  pageNumber: number;
  chunkIndex: number;
  sectionHeading: string;
  content: string;
  contentSha256: string;
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function cleanPageText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function detectPageHeading(pageText: string): string {
  const lines = pageText
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length >= 4 && line.length <= 110);
  for (const line of lines.slice(0, 6)) {
    if (/^(page\s+\d+|\d+)$/i.test(line)) continue;
    if (/^(publication|form|catalog number|department of the treasury|internal revenue service)\b/i.test(line)) {
      continue;
    }
    return line;
  }
  return lines[0] ?? "";
}

function splitPageIntoChunks(
  publicationId: string,
  pageNumber: number,
  pageText: string,
): ExtractedChunk[] {
  const cleaned = cleanPageText(pageText);
  if (cleaned.length < MIN_CHUNK_CHARS) return [];

  const heading = detectPageHeading(cleaned);
  const normalized = cleaned.replace(/\s+/g, " ").trim();
  const chunks: ExtractedChunk[] = [];

  let offset = 0;
  let chunkIndex = 0;
  while (offset < normalized.length) {
    let end = Math.min(offset + MAX_CHUNK_CHARS, normalized.length);
    if (end < normalized.length) {
      const sentenceEnd = normalized.lastIndexOf(". ", end);
      const spaceEnd = normalized.lastIndexOf(" ", end);
      if (sentenceEnd > offset + MAX_CHUNK_CHARS * 0.55) {
        end = sentenceEnd + 1;
      } else if (spaceEnd > offset + MAX_CHUNK_CHARS * 0.55) {
        end = spaceEnd;
      }
    }
    const content = normalized.slice(offset, end).trim();
    if (content.length >= MIN_CHUNK_CHARS) {
      chunks.push({
        sourceKey: `${publicationId}:p${pageNumber}:c${chunkIndex}`,
        pageNumber,
        chunkIndex,
        sectionHeading: heading,
        content,
        contentSha256: sha256(content),
      });
      chunkIndex += 1;
    }
    if (end >= normalized.length) break;
    offset = Math.max(end - CHUNK_OVERLAP_CHARS, offset + 1);
  }

  return chunks;
}

function inferAuthorityTier(pubCode: string): "irs_publication" | "vita_alert" {
  return /^vta\b/i.test(pubCode) ? "vita_alert" : "irs_publication";
}

async function downloadAndExtractPdfPages(url: string): Promise<string[]> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || !ALLOWED_PDF_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Refusing non-IRS PDF URL: ${url}`);
  }
  const response = await fetch(url, {
    method: "GET",
    headers: { "user-agent": "FreeTaxPrepRoundtable/1.0 (+https://www.irs.gov)" },
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} downloading ${url}`);
  }
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("pdf") && !url.toLowerCase().endsWith(".pdf")) {
    throw new Error(`Unexpected content-type "${contentType}" for ${url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "irs-pdf-"));
  try {
    const pdfPath = path.join(tempDir, "source.pdf");
    writeFileSync(pdfPath, buffer);
    const extracted = execFileSync("pdftotext", ["-enc", "UTF-8", pdfPath, "-"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    return extracted.split("\f");
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

async function ingestPublications(filterPubId?: string, maxPubs?: number): Promise<void> {
  const pool = getNeonPool();
  const pubsRes = await pool.query<PublicationRow>(
    `SELECT id, pub_code, title, tax_year, official_url, published_on
     FROM publications
     WHERE official_url ILIKE '%.pdf'
     ORDER BY sort_order ASC`,
  );

  let publications = pubsRes.rows;
  if (filterPubId) {
    publications = publications.filter((p) => p.id === filterPubId || p.pub_code === filterPubId);
  }
  if (maxPubs && maxPubs > 0) {
    publications = publications.slice(0, maxPubs);
  }

  console.log(`Found ${publications.length} IRS PDF publication(s) to ingest.`);
  let totalUpserted = 0;

  for (const pub of publications) {
    try {
      const pages = await downloadAndExtractPdfPages(pub.official_url);
      const chunks: ExtractedChunk[] = [];
      pages.forEach((pageText, idx) => {
        chunks.push(...splitPageIntoChunks(pub.id, idx + 1, pageText));
      });

      const authorityTier = inferAuthorityTier(pub.pub_code);
      const verifiedOn = new Date().toISOString().slice(0, 10);

      for (const chunk of chunks) {
        await pool.query(
          `INSERT INTO rag_chunks (
             publication_id, source_key, pub_code, source_title, tax_year, jurisdiction,
             authority_tier, section_heading, page_number, chunk_index, content,
             content_sha256, source_url, verified_on
           )
           VALUES ($1, $2, $3, $4, $5, 'US-FED', $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT (source_key) DO UPDATE SET
             pub_code = EXCLUDED.pub_code,
             source_title = EXCLUDED.source_title,
             tax_year = EXCLUDED.tax_year,
             section_heading = EXCLUDED.section_heading,
             page_number = EXCLUDED.page_number,
             chunk_index = EXCLUDED.chunk_index,
             content = EXCLUDED.content,
             content_sha256 = EXCLUDED.content_sha256,
             source_url = EXCLUDED.source_url,
             verified_on = EXCLUDED.verified_on,
             embedding = CASE
               WHEN rag_chunks.content_sha256 = EXCLUDED.content_sha256 THEN rag_chunks.embedding
               ELSE NULL
             END,
             embedding_model = CASE
               WHEN rag_chunks.content_sha256 = EXCLUDED.content_sha256 THEN rag_chunks.embedding_model
               ELSE NULL
             END,
             embedded_at = CASE
               WHEN rag_chunks.content_sha256 = EXCLUDED.content_sha256 THEN rag_chunks.embedded_at
               ELSE NULL
             END,
             updated_at = now()`,
          [
            pub.id,
            chunk.sourceKey,
            pub.pub_code,
            pub.title,
            pub.tax_year,
            authorityTier,
            chunk.sectionHeading,
            chunk.pageNumber,
            chunk.chunkIndex,
            chunk.content,
            chunk.contentSha256,
            pub.official_url,
            verifiedOn,
          ],
        );
      }

      totalUpserted += chunks.length;
      console.log(
        `  [ok] ${pub.pub_code} (${pub.id}): ${pages.length} pages -> ${chunks.length} chunks`,
      );
    } catch (err) {
      console.error(
        `  [warn] Skipped ${pub.pub_code} (${pub.official_url}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  console.log(`Ingestion complete. Total chunks upserted: ${totalUpserted}.`);
}

async function runEmbeddingBackfill(batchSize: number): Promise<void> {
  const provider = resolveConfiguredEmbeddingProvider();
  if (!provider) {
    console.log(
      "No embedding provider configured (set EMBED_PROVIDER + EMBED_API_KEY, OPENAI_API_KEY, or GEMINI_API_KEY). Skipping vector backfill.",
    );
    return;
  }

  const pool = getNeonPool();
  const candidates = await pool.query<{
    id: string;
    pub_code: string;
    source_title: string;
    section_heading: string;
    content: string;
    content_sha256: string;
  }>(
    `SELECT id, pub_code, source_title, section_heading, content, content_sha256
     FROM rag_chunks
     WHERE embedding IS NULL OR embedding_model IS DISTINCT FROM $1
     ORDER BY id ASC
     LIMIT $2`,
    [provider.model, batchSize],
  );

  console.log(
    `Embedding backfill (${provider.id}, ${EMBEDDING_DIMENSIONS} dims): ${candidates.rows.length} chunk(s) selected.`,
  );

  let embeddedCount = 0;
  let reusedCount = 0;

  for (const row of candidates.rows) {
    const reuseRes = await pool.query<{ embedding: string }>(
      `SELECT embedding::text AS embedding
       FROM rag_chunks
       WHERE content_sha256 = $1 AND embedding_model = $2 AND embedding IS NOT NULL
       LIMIT 1`,
      [row.content_sha256, provider.model],
    );

    let vectorLiteral: string;
    let outcome: "embedded" | "reused";

    if (reuseRes.rows[0]?.embedding) {
      vectorLiteral = reuseRes.rows[0].embedding;
      outcome = "reused";
    } else {
      const text = [row.pub_code, row.source_title, row.section_heading, row.content]
        .filter(Boolean)
        .join(" ")
        .trim();
      const vector = await provider.embed(text);
      vectorLiteral = formatPgVectorLiteral(vector);
      outcome = "embedded";
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE rag_chunks
         SET embedding = $1::vector, embedding_model = $2, embedded_at = now(), updated_at = now()
         WHERE id = $3`,
        [vectorLiteral, provider.model, row.id],
      );
      await client.query(
        `INSERT INTO rag_embedding_checkpoints (chunk_id, embedding_model, dimensions, content_sha256, outcome)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (chunk_id, embedding_model) DO UPDATE SET
           dimensions = EXCLUDED.dimensions,
           content_sha256 = EXCLUDED.content_sha256,
           outcome = EXCLUDED.outcome,
           completed_at = now()`,
        [row.id, provider.model, EMBEDDING_DIMENSIONS, row.content_sha256, outcome],
      );
      await client.query("COMMIT");
      if (outcome === "reused") reusedCount += 1;
      else embeddedCount += 1;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  console.log(
    `Embedding backfill complete: ${embeddedCount} embedded, ${reusedCount} reused.`,
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const pubArg = args.find((a) => a.startsWith("--pub="))?.slice("--pub=".length);
  const maxArg = args.find((a) => a.startsWith("--max="))?.slice("--max=".length);
  const batchArg = args.find((a) => a.startsWith("--batch-size="))?.slice("--batch-size=".length);
  const embedOnly = args.includes("--embed-only");
  const shouldEmbed = embedOnly || args.includes("--embed");

  if (!embedOnly) {
    await ingestPublications(pubArg, maxArg ? Number(maxArg) : undefined);
  }
  if (shouldEmbed) {
    const batchSize = Math.min(Math.max(1, Number(batchArg ?? "50") || 50), 200);
    await runEmbeddingBackfill(batchSize);
  }

  await getNeonPool().end();
}

main().catch((err) => {
  console.error("IRS PDF ingestion failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
