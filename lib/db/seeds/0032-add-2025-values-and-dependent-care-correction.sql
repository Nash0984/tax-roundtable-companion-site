-- 0032-add-2025-values-and-dependent-care-correction.sql
-- The 2025 side of numbers added in 0029, and one more Pub. 4491 error.

BEGIN;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  ('charity_deduction_no_itemizing', 'Cash gifts to charity without itemizing: not a joint return', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'Not allowed', 'text',
   '26 U.S.C. 170(p)', 'https://www.govinfo.gov/link/uscode/26/170', 'active', '2026-12-25', 'Starts with 2026 returns.'),
  ('charity_deduction_no_itemizing_joint', 'Cash gifts to charity without itemizing: joint return', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'Not allowed', 'text',
   '26 U.S.C. 170(p)', 'https://www.govinfo.gov/link/uscode/26/170', 'active', '2026-12-25', 'Starts with 2026 returns.'),
  ('ptc_repayment_cap', 'Cap on paying back advance premium tax credit', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, '$375 to $3,250 when income is below 400% of the poverty line', 'text',
   '2025 Form 8962 instructions, Table 5', 'https://www.irs.gov/pub/irs-prior/i8962--2025.pdf', 'active', '2026-12-25', 'Single: $375, $975 or $1,625 by income. Everyone else: $750, $1,950 or $3,250. No cap at 400% or more.'),
  ('ptc_income_limit_household_1', 'Premium tax credit income limit: household of 1', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'No upper limit', 'text',
   '26 U.S.C. 36B(c)(1)(E)', 'https://www.govinfo.gov/link/uscode/26/36B', 'active', '2026-12-25', 'Through 2025, a household over 400% of the poverty line could still get a credit.'),
  ('ptc_income_limit_household_2', 'Premium tax credit income limit: household of 2', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'No upper limit', 'text',
   '26 U.S.C. 36B(c)(1)(E)', 'https://www.govinfo.gov/link/uscode/26/36B', 'active', '2026-12-25', 'Through 2025, a household over 400% of the poverty line could still get a credit.'),
  ('ptc_income_limit_household_3', 'Premium tax credit income limit: household of 3', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'No upper limit', 'text',
   '26 U.S.C. 36B(c)(1)(E)', 'https://www.govinfo.gov/link/uscode/26/36B', 'active', '2026-12-25', 'Through 2025, a household over 400% of the poverty line could still get a credit.'),
  ('ptc_income_limit_household_4', 'Premium tax credit income limit: household of 4', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'No upper limit', 'text',
   '26 U.S.C. 36B(c)(1)(E)', 'https://www.govinfo.gov/link/uscode/26/36B', 'active', '2026-12-25', 'Through 2025, a household over 400% of the poverty line could still get a credit.'),
  ('form_1099_k_threshold', 'Payment apps and online stores must send Form 1099-K for payments over', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, '$20,000 and more than 200 transactions', 'text',
   'IRS: Understanding your Form 1099-K', 'https://www.irs.gov/businesses/understanding-your-form-1099-k', 'active', '2026-12-25', 'Both must be met.'),
  ('qbi_minimum_deduction', 'Qualified business income deduction: least a person gets', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, 'No minimum', 'text',
   '26 U.S.C. 199A(i)', 'https://www.govinfo.gov/link/uscode/26/199A', 'active', '2026-12-25', 'The $400 minimum starts with 2026 returns.'),
  ('estimated_tax_penalty_floor', 'Penalty for paying too little during the year: none if the balance due is under', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 1000, '$1,000', 'USD',
   'IRS Tax Topic 306', 'https://www.irs.gov/taxtopics/tc306', 'active', '2026-12-25', 'Set by law, with no yearly change.')
ON CONFLICT DO NOTHING;

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  ('correction-pub-4491-dependent-care-rate', NULL, 'Pub 4491', 2026, 'Child and Dependent Care Credit lesson',
   'People with income over $75,000, or $150,000 on a joint return',
   'The lesson says the credit is 35% to 50% of expenses.',
   'The credit is 50% to 20% of expenses. It is 35% from $43,000 to $75,000 of income ($150,000 joint), then drops to 20% above $103,000 ($206,000 joint).',
   NULL, 'Source checked', true, '2026-12-25',
   '[{"label": "Pub. 4491 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4491.pdf"}, {"label": "IRS draft 2026 Form 2441 instructions", "url": "https://www.irs.gov/pub/irs-dft/i2441--dft.pdf"}]'::jsonb,
   'Primary-source check')
ON CONFLICT (id) DO NOTHING;

COMMIT;
