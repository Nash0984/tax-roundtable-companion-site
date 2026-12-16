-- 0008-topic-sections-and-training-metadata.sql
-- Moves topic section placement, core training reference flags, training source/stage labels,
-- and missing site settings into Neon so the frontend no longer relies on hardcoded lists or regexes.

ALTER TABLE topic_areas
  ADD COLUMN IF NOT EXISTS section text NOT NULL DEFAULT 'tax_prep_reference'
    CHECK (section IN ('tax_prep_reference', 'site_ops', 'both'));

UPDATE topic_areas
SET section = 'site_ops', updated_at = now()
WHERE id IN ('grants-compliance-and-spec', 'site-ops-events-and-admin');

UPDATE topic_areas
SET section = 'both', updated_at = now()
WHERE id = 'virtual-diy-and-scope';

ALTER TABLE site_links
  ADD COLUMN IF NOT EXISTS is_core_training_reference boolean NOT NULL DEFAULT false;

UPDATE site_links
SET is_core_training_reference = true, updated_at = now()
WHERE kind = 'training' AND source_type = 'official_irs';

CREATE TABLE IF NOT EXISTS training_source_types (
  id text PRIMARY KEY,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO training_source_types (id, label, sort_order)
VALUES
  ('official_irs', 'IRS', 1),
  ('partner', 'Partner', 2),
  ('software', 'Software', 3),
  ('other', 'Other source', 4)
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

CREATE TABLE IF NOT EXISTS training_stages (
  id text PRIMARY KEY,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO training_stages (id, label, sort_order)
VALUES
  ('universal', 'Universal', 1),
  ('role-orientation', 'Role orientation', 2),
  ('task-learning', 'Task learning', 3),
  ('practice', 'Practice', 4),
  ('self-check', 'Self-check', 5),
  ('certification', 'Certification', 6),
  ('handoff', 'Coordinator handoff', 7)
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

INSERT INTO site_settings (setting_key, value_text, description)
VALUES
  ('groups_io_url', 'https://taxroundtable.groups.io/g/main', 'Volunteer discussion group link.'),
  ('groups_io_label', 'Ask other volunteers on Groups.io', 'Volunteer discussion group link label.')
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO schema_migrations (name)
VALUES ('0008-topic-sections-and-training-metadata.sql')
ON CONFLICT (name) DO NOTHING;
