-- 0014-seed-dec2026-errata-w4-and-prwora-sync.sql
-- Idempotent seed adding Dec. 2026 certification exam errata, the 2027 Form W-4 guide & publication,
-- Practice Lab PDF verification guidance, and synced T.D. 10064 / 26 U.S.C. § 6409 / litigation notes.

INSERT INTO publications (
  id, pub_code, title, tax_year, revision_label, published_on,
  tag, is_current, official_url, note, sort_order
)
VALUES (
  'form-w4-2027',
  'Form W-4 (2027)',
  'Employee''s Withholding Certificate (2027, 8-page final)',
  2026,
  '2027 Form W-4 (Dec. 2026)',
  '2026-12-21',
  'Current tax year',
  true,
  'https://www.irs.gov/pub/irs-pdf/fw4.pdf',
  'Adds 2-page Step 3 Credits Worksheet, $2,300 Step 3(a) qualifying child credit, and 2027 standard/Schedule 1-A deductions.',
  25
)
ON CONFLICT (id) DO UPDATE SET
  pub_code = EXCLUDED.pub_code,
  title = EXCLUDED.title,
  tax_year = EXCLUDED.tax_year,
  revision_label = EXCLUDED.revision_label,
  published_on = EXCLUDED.published_on,
  tag = EXCLUDED.tag,
  is_current = EXCLUDED.is_current,
  official_url = EXCLUDED.official_url,
  note = EXCLUDED.note,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  (
    'correction-2026-basic-test-q10',
    NULL,
    'Form 6744 / Link & Learn',
    2026,
    'Basic Test Q#10',
    'Basic certification exam',
    'Basic Test Question 10 as written has no valid answer among the listed choices.',
    'Per IRS/SPEC certification guidance, select option C when submitting Basic Test Q#10 on Link & Learn Taxes.',
    'vita-tce-certification-and-form-13615',
    'Source checked',
    true,
    '2026-12-19',
    '[{"label": "IRS Link & Learn Taxes", "url": "https://linklearncertification.com/"}]'::jsonb,
    'Community errata report'
  ),
  (
    'correction-2026-opi-test-q4',
    NULL,
    'Form 6744 / Link & Learn',
    2026,
    'OPI Test Q#4',
    'OPI / Language certification',
    'OPI Test Question 4 does not present a valid correct answer as worded.',
    'The IRS certification site scores option "b. French" as correct for OPI Test Q#4.',
    'vita-tce-certification-and-form-13615',
    'Source checked',
    true,
    '2026-12-19',
    '[{"label": "IRS Link & Learn Taxes", "url": "https://linklearncertification.com/"}]'::jsonb,
    'Community errata report'
  ),
  (
    'correction-2026-advanced-test-q35',
    NULL,
    'Form 6744 / Link & Learn',
    2026,
    'Advanced Test Q#35',
    'Advanced certification exam',
    'Advanced Test Question 35 initially scored against the TY2025 $525 amount instead of the TY2026 $900 amount.',
    'IRS updated the online scoring key for Advanced Test Q#35 to $900. Volunteers taking the exam now can ignore earlier mis-scoring advisories.',
    'vita-tce-certification-and-form-13615',
    'Resolved in new edition',
    true,
    '2026-12-19',
    '[{"label": "IRS Link & Learn Taxes", "url": "https://linklearncertification.com/"}]'::jsonb,
    'Community errata report'
  ),
  (
    'correction-2026-pub-4189-update',
    NULL,
    'Pub 4189',
    2026,
    'Answer Keys & Scenarios 7–9',
    'Basic & Advanced Test/Retest',
    'Earlier 2026 training materials lacked the full Basic/Advanced retest answer keys and forms for Scenarios 7, 8, and 9.',
    'Use the updated Dec. 19, 2026 Pub 4189 edition, which includes Basic and Advanced test/retest answer keys and forms for Scenarios 7, 8, and 9.',
    'vita-tce-certification-and-form-13615',
    'Verified',
    true,
    '2026-12-19',
    '[{"label": "IRS Pub. 5325 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5325.pdf"}]'::jsonb,
    'Primary-source check'
  ),
  (
    'correction-2026-military-cert-training',
    NULL,
    'Military Certification Training',
    2026,
    'Differential pay & combat decedents',
    'Military specialty exam',
    'Earlier 2026 military training slides misstated differential pay taxation for active service under 30 days and omitted military combat decedent filing instructions.',
    'Follow the Dec. 21, 2026 Military Certification Training update covering differential pay (<30 days) and combat decedent filing rules.',
    'vita-tce-certification-and-form-13615',
    'Source checked',
    true,
    '2026-12-21',
    '[{"label": "IRS Pub. 3 (Armed Forces'' Tax Guide)", "url": "https://www.irs.gov/pub/irs-pdf/p3.pdf"}]'::jsonb,
    'Community errata report'
  ),
  (
    'correction-2026-foreign-student-pre-obbba',
    NULL,
    'Pub 4011 / Foreign Student Test',
    2026,
    'Certification test & retest',
    'Foreign Student & International Scholar',
    'Foreign Student certification test and retest questions are scored under pre-OBBBA tax law rather than TY2026 statutory changes.',
    'When answering Foreign Student certification exam questions, apply pre-OBBBA rules per IRS Pub. 4011, while checking current TY2026 guidance for live taxpayer returns.',
    'foreign-student-and-nonresident-form-1040nr',
    'Source checked',
    true,
    '2026-12-23',
    '[{"label": "IRS Pub. 4011", "url": "https://www.irs.gov/pub/irs-pdf/p4011.pdf"}]'::jsonb,
    'Primary-source check'
  )
ON CONFLICT (id) DO UPDATE SET
  publication_id = EXCLUDED.publication_id,
  publication_label = EXCLUDED.publication_label,
  tax_year = EXCLUDED.tax_year,
  page = EXCLUDED.page,
  also_affects = EXCLUDED.also_affects,
  what_is_wrong = EXCLUDED.what_is_wrong,
  what_to_do_instead = EXCLUDED.what_to_do_instead,
  related_guide_slug = EXCLUDED.related_guide_slug,
  status = EXCLUDED.status,
  show_on_site = EXCLUDED.show_on_site,
  verified_on = EXCLUDED.verified_on,
  primary_sources = EXCLUDED.primary_sources,
  reported_by = EXCLUDED.reported_by,
  updated_at = now();

INSERT INTO guides (
  slug, title, topic_area, tax_year, status,
  summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources,
  references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'form-w4-2027-withholding-and-credits-worksheet',
  '2027 Form W-4: Step 3 Credits Worksheet, PRWORA caution, and withholding updates',
  'tax-law-and-forms',
  2026,
  'published',
  'Released Dec. 21, 2026, the 8-page 2027 Form W-4 raises the Step 3(a) Child Tax Credit amount to $2,300, adds a 2-page Step 3 Credits Worksheet (covering EITC, CTC/ACTC, AOTC, Adoption Credit, and FSTC), and updates 2027 standard and Schedule 1-A deductions.',
  'Use the 2027 Form W-4 when helping workers adjust 2027 paycheck withholding. Step 3(a) increases to $2,300 per qualifying child under 17, Step 4(b) reflects 2027 standard and Schedule 1-A deductions, and workers uncertain about T.D. 10064 (PRWORA) eligibility on their filing date should avoid over-claiming refundable credits on Step 3.',
  '2027 paycheck withholding adjustments using the final 8-page 2027 Form W-4 (released Dec. 21, 2026).',
  '`IRS Form W-4 (2027)` (Dec. 2026); `T.D. 10064` (`91 FR 85197`)',
  'Remind taxpayers who ask about 2027 withholding that Step 3 now includes refundable credits (EITC, CTC/ACTC, AOTC, Adoption Credit) subject to T.D. 10064 at filing. Under 91 FR 85197, Treasury/IRS declined a categorical § 6654 penalty waiver, so conservative withholding on Step 3 helps avoid an unexpected balance due.',
  'Helping a worker adjust 2027 withholding',
  '[{"title": "Use conservative Step 3 entries if PRWORA status is uncertain", "bestFor": "Workers whose citizenship or qualified-alien status on their eventual filing date is uncertain.", "whatToDo": "Leave uncertain refundable credits off Step 3 (or use the IRS Tax Withholding Estimator) to avoid underwithholding.", "downside": "Slightly higher paycheck withholding during the year, reconciled when filing."}]'::jsonb,
  '[
    {
      "heading": "Key 2027 Form W-4 changes (Dec. 21, 2026)",
      "blocks": [
        {"kind": "table", "caption": "2027 Form W-4 parameters and worksheets", "columns": ["Item", "2027 Form W-4 value / rule"], "rows": [
          ["Step 3(a) Child Tax Credit", "$2,300 per qualifying child under age 17 (up from $2,200 in 2026)"],
          ["Step 3(b) Other Dependents", "$500 per other dependent"],
          ["New 2-page Step 3 Credits Worksheet", "Covers EITC ($12,600 investment cap), CTC/ACTC, ODC, FSTC ($1,700 / $3,400 MFJ), FTC, AOTC/LLC, Child & Dependent Care, and Adoption Credit (up to $18,250)"],
          ["Step 4(b) 2027 Standard Deductions", "$16,600 Single/MFS · $24,925 Head of Household · $33,200 MFJ/QSS"],
          ["Step 4(b) SALT & Charitable", "SALT cap $40,804 ($20,402 MFS); non-itemizer charitable cash gift $1,000 ($2,000 MFJ)"],
          ["Self-employment option (p. 3)", "Add SE income to Step 4(a) and use Form 1040-ES SE worksheet lines 10–11 for Step 4(c) and Step 4(b)"]
        ]}
      ]
    }
  ]'::jsonb,
  '[
    {"label": "IRS Form W-4 (2027)", "url": "https://www.irs.gov/pub/irs-pdf/fw4.pdf", "why": "Official 8-page 2027 Employee''s Withholding Certificate and worksheets."},
    {"label": "IRS Form W-4 (2026 prior-year archive)", "url": "https://www.irs.gov/pub/irs-prior/fw4--2026.pdf", "why": "Prior 2026 Form W-4 for comparison."},
    {"label": "91 FR 85190 (T.D. 10064 preamble)", "url": "https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the", "why": "Confirms Form W-4 / Pub. 505 withholding guidance for PRWORA refundable credits."}
  ]'::jsonb,
  ARRAY['Form W-4 (2027)', 'Pub. 505', 'T.D. 10064'],
  ARRAY['New coordinator starter'],
  ARRAY['w-4', 'w4', '2027', 'withholding', 'step 3', '2300', '40804', '16600', '33200', 'salt'],
  '2026-12-25',
  '2027-11-01',
  'when 2028 Form W-4 or IRS withholding tables are released'
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  topic_area = EXCLUDED.topic_area,
  tax_year = EXCLUDED.tax_year,
  status = EXCLUDED.status,
  summary = EXCLUDED.summary,
  short_answer = EXCLUDED.short_answer,
  scope = EXCLUDED.scope,
  source_line = EXCLUDED.source_line,
  at_your_site = EXCLUDED.at_your_site,
  options_heading = EXCLUDED.options_heading,
  options = EXCLUDED.options,
  sections = EXCLUDED.sections,
  sources = EXCLUDED.sources,
  references_list = EXCLUDED.references_list,
  starter_sets = EXCLUDED.starter_sets,
  keywords = EXCLUDED.keywords,
  last_reviewed_on = EXCLUDED.last_reviewed_on,
  next_review_on = EXCLUDED.next_review_on,
  review_trigger = EXCLUDED.review_trigger,
  updated_at = now();

UPDATE guides
SET
  at_your_site = 'Link & Learn Taxes updated for the 2026 filing season on Dec. 23, 2026. Watch for IRS exam errata before submitting (for example, Basic Test Q#10 = C, OPI Test Q#4 = b. French, and Foreign Student pre-OBBBA test rules). In TaxSlayer Practice Lab, generate a return PDF to verify calculations because the live summary screen often lags form updates.',
  last_reviewed_on = '2026-12-25',
  updated_at = now()
WHERE slug = 'vita-tce-certification-and-form-13615';

UPDATE guides
SET
  at_your_site = 'Only sites with an authorized Certifying Acceptance Agent (CAA) can authenticate passports and original identity documents on-site for Form W-7. Use the site''s /prwora/ checker for TY2026 intake under T.D. 10064 (effective Feb. 22, 2027; Schedule 3-A). Under 26 U.S.C. § 6409, federal tax refunds remain excluded from income for SNAP and Medicaid. Two federal lawsuits (D.D.C. 1:26-cv-04508, filed Dec. 22, 2026; and D. Mass., filed Dec. 23, 2026, requesting a stay/preliminary injunction by Jan. 15, 2027) are pending with no stay or injunction entered as of Dec. 24, 2026.',
  last_reviewed_on = '2026-12-25',
  updated_at = now()
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules';
