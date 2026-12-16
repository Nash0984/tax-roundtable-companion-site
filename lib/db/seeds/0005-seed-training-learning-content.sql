-- 0005-seed-training-learning-content.sql
-- Seed the editable learning sequence and IRS certification track descriptions.

INSERT INTO training_steps (id, title, description, sort_order, is_active)
VALUES
  (
    'ethics-intake',
    'Complete required ethics and intake training',
    'Every VITA and TCE volunteer must complete the annual Volunteer Standards of Conduct and Intake/Interview & Quality Review training before serving.',
    1,
    true
  ),
  (
    'tax-law',
    'Study your tax-law track in Link & Learn Taxes',
    'Work through the self-paced IRS lessons and skill workouts for your role. Use the course index to find the Basic, Advanced, Military, International, and Foreign Student lessons, and keep Pub. 4491 and Pub. 4012 available as references.',
    2,
    true
  ),
  (
    'practice-lab',
    'Practice hands-on in the Tax Software Practice Lab',
    'Prepare sample returns in the VITA/TCE Practice Lab to build familiarity with intake sheets, income entry, credits, and quality-review checks before the exam.',
    3,
    true
  ),
  (
    'certification',
    'Complete certification tests and sign Form 13615',
    'Use VITA/TCE Central to complete the required certification tests, follow the current passing-score instructions, and download and sign your Volunteer Standards of Conduct Agreement for your site coordinator.',
    4,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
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
    'Site leadership & quality review',
    'Site Coordinator & Quality Reviewer',
    'Quality Site Requirements, Form 13614-C intake review, independent second-person quality review, software setup, and volunteer certification tracking.',
    'Browse coordinator guides',
    '/guides/?starter=New+coordinator+starter&year=all',
    4,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  kicker = EXCLUDED.kicker,
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  guide_label = EXCLUDED.guide_label,
  guide_href = EXCLUDED.guide_href,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();
