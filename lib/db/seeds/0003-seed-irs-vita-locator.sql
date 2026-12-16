-- 0003-seed-irs-vita-locator.sql
-- Adds the official IRS VITA/TCE locator as a managed site resource.

INSERT INTO site_links (id, kind, title, url, description, sort_order, is_active)
VALUES (
  'irs-vita-tce-site-locator',
  'tool',
  'IRS VITA/TCE site locator',
  'https://freetaxassistance.for.irs.gov/s/sitelocator',
  'Find free tax preparation locations with the official IRS locator.',
  8,
  true
)
ON CONFLICT (id) DO NOTHING;
