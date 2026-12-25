-- 0013-handouts.sql
-- One-page printable handouts. All handout wording lives here so it can change without a code release.

CREATE TABLE IF NOT EXISTS handouts (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('client', 'letter')),
  summary TEXT NOT NULL,
  volunteer_note TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  sections JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sections) = 'array'),
  sources JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sources) = 'array'),
  reviewed_on DATE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO schema_migrations (name)
VALUES ('0013-handouts.sql')
ON CONFLICT (name) DO NOTHING;
