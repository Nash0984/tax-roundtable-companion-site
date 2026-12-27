-- 0019-tipped-occupations.sql
-- Treasury Tipped Occupation Codes (TTOC) from 26 CFR 1.224-1 (T.D. 10044) for Schedule 1-A qualified tips.

CREATE TABLE IF NOT EXISTS tipped_occupations (
  code TEXT PRIMARY KEY CHECK (code ~ '^[0-9]{3}$'),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  examples TEXT NOT NULL DEFAULT '',
  soc_codes TEXT NOT NULL DEFAULT '',
  authority_citation TEXT NOT NULL,
  authority_url TEXT NOT NULL CHECK (authority_url ~ '^https://'),
  verified_on DATE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tipped_occupations_active_order
  ON tipped_occupations (sort_order, code)
  WHERE is_active = true;

INSERT INTO schema_migrations (name)
VALUES ('0019-tipped-occupations.sql')
ON CONFLICT (name) DO NOTHING;
