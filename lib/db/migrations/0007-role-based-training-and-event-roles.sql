-- 0007-role-based-training-and-event-roles.sql
-- Adds editable role-based learning metadata and optional partner-event audiences.
-- Existing reference content and partner submissions remain intact.

ALTER TABLE training_steps
  ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'task-learning'
    CHECK (stage IN ('universal', 'role-orientation', 'task-learning', 'practice', 'self-check', 'certification', 'handoff')),
  ADD COLUMN IF NOT EXISTS is_universal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_year integer REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE;

ALTER TABLE site_links
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'other'
    CHECK (source_type IN ('official_irs', 'partner', 'software', 'other')),
  ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS tax_year integer REFERENCES tax_seasons(tax_year) ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS training_roles (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL,
  duties text NOT NULL DEFAULT '',
  certification_guidance text NOT NULL DEFAULT '',
  guide_label text NOT NULL DEFAULT '',
  guide_href text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT training_roles_guide_href_internal
    CHECK (guide_href = '' OR guide_href ~ '^/(guides|files|calendar|errata)/')
);

CREATE INDEX IF NOT EXISTS training_roles_active_order_idx
  ON training_roles (sort_order, id)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS training_role_steps (
  role_id text NOT NULL REFERENCES training_roles(id) ON DELETE CASCADE,
  step_id text NOT NULL REFERENCES training_steps(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (role_id, step_id)
);

CREATE INDEX IF NOT EXISTS training_role_steps_step_idx
  ON training_role_steps (step_id, role_id);

CREATE TABLE IF NOT EXISTS training_role_resources (
  role_id text NOT NULL REFERENCES training_roles(id) ON DELETE CASCADE,
  site_link_id text NOT NULL REFERENCES site_links(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (role_id, site_link_id)
);

CREATE INDEX IF NOT EXISTS training_role_resources_link_idx
  ON training_role_resources (site_link_id, role_id);

CREATE TABLE IF NOT EXISTS partner_event_roles (
  event_id uuid NOT NULL REFERENCES partner_events(id) ON DELETE CASCADE,
  role_id text NOT NULL REFERENCES training_roles(id) ON DELETE RESTRICT,
  PRIMARY KEY (event_id, role_id)
);

CREATE INDEX IF NOT EXISTS partner_event_roles_role_idx
  ON partner_event_roles (role_id, event_id);

INSERT INTO schema_migrations (name)
VALUES ('0007-role-based-training-and-event-roles.sql')
ON CONFLICT (name) DO NOTHING;
