-- 0029-add-credit-health-and-scope-numbers.sql
-- Numbers volunteers ask for that the site did not have. Each source is named beside its number.

BEGIN;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  ('dependent_care_benefits_max', 'Dependent care benefits from an employer (FSA): most that is tax-free', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 7500, '$7,500', 'USD',
   '26 U.S.C. 129(a)(2); draft 2026 Form 2441 instructions', 'https://www.irs.gov/pub/irs-dft/i2441--dft.pdf', 'active', '2026-12-25', 'Per return, if the employer raised its plan limit from $5,000. Benefits the person used reduce the $3,000 or $6,000 of expenses that count for the credit.'),
  ('dependent_care_benefits_max', 'Dependent care benefits from an employer (FSA): most that is tax-free', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 5000, '$5,000', 'USD',
   'IRS Pub. 503 (2025)', 'https://www.irs.gov/pub/irs-pdf/p503.pdf', 'active', '2026-12-25', 'Per return.'),
  ('dependent_care_benefits_max_separate', 'Dependent care benefits from an employer (FSA): married filing separately', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 3750, '$3,750', 'USD',
   '26 U.S.C. 129(a)(2); draft 2026 Form 2441 instructions', 'https://www.irs.gov/pub/irs-dft/i2441--dft.pdf', 'active', '2026-12-25', 'Each spouse.'),
  ('dependent_care_benefits_max_separate', 'Dependent care benefits from an employer (FSA): married filing separately', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 2500, '$2,500', 'USD',
   'IRS Pub. 503 (2025)', 'https://www.irs.gov/pub/irs-pdf/p503.pdf', 'active', '2026-12-25', 'Each spouse.'),
  ('dependent_care_credit_rate', 'Dependent care credit: share of expenses paid back', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'text', NULL, '50% down to 20%, by income', 'text',
   '26 U.S.C. 21(a)(2); draft 2026 Form 2441 instructions', 'https://www.irs.gov/pub/irs-dft/i2441--dft.pdf', 'active', '2026-12-25', '50% when adjusted gross income is $15,000 or less. It drops 1 point for each $2,000 above that, stops at 35% from $43,000 to $75,000 ($150,000 joint), then drops again to 20% above $103,000 ($206,000 joint).'),
  ('dependent_care_credit_rate', 'Dependent care credit: share of expenses paid back', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'text', NULL, '35% down to 20%, by income', 'text',
   'IRS Pub. 503 (2025)', 'https://www.irs.gov/pub/irs-pdf/p503.pdf', 'active', '2026-12-25', '35% when adjusted gross income is $15,000 or less, down to 20% above $43,000.'),
  ('ptc_income_limit_household_1', 'Premium tax credit income limit: household of 1', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 62600, '$62,600', 'USD',
   '26 U.S.C. 36B(c)(1)(A); draft 2026 Form 8962 instructions', 'https://www.irs.gov/pub/irs-dft/i8962--dft.pdf', 'active', '2026-12-25', '400% of the federal poverty line in the 48 states and DC. Over this, no credit is allowed for 2026 and all advance payments are paid back. Alaska and Hawaii have higher limits.'),
  ('ptc_income_limit_household_2', 'Premium tax credit income limit: household of 2', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 84600, '$84,600', 'USD',
   '26 U.S.C. 36B(c)(1)(A); draft 2026 Form 8962 instructions', 'https://www.irs.gov/pub/irs-dft/i8962--dft.pdf', 'active', '2026-12-25', '400% of the federal poverty line in the 48 states and DC. Over this, no credit is allowed for 2026 and all advance payments are paid back. Alaska and Hawaii have higher limits.'),
  ('ptc_income_limit_household_3', 'Premium tax credit income limit: household of 3', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 106600, '$106,600', 'USD',
   '26 U.S.C. 36B(c)(1)(A); draft 2026 Form 8962 instructions', 'https://www.irs.gov/pub/irs-dft/i8962--dft.pdf', 'active', '2026-12-25', '400% of the federal poverty line in the 48 states and DC. Over this, no credit is allowed for 2026 and all advance payments are paid back. Alaska and Hawaii have higher limits.'),
  ('ptc_income_limit_household_4', 'Premium tax credit income limit: household of 4', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 128600, '$128,600', 'USD',
   '26 U.S.C. 36B(c)(1)(A); draft 2026 Form 8962 instructions', 'https://www.irs.gov/pub/irs-dft/i8962--dft.pdf', 'active', '2026-12-25', '400% of the federal poverty line in the 48 states and DC. Add $22,000 for each person after the fourth. Over this, no credit is allowed for 2026 and all advance payments are paid back. Alaska and Hawaii have higher limits.'),
  ('ptc_repayment_cap', 'Cap on paying back advance premium tax credit', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'text', NULL, 'No cap', 'text',
   '26 U.S.C. 36B(f)(2); draft 2026 Form 8962 instructions', 'https://www.irs.gov/pub/irs-dft/i8962--dft.pdf', 'active', '2026-12-25', 'Starting with 2026 returns, every dollar of extra advance credit is paid back at any income. Returns for 2025 and earlier still have a cap below 400% of the poverty line.'),
  ('form_1099_k_threshold', 'Payment apps and online stores must send Form 1099-K for payments over', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'text', NULL, '$20,000 and more than 200 transactions', 'text',
   'IRS: Understanding your Form 1099-K', 'https://www.irs.gov/businesses/understanding-your-form-1099-k', 'active', '2026-12-25', 'Both must be met. Income from selling goods or services is taxable with or without the form. Money from friends and family is not.'),
  ('qbi_minimum_deduction', 'Qualified business income deduction: least a person gets', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 400, '$400', 'USD',
   '26 U.S.C. 199A(i); draft 2026 Form 8995 instructions', 'https://www.irs.gov/pub/irs-dft/i8995--dft.pdf', 'active', '2026-12-25', 'New for 2026. The person needs at least $1,000 of qualified business income from work they take a real part in.'),
  ('vita_schedule_c_expense_limit', 'VITA: most Schedule C expenses in scope', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 50000, '$50,000', 'USD',
   'IRS Pub. 4012 (Rev. 10-2026), Tab D', 'https://www.irs.gov/pub/irs-pdf/p4012.pdf', 'active', '2026-12-25', 'A business with a net loss is also out of scope.'),
  ('estimated_tax_penalty_floor', 'Penalty for paying too little during the year: none if the balance due is under', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 1000, '$1,000', 'USD',
   'IRS Tax Topic 306', 'https://www.irs.gov/taxtopics/tc306', 'active', '2026-12-25', 'There is also no penalty when withholding and estimated payments cover 90% of this years tax or 100% of last years, whichever is less. People with higher income need 110% of last years.')
ON CONFLICT DO NOTHING;

INSERT INTO tax_number_topics (parameter_key, topic, sort_order)
VALUES
  ('dependent_care_benefits_max', 'Children and dependents', 3151),
  ('dependent_care_benefits_max_separate', 'Children and dependents', 3152),
  ('dependent_care_credit_rate', 'Children and dependents', 3153),
  ('ptc_income_limit_household_1', 'Marketplace health coverage', 8510),
  ('ptc_income_limit_household_2', 'Marketplace health coverage', 8520),
  ('ptc_income_limit_household_3', 'Marketplace health coverage', 8530),
  ('ptc_income_limit_household_4', 'Marketplace health coverage', 8540),
  ('ptc_repayment_cap', 'Marketplace health coverage', 8550),
  ('form_1099_k_threshold', 'Self-employment and driving', 7170),
  ('qbi_minimum_deduction', 'Self-employment and driving', 7180),
  ('vita_schedule_c_expense_limit', 'Self-employment and driving', 7190),
  ('estimated_tax_penalty_floor', 'Self-employment and driving', 7200)
ON CONFLICT (parameter_key) DO NOTHING;

COMMIT;
