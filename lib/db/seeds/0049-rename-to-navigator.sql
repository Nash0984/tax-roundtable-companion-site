-- 0049-rename-to-navigator.sql
-- The product is Free Tax Prep Navigator. Each update matches the old wording only,
-- so anything a moderator has reworded is left alone. The Groups.io group keeps its address.

BEGIN;

UPDATE site_settings SET value_text = 'Free Tax Prep Navigator', updated_at = now()
WHERE setting_key = 'site_title' AND value_text = 'Free Tax Prep Roundtable';

UPDATE site_settings
SET value_text = replace(value_text, 'The Roundtable does not', 'Free Tax Prep Navigator does not'),
    updated_at = now()
WHERE setting_key = 'footer_disclaimer' AND value_text LIKE '%The Roundtable does not%';

UPDATE training_steps
SET description = replace(replace(replace(description,
      'This Roundtable', 'This site'), 'The Roundtable', 'This site'), 'the Roundtable', 'this site'),
    updated_at = now()
WHERE description ILIKE '%the Roundtable%' OR description LIKE '%This Roundtable%';

UPDATE site_links
SET description = replace(description, 'separate from the Roundtable', 'separate from this site'),
    updated_at = now()
WHERE description LIKE '%separate from the Roundtable%';

UPDATE site_pages
SET sections = replace(sections::text, 'The Roundtable''s [email group]', 'The [email group]')::jsonb,
    updated_at = now()
WHERE sections::text LIKE '%The Roundtable''s [email group]%';

UPDATE site_prompts SET label = 'Study for certification', updated_at = now()
WHERE id = 'task-cert-exam' AND label = 'Study for the cert exam';

COMMIT;
