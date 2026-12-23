CREATE TABLE IF NOT EXISTS schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO schema_migrations (name)
VALUES ('0001-schema-migrations.sql')
ON CONFLICT (name) DO NOTHING;
