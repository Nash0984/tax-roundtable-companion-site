-- 0009-irs-calendar-milestones-and-reference-data.sql
-- Adds the database-driven irs_calendar_milestones table, publishes IRS-cited
-- guides for the Interpreter/translator and Marketing volunteer roles (and links
-- them in training_roles), and seeds verified Tax Year 2026 core tax parameters.

CREATE TABLE IF NOT EXISTS irs_calendar_milestones (
  id text PRIMARY KEY,
  tax_year integer NOT NULL REFERENCES tax_seasons(tax_year) ON DELETE CASCADE,
  title text NOT NULL,
  milestone_date date,
  date_display text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (
    category IN ('filing_window', 'information_returns', 'refund_rule', 'deadline', 'support', 'review')
  ),
  description text NOT NULL DEFAULT '',
  source_label text NOT NULL,
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  verified_on date NOT NULL,
  sort_order integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_irs_calendar_milestones_year_order
  ON irs_calendar_milestones (tax_year DESC, sort_order ASC, milestone_date ASC NULLS LAST);

INSERT INTO irs_calendar_milestones (
  id, tax_year, title, milestone_date, date_display, category,
  description, source_label, source_url, verified_on, sort_order, is_active
)
VALUES
  (
    'ty2026-vita-hotline-opens',
    2026,
    'IRS VITA/TCE Volunteer Hotline window',
    '2027-01-18',
    'Jan 18 – Apr 16, 2027',
    'support',
    'IRS VITA/TCE Volunteer Hotline operates during the main filing season for site and tax-law support.',
    'Pub. 5683 (Rev. 10-2026)',
    'https://www.irs.gov/pub/irs-pdf/p5683.pdf',
    '2026-12-16',
    10,
    true
  ),
  (
    'ty2026-w2-1099-nec-due',
    2026,
    'Employers furnish Form W-2 and Form 1099-NEC',
    '2027-02-01',
    '',
    'information_returns',
    'Deadline for employers and payers to furnish 2026 wage and nonemployee compensation statements (shifted from Jan 31, which falls on Sunday).',
    'Pub. 509 (2027)',
    'https://www.irs.gov/publications/p509',
    '2026-12-16',
    20,
    true
  ),
  (
    'ty2026-path-act-refund-hold',
    2026,
    'PATH Act EITC and ACTC refund hold lifts',
    '2027-02-15',
    'After Feb 15, 2027',
    'refund_rule',
    'Under IRC 6402(m), the IRS cannot issue refunds claiming the Earned Income Tax Credit or Additional Child Tax Credit before February 15.',
    'IRS Refund Timing (PATH Act)',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/when-to-expect-your-refund-if-you-claimed-the-earned-income-tax-credit-or-additional-child-tax-credit',
    '2026-12-16',
    30,
    true
  ),
  (
    'ty2026-federal-filing-deadline',
    2026,
    'Federal Form 1040 filing and Form 4868 extension deadline',
    '2027-04-15',
    '',
    'deadline',
    'Deadline for calendar-year taxpayers to file 2026 individual returns or request an automatic 6-month extension on Form 4868, and to pay any tax owed.',
    'Pub. 509 (2027)',
    'https://www.irs.gov/publications/p509',
    '2026-12-16',
    40,
    true
  ),
  (
    'ty2026-annual-reference-review',
    2026,
    'Annual IRS publication and tax-parameter review',
    '2027-10-01',
    '',
    'review',
    'Target date to review newly released IRS VITA/TCE training publications and inflation adjustments for the next filing season.',
    'IRS Partner and Volunteer Resource Center',
    'https://www.irs.gov/individuals/partner-and-volunteer-resource-center',
    '2026-12-16',
    50,
    true
  ),
  (
    'ty2026-extended-filing-deadline',
    2026,
    'Extended federal filing deadline (with Form 4868)',
    '2027-10-15',
    '',
    'deadline',
    'Final filing deadline for calendar-year taxpayers who timely requested an automatic 6-month extension on Form 4868.',
    'Pub. 509 (2027)',
    'https://www.irs.gov/publications/p509',
    '2026-12-16',
    60,
    true
  ),
  (
    'ty2025-season-opened',
    2025,
    'IRS opened 2026 filing season',
    '2026-01-26',
    '',
    'filing_window',
    'IRS began accepting and processing 2025 individual federal tax returns.',
    'IRS Individual Tax Filing',
    'https://www.irs.gov/individual-tax-filing',
    '2026-12-16',
    10,
    true
  ),
  (
    'ty2025-w2-1099-nec-due',
    2025,
    'Employers furnished Form W-2 and Form 1099-NEC',
    '2026-02-02',
    '',
    'information_returns',
    'Deadline for employers and payers to furnish 2025 wage and nonemployee compensation statements (shifted from Jan 31, which fell on Saturday).',
    'IRS General Instructions for Forms W-2 and W-3',
    'https://www.irs.gov/instructions/iw2w3',
    '2026-12-16',
    20,
    true
  ),
  (
    'ty2025-path-act-refund-hold',
    2025,
    'PATH Act EITC and ACTC refund hold lifted',
    '2026-02-15',
    'After Feb 15, 2026',
    'refund_rule',
    'Under IRC 6402(m), the IRS held refunds claiming the Earned Income Tax Credit or Additional Child Tax Credit until after February 15.',
    'IRS Refund Timing (PATH Act)',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/when-to-expect-your-refund-if-you-claimed-the-earned-income-tax-credit-or-additional-child-tax-credit',
    '2026-12-16',
    30,
    true
  ),
  (
    'ty2025-federal-filing-deadline',
    2025,
    'Federal Form 1040 filing and Form 4868 extension deadline',
    '2026-04-15',
    '',
    'deadline',
    'Deadline for calendar-year taxpayers to file 2025 individual returns or request an automatic 6-month extension on Form 4868.',
    'IRS Individual Tax Filing',
    'https://www.irs.gov/individual-tax-filing',
    '2026-12-16',
    40,
    true
  ),
  (
    'ty2025-extended-filing-deadline',
    2025,
    'Extended federal filing deadline (with Form 4868)',
    '2026-10-15',
    '',
    'deadline',
    'Final filing deadline for calendar-year taxpayers who timely requested an automatic 6-month extension on Form 4868.',
    'IRS Individual Tax Filing',
    'https://www.irs.gov/individual-tax-filing',
    '2026-12-16',
    50,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  tax_year = EXCLUDED.tax_year,
  title = EXCLUDED.title,
  milestone_date = EXCLUDED.milestone_date,
  date_display = EXCLUDED.date_display,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  source_label = EXCLUDED.source_label,
  source_url = EXCLUDED.source_url,
  verified_on = EXCLUDED.verified_on,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();

INSERT INTO guides (
  slug, title, topic_area, tax_year, status,
  summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources,
  references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES
  (
    'interpreter-and-language-support-at-vita-sites',
    'Language support and interpreting at VITA/TCE sites',
    'site-ops-events-and-admin',
    2026,
    'published',
    'How volunteer interpreters and translators support clear taxpayer communication, protect confidentiality under Volunteer Standards of Conduct, and stay within role boundaries.',
    'Interpreters and translators do not need tax-law certification when providing language support alone, but they must follow Volunteer Standards of Conduct and leave tax-law answers to certified volunteers.',
    'All VITA and TCE sites serving taxpayers who prefer a language other than English. Covers spoken interpreting, written translation of site notices, and role boundaries during intake, preparation, and quality review.',
    'IRS Choose Your Tax Volunteer Role; `Pub. 5683` (Rev. 10-2026); `Pub. 4961` Volunteer Standards of Conduct',
    'Every volunteer who interacts with taxpayers or handles taxpayer information must follow Volunteer Standards of Conduct (`Pub. 4961`) and sign Form 13615 when required by the site coordinator. Use IRS multilingual Form 13614-C intake sheets whenever available rather than improvising translations of intake questions.',
    '',
    '[]'::jsonb,
    '[
      {
        "heading": "Role boundaries and certification",
        "blocks": [
          {"kind": "paragraph", "text": "Interpreters bridge communication between the taxpayer and certified volunteers during intake, return preparation, and quality review. Basic familiarity with common tax documents helps, but tax-law certification is not required unless you also answer tax-law questions or prepare returns."},
          {"kind": "steps", "items": [
            "Confirm with the site coordinator whether Volunteer Standards of Conduct training and Form 13615 are required before your first shift.",
            "Translate what the taxpayer and the certified preparer or quality reviewer say accurately, without adding independent tax advice.",
            "Pause and ask the certified volunteer to clarify technical terms rather than guessing a legal or tax meaning."
          ]}
        ]
      },
      {
        "heading": "Confidentiality and IRS multilingual intake tools",
        "blocks": [
          {"kind": "paragraph", "text": "Taxpayer conversations and source documents are strictly confidential. Never retain notes with taxpayer names, identification numbers, or income figures after the session."},
          {"kind": "steps", "items": [
            "Ask the coordinator for official IRS multilingual versions of Form 13614-C so taxpayers can read intake questions in their preferred language.",
            "Verify that the taxpayer understands the final return summary and next steps during quality review before signing."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Choose Your Tax Volunteer Role", "url": "https://www.irs.gov/individuals/choose-your-tax-volunteer-role", "why": "Defines the Interpreter volunteer role and confirms tax-law certification is not required for language support alone."},
      {"label": "Pub. 5683 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf", "why": "VITA/TCE Handbook for Partners and Site Coordinators covering volunteer roles, intake, and site operations."},
      {"label": "Pub. 4961 — Volunteer Standards of Conduct", "url": "https://www.irs.gov/pub/irs-pdf/p4961.pdf", "why": "Sets confidentiality and conduct standards for all VITA/TCE volunteers."}
    ]'::jsonb,
    ARRAY['Pub 5683', 'Pub 4961', 'Form 13614-C', 'Form 13615'],
    ARRAY['New coordinator starter'],
    ARRAY['interpreter', 'translator', 'language', 'multilingual', 'spanish', '13614-c', 'confidentiality', 'vsc'],
    '2026-12-16',
    '2027-10-01',
    'when Pub. 5683 or Pub. 4961 is revised for the next filing season'
  ),
  (
    'marketing-and-outreach-for-vita-tce-sites',
    'Outreach and marketing for VITA/TCE sites',
    'site-ops-events-and-admin',
    2026,
    'published',
    'How marketing volunteers promote free tax preparation accurately using IRS partner toolkits, approved site-locator links, and clear eligibility messaging.',
    'Marketing volunteers do not need tax-law certification when sharing approved outreach materials, but every flyer, post, and announcement should use accurate eligibility details and point residents to the official IRS site locator or partner schedule.',
    'VITA and TCE coalitions, local partners, and outreach volunteers promoting free tax preparation to community members.',
    'IRS Choose Your Tax Volunteer Role; `Pub. 5176` VITA/TCE Template Toolkit; `Pub. 5683` (Rev. 10-2026)',
    'Confirm local income limits, appointment procedures, and required documents with the site coordinator before publishing flyers or social posts. Never imply that a local partner speaks on behalf of the IRS or guarantee a specific refund amount or timing.',
    '',
    '[]'::jsonb,
    '[
      {
        "heading": "Start with official IRS partner templates",
        "blocks": [
          {"kind": "paragraph", "text": "The IRS provides customizable flyers, posters, and outreach templates in Publication 5176 and the Partner and Volunteer Resource Center so local sites can keep program names and eligibility explanations accurate."},
          {"kind": "steps", "items": [
            "Download current outreach templates from Pub. 5176 or the IRS Partner and Volunteer Resource Center.",
            "Verify your site''s exact operating dates, hours, appointment process, and what-to-bring checklist with the site coordinator.",
            "Include the official IRS Free Tax Prep Site Locator link so taxpayers outside your immediate service area can still find free help."
          ]}
        ]
      },
      {
        "heading": "Keep eligibility and refund messaging accurate",
        "blocks": [
          {"kind": "steps", "items": [
            "State clearly that VITA/TCE tax preparation is free and staffed by IRS-certified volunteers.",
            "Do not promise specific refund amounts or early refund dates — remember the statutory PATH Act hold on EITC and ACTC refunds through February 15.",
            "Confirm with the coordinator before using any IRS logo or co-branded mark on partner materials."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Choose Your Tax Volunteer Role", "url": "https://www.irs.gov/individuals/choose-your-tax-volunteer-role", "why": "Defines the Marketing volunteer role for promoting local free tax-preparation sites."},
      {"label": "Pub. 5176 — VITA/TCE Template Toolkit", "url": "https://www.irs.gov/pub/irs-pdf/p5176.pdf", "why": "Official IRS outreach and promotional templates for VITA/TCE partners."},
      {"label": "IRS Partner and Volunteer Resource Center", "url": "https://www.irs.gov/individuals/partner-and-volunteer-resource-center", "why": "Central IRS hub for partner outreach resources and seasonal updates."},
      {"label": "Pub. 5683 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf", "why": "VITA/TCE Handbook for Partners and Site Coordinators."}
    ]'::jsonb,
    ARRAY['Pub 5176', 'Pub 5683'],
    ARRAY['New coordinator starter'],
    ARRAY['marketing', 'outreach', 'flyers', 'publicity', 'toolkit', 'pub 5176', 'site locator', 'promotion'],
    '2026-12-16',
    '2027-10-01',
    'when IRS releases updated Pub. 5176 or seasonal outreach guidance'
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

UPDATE training_roles
SET
  guide_label = 'Read the language support guide',
  guide_href = '/guides/interpreter-and-language-support-at-vita-sites/',
  updated_at = now()
WHERE id = 'interpreter-translator';

UPDATE training_roles
SET
  guide_label = 'Read the outreach and marketing guide',
  guide_href = '/guides/marketing-and-outreach-for-vita-tce-sites/',
  updated_at = now()
WHERE id = 'marketing-volunteer';

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit, authority_citation, authority_url,
  status, verified_on, notes
)
VALUES
  (
    'standard_deduction_single_mfs',
    'Standard deduction: Single or Married Filing Separately',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 16100, '$16,100', 'USD',
    'IRC 63(c)(2); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Basic standard deduction for Single and Married Filing Separately filers.'
  ),
  (
    'standard_deduction_mfj_qss',
    'Standard deduction: Married Filing Jointly or Qualifying Surviving Spouse',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 32200, '$32,200', 'USD',
    'IRC 63(c)(2); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Basic standard deduction for Married Filing Jointly and Qualifying Surviving Spouse filers.'
  ),
  (
    'standard_deduction_hoh',
    'Standard deduction: Head of Household',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 24150, '$24,150', 'USD',
    'IRC 63(c)(2); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Basic standard deduction for Head of Household filers.'
  ),
  (
    'standard_deduction_dependent_minimum',
    'Standard deduction: dependent minimum',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 1350, '$1,350 (or earned income + $450, up to basic standard deduction)', 'USD',
    'IRC 63(c)(5); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Applies to an individual who can be claimed as a dependent by another taxpayer.'
  ),
  (
    'additional_standard_deduction_married',
    'Additional standard deduction (age 65+ or blind): married',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 1650, '$1,650 per condition', 'USD',
    'IRC 63(f); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Per spouse and per qualifying condition (aged 65 or older, or blind) for married filers and qualifying surviving spouses.'
  ),
  (
    'additional_standard_deduction_unmarried',
    'Additional standard deduction (age 65+ or blind): unmarried',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 2050, '$2,050 per condition', 'USD',
    'IRC 63(f); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Per qualifying condition (aged 65 or older, or blind) for unmarried filers who are not surviving spouses.'
  ),
  (
    'child_tax_credit_max',
    'Child Tax Credit maximum per qualifying child',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 2200, '$2,200', 'USD',
    'IRC 24; Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Maximum Child Tax Credit per qualifying child under age 17.'
  ),
  (
    'additional_child_tax_credit_refundable_max',
    'Additional Child Tax Credit refundable maximum per qualifying child',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 1700, '$1,700', 'USD',
    'IRC 24(d); Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Maximum refundable portion of the Child Tax Credit per qualifying child.'
  ),
  (
    'credit_for_other_dependents_max',
    'Credit for Other Dependents maximum per dependent',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 500, '$500', 'USD',
    'IRC 24(h)(4); IRS Child Tax Credit guidance',
    'https://www.irs.gov/credits-deductions/individuals/child-tax-credit',
    'active', '2026-12-16',
    'Nonrefundable credit for qualifying dependents who do not qualify for the Child Tax Credit.'
  ),
  (
    'eitc_max_0_children',
    'Earned Income Tax Credit maximum (no qualifying children)',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 664, '$664', 'USD',
    'IRC 32; Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Maximum EITC for filers with no qualifying children (completed phaseout at $19,540 single/HoH/MFS or $26,820 MFJ).'
  ),
  (
    'eitc_max_1_child',
    'Earned Income Tax Credit maximum (1 qualifying child)',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 4427, '$4,427', 'USD',
    'IRC 32; Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Maximum EITC for filers with 1 qualifying child (completed phaseout at $51,593 single/HoH/MFS or $58,863 MFJ).'
  ),
  (
    'eitc_max_2_children',
    'Earned Income Tax Credit maximum (2 qualifying children)',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 7316, '$7,316', 'USD',
    'IRC 32; Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Maximum EITC for filers with 2 qualifying children (completed phaseout at $58,629 single/HoH/MFS or $65,899 MFJ).'
  ),
  (
    'eitc_max_3_plus_children',
    'Earned Income Tax Credit maximum (3 or more qualifying children)',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 8231, '$8,231', 'USD',
    'IRC 32; Rev. Proc. 2025-32',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active', '2026-12-16',
    'Maximum EITC for filers with 3 or more qualifying children (completed phaseout at $62,974 single/HoH/MFS or $70,244 MFJ).'
  ),
  (
    'eitc_investment_income_limit',
    'Earned Income Tax Credit disqualified investment income limit',
    'US-FED', 2026, '2026-01-01', '2026-12-31',
    'currency', 12200, '$12,200', 'USD',
    'IRC 32(i); Rev. Proc. 2025-32',
    'https://www.irs.gov/credits-deductions/individuals/earned-income-tax-credit/earned-income-and-earned-income-tax-credit-eitc-tables',
    'active', '2026-12-16',
    'Filers with investment income above $12,200 are not eligible for EITC for tax year 2026.'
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
