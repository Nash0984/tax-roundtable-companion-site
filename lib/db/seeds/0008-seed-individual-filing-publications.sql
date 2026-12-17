-- 0008-seed-individual-filing-publications.sql
-- Idempotent seed of core IRS individual-filing publications (Pub 17 and Form 1040 Instructions)
-- to support both VITA/TCE volunteer workflows and broader individual-level filing questions.

INSERT INTO publications (id, pub_code, title, tax_year, revision_label, tag, is_current, official_url, note, sort_order)
VALUES
  (
    'pub-17-2025',
    'Pub 17',
    'Pub. 17 — Your Federal Income Tax (For Individuals)',
    2025,
    '2025 Returns',
    'Prior tax year',
    false,
    'https://www.irs.gov/pub/irs-pdf/p17.pdf',
    'Latest published IRS edition (2025 returns) until the 2026 edition posts',
    14
  ),
  (
    'inst-1040-2025',
    'Inst 1040',
    'Instructions for Form 1040 (and Form 1040-SR)',
    2025,
    '2025 Returns',
    'Prior tax year',
    false,
    'https://www.irs.gov/pub/irs-pdf/i1040gi.pdf',
    'Latest published IRS edition (2025 returns) covering Form 1040 and Schedules 1, 1-A, 2, and 3',
    15
  )
ON CONFLICT (id) DO UPDATE SET
  pub_code = EXCLUDED.pub_code,
  title = EXCLUDED.title,
  tax_year = EXCLUDED.tax_year,
  revision_label = EXCLUDED.revision_label,
  tag = EXCLUDED.tag,
  is_current = EXCLUDED.is_current,
  official_url = EXCLUDED.official_url,
  note = EXCLUDED.note,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();
