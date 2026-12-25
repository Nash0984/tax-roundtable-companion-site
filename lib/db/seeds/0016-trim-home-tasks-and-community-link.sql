-- 0016-trim-home-tasks-and-community-link.sql
-- Idempotent seed pointing three homepage tasks at the page that does the job, and hiding the vitaresources.net link.
-- Run after 0002, which first inserted these rows.

BEGIN;

UPDATE site_prompts AS prompt
SET href = target.href,
    updated_at = now()
FROM (VALUES
  ('task-scope', '/tools/?tab=triage'),
  ('task-current-numbers', '/figures/'),
  ('task-efile-reject', '/reject-codes/')
) AS target(id, href)
WHERE prompt.id = target.id
  AND prompt.href IS DISTINCT FROM target.href;

UPDATE site_links
SET is_active = false,
    updated_at = now()
WHERE id = 'vitaresources-community'
  AND is_active = true;

COMMIT;
