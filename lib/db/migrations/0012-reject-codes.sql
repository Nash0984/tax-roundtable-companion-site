-- 0004-reject-codes.sql
-- Verified IRS MeF / TaxSlayer e-file reject codes for free community tax prep volunteers.

CREATE TABLE IF NOT EXISTS efile_reject_codes (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'common',
  summary TEXT NOT NULL,
  fix_steps TEXT[] NOT NULL DEFAULT '{}',
  taxslayer_path TEXT NOT NULL DEFAULT '',
  authority_citation TEXT NOT NULL,
  authority_url TEXT NOT NULL,
  related_forms TEXT[] NOT NULL DEFAULT '{}',
  tax_year INTEGER NOT NULL DEFAULT 2026,
  verified_on DATE NOT NULL DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_efile_reject_codes_category
  ON efile_reject_codes (category, code);
