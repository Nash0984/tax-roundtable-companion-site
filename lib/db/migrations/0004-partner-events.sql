-- 0004-partner-events.sql
-- Adds moderated partner event submissions without changing existing records.

CREATE TABLE partner_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 5 AND 160),
  organization_name text NOT NULL CHECK (length(trim(organization_name)) BETWEEN 2 AND 120),
  organization_domain text NOT NULL CHECK (
    length(organization_domain) BETWEEN 3 AND 253
    AND organization_domain = lower(organization_domain)
    AND position('@' in organization_domain) = 0
  ),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 20 AND 2500),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  time_zone text NOT NULL CHECK (length(trim(time_zone)) BETWEEN 1 AND 80),
  event_format text NOT NULL CHECK (event_format IN ('online', 'in_person', 'hybrid')),
  location text NOT NULL DEFAULT '' CHECK (length(location) <= 200),
  event_url text NOT NULL CHECK (event_url LIKE 'https://%'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  submitter_user_id text NOT NULL,
  reviewed_by_user_id text,
  reviewed_at timestamptz,
  review_reason text NOT NULL DEFAULT '' CHECK (length(review_reason) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK (event_format = 'online' OR length(trim(location)) > 0)
);

CREATE INDEX partner_events_public_dates_idx
  ON partner_events (starts_at, ends_at)
  WHERE status = 'approved';

CREATE INDEX partner_events_submitter_created_idx
  ON partner_events (submitter_user_id, created_at DESC);

CREATE INDEX partner_events_pending_created_idx
  ON partner_events (created_at ASC)
  WHERE status = 'pending';

INSERT INTO schema_migrations (name)
VALUES ('0004-partner-events.sql')
ON CONFLICT (name) DO NOTHING;
