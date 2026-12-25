-- 0017-tax-number-topics.sql
-- Groups tax numbers by topic, in the order a volunteer meets them on a return.
-- A table of its own, because the site's database account does not own tax_parameters
-- on the live database and so cannot add columns to it.

CREATE TABLE IF NOT EXISTS tax_number_topics (
  parameter_key TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

INSERT INTO schema_migrations (name)
VALUES ('0017-tax-number-topics.sql')
ON CONFLICT (name) DO NOTHING;
