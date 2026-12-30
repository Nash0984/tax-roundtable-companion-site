-- 0020-rag-chunks-embedding-v2-1536.sql
-- Adds a separate 1536-dimension pgvector table (rag_chunk_embeddings_v2) for
-- gemini-embedding-2 so existing 768-dimension gemini-embedding-001 vectors in
-- rag_chunks remain completely untouched and no ALTER TABLE on owned tables is needed.

CREATE TABLE IF NOT EXISTS public.rag_chunk_embeddings_v2 (
  chunk_id uuid PRIMARY KEY REFERENCES public.rag_chunks(id) ON DELETE CASCADE,
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  embedding vector(1536) NOT NULL,
  embedding_model text NOT NULL,
  embedded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rag_chunk_embeddings_v2_hnsw
  ON public.rag_chunk_embeddings_v2 USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_rag_chunk_embeddings_v2_sha_model
  ON public.rag_chunk_embeddings_v2 (content_sha256, embedding_model);

INSERT INTO schema_migrations (name)
VALUES ('0020-rag-chunks-embedding-v2-1536.sql')
ON CONFLICT (name) DO NOTHING;
