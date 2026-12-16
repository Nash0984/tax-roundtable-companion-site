-- 0006-training-learning-content.sql
-- Store the learning path and certification tracks as editable Neon content.

CREATE TABLE IF NOT EXISTS training_steps (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS training_step_resources (
  step_id text NOT NULL REFERENCES training_steps(id) ON DELETE CASCADE,
  site_link_id text NOT NULL REFERENCES site_links(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (step_id, site_link_id)
);

CREATE TABLE IF NOT EXISTS training_tracks (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kicker text NOT NULL DEFAULT '',
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  guide_label text NOT NULL DEFAULT '',
  guide_href text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT training_tracks_guide_href_internal
    CHECK (guide_href = '' OR guide_href ~ '^/(guides|files|calendar|errata)/')
);

CREATE INDEX IF NOT EXISTS training_steps_active_order_idx
  ON training_steps (sort_order, id)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS training_tracks_active_order_idx
  ON training_tracks (sort_order, id)
  WHERE is_active = true;
