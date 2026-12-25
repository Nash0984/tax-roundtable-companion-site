-- 0015-seed-errata-13615-and-530a-pubs.sql
-- Idempotent seed adding Form 13615 checkmark printing errata (ERR-2026-005) and Form 4547 / Pub 4299 publications.

INSERT INTO publications (
  id, pub_code, title, tax_year, revision_label, published_on,
  tag, is_current, official_url, note, sort_order
)
VALUES
  (
    'form-4547-2026',
    'Form 4547',
    'Trump Account Election(s) & $1,000 Pilot Contribution',
    2026,
    'Rev. 12-2025',
    '2025-12-01',
    'Current tax year',
    true,
    'https://www.irs.gov/pub/irs-pdf/f4547.pdf',
    'Elects a 530A childhood account (under 18 with valid SSN) and the $1,000 pilot deposit for U.S.-citizen children born 2025–2028.',
    26
  ),
  (
    'pub-4299-evergreen',
    'Pub 4299',
    'Privacy, Confidentiality, and Civil Rights — A Public Trust',
    2026,
    'Evergreen',
    NULL,
    'Evergreen',
    true,
    'https://www.irs.gov/pub/irs-pdf/p4299.pdf',
    'Required privacy, browser autofill, and taxpayer data protection rules for all VITA and TCE sites (QSR #10).',
    27
  )
ON CONFLICT (id) DO UPDATE SET
  pub_code = EXCLUDED.pub_code,
  title = EXCLUDED.title,
  tax_year = EXCLUDED.tax_year,
  revision_label = EXCLUDED.revision_label,
  published_on = EXCLUDED.published_on,
  tag = EXCLUDED.tag,
  is_current = EXCLUDED.is_current,
  official_url = EXCLUDED.official_url,
  note = EXCLUDED.note,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES (
  'correction-2026-form-13615-print',
  NULL,
  'Form 13615',
  2026,
  'E-signed PDF checkmarks',
  'Safari & Edge PDF printing',
  'E-signed Form 13615 PDFs downloaded from Link & Learn Taxes can omit passed-exam checkmarks when printed directly from Safari or Microsoft Edge.',
  'Open and print e-signed Form 13615 PDFs using Google Chrome, Mozilla Firefox, or Adobe Acrobat Reader so passed-exam checkmarks render reliably.',
  'vita-tce-certification-and-form-13615',
  'Verified',
  true,
  '2026-12-19',
  '[{"label": "IRS Link & Learn Taxes", "url": "https://linklearncertification.com/"}]'::jsonb,
  'Primary-source check'
)
ON CONFLICT (id) DO UPDATE SET
  publication_id = EXCLUDED.publication_id,
  publication_label = EXCLUDED.publication_label,
  tax_year = EXCLUDED.tax_year,
  page = EXCLUDED.page,
  also_affects = EXCLUDED.also_affects,
  what_is_wrong = EXCLUDED.what_is_wrong,
  what_to_do_instead = EXCLUDED.what_to_do_instead,
  related_guide_slug = EXCLUDED.related_guide_slug,
  status = EXCLUDED.status,
  show_on_site = EXCLUDED.show_on_site,
  verified_on = EXCLUDED.verified_on,
  primary_sources = EXCLUDED.primary_sources,
  reported_by = EXCLUDED.reported_by,
  updated_at = now();
