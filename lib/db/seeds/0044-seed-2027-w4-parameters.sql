-- 0044-seed-2027-w4-parameters.sql
-- Official 2027 Form W-4 (Rev. 2027, released Dec. 21, 2026) withholding and credit parameters.

INSERT INTO tax_seasons (tax_year, label, is_active, notes)
VALUES (2027, 'Tax Year 2027 (W-4 withholding)', false, '2027 Form W-4 parameters for paycheck withholding.')
ON CONFLICT (tax_year) DO NOTHING;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  ('child_tax_credit_max', 'Child Tax Credit, per child under 17', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 2300, '$2,300', 'USD',
   'IRS Form W-4 (2027), Step 3(a)', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', 'Inflation-adjusted amount on 2027 Form W-4 Step 3(a).'),
  ('credit_for_other_dependents_max', 'Credit for Other Dependents, per dependent', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 500, '$500', 'USD',
   'IRS Form W-4 (2027), Step 3(b)', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', 'Amount on 2027 Form W-4 Step 3(b).'),
  ('eitc_investment_income_limit', 'EITC investment income limit', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 12600, '$12,600', 'USD',
   'IRS Form W-4 (2027), Step 3 Credits Worksheet', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', 'Investment income limit for EITC on 2027 Form W-4.'),
  ('standard_deduction_single_mfs', 'Standard deduction: single or married filing separately', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 16600, '$16,600', 'USD',
   'IRS Form W-4 (2027), Step 4(b) Deductions Worksheet', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', '2027 standard deduction used on Form W-4 Step 4(b).'),
  ('standard_deduction_hoh', 'Standard deduction: head of household', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 24925, '$24,925', 'USD',
   'IRS Form W-4 (2027), Step 4(b) Deductions Worksheet', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', '2027 standard deduction used on Form W-4 Step 4(b).'),
  ('standard_deduction_mfj_qss', 'Standard deduction: married filing jointly or qualifying surviving spouse', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 33200, '$33,200', 'USD',
   'IRS Form W-4 (2027), Step 4(b) Deductions Worksheet', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', '2027 standard deduction used on Form W-4 Step 4(b).'),
  ('adoption_credit_max', 'Adoption Credit, maximum per eligible child', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 18250, '$18,250', 'USD',
   'IRS Form W-4 (2027), Step 3 Credits Worksheet', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', '2027 Form W-4 Step 3 Credits Worksheet maximum.'),
  ('federal_scholarship_tax_credit_max', 'Federal Scholarship Tax Credit, maximum per taxpayer', 'US-FED', 2027, '2027-01-01', '2027-12-31', 'currency', 1700, '$1,700', 'USD',
   'IRS Form W-4 (2027), Step 3 Credits Worksheet', 'https://www.irs.gov/pub/irs-pdf/fw4.pdf', 'active', '2026-12-27', '$1,700 per taxpayer ($3,400 MFJ) starting in 2027.')
ON CONFLICT (parameter_key, jurisdiction, tax_year) DO NOTHING;
