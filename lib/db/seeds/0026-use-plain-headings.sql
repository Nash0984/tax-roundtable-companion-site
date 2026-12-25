-- 0026-use-plain-headings.sql
-- Shorter guide titles and home page wording. Anything a moderator has reworded is left alone.

BEGIN;

UPDATE guides AS g SET title = t.new_title, updated_at = now()
FROM (VALUES
  ('working-families-tax-cuts-schedule-1a', 'Working Families Tax Cuts: Tips, Overtime, Car Loan Interest, and Senior Deduction (Schedule 1-A)', 'Tips, overtime, car loans and age 65: the Schedule 1-A deductions'),
  ('handling-efile-rejects-and-form-8962-mismatches', 'Handling e-file rejects, Form 1095-A/8962 mismatches, and paper fallback', 'Fix an e-file reject, or file on paper'),
  ('irs-letters-identity-theft-and-litc-tas-referrals', 'IRS letters, Form 14039 identity theft, and LITC or TAS referrals', 'IRS letters, identity theft and where to refer'),
  ('virtual-drop-off-returns-and-form-14446', 'Virtual and drop-off VITA/TCE returns, Form 14446, and scope checks', 'Virtual and drop-off returns (Form 14446)'),
  ('quality-site-requirements-and-form-6729c-reviews', 'Quality Site Requirements (QSR), SPEC site reviews, and Form 6729-C', 'Quality Site Requirements and IRS site reviews'),
  ('marketplace-form-1095a-and-form-8962', 'Marketplace coverage (Form 1095-A), SLCSP, and Form 8962 reconciliation', 'Marketplace health coverage: Forms 1095-A and 8962'),
  ('form-w4-2027-withholding-and-credits-worksheet', '2027 Form W-4: Step 3 Credits Worksheet, PRWORA caution, and withholding updates', '2027 Form W-4: what changed'),
  ('vita-tce-certification-and-form-13615', 'Annual volunteer certification, Link & Learn Taxes, and Form 13615', 'Volunteer certification and Form 13615'),
  ('foreign-student-and-nonresident-form-1040nr', 'Foreign students, scholars, and nonresident returns (Form 1040-NR and Pub. 4011)', 'Foreign students and scholars: Form 1040-NR'),
  ('itin-form-w7-and-prwora-refundable-credit-rules', 'ITIN applications (Form W-7), CAAs, and TY2026 refundable credit rules', 'ITINs: applying with Form W-7, and which credits fit'),
  ('interpreter-and-language-support-at-vita-sites', 'Language support and interpreting at VITA/TCE sites', 'Interpreters and language help at a tax site'),
  ('marketing-and-outreach-for-vita-tce-sites', 'Outreach and marketing for VITA/TCE sites', 'Outreach for a tax site')
) AS t(slug, old_title, new_title)
WHERE g.slug = t.slug AND g.title = t.old_title;

UPDATE site_settings SET
  value_text = 'An independent guide for VITA and TCE tax volunteers. Not an official IRS website.',
  updated_at = now()
WHERE setting_key = 'peer_bar_text'
  AND value_text LIKE 'Free Tax Prep Roundtable is an independent learning and reference resource%';

-- The home page shows the first four tasks.
UPDATE site_prompts AS p SET sort_order = t.sort_order, updated_at = now()
FROM (VALUES
  ('task-irs-letters', 2),
  ('task-efile-reject', 3),
  ('task-current-numbers', 4),
  ('task-pub-errata', 5)
) AS t(id, sort_order)
WHERE p.id = t.id AND p.placement = 'home_task';

COMMIT;
