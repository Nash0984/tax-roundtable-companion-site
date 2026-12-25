-- 0014-immigration-statuses.sql
-- Whether each immigration status counts as a "qualified alien" for the refunded part of tax credits.

CREATE TABLE IF NOT EXISTS immigration_statuses (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name TEXT NOT NULL,
  documents TEXT NOT NULL DEFAULT '',
  -- Exact codes on an I-94 or work permit, such as C08 or RE1.
  codes TEXT[] NOT NULL DEFAULT '{}',
  -- Letters that start a green card class code, such as IR in IR1.
  code_families TEXT[] NOT NULL DEFAULT '{}',
  refunded_part TEXT NOT NULL CHECK (refunded_part IN ('yes', 'no', 'conditions', 'unsettled')),
  note TEXT NOT NULL DEFAULT '',
  authority_citation TEXT NOT NULL,
  authority_url TEXT NOT NULL CHECK (authority_url LIKE 'https://%'),
  verified_on DATE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO schema_migrations (name)
VALUES ('0014-immigration-statuses.sql')
ON CONFLICT (name) DO NOTHING;
