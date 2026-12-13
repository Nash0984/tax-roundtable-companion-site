-- 0002-relational-reference-schema.sql
-- Relational, effective-dated reference schema for Free Tax Prep Roundtable.
-- Leaves the legacy "documents" table intact until verified and retired.

CREATE TABLE IF NOT EXISTS tax_seasons (
  tax_year integer PRIMARY KEY,
  filing_season_year integer NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  season_opens_on date,
  filing_deadline_on date,
  annual_review_on date,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS tax_seasons_single_active_idx
  ON tax_seasons (is_active)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS topic_areas (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS starter_sets (
  id text PRIMARY KEY,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tax_parameters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parameter_key text NOT NULL,
  label text NOT NULL,
  jurisdiction text NOT NULL DEFAULT 'US-FED',
  tax_year integer NOT NULL REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE,
  effective_from date NOT NULL,
  effective_to date,
  value_type text NOT NULL CHECK (value_type IN ('currency', 'integer', 'decimal', 'percent', 'text', 'boolean')),
  value_numeric numeric,
  value_text text NOT NULL DEFAULT '',
  unit text NOT NULL DEFAULT '',
  authority_citation text NOT NULL,
  authority_url text NOT NULL DEFAULT '' CHECK (authority_url = '' OR authority_url LIKE 'https://%'),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'superseded')),
  supersedes_id uuid REFERENCES tax_parameters(id) ON DELETE SET NULL,
  verified_on date,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE UNIQUE INDEX IF NOT EXISTS tax_parameters_active_unique_idx
  ON tax_parameters (parameter_key, jurisdiction, tax_year)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS tax_parameters_lookup_idx
  ON tax_parameters (parameter_key, tax_year, jurisdiction);

CREATE TABLE IF NOT EXISTS publications (
  id text PRIMARY KEY,
  pub_code text NOT NULL,
  title text NOT NULL,
  tax_year integer REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE,
  revision_label text NOT NULL DEFAULT '',
  published_on date,
  tag text NOT NULL CHECK (tag IN ('Current tax year', 'Evergreen', 'Prior tax year', 'Coordinator example')),
  is_current boolean NOT NULL DEFAULT true,
  official_url text NOT NULL CHECK (official_url LIKE 'https://%'),
  note text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guides (
  slug text PRIMARY KEY,
  title text NOT NULL,
  topic_area text NOT NULL REFERENCES topic_areas(id) ON UPDATE CASCADE,
  tax_year integer NOT NULL REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  summary text NOT NULL DEFAULT '',
  short_answer text NOT NULL DEFAULT '',
  scope text NOT NULL DEFAULT '',
  source_line text NOT NULL DEFAULT '',
  at_your_site text NOT NULL DEFAULT '',
  options_heading text NOT NULL DEFAULT '',
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  references_list text[] NOT NULL DEFAULT '{}'::text[],
  starter_sets text[] NOT NULL DEFAULT '{}'::text[],
  keywords text[] NOT NULL DEFAULT '{}'::text[],
  last_reviewed_on date,
  next_review_on date,
  review_trigger text NOT NULL DEFAULT '',
  source_changed_urls text[] NOT NULL DEFAULT '{}'::text[],
  helpful_yes integer NOT NULL DEFAULT 0 CHECK (helpful_yes >= 0),
  helpful_no integer NOT NULL DEFAULT 0 CHECK (helpful_no >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS guides_status_year_idx
  ON guides (status, tax_year);

CREATE TABLE IF NOT EXISTS pub_corrections (
  id text PRIMARY KEY,
  publication_id text REFERENCES publications(id) ON UPDATE CASCADE ON DELETE SET NULL,
  publication_label text NOT NULL,
  tax_year integer NOT NULL REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE,
  page text NOT NULL,
  also_affects text NOT NULL DEFAULT '',
  what_is_wrong text NOT NULL,
  what_to_do_instead text NOT NULL,
  related_guide_slug text REFERENCES guides(slug) ON UPDATE CASCADE ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Reported' CHECK (status IN ('Reported', 'Source checked', 'Verified', 'Resolved in new edition')),
  show_on_site boolean NOT NULL DEFAULT false,
  verified_on date,
  primary_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  reported_by text NOT NULL DEFAULT '',
  reported_on date,
  external_source_type text NOT NULL DEFAULT '',
  external_source_id text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS pub_corrections_external_source_idx
  ON pub_corrections (external_source_type, external_source_id)
  WHERE external_source_type <> '' AND external_source_id <> '';

CREATE TABLE IF NOT EXISTS site_links (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('starter-link', 'tool')),
  title text NOT NULL,
  url text NOT NULL CHECK (url LIKE 'https://%'),
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_prompts (
  id text PRIMARY KEY,
  placement text NOT NULL CHECK (placement IN ('home_task', 'assistant_starter')),
  label text NOT NULL,
  href text NOT NULL DEFAULT '',
  icon_name text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key text PRIMARY KEY,
  value_text text NOT NULL,
  description text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sync_state (
  source_key text PRIMARY KEY,
  source_type text NOT NULL CHECK (source_type IN ('groupsio_api', 'gmail_list', 'irs_url', 'sheet_sync')),
  target_url text NOT NULL DEFAULT '',
  last_cursor text NOT NULL DEFAULT '',
  content_sha256 text NOT NULL DEFAULT '',
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_status text NOT NULL DEFAULT 'idle',
  last_error text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS topic_signals (
  id serial PRIMARY KEY,
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
  topic_area text NOT NULL REFERENCES topic_areas(id) ON UPDATE CASCADE,
  subgroup_name text NOT NULL DEFAULT 'main',
  messages_count integer NOT NULL DEFAULT 0 CHECK (messages_count >= 0),
  named_references_count integer NOT NULL DEFAULT 0 CHECK (named_references_count >= 0),
  possible_errors_count integer NOT NULL DEFAULT 0 CHECK (possible_errors_count >= 0),
  top_sub_tags text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (month, topic_area, subgroup_name)
);

CREATE TABLE IF NOT EXISTS guide_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
  topic_area text NOT NULL REFERENCES topic_areas(id) ON UPDATE CASCADE,
  message_count integer NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  top_sub_tags text[] NOT NULL DEFAULT '{}'::text[],
  named_references text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  draft_outline text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS moderators (
  email text PRIMARY KEY CHECK (position('@' in email) > 1),
  display_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'moderator' CHECK (role IN ('owner', 'moderator', 'reviewer')),
  is_active boolean NOT NULL DEFAULT true,
  added_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO schema_migrations (name)
VALUES ('0002-relational-reference-schema.sql')
ON CONFLICT (name) DO NOTHING;
