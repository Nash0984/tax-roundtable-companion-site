-- 0003-rag-chunks-pgvector.sql
-- Adds pgvector extension, official IRS publication / authority passage storage (rag_chunks),
-- PostgreSQL full-text search (tsvector + GIN), 768-dimension HNSW vector index, and
-- atomic embedding backfill checkpoints (rag_embedding_checkpoints).

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS rag_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_id text REFERENCES publications(id) ON UPDATE CASCADE ON DELETE CASCADE,
  source_key text NOT NULL UNIQUE,
  pub_code text NOT NULL DEFAULT '',
  source_title text NOT NULL,
  tax_year integer REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE,
  jurisdiction text NOT NULL DEFAULT 'US-FED',
  authority_tier text NOT NULL DEFAULT 'irs_publication'
    CHECK (authority_tier IN (
      'statute',
      'regulation',
      'revenue_procedure',
      'irs_publication',
      'vita_alert',
      'state_guidance',
      'benefit_rule'
    )),
  section_heading text NOT NULL DEFAULT '',
  page_number integer CHECK (page_number IS NULL OR page_number >= 1),
  chunk_index integer NOT NULL DEFAULT 0 CHECK (chunk_index >= 0),
  content text NOT NULL CHECK (length(trim(content)) > 0),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  source_url text NOT NULL CHECK (source_url LIKE 'https://%'),
  effective_from date,
  verified_on date,
  embedding vector(768),
  embedding_model text,
  embedded_at timestamptz,
  content_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector(
      'english',
      coalesce(pub_code, '') || ' ' ||
      coalesce(source_title, '') || ' ' ||
      coalesce(section_heading, '') || ' ' ||
      content
    )
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_tsv
  ON rag_chunks USING gin (content_tsv);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_embedding_hnsw
  ON rag_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_pub_year_jurisdiction
  ON rag_chunks (publication_id, tax_year, jurisdiction);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_pending_embedding
  ON rag_chunks (id)
  WHERE embedding IS NULL;

CREATE INDEX IF NOT EXISTS idx_rag_chunks_sha_model
  ON rag_chunks (content_sha256, embedding_model)
  WHERE embedding IS NOT NULL;

CREATE TABLE IF NOT EXISTS rag_embedding_checkpoints (
  chunk_id uuid NOT NULL REFERENCES rag_chunks(id) ON DELETE CASCADE,
  embedding_model text NOT NULL,
  dimensions integer NOT NULL CHECK (dimensions = 768),
  content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  outcome text NOT NULL CHECK (outcome IN ('embedded', 'reused')),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chunk_id, embedding_model)
);

INSERT INTO schema_migrations (name)
VALUES ('0003-rag-chunks-pgvector.sql')
ON CONFLICT (name) DO NOTHING;
