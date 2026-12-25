-- 0017-tax-number-topics.sql
-- Groups tax numbers by topic, in the order a volunteer meets them on a return.

ALTER TABLE tax_parameters ADD COLUMN IF NOT EXISTS topic TEXT NOT NULL DEFAULT 'Other numbers';
ALTER TABLE tax_parameters ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 1000;

INSERT INTO schema_migrations (name)
VALUES ('0017-tax-number-topics.sql')
ON CONFLICT (name) DO NOTHING;
