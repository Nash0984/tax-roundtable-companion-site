-- 0013-seed-ty2026-guides-and-ecosystem-tools.sql
-- Idempotent seed of the 3 remaining TY2026 guides (Schedule 1-A Working Families Tax Cuts,
-- Marketplace Form 1095-A/8962, and Foreign Student Form 1040-NR) plus 8 verified HTTP-200
-- zero-PII tools from the VITA Ecosystem Tools specification and NHTSA VIN Decoder.

INSERT INTO guides (
  slug, title, topic_area, tax_year, status,
  summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources,
  references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES
  (
    'working-families-tax-cuts-schedule-1a',
    'Working Families Tax Cuts: Tips, Overtime, Car Loan Interest, and Senior Deduction (Schedule 1-A)',
    'tax-law-and-forms',
    2026,
    'published',
    'For tax years 2025 through 2028, Schedule 1-A (Form 1040) lets eligible taxpayers claim up to $25,000 for qualified tips, up to $12,500 ($25,000 MFJ) for qualified overtime, up to $10,000 for qualified passenger vehicle loan interest, and an enhanced $6,000 ($12,000 MFJ) deduction for age 65 or older—whether they itemize or take the standard deduction.',
    'Report all four Working Families Tax Cuts deductions on Schedule 1-A (Form 1040): qualified tips (up to $25,000), qualified overtime (up to $12,500 / $25,000 MFJ), qualified new U.S.-assembled vehicle loan interest (up to $10,000; check VIN via NHTSA vPIC), and the enhanced senior deduction ($6,000 per eligible spouse age 65+). All four apply whether taking the standard deduction or itemizing.',
    'Federal {{guide_tax_year}} returns (effective for tax years 2025 through 2028). Married taxpayers must file jointly to claim the overtime deduction and the enhanced deduction for seniors.',
    '`IRS Schedule 1-A (Form 1040)`; `IRS Working Families Tax Cuts` (Sections 70103, 70201–70203)',
    'At intake, flag tipped workers, hourly overtime earners, taxpayers who bought a new personal-use vehicle after Dec. 31, 2024 (leases and used vehicles do not qualify; confirm U.S. final assembly using the NHTSA vPIC VIN Decoder), and taxpayers age 65 or older.',
    'Checking car loan interest vehicle eligibility',
    '[{"title": "Verify U.S. final assembly with NHTSA vPIC", "bestFor": "Taxpayers claiming Schedule 1-A Part IV passenger vehicle loan interest.", "whatToDo": "Confirm the loan originated after Dec. 31, 2024 for a new personal-use vehicle (original use starts with the taxpayer, secured by a lien), then run the VIN in the NHTSA vPIC VIN Decoder to verify U.S. final assembly.", "downside": "Used vehicles, commercial vehicles, and lease payments do not qualify."}]'::jsonb,
    '[
      {
        "heading": "Schedule 1-A deductions at a glance (TY 2025–2028)",
        "blocks": [
          {"kind": "table", "caption": "Working Families Tax Cuts deductions on Schedule 1-A", "columns": ["Schedule 1-A Part", "Maximum deduction", "MAGI phaseout begins"], "rows": [
            ["Part II — No Tax on Tips", "Up to $25,000", "$150,000 ($300,000 MFJ)"],
            ["Part III — No Tax on Overtime", "Up to $12,500 ($25,000 MFJ)", "$150,000 ($300,000 MFJ); MFJ required if married"],
            ["Part IV — No Tax on Car Loan Interest", "Up to $10,000 (new personal-use vehicle loan after 12/31/2024)", "$100,000 ($200,000 MFJ)"],
            ["Part V — Enhanced Deduction for Seniors (65+)", "$6,000 per eligible person ($12,000 MFJ)", "$75,000 ($150,000 MFJ); MFJ required if married"]
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Working Families Tax Cuts — Individuals and Workers", "url": "https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers", "why": "Official summary of tips, overtime, car loan interest, and senior deductions."},
      {"label": "IRS Schedule 1-A (Form 1040)", "url": "https://www.irs.gov/pub/irs-pdf/f1040s1a.pdf", "why": "Official IRS schedule used to calculate and claim all four deductions."},
      {"label": "IRS — What to Know About Taxes When Turning 65", "url": "https://www.irs.gov/newsroom/what-to-know-about-taxes-when-turning-65", "why": "Details on the $6,000 enhanced senior deduction and MAGI phaseout."},
      {"label": "NHTSA vPIC VIN Decoder", "url": "https://vpic.nhtsa.dot.gov/decoder/", "why": "Federal tool to verify U.S. final assembly for passenger vehicle loan interest."}
    ]'::jsonb,
    ARRAY['Schedule 1-A', 'Section 70103', 'Section 70201', 'Section 70202', 'Section 70203'],
    ARRAY['New coordinator starter', 'Cert exam and guide updates'],
    ARRAY['schedule 1-a', '1-a', 'tips', 'overtime', 'car loan', 'vin', 'senior deduction', '6000', '10000', '12500', '25000', 'obbba', 'working families'],
    '2026-12-24',
    '2027-10-01',
    'when annual Schedule 1-A instructions or MAGI thresholds change'
  ),
  (
    'marketplace-form-1095a-and-form-8962',
    'Marketplace coverage (Form 1095-A), SLCSP, and Form 8962 reconciliation',
    'tax-law-and-forms',
    2026,
    'published',
    'Any taxpayer whose tax family received Advance Premium Tax Credit (APTC) for Marketplace health coverage must reconcile it on Form 8962 using Form 1095-A. Missing Form 8962 triggers an e-file reject (F8962-070).',
    'Enter Form 1095-A Columns A, B (SLCSP), and C into Form 8962 to reconcile Advance Premium Tax Credit. Net PTC is claimed on Schedule 3; excess APTC is added on Schedule 2. Married taxpayers generally must file jointly unless the domestic abuse or spousal abandonment exception applies.',
    'Federal {{guide_tax_year}} Marketplace health insurance reconciliation on Form 8962.',
    '`IRS Form 8962`; `IRS Form 1095-A`; `IRS Premium Tax Credit Overview`',
    'Check shared-policy allocations carefully when a Form 1095-A covers individuals on two separate tax returns (for example, divorced parents or an adult child filing independently). Remember that under T.D. 10064, the Premium Tax Credit (IRC § 36B) remains excluded from PRWORA restrictions.',
    'When Form 1095-A covers people on two returns',
    '[{"title": "Complete Form 8962 Part IV shared policy allocation", "bestFor": "Policy covers enrollees claimed on more than one tax return.", "whatToDo": "Allocate percentages across Part IV lines 30–33 so both returns total 100% (or use 0%/100% if agreed). Verify whether both returns are within site scope.", "downside": "Requires coordination if the other taxpayer has already filed."}]'::jsonb,
    '[
      {
        "heading": "Form 8962 reconciliation steps",
        "blocks": [
          {"kind": "steps", "items": [
            "Ask at intake whether anyone in the household had Marketplace (HealthCare.gov or state exchange) coverage and obtain every Form 1095-A.",
            "Verify Column B (SLCSP — Second Lowest Cost Silver Plan); if Column B is $0 or blank when APTC was paid, look up the SLCSP on HealthCare.gov before completing Form 8962.",
            "Reconcile monthly amounts on Form 8962; report net credit on Schedule 3 or excess APTC repayment on Schedule 2.",
            "If married at year-end, verify joint filing unless domestic abuse or spousal abandonment rules apply (Pub. 974)."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Premium Tax Credit (PTC) Overview", "url": "https://www.irs.gov/credits-deductions/individuals/premium-tax-credit-ptc-overview", "why": "Current Form 8962 reconciliation and F8962-070 reject rules."},
      {"label": "IRS Form 8962", "url": "https://www.irs.gov/pub/irs-pdf/f8962.pdf", "why": "Premium Tax Credit calculation and shared policy allocation form."},
      {"label": "IRS Form 1095-A", "url": "https://www.irs.gov/pub/irs-pdf/f1095a.pdf", "why": "Marketplace statement providing monthly premiums, SLCSP, and APTC."}
    ]'::jsonb,
    ARRAY['Form 8962', 'Form 1095-A', 'Pub. 974', 'F8962-070'],
    ARRAY['New coordinator starter'],
    ARRAY['1095-a', '8962', 'slcsp', 'aptc', 'ptc', 'marketplace', 'healthcare.gov', 'shared policy', 'f8962-070'],
    '2026-12-24',
    '2027-10-01',
    'when Form 8962 instructions or FPL tables update'
  ),
  (
    'foreign-student-and-nonresident-form-1040nr',
    'Foreign students, scholars, and nonresident returns (Form 1040-NR and Pub. 4011)',
    'itin-caa-and-immigrant-support',
    2026,
    'published',
    'Preparing Form 1040-NR for international students and scholars requires IRS Foreign Student and Scholar certification and Form 13614-NR. Use Publication 4011 for tax treaty rules, Form 8843 exempt-individual statements, and FICA/Medicare refund guidance.',
    'Confirm the preparer and quality reviewer hold Foreign Student and Scholar certification, complete Form 13614-NR, determine residency status (exempt individual days under Form 8843 vs. Substantial Presence Test), and follow Publication 4011 for Form 1040-NR and tax treaty exemptions.',
    'VITA/TCE Foreign Student and Scholar sites preparing Form 1040-NR and Form 8843.',
    '`IRS Pub. 4011`; `IRS Pub. 4152`; `IRS Pub. 5876`; `IRS Form 1040-NR`',
    'Only volunteers certified in Foreign Student and Scholar may prepare or quality-review Form 1040-NR. Under the U.S.–India income tax treaty (Pub. 4011), eligible students and business apprentices from India may claim the standard deduction on Form 1040-NR.',
    'If a student had no U.S. income',
    '[{"title": "File Form 8843 alone", "bestFor": "F-1, J-1, M-1, or Q-1 nonresident students/scholars with zero U.S.-source taxable income.", "whatToDo": "Complete and mail Form 8843 by the IRS deadline to document exempt-individual days even when Form 1040-NR is not required.", "downside": "Form 8843 standalone filings are mailed on paper rather than e-filed with Form 1040-NR."}]'::jsonb,
    '[
      {
        "heading": "Foreign Student & Scholar workflow",
        "blocks": [
          {"kind": "steps", "items": [
            "Verify both the preparer and quality reviewer have passed the Foreign Student and Scholar certification exam.",
            "Use Form 13614-NR (Nonresident Alien Intake and Interview Sheet) rather than standard Form 13614-C alone.",
            "Check visa history and Substantial Presence Test days (typically 5 calendar years for F/J students, 2 of last 6 years for J/Q teachers/researchers) using Publication 4011.",
            "Apply applicable tax treaty articles (Schedule OI) and confirm whether India treaty standard deduction or itemized deductions apply."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 4011 — Foreign Student and Scholar Volunteer Resource Guide", "url": "https://www.irs.gov/pub/irs-pdf/p4011.pdf", "why": "Primary VITA/TCE reference for Form 1040-NR, treaties, and residency."},
      {"label": "IRS Pub. 4152 — Foreign Student and Scholar Quick Reference", "url": "https://www.irs.gov/pub/irs-pdf/p4152.pdf", "why": "Quick-reference summary of Form 1040-NR credits and rules."},
      {"label": "IRS Form 1040-NR", "url": "https://www.irs.gov/pub/irs-pdf/f1040nr.pdf", "why": "U.S. Nonresident Alien Income Tax Return."}
    ]'::jsonb,
    ARRAY['Pub. 4011', 'Pub. 4152', 'Pub. 5876', 'Form 1040-NR', 'Form 8843', 'Form 13614-NR'],
    ARRAY['New coordinator starter', 'Cert exam and guide updates'],
    ARRAY['foreign student', '1040-nr', '1040nr', '8843', '4011', '4152', 'nonresident', 'f-1', 'j-1', 'treaty', '13614-nr'],
    '2026-12-24',
    '2027-10-01',
    'when Pub. 4011 or Form 1040-NR instructions update'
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
  review_trigger = EXCLUDED.review_trigger;

INSERT INTO site_links (id, kind, title, url, description, sort_order, is_active)
VALUES
  (
    'tool-nhtsa-vin-decoder',
    'tool',
    'NHTSA vPIC VIN Decoder',
    'https://vpic.nhtsa.dot.gov/decoder/',
    'Official federal VIN decoder to verify U.S. final assembly for the TY2026 passenger vehicle loan interest deduction (Schedule 1-A Part IV).',
    20,
    true
  ),
  (
    'tool-graham-credits-benefits',
    'tool',
    'Quick Household Tax Credits & Benefits Screener',
    'https://grahamoneill.com/tools/tax-credits-and-benefits-screening',
    'Zero-PII TY2026 federal EITC, CTC, CDCC, and SNAP rough estimator for exit-desk benefits screening.',
    21,
    true
  ),
  (
    'tool-graham-immigration-matrix',
    'tool',
    'Tax Credits & Benefits by Immigration Status Lookup',
    'https://grahamoneill.com/tools/benefits-by-immigration-status',
    'Zero-PII SSN vs. ITIN credit and federal benefit eligibility lookup for mixed-status and Form W-7 intake.',
    22,
    true
  ),
  (
    'tool-graham-glossary-cure-kit',
    'tool',
    'Plain Language Benefits Glossary, Cure Packet Builder & Greeter Companion',
    'https://grahamoneill.com/tools/plain-language-public-benefits-glossary',
    'Zero-PII IRS notice and e-file reject cure packet builder plus bilingual EN/ES Form 13614-C greeter companion.',
    23,
    true
  ),
  (
    'tool-graham-medical-exemption',
    'tool',
    'Medical Exemption Form Checker',
    'https://grahamoneill.com/tools/medical-exemption-form-checker',
    'Zero-PII completeness checker for SNAP and Medicaid medical or work-requirement exemption paperwork.',
    24,
    true
  ),
  (
    'tool-cfa-getyourrefund',
    'tool',
    'Code for America GetYourRefund',
    'https://www.getyourrefund.org/en',
    'National virtual VITA platform (Assist and FileMyself) for taxpayers needing online or assisted tax filing.',
    25,
    true
  ),
  (
    'tool-cfa-getyourrefund-faq',
    'tool',
    'GetYourRefund Bilingual Tax FAQ (EN/ES)',
    'https://www.getyourrefund.org/en/faq',
    'Plain-language English and Spanish taxpayer Q&As covering 2026 filing rules, IRS notices, and missing forms.',
    26,
    true
  ),
  (
    'tool-cfa-530a-guide',
    'tool',
    'Code for America 530A Childhood Accounts Guide (Form 4547)',
    'https://530a.getyourrefund.org/en/',
    'Plain-language guide to Form 4547 childhood accounts and public-benefit interactions.',
    27,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  kind = EXCLUDED.kind,
  title = EXCLUDED.title,
  url = EXCLUDED.url,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active;
