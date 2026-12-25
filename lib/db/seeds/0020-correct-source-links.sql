-- 0020-correct-source-links.sql
-- Points four dates and two sources at pages that say what the site says they say.

BEGIN;

-- The old links roll forward each season and now show 2027 dates.
UPDATE irs_calendar_milestones AS milestone SET
  source_label = fixed.label,
  source_url = fixed.url,
  verified_on = '2026-12-25',
  updated_at = now()
FROM (VALUES
  ('ty2025-season-opened', 'IRS opens the 2026 filing season', 'https://www.irs.gov/newsroom/irs-opens-2026-filing-season'),
  ('ty2025-w2-1099-nec-due', 'Pub. 509 (2026)', 'https://www.irs.gov/pub/irs-prior/p509--2026.pdf'),
  ('ty2025-federal-filing-deadline', 'Pub. 509 (2026)', 'https://www.irs.gov/pub/irs-prior/p509--2026.pdf'),
  ('ty2025-extended-filing-deadline', 'Pub. 509 (2026)', 'https://www.irs.gov/pub/irs-prior/p509--2026.pdf')
) AS fixed(id, label, url)
WHERE milestone.id = fixed.id
  AND milestone.source_url IN ('https://www.irs.gov/individual-tax-filing', 'https://www.irs.gov/instructions/iw2w3');

UPDATE guides SET
  sources = replace(
    replace(sources::text, 'Foreign Student and Scholar Quick Reference', 'Electronic Toolkit for Nonresident Alien VITA/TCE Sites'),
    'Quick-reference summary of Form 1040-NR credits and rules.',
    'IRS training slides for sites that prepare nonresident returns.'
  )::jsonb,
  updated_at = now()
WHERE slug = 'foreign-student-and-nonresident-form-1040nr';

UPDATE handouts SET
  sources = replace(
    sources::text,
    'https://www.law.cornell.edu/uscode/text/26/6409',
    'https://www.govinfo.gov/link/uscode/26/6409'
  )::jsonb,
  updated_at = now()
WHERE id = 'tax-refund-and-benefits';

COMMIT;
