-- 0009-seed-2025-tax-parameters.sql
-- Idempotent seed of official Tax Year 2025 baseline VITA/TCE tax parameters
-- verified against IRS Rev. Proc. 2024-40, Public Law 119-21 (IR-2025-103),
-- 2025 Instructions for Schedule 8812, IRS EITC Tables, and IRS Topic 458.
-- Note: early_childhood_facility_child_cutoff was newly created for Tax Year 2026
-- under Public Law 119-111 and intentionally has no 2025 baseline row.

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  (
    'standard_deduction_single_mfs',
    'Standard deduction: Single or Married Filing Separately',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 15750, '$15,750', 'USD',
    'IRC 63(c)(2); P.L. 119-21; IR-2025-103',
    'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
    'active', '2026-12-22',
    'Basic standard deduction for Single and Married Filing Separately filers (increased from $15,000 for 2025 under P.L. 119-21).'
  ),
  (
    'standard_deduction_mfj_qss',
    'Standard deduction: Married Filing Jointly or Qualifying Surviving Spouse',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 31500, '$31,500', 'USD',
    'IRC 63(c)(2); P.L. 119-21; IR-2025-103',
    'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
    'active', '2026-12-22',
    'Basic standard deduction for Married Filing Jointly and Qualifying Surviving Spouse filers (increased from $30,000 for 2025 under P.L. 119-21).'
  ),
  (
    'standard_deduction_hoh',
    'Standard deduction: Head of Household',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 23625, '$23,625', 'USD',
    'IRC 63(c)(2); P.L. 119-21; IR-2025-103',
    'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
    'active', '2026-12-22',
    'Basic standard deduction for Head of Household filers (increased from $22,500 for 2025 under P.L. 119-21).'
  ),
  (
    'standard_deduction_dependent_minimum',
    'Standard deduction: dependent minimum',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 1350, '$1,350 (or earned income + $450, up to basic standard deduction)', 'USD',
    'IRC 63(c)(5); Rev. Proc. 2024-40',
    'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf',
    'active', '2026-12-22',
    'Applies to an individual who can be claimed as a dependent by another taxpayer.'
  ),
  (
    'additional_standard_deduction_married',
    'Additional standard deduction (age 65+ or blind): married',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 1600, '$1,600 per condition', 'USD',
    'IRC 63(f); Rev. Proc. 2024-40',
    'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf',
    'active', '2026-12-22',
    'Per spouse and per qualifying condition (aged 65 or older, or blind) for married filers and qualifying surviving spouses.'
  ),
  (
    'additional_standard_deduction_unmarried',
    'Additional standard deduction (age 65+ or blind): unmarried',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 2000, '$2,000 per condition', 'USD',
    'IRC 63(f); Rev. Proc. 2024-40',
    'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf',
    'active', '2026-12-22',
    'Per qualifying condition (aged 65 or older, or blind) for unmarried filers who are not surviving spouses.'
  ),
  (
    'child_tax_credit_max',
    'Child Tax Credit maximum per qualifying child',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 2200, '$2,200', 'USD',
    'IRC 24; P.L. 119-21; 2025 Schedule 8812 Instructions',
    'https://www.irs.gov/pub/irs-pdf/i1040s8.pdf',
    'active', '2026-12-22',
    'Maximum Child Tax Credit per qualifying child under age 17 (increased to $2,200 beginning in tax year 2025 under P.L. 119-21).'
  ),
  (
    'additional_child_tax_credit_refundable_max',
    'Additional Child Tax Credit refundable maximum per qualifying child',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 1700, '$1,700', 'USD',
    'IRC 24(d); Rev. Proc. 2024-40; 2025 Schedule 8812 Instructions',
    'https://www.irs.gov/pub/irs-pdf/i1040s8.pdf',
    'active', '2026-12-22',
    'Maximum refundable portion of the Child Tax Credit per qualifying child.'
  ),
  (
    'credit_for_other_dependents_max',
    'Credit for Other Dependents maximum per dependent',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 500, '$500', 'USD',
    'IRC 24(h)(4); 2025 Schedule 8812 Instructions',
    'https://www.irs.gov/pub/irs-pdf/i1040s8.pdf',
    'active', '2026-12-22',
    'Nonrefundable credit for qualifying dependents who do not qualify for the Child Tax Credit.'
  ),
  (
    'educator_expense_schedule_1_cap',
    'Educator expense Schedule 1 adjustment limit',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 300, '$300', 'USD',
    'IRC 62(a)(2)(D); Rev. Proc. 2024-40; IRS Topic 458',
    'https://www.irs.gov/taxtopics/tc458',
    'active', '2026-12-22',
    'Up to $300 per eligible K-12 educator ($600 MFJ if both spouses are eligible educators, max $300 each).'
  ),
  (
    'educator_minimum_hours',
    'Eligible educator minimum school-year hours',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'integer', 900, '900 hours', 'hours',
    'IRC 62(d)(1)(A); IRS Topic 458',
    'https://www.irs.gov/taxtopics/tc458',
    'active', '2026-12-22',
    'Applies to eligible K-12 educators for tax year 2025.'
  ),
  (
    'eitc_max_0_children',
    'Earned Income Tax Credit maximum (no qualifying children)',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 649, '$649', 'USD',
    'IRC 32; Rev. Proc. 2024-40',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/earned-income-and-earned-income-tax-credit-eitc-tables',
    'active', '2026-12-22',
    'Maximum EITC for filers with no qualifying children (completed phaseout at $19,104 single/HoH/MFS or $26,214 MFJ).'
  ),
  (
    'eitc_max_1_child',
    'Earned Income Tax Credit maximum (1 qualifying child)',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 4328, '$4,328', 'USD',
    'IRC 32; Rev. Proc. 2024-40',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/earned-income-and-earned-income-tax-credit-eitc-tables',
    'active', '2026-12-22',
    'Maximum EITC for filers with 1 qualifying child (completed phaseout at $50,434 single/HoH/MFS or $57,554 MFJ).'
  ),
  (
    'eitc_max_2_children',
    'Earned Income Tax Credit maximum (2 qualifying children)',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 7152, '$7,152', 'USD',
    'IRC 32; Rev. Proc. 2024-40',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/earned-income-and-earned-income-tax-credit-eitc-tables',
    'active', '2026-12-22',
    'Maximum EITC for filers with 2 qualifying children (completed phaseout at $57,310 single/HoH/MFS or $64,430 MFJ).'
  ),
  (
    'eitc_max_3_plus_children',
    'Earned Income Tax Credit maximum (3 or more qualifying children)',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 8046, '$8,046', 'USD',
    'IRC 32; Rev. Proc. 2024-40',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/earned-income-and-earned-income-tax-credit-eitc-tables',
    'active', '2026-12-22',
    'Maximum EITC for filers with 3 or more qualifying children (completed phaseout at $61,555 single/HoH/MFS or $68,675 MFJ).'
  ),
  (
    'eitc_investment_income_limit',
    'Earned Income Tax Credit disqualified investment income limit',
    'US-FED', 2025, '2025-01-01', '2025-12-31',
    'currency', 11950, '$11,950', 'USD',
    'IRC 32(i); Rev. Proc. 2024-40',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/earned-income-and-earned-income-tax-credit-eitc-tables',
    'active', '2026-12-22',
    'Filers with investment income above $11,950 are not eligible for EITC for tax year 2025.'
  )
ON CONFLICT (parameter_key, jurisdiction, tax_year) WHERE status = 'active'
DO UPDATE SET
  label = EXCLUDED.label,
  effective_from = EXCLUDED.effective_from,
  effective_to = EXCLUDED.effective_to,
  value_type = EXCLUDED.value_type,
  value_numeric = EXCLUDED.value_numeric,
  value_text = EXCLUDED.value_text,
  unit = EXCLUDED.unit,
  authority_citation = EXCLUDED.authority_citation,
  authority_url = EXCLUDED.authority_url,
  verified_on = EXCLUDED.verified_on,
  notes = EXCLUDED.notes,
  updated_at = now();
