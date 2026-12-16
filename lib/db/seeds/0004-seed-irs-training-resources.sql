-- 0004-seed-irs-training-resources.sql
-- Seeds verified official IRS VITA/TCE training portals and publications into site_links,
-- and points the home "Study for the cert exam" task to /training/.

INSERT INTO site_links (id, kind, title, url, description, sort_order, is_active)
VALUES
  (
    'irs-link-and-learn-taxes',
    'training',
    'IRS Link & Learn Taxes',
    'https://apps.irs.gov/app/vita/',
    'Official IRS self-paced e-learning courses and workouts for Basic, Advanced, Military, International, and Foreign Student certification tracks (English and Spanish).',
    1,
    true
  ),
  (
    'irs-vita-tce-central',
    'training',
    'VITA/TCE Central (Certification Portal)',
    'https://linklearncertification.com/',
    'Official IRS certification portal to complete Volunteer Standards of Conduct, Intake/Interview & Quality Review, and tax-law exams and download Form 13615.',
    2,
    true
  ),
  (
    'irs-volunteer-training-resources',
    'training',
    'IRS Volunteer Training Resources',
    'https://www.irs.gov/individuals/volunteer-training-resources',
    'Official IRS catalog of annual training guides, test/retest materials, and supplemental volunteer training links.',
    3,
    true
  ),
  (
    'irs-link-learn-course-index',
    'training',
    'Link & Learn Taxes course index',
    'https://apps.irs.gov/app/vita/sitemap.jsp',
    'IRS course catalog organized by Basic, Advanced, Military, International, and Foreign Student tracks, with individual lessons, workouts, and certification tests.',
    4,
    true
  ),
  (
    'irs-partner-volunteer-center',
    'training',
    'IRS Partner and Volunteer Resource Center',
    'https://www.irs.gov/individuals/partner-and-volunteer-resource-center',
    'Official IRS hub for site coordinators, quality site requirements, outreach materials, and partner guidance.',
    5,
    true
  ),
  (
    'irs-pub-4961-ethics',
    'training',
    'Pub. 4961 — VITA/TCE Volunteer Standards of Conduct (Ethics Training)',
    'https://www.irs.gov/pub/irs-pdf/p4961.pdf',
    'Official IRS study material for the Volunteer Standards of Conduct. All volunteers must pass the annual VSC test and sign Form 13615 before serving.',
    6,
    true
  ),
  (
    'irs-pub-5101-intake-qr',
    'training',
    'Pub. 5101 — Intake/Interview and Quality Review Training',
    'https://www.irs.gov/pub/irs-pdf/p5101.pdf',
    'Official IRS training for volunteers whose assigned duties require Intake/Interview and Quality Review certification.',
    7,
    true
  ),
  (
    'irs-pub-4491-training-guide',
    'training',
    'Pub. 4491 — VITA/TCE Training Guide',
    'https://www.irs.gov/pub/irs-pdf/p4491.pdf',
    'Comprehensive official IRS training textbook covering Basic, Advanced, Military, and International tax-law lessons.',
    8,
    true
  ),
  (
    'irs-pub-5192-accessibility',
    'training',
    'Pub. 5192 — Ten Key Points for Communicating with People with Disabilities',
    'https://www.irs.gov/pub/irs-pdf/p5192.pdf',
    'Official IRS accessibility communication guide linked from Link & Learn Taxes.',
    9,
    true
  ),
  (
    'taxslayer-practice-lab',
    'training',
    'TaxSlayer VITA/TCE Practice Lab',
    'https://vita.taxslayerpro.com/IRSTraining',
    'Tax software practice environment for VITA/TCE volunteers. Use fictional information only; it is separate from this site.',
    10,
    true
  ),
  (
    'pub-5683-vita-tce-scope',
    'training',
    'Pub. 5683 — VITA/TCE partner and site coordinator handbook',
    'https://www.irs.gov/pub/irs-pdf/p5683.pdf',
    'Official IRS publication, revised October 2026.',
    11,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  kind = EXCLUDED.kind,
  title = EXCLUDED.title,
  url = EXCLUDED.url,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();

UPDATE site_prompts
SET href = '/training/',
    updated_at = now()
WHERE id = 'task-cert-exam';
