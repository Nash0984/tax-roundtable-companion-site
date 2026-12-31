-- One row for each cited source, written by the nightly source check.
CREATE TABLE IF NOT EXISTS source_checks (
  url               text PRIMARY KEY,
  content_sha256    text NOT NULL DEFAULT '',
  last_checked_at   timestamptz,
  last_status       text NOT NULL DEFAULT 'ok' CHECK (last_status IN ('ok', 'unreachable', 'too_large')),
  failures_in_a_row integer NOT NULL DEFAULT 0,
  changed_at        timestamptz,
  checked_off_at    timestamptz,
  checked_off_by    text NOT NULL DEFAULT '',
  seen_figures      jsonb NOT NULL DEFAULT '[]',
  baseline_absent   jsonb NOT NULL DEFAULT '[]',
  newly_absent      jsonb NOT NULL DEFAULT '[]'
);

-- The last run that finished, so the desk can warn when the job stops.
CREATE TABLE IF NOT EXISTS source_check_runs (
  id           integer PRIMARY KEY CHECK (id = 1),
  completed_at timestamptz NOT NULL,
  checked      integer NOT NULL,
  changed      integer NOT NULL,
  unreachable  integer NOT NULL
);
