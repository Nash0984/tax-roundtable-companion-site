-- 0005-seed-training-learning-content.sql
-- Seed the editable learning sequence and IRS certification track descriptions.

INSERT INTO training_steps (id, title, description, sort_order, is_active)
VALUES
  (
    'ethics-intake',
    'Complete the annual Volunteer Standards of Conduct test',
    'Every VITA/TCE volunteer must pass the annual Volunteer Standards of Conduct test and sign and date Form 13615 before serving. Intake/Interview and Quality Review requirements depend on assigned duties.',
    1,
    true
  ),
  (
    'tax-law',
    'Study the tax-law track required for your assigned duties',
    'Use current IRS Link & Learn lessons and skill workouts when your assigned duties involve tax-law work. The required course level depends on the work you perform and the returns within your site scope.',
    2,
    true
  ),
  (
    'practice-lab',
    'Practice in the official software training environment',
    'Use the VITA/TCE Practice Lab with fictional information to learn software entry, diagnostics, and review steps. Do not use real taxpayer records in practice.',
    3,
    true
  ),
  (
    'certification',
    'Complete the certification tests assigned to your duties',
    'Use VITA/TCE Central for the tests required by your assigned duties. Follow current IRS instructions for the test level and sign Form 13615 after passing the annual Volunteer Standards of Conduct test.',
    4,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

INSERT INTO training_step_resources (step_id, site_link_id, sort_order)
VALUES
  ('ethics-intake', 'irs-pub-4961-ethics', 1),
  ('ethics-intake', 'irs-pub-5101-intake-qr', 2),
  ('tax-law', 'irs-link-and-learn-taxes', 1),
  ('tax-law', 'irs-link-learn-course-index', 2),
  ('tax-law', 'irs-pub-4491-training-guide', 3),
  ('practice-lab', 'taxslayer-practice-lab', 1),
  ('certification', 'irs-vita-tce-central', 1)
ON CONFLICT (step_id, site_link_id) DO UPDATE SET
  sort_order = EXCLUDED.sort_order;

INSERT INTO training_tracks (
  id, kicker, title, description, guide_label, guide_href, sort_order, is_active
)
VALUES
  (
    'basic',
    'Core preparer',
    'Basic',
    'Filing basics, filing status, dependents, wages, interest, retirement and Social Security income, standard deduction, EIC, Child Tax Credit, and education credits.',
    'Browse tax law guides',
    '/guides/?topic=tax-law-and-forms',
    1,
    true
  ),
  (
    'advanced',
    'Full-scope preparer',
    'Advanced',
    'Builds on Basic with in-scope self-employment, capital gains, Premium Tax Credit, Health Savings Accounts, and amended or prior-year returns.',
    'Check VITA/TCE scope',
    '/guides/?topic=virtual-diy-and-scope&year=all',
    2,
    true
  ),
  (
    'specialty',
    'Specialty modules',
    'Military, International & Foreign Student',
    'Military income and adjustments, foreign tax credit, residency status, nonresident income, tax treaties, and Individual Taxpayer Identification Numbers (ITINs).',
    'Browse ITIN and specialty guides',
    '/guides/?topic=itin-caa-and-immigrant-support&year=all',
    3,
    true
  ),
  (
    'site-leadership',
    'Retired: use role-based learning paths',
    'Retired: use role-based learning paths',
    'This older combined track is no longer published. Site coordinator and quality reviewer duties have separate role-based learning paths.',
    '',
    '',
    4,
    false
  )
ON CONFLICT (id) DO UPDATE SET
  kicker = EXCLUDED.kicker,
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  guide_label = EXCLUDED.guide_label,
  guide_href = EXCLUDED.guide_href,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

UPDATE training_tracks
SET is_active = false, updated_at = now()
WHERE id = 'site-leadership';
