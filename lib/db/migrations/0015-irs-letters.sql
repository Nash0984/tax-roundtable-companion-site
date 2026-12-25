-- 0015-irs-letters.sql
-- What common IRS letters mean and what to do next. Also lets a handout be for the tax site itself.

CREATE TABLE IF NOT EXISTS irs_letters (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- Every number printed on a letter this entry covers, such as CP75 and CP75A.
  codes TEXT[] NOT NULL CHECK (cardinality(codes) > 0),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  reply_needed BOOLEAN NOT NULL,
  deadline TEXT NOT NULL,
  steps TEXT[] NOT NULL CHECK (cardinality(steps) > 0),
  papers TEXT[] NOT NULL DEFAULT '{}',
  -- For the volunteer. It does not print on the client's sheet.
  site_note TEXT NOT NULL DEFAULT '',
  keywords TEXT[] NOT NULL DEFAULT '{}',
  sources JSONB NOT NULL CHECK (jsonb_typeof(sources) = 'array' AND jsonb_array_length(sources) > 0),
  verified_on DATE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE handouts DROP CONSTRAINT IF EXISTS handouts_audience_check;
ALTER TABLE handouts ADD CONSTRAINT handouts_audience_check CHECK (audience IN ('client', 'letter', 'site'));

INSERT INTO schema_migrations (name)
VALUES ('0015-irs-letters.sql')
ON CONFLICT (name) DO NOTHING;
