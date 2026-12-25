-- 0021-add-program-income-guidelines.sql
-- Income levels the routing check uses. The IRS sets no program-wide VITA limit.

BEGIN;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  ('vita_general_income_guideline', 'VITA: income the program generally serves', 'US-FED', 2026, '2026-01-01', '2026-12-31',
   'currency', 70244, 'about $70,244 or less', 'USD',
   'IRS: Free tax return preparation', 'https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers',
   'active', '2026-12-25', 'A guide, with no program-wide limit. Each site can set its own. VITA also serves people with disabilities and people with limited English.'),
  ('irs_free_file_agi_limit', 'IRS Free File guided software: adjusted gross income limit', 'US-FED', 2026, '2026-01-01', '2026-12-31',
   'currency', 95000, '$95,000 or less', 'USD',
   'IRS Free File', 'https://www.irs.gov/e-file-do-your-taxes-for-free',
   'active', '2026-12-25', 'Opens in January 2027. Each software partner adds its own rules. Free File Fillable Forms has no income limit.')
ON CONFLICT DO NOTHING;

COMMIT;
