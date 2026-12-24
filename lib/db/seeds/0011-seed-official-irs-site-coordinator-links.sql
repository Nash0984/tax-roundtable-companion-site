-- 0011-seed-official-irs-site-coordinator-links.sql
-- Idempotent seed of official IRS Site Coordinator, Training/Certification, and Form 13614-C links.

INSERT INTO site_links (id, kind, title, url, description, sort_order, is_active)
VALUES
  (
    'irs-site-coordinator-corner',
    'starter-link',
    'IRS Site Coordinator Corner',
    'https://www.irs.gov/individuals/site-coordinator-corner',
    'Official IRS hub for VITA/TCE site coordinators with Quality Site Requirements (QSR), site operation tools, and partner guidance.',
    15,
    true
  ),
  (
    'irs-pub-5088-coordinator-training',
    'starter-link',
    'IRS Pub. 5088 — VITA/TCE Site Coordinator Training',
    'https://www.irs.gov/pub/irs-pdf/p5088.pdf',
    'Official IRS training guide covering VITA/TCE program guidelines, site setup, volunteer management, and quality review.',
    16,
    true
  ),
  (
    'irs-form-13614c',
    'starter-link',
    'IRS Form 13614-C — Intake/Interview and Quality Review Sheet',
    'https://www.irs.gov/pub/irs-pdf/f13614c.pdf',
    'Required IRS intake, interview, and quality review form used for every tax return prepared at a VITA/TCE site.',
    17,
    true
  ),
  (
    'irs-pub-5325-training-cert',
    'starter-link',
    'IRS Pub. 5325 — Fact Sheet: Filing Season Training for SPEC Partners and Volunteers',
    'https://www.irs.gov/pub/irs-pdf/p5325.pdf',
    'Official IRS overview of annual volunteer certification requirements, Link & Learn Taxes tracks, and Form 13615.',
    18,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  kind = EXCLUDED.kind,
  title = EXCLUDED.title,
  url = EXCLUDED.url,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;
