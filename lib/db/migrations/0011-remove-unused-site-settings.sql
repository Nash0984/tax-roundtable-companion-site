-- 0011-remove-unused-site-settings.sql
-- Remove settings that are no longer read by the application.

BEGIN;

DELETE FROM site_settings
WHERE setting_key IN (
  'content_as_of',
  'dear_brad_mode',
  'search_tab_label'
);

INSERT INTO schema_migrations (name)
VALUES ('0011-remove-unused-site-settings.sql')
ON CONFLICT (name) DO NOTHING;

COMMIT;
