-- 0010-remove-duplicate-site-setting-keys.sql
-- Removes legacy duplicate site_settings alias keys after ensuring the single
-- authoritative keys are populated.

BEGIN;

-- Backfill any missing authoritative key from its legacy alias for older environments.
INSERT INTO site_settings (setting_key, value_text, description)
SELECT 'site_title', value_text, 'Main site title displayed in the header and page metadata.'
FROM site_settings
WHERE setting_key = 'site_name'
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO site_settings (setting_key, value_text, description)
SELECT 'groups_io_url', value_text, 'Volunteer discussion group link.'
FROM site_settings
WHERE setting_key = 'community_discussion_url'
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO site_settings (setting_key, value_text, description)
SELECT 'peer_bar_text', value_text, 'Top announcement bar text.'
FROM site_settings
WHERE setting_key = 'peer_bar_notice'
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO site_settings (setting_key, value_text, description)
SELECT 'footer_disclaimer', value_text, 'Footer disclaimer text.'
FROM site_settings
WHERE setting_key = 'footer_notice'
ON CONFLICT (setting_key) DO NOTHING;

-- Refuse to delete legacy keys unless every authoritative key is present and non-empty.
DO $$
DECLARE
  missing_keys text[];
BEGIN
  SELECT array_agg(required_key ORDER BY required_key)
  INTO missing_keys
  FROM unnest(ARRAY[
    'site_title',
    'groups_io_url',
    'peer_bar_text',
    'footer_disclaimer'
  ]) AS required_key
  WHERE NOT EXISTS (
    SELECT 1
    FROM site_settings
    WHERE setting_key = required_key
      AND value_text IS NOT NULL
      AND length(btrim(value_text)) > 0
  );

  IF missing_keys IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot remove legacy site_settings keys; missing or empty authoritative keys: %',
      array_to_string(missing_keys, ', ');
  END IF;
END
$$;

DELETE FROM site_settings
WHERE setting_key IN (
  'site_name',
  'community_discussion_url',
  'peer_bar_notice',
  'footer_notice'
);

INSERT INTO schema_migrations (name)
VALUES ('0010-remove-duplicate-site-setting-keys.sql')
ON CONFLICT (name) DO NOTHING;

COMMIT;
