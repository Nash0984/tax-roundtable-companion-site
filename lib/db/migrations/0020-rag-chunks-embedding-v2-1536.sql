-- 0020-rag-chunks-embedding-v2-1536.sql
-- Adds parallel 1536-dimension pgvector column (embedding_v2) for gemini-embedding-2
-- so existing 768-dimension gemini-embedding-001 vectors remain untouched during backfill
-- and cutover. Also allows 1536-dimension rows in rag_embedding_checkpoints.

ALTER TABLE public.rag_chunks
  ADD COLUMN IF NOT EXISTS embedding_v2 vector(1536),
  ADD COLUMN IF NOT EXISTS embedding_v2_model text,
  ADD COLUMN IF NOT EXISTS embedded_v2_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_rag_chunks_embedding_v2_hnsw
  ON public.rag_chunks USING hnsw (embedding_v2 vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_pending_embedding_v2
  ON public.rag_chunks (id)
  WHERE embedding_v2 IS NULL;

ALTER TABLE public.rag_embedding_checkpoints
  DROP CONSTRAINT IF EXISTS rag_embedding_checkpoints_dimensions_check;

ALTER TABLE public.rag_embedding_checkpoints
  ADD CONSTRAINT rag_embedding_checkpoints_dimensions_check
  CHECK (dimensions IN (768, 1536));

INSERT INTO schema_migrations (name)
VALUES ('0020-rag-chunks-embedding-v2-1536.sql')
ON CONFLICT (name) DO NOTHING;
