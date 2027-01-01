-- The smallest late filing penalty for each filing year, and how a foreign student gets back Social Security tax
-- that should not have been withheld.
-- Sources, read January 1, 2027: Rev. Proc. 2025-32, sec. 4.52; the 2025 Form 1040 instructions;
-- IRS Pub. 519 (2025), chapter 8; IRS Pub. 4152 (Rev. 9-2025); IRS Pub. 4011.

BEGIN;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
SELECT v.* FROM (VALUES
  ('late_filing_penalty_minimum', 'Late filing penalty: minimum when a return is more than 60 days late', 'US-FED', 2026, '2026-01-01'::date, '2026-12-31'::date, 'currency', 535::numeric, '$535', 'USD',
   '26 U.S.C. 6651(a); Rev. Proc. 2025-32, sec. 4.52', 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf', 'active', '2027-01-01'::date, 'For returns due in 2027. The penalty is this amount or all of the tax owed, whichever is smaller. Before that, late filing usually costs 5% of the unpaid tax for each month or part of a month, up to 25%.'),
  ('late_filing_penalty_minimum', 'Late filing penalty: minimum when a return is more than 60 days late', 'US-FED', 2025, '2025-01-01'::date, '2025-12-31'::date, 'currency', 525::numeric, '$525', 'USD',
   'IRS Form 1040 instructions (2025)', 'https://www.irs.gov/pub/irs-pdf/i1040gi.pdf', 'active', '2027-01-01'::date, 'For returns due in 2026. The penalty is this amount or all of the tax owed, whichever is smaller. Before that, late filing usually costs 5% of the unpaid tax for each month or part of a month, up to 25%.')
) AS v (parameter_key, label, jurisdiction, tax_year, effective_from, effective_to, value_type, value_numeric, value_text, unit, authority_citation, authority_url, status, verified_on, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM tax_parameters t
  WHERE t.parameter_key = v.parameter_key AND t.jurisdiction = v.jurisdiction AND t.tax_year = v.tax_year
);

INSERT INTO tax_number_topics (parameter_key, topic, sort_order)
VALUES ('late_filing_penalty_minimum', 'Who must file', 1240)
ON CONFLICT (parameter_key) DO NOTHING;

UPDATE guides
SET sections = sections || '[{"heading": "Social Security or Medicare tax taken out by mistake", "blocks": [
      {"kind": "paragraph", "text": "Most F-1, J-1 and M-1 students who are nonresidents do not owe Social Security or Medicare tax (FICA) on pay for work their visa allows. If an employer took it out by mistake, the student asks for it back. It is not claimed on Form 1040-NR."},
      {"kind": "steps", "items": [
        "First, the student asks the employer who took out the tax to refund it.",
        "If the employer will not refund all of it, the student files Form 843 with the IRS and attaches Form 8316.",
        "The student also attaches copies of Form W-2, the visa and Form I-94, and the other papers that Publication 519, chapter 8 lists."
      ]},
      {"kind": "paragraph", "text": "Preparing Form 843 is out of scope for VITA/TCE. A volunteer can hand over the form and explain the steps."}
    ]}]'::jsonb,
    keywords = keywords || ARRAY['fica', '843', '8316', 'social security tax refund'],
    sources = sources || '[
      {"url": "https://www.irs.gov/pub/irs-pdf/p519.pdf", "label": "IRS Pub. 519 (2025), chapter 8", "why": "Refund of Social Security and Medicare tax withheld in error, and what to attach."}
    ]'::jsonb,
    updated_at = now()
WHERE slug = 'foreign-student-and-nonresident-form-1040nr'
  AND strpos(sections::text, 'taken out by mistake') = 0;

COMMIT;
