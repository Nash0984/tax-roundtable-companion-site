-- 0018-site-pages.sql
-- Pages about the site itself, such as privacy. The wording lives here so it can change without a code release.

CREATE TABLE IF NOT EXISTS site_pages (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title TEXT NOT NULL,
  intro TEXT NOT NULL,
  sections JSONB NOT NULL CHECK (jsonb_typeof(sections) = 'array'),
  updated_on DATE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO schema_migrations (name)
VALUES ('0018-site-pages.sql')
ON CONFLICT (name) DO NOTHING;
