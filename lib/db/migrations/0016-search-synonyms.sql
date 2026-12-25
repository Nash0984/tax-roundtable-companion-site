-- 0016-search-synonyms.sql
-- Everyday words and short names people type, and the words the site uses for the same thing.

CREATE TABLE IF NOT EXISTS search_synonyms (
  phrase TEXT PRIMARY KEY CHECK (phrase = lower(btrim(phrase)) AND phrase <> ''),
  means TEXT[] NOT NULL CHECK (cardinality(means) > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO schema_migrations (name)
VALUES ('0016-search-synonyms.sql')
ON CONFLICT (name) DO NOTHING;
