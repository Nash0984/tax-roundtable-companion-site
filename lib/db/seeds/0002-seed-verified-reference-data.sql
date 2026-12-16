-- 0002-seed-verified-reference-data.sql
-- Idempotent seed of verified 2025/2026 reference data, tax parameters,
-- taxonomy, prompts, publications, guides, corrections, links, and sync targets.

INSERT INTO tax_seasons (tax_year, filing_season_year, is_active, season_opens_on, filing_deadline_on, annual_review_on, notes)
VALUES
  (2026, 2027, true, '2027-01-25', '2027-04-15', '2027-10-01', 'Active 2026 tax return year (2027 filing season).'),
  (2025, 2026, false, '2026-01-26', '2026-04-15', '2026-10-01', 'Prior tax year (2025 returns).')
ON CONFLICT (tax_year) DO UPDATE SET
  filing_season_year = EXCLUDED.filing_season_year,
  is_active = EXCLUDED.is_active,
  season_opens_on = EXCLUDED.season_opens_on,
  filing_deadline_on = EXCLUDED.filing_deadline_on,
  annual_review_on = EXCLUDED.annual_review_on,
  notes = EXCLUDED.notes,
  updated_at = now();

INSERT INTO topic_areas (id, name, description, section, sort_order, is_active)
VALUES
  ('tax-law-and-forms', 'Rules, credits and forms', 'Filing status, dependents, credits and the forms that report them.', 'tax_prep_reference', 1, true),
  ('training-cert-and-errata', 'Training and certification', 'Link & Learn, certification tests and errors in IRS training pubs.', 'tax_prep_reference', 2, true),
  ('software-and-efile', 'Software and e-file rejects', 'TaxSlayer screens, e-file acknowledgments and reject codes.', 'tax_prep_reference', 3, true),
  ('notices-transcripts-and-litc', 'IRS letters, transcripts and LITC referrals', 'IRS letters, account transcripts and referrals to a Low Income Taxpayer Clinic.', 'tax_prep_reference', 4, true),
  ('itin-caa-and-immigrant-support', 'ITINs and immigrant clients', 'Form W-7 for an ITIN, CAA work and credits by immigration status.', 'tax_prep_reference', 5, true),
  ('virtual-diy-and-scope', 'Scope, virtual and drop-off returns', 'Virtual and drop-off returns, self-prep sites and which returns volunteers can prepare.', 'both', 6, true),
  ('grants-compliance-and-spec', 'Grants, quality reviews and SPEC', 'Grant reporting, quality reviews and work with SPEC.', 'site_ops', 7, true),
  ('site-ops-events-and-admin', 'Running your site', 'Intake, scheduling, staffing and site events.', 'site_ops', 8, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  section = EXCLUDED.section,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();

INSERT INTO starter_sets (id, label, sort_order, is_active)
VALUES
  ('New coordinator starter', 'I''m new to running a site', 1, true),
  ('Virtual prep and portals', 'We prepare returns virtually', 2, true),
  ('Cert exam and guide updates', 'I''m studying for the cert exam', 3, true),
  ('State tax law', 'I have a state return question', 4, true)
ON CONFLICT (id) DO UPDATE SET
  label = EXCLUDED.label,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();

INSERT INTO tax_parameters (parameter_key, label, jurisdiction, tax_year, effective_from, effective_to, value_type, value_numeric, value_text, unit, authority_citation, authority_url, status, verified_on, notes)
VALUES
  (
    'qualifying_relative_gross_income_limit',
    'Qualifying relative gross income limit',
    'US-FED',
    2026,
    '2026-01-01',
    '2026-12-31',
    'currency',
    5300,
    '$5,300',
    'USD',
    'IRC 152(d)(1)(B); Rev. Proc. 2025-32 sec. 4.23',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active',
    '2026-12-13',
    'Pub. 4012 (Rev. 10-2026) Important Changes says $5,300; Tab C p. C-3 erroneously says $5,200.'
  ),
  (
    'qualifying_relative_gross_income_limit',
    'Qualifying relative gross income limit',
    'US-FED',
    2025,
    '2025-01-01',
    '2025-12-31',
    'currency',
    5200,
    '$5,200',
    'USD',
    'IRC 152(d)(1)(B); Rev. Proc. 2024-40 sec. 2.24',
    'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf',
    'active',
    '2026-12-13',
    'Prior tax year threshold.'
  ),
  (
    'educator_expense_schedule_1_cap',
    'Educator expense Schedule 1 adjustment limit',
    'US-FED',
    2026,
    '2026-01-01',
    '2026-12-31',
    'currency',
    350,
    '$350',
    'USD',
    'Rev. Proc. 2025-32 sec. 4.12; IRS Pub. 529 (Rev. Dec. 2026)',
    'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    'active',
    '2026-12-13',
    'Does not cap qualifying itemized educator expenses claimed on Schedule A.'
  ),
  (
    'educator_minimum_hours',
    'Eligible educator minimum school-year hours',
    'US-FED',
    2026,
    '2026-01-01',
    NULL,
    'integer',
    900,
    '900 hours',
    'hours',
    'Public Law 119-111; IRS Pub. 529 (Rev. Dec. 2026)',
    'https://www.irs.gov/pub/irs-pdf/p529.pdf',
    'active',
    '2026-12-13',
    'Applies to early-childhood and K-12 eligible educators.'
  ),
  (
    'early_childhood_facility_child_cutoff',
    'Early-childhood facility minimum non-resident children under age six',
    'US-FED',
    2026,
    '2026-01-01',
    NULL,
    'text',
    2,
    'more than two children under age six',
    'children',
    'Public Law 119-111; IRS Pub. 529 (Rev. Dec. 2026)',
    'https://www.govinfo.gov/content/pkg/PLAW-119publ111/html/PLAW-119publ111.htm',
    'active',
    '2026-12-13',
    'Facility must operate at public expense or receive a fee, payment, or grant.'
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

INSERT INTO publications (id, pub_code, title, tax_year, revision_label, tag, is_current, official_url, note, sort_order)
VALUES
  ('pub-4012-2026', 'Pub 4012', 'Pub. 4012 — VITA/TCE Volunteer Resource Guide', 2026, 'Rev. 10-2026', 'Current tax year', true, 'https://www.irs.gov/pub/irs-pdf/p4012.pdf', 'Rev. 10-2026 · 2026 returns', 1),
  ('pub-4491-2026', 'Pub 4491', 'Pub. 4491 — VITA/TCE Volunteer Training Guide', 2026, 'Rev. 10-2026', 'Current tax year', true, 'https://www.irs.gov/pub/irs-pdf/p4491.pdf', 'Rev. 10-2026', 2),
  ('pub-529-2026', 'Pub 529', 'Pub. 529 — Miscellaneous Deductions', 2026, 'Rev. Dec. 2026', 'Current tax year', true, 'https://www.irs.gov/pub/irs-pdf/p529.pdf', 'Rev. Dec. 2026 · 2026 returns', 3),
  ('pub-5683-2026', 'Pub 5683', 'Pub. 5683 — VITA/TCE Handbook for Partners and Site Coordinators', 2026, 'Rev. 10-2026', 'Current tax year', true, 'https://www.irs.gov/pub/irs-pdf/p5683.pdf', 'Rev. 10-2026', 4),
  ('pub-5378-2026', 'Pub 5378', 'Pub. 5378 — Link & Learn Taxes: Certification Tests, Getting Started', 2026, 'Rev. 11-2026', 'Current tax year', true, 'https://www.irs.gov/pub/irs-pdf/p5378.pdf', 'Rev. 11-2026', 5),
  ('vta-2027-01', 'VTA 2027-01', 'VTA 2027-01 — Changes to Form 6744, VITA/TCE Volunteer Assistor''s Test/Retest', 2026, '2027 filing season', 'Current tax year', true, 'https://www.irs.gov/pub/irs-wi/vta-2027-01.pdf', 'IRS Volunteer Tax Alert · 2027 filing season', 6)
ON CONFLICT (id) DO UPDATE SET
  pub_code = EXCLUDED.pub_code,
  title = EXCLUDED.title,
  tax_year = EXCLUDED.tax_year,
  revision_label = EXCLUDED.revision_label,
  tag = EXCLUDED.tag,
  is_current = EXCLUDED.is_current,
  official_url = EXCLUDED.official_url,
  note = EXCLUDED.note,
  sort_order = EXCLUDED.sort_order,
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
    'qualifying-relative-gross-income-test',
    'Qualifying relative: the gross income test',
    'tax-law-and-forms',
    2026,
    'published',
    'For {{guide_tax_year}} returns, a qualifying relative''s gross income must be under {{param:qualifying_relative_gross_income_limit}}. Pub. 4012 conflicts with itself: its {{guide_tax_year}} changes section says {{param:qualifying_relative_gross_income_limit}}, while Tab C, page C-3 says {{param:qualifying_relative_gross_income_limit@prior}}.',
    'For {{guide_tax_year}} returns, a qualifying relative''s gross income must be under {{param:qualifying_relative_gross_income_limit}}.',
    'Federal {{guide_tax_year}} returns. This guide covers only the gross-income test; the person must meet all other qualifying-relative requirements, and the return must fit your site''s preparation scope.',
    '`IRC 152(d)(1)(B)` (IRC means Internal Revenue Code); `Rev. Proc. 2025-32` sec. 4.23',
    '`Pub 4012` is internally inconsistent: its {{guide_tax_year}} Important Changes section says {{param:qualifying_relative_gross_income_limit}}, while Tab C, page C-3 still says {{param:qualifying_relative_gross_income_limit@prior}}. `Rev. Proc. 2025-32` section 4.23 sets {{param:qualifying_relative_gross_income_limit}} for {{guide_tax_year}} returns. Use {{param:qualifying_relative_gross_income_limit}} and flag the publication discrepancy through your site''s quality process.',
    '',
    '[]'::jsonb,
    '[
      {
        "heading": "The rule",
        "blocks": [
          {"kind": "paragraph", "text": "For {{guide_tax_year}} returns, a qualifying relative must have gross income under {{param:qualifying_relative_gross_income_limit}}. For {{prior_tax_year}} returns the limit is {{param:qualifying_relative_gross_income_limit@prior}}."},
          {"kind": "table", "caption": "Gross income limit by tax year", "columns": ["Tax year", "Gross income must be under"], "rows": [["{{guide_tax_year}} returns", "{{param:qualifying_relative_gross_income_limit}}"], ["{{prior_tax_year}} returns", "{{param:qualifying_relative_gross_income_limit@prior}}"]]}
        ]
      },
      {
        "heading": "How to check",
        "blocks": [
          {"kind": "steps", "items": ["Confirm the person is not a qualifying child of anyone.", "Add up the person''s gross income for the year.", "Compare it with the limit for that tax year."]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "The 2026 Important Changes section and Tab C, page C-3 show conflicting qualifying-relative amounts."},
      {"label": "Rev. Proc. 2025-32", "url": "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf", "why": "Section 4.23 sets the $5,300 limit for 2026 returns."},
      {"label": "Rev. Proc. 2024-40", "url": "https://www.irs.gov/pub/irs-drop/rp-24-40.pdf", "why": "Section 2.24 sets the $5,200 limit for 2025 returns."}
    ]'::jsonb,
    ARRAY['IRC 152', 'Rev. Proc. 2025-32', 'Pub 4012', 'Pub 4491'],
    ARRAY['New coordinator starter', 'Cert exam and guide updates'],
    ARRAY['dependent', 'dependents', 'gross income', '5300', '5,300', '5200', '5,200', '152(d)', 'c-3', 'qualifying relative'],
    '2026-12-13',
    '2027-10-01',
    'when the new Pub 4012 and annual Rev. Proc. are released'
  ),
  (
    'educator-expenses-early-childhood-educators',
    'Educator expenses: early childhood educators now qualify',
    'tax-law-and-forms',
    2026,
    'published',
    'For {{guide_tax_year}} returns, eligible early-childhood educators must meet the {{param:educator_minimum_hours}} test and work at a qualifying facility. The Schedule 1 adjustment is capped at {{param:educator_expense_schedule_1_cap}}; qualifying expenses may also be eligible on Schedule A.',
    'For {{guide_tax_year}} returns, the educator must meet the role, {{param:educator_minimum_hours}}, and facility tests. Up to {{param:educator_expense_schedule_1_cap}} of qualifying expenses may be claimed as a Schedule 1 adjustment; qualifying expenses may also be itemized on Schedule A, without deducting the same cost twice.',
    'Federal {{guide_tax_year}} return rules only. This guide does not decide whether a particular return is within a volunteer site''s preparation scope.',
    'Public Law 119-111; `IRS Pub. 529` (Rev. Dec. 2026); `Rev. Proc. 2025-32` sec. 4.12',
    '`Pub. 4491` (Rev. 10-2026) notes that eligible educator expenses expanded but does not give the early-childhood eligibility details. Use current `Pub. 529` for those details and follow your site''s current review procedures.',
    'If site materials do not explain the rule',
    '[{"title": "Check with the site reviewer", "bestFor": "The site''s current training materials do not explain the early-childhood criteria.", "whatToDo": "Use Pub. 529 for the federal rule and ask the site coordinator or quality reviewer how to apply current site procedures.", "downside": "This does not establish that an individual return is within the site''s preparation scope."}]'::jsonb,
    '[
      {
        "heading": "The rule",
        "blocks": [
          {"kind": "paragraph", "text": "An eligible educator is an early-childhood or kindergarten-through-grade-12 teacher, instructor, counselor, interscholastic sports administrator or coach, principal, or aide who works at least {{param:educator_minimum_hours}} during a school year. For early-childhood education, the school or child-care facility must serve {{param:early_childhood_facility_child_cutoff}} who do not live there. It must operate at public expense or receive a fee, payment, or grant for its services; it may operate for profit."},
          {"kind": "paragraph", "text": "For {{guide_tax_year}} returns, the adjustment to income on Schedule 1 is limited to {{param:educator_expense_schedule_1_cap}}. Qualifying educator expenses may also be claimed as an itemized deduction on Schedule A instead of or in addition to the adjustment, but the same expense cannot be deducted twice. The {{param:educator_expense_schedule_1_cap}} adjustment limit does not cap the qualifying Schedule A deduction."}
        ]
      },
      {
        "heading": "How to check",
        "blocks": [
          {"kind": "steps", "items": ["Confirm the educator''s role and at least {{param:educator_minimum_hours}} worked during the school year.", "For early-childhood education, confirm the facility serves {{param:early_childhood_facility_child_cutoff}} who do not live there and meets the public-expense or fee, payment, or grant test.", "Separate qualifying expenses for the Schedule 1 adjustment from those claimed on Schedule A; never deduct the same expense twice."]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 529 (Rev. Dec. 2026)", "url": "https://www.irs.gov/pub/irs-pdf/p529.pdf", "why": "Current roles, 900-hour test, early-childhood facility requirements, and Schedule A treatment."},
      {"label": "Rev. Proc. 2025-32", "url": "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf", "why": "Section 4.12 sets the $350 Schedule 1 adjustment limit for 2026 returns."},
      {"label": "Public Law 119-111", "url": "https://www.govinfo.gov/content/pkg/PLAW-119publ111/html/PLAW-119publ111.htm", "why": "Primary legislation that expanded the eligible educator definition."},
      {"label": "IRS Pub. 4491 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4491.pdf", "why": "VITA/TCE training guide; its overview notes the educator-expense expansion."},
      {"label": "IRS Topic 458", "url": "https://www.irs.gov/taxtopics/tc458", "why": "Related IRS topic page; it does not provide the new early-childhood eligibility details."}
    ]'::jsonb,
    ARRAY['Schedule 1', 'Schedule A', 'Pub. 529', 'Rev. Proc. 2025-32', 'Pub. 4491'],
    ARRAY['Cert exam and guide updates'],
    ARRAY['educator', 'teacher', 'classroom', '350', 'head start', 'pre-k', 'early childhood', '900 hours', 'public law 119-111', 'tc458'],
    '2026-12-13',
    '2027-10-01',
    'when the next IRS Pub 529 and annual Rev. Proc. are released'
  ),
  (
    'form-13614-c-intake-common-gaps',
    'Form 13614-C intake: common gaps',
    'site-ops-events-and-admin',
    2026,
    'draft',
    '', '', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    ARRAY[]::text[], ARRAY[]::text[], ARRAY[]::text[],
    NULL, NULL, ''
  ),
  (
    'ip-pin-and-id-me-sign-in',
    'IP PIN and ID.me: helping clients sign in',
    'notices-transcripts-and-litc',
    2026,
    'draft',
    '', '', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    ARRAY[]::text[], ARRAY[]::text[], ARRAY[]::text[],
    NULL, NULL, ''
  ),
  (
    'missing-w-2-or-1099-g',
    'Missing W-2 or 1099-G: what volunteers can do',
    'tax-law-and-forms',
    2026,
    'draft',
    '', '', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    ARRAY[]::text[], ARRAY[]::text[], ARRAY[]::text[],
    NULL, NULL, ''
  ),
  (
    'when-a-return-is-out-of-scope',
    'When a return is out of scope',
    'virtual-diy-and-scope',
    2026,
    'draft',
    '', '', '', '', '', '', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    ARRAY[]::text[], ARRAY[]::text[], ARRAY[]::text[],
    NULL, NULL, ''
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

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  (
    'correction-pub-4012-p-b-25',
    'pub-4012-2026',
    'Pub 4012',
    2026,
    'p. B-25',
    '',
    'Pub. 4012 p. B-24 uses callout 12 for the spouse''s SSN. Page B-25 repeats callout 12 on the military-address checkbox, while the instructions at left are numbered 13 through 17 and the screenshot markers run only from 12 through 16.',
    'Use the written instructions for the field meanings and note that the screenshot markers on p. B-25 are shifted by one.',
    NULL,
    'Source checked',
    true,
    NULL,
    '[{"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}]'::jsonb,
    'Primary-source check'
  ),
  (
    'correction-pub-4012-p-c-3',
    'pub-4012-2026',
    'Pub 4012',
    2026,
    'p. C-3',
    '',
    'The 2026 Important Changes section says {{param:qualifying_relative_gross_income_limit}}, but Tab C, page C-3 still says {{param:qualifying_relative_gross_income_limit@prior}}.',
    'Use under {{param:qualifying_relative_gross_income_limit}} for 2026 returns under Rev. Proc. 2025-32 section 4.23. The {{param:qualifying_relative_gross_income_limit@prior}} amount applies to 2025 returns.',
    'qualifying-relative-gross-income-test',
    'Source checked',
    true,
    NULL,
    '[{"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "Rev. Proc. 2025-32", "url": "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf"}]'::jsonb,
    'Primary-source check'
  )
ON CONFLICT (id) DO UPDATE SET
  publication_id = EXCLUDED.publication_id,
  publication_label = EXCLUDED.publication_label,
  tax_year = EXCLUDED.tax_year,
  page = EXCLUDED.page,
  what_is_wrong = EXCLUDED.what_is_wrong,
  what_to_do_instead = EXCLUDED.what_to_do_instead,
  related_guide_slug = EXCLUDED.related_guide_slug,
  status = EXCLUDED.status,
  show_on_site = EXCLUDED.show_on_site,
  primary_sources = EXCLUDED.primary_sources,
  updated_at = now();

INSERT INTO site_links (id, kind, title, url, description, sort_order, is_active)
VALUES
  ('pub-5683-vita-tce-scope', 'training', 'Pub. 5683 — VITA/TCE partner and site coordinator handbook', 'https://www.irs.gov/pub/irs-pdf/p5683.pdf', 'Official IRS publication, revised October 2026.', 13, true),
  ('taxslayer-practice-lab', 'training', 'TaxSlayer VITA/TCE Practice Lab', 'https://vita.taxslayerpro.com/IRSTraining', 'Tax software practice environment for VITA/TCE volunteers. Use fictional information only; it is separate from this site.', 15, true),
  ('irs-volunteer-alerts', 'starter-link', 'IRS Quality and tax alerts for volunteer programs', 'https://www.irs.gov/individuals/quality-and-tax-alerts-for-irs-volunteer-programs', 'Official IRS page for current and prior volunteer alerts; currently lists VTA 2027-01.', 3, true),
  ('irs-vita-tce-grants', 'starter-link', 'IRS VITA and TCE grants', 'https://www.irs.gov/individuals/irs-vita-and-tce-grants', 'Official IRS grant program information.', 4, true),
  ('taxslayer-support', 'starter-link', 'TaxSlayer VITA/TCE Springboard', 'https://vita.taxslayerpro.com/', 'Official support portal and knowledge base. The publicly linked Pro Desktop guide is from 2024; confirm the current edition in the portal.', 5, true),
  ('vitaquality-resources', 'starter-link', 'Society for Free Tax Assistance', 'https://www.vitaquality.org/', 'Independent volunteer tax-preparation resource hub; not an IRS site.', 6, true),
  ('vitaresources-community', 'starter-link', 'VITA Resources', 'https://vitaresources.net/', 'Independent community resource site for VITA/TCE volunteers; not an IRS site.', 7, true)
ON CONFLICT (id) DO UPDATE SET
  kind = EXCLUDED.kind,
  title = EXCLUDED.title,
  url = EXCLUDED.url,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();

INSERT INTO site_prompts (id, placement, label, href, icon_name, sort_order, is_active)
VALUES
  ('task-scope', 'home_task', 'Check if we can prepare this return', '/guides/?topic=virtual-diy-and-scope&year=all', 'Check', 1, true),
  ('task-current-numbers', 'home_task', 'Look up a {{active_tax_year}} number', '/guides/?topic=tax-law-and-forms', 'Search', 2, true),
  ('task-efile-reject', 'home_task', 'Fix an e-file reject', '/guides/?topic=software-and-efile&year=all', 'FileText', 3, true),
  ('task-pub-errata', 'home_task', 'Check if a Pub page is wrong', '/errata/', 'BookOpen', 4, true),
  ('task-irs-letters', 'home_task', 'Handle an IRS letter or transcript', '/guides/?topic=notices-transcripts-and-litc&year=all', 'FileText', 5, true),
  ('task-itin', 'home_task', 'Help a client get an ITIN', '/guides/?topic=itin-caa-and-immigrant-support&year=all', 'ShieldCheck', 6, true),
  ('task-cert-exam', 'home_task', 'Study for the cert exam', '/guides/?starter=Cert+exam+and+guide+updates&year=all', 'BookOpen', 7, true),
  ('task-forms', 'home_task', 'Find a form or desk aid', '/files/', 'FolderOpen', 8, true),
  ('assistant-qr', 'assistant_starter', 'What is the qualifying relative gross income limit?', '', '', 1, true),
  ('assistant-educator', 'assistant_starter', 'What is the educator expense deduction for {{active_tax_year}}?', '', '', 2, true),
  ('assistant-prior-year', 'assistant_starter', 'What does the guide say about {{prior_tax_year}} returns?', '', '', 3, true)
ON CONFLICT (id) DO UPDATE SET
  placement = EXCLUDED.placement,
  label = EXCLUDED.label,
  href = EXCLUDED.href,
  icon_name = EXCLUDED.icon_name,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = now();

INSERT INTO site_settings (setting_key, value_text, description)
VALUES
  ('site_name', 'Free Tax Prep Roundtable', 'Main site title displayed in header and metadata.'),
  ('site_title', 'Free Tax Prep Roundtable', 'Main site title displayed in the header and page metadata.'),
  ('site_tagline', 'A volunteer guide for free tax preparation programs', 'Header subtitle.'),
  ('community_discussion_url', 'https://taxroundtable.groups.io/g/main', 'Groups.io community link.'),
  ('groups_io_url', 'https://taxroundtable.groups.io/g/main', 'Volunteer discussion group link.'),
  ('groups_io_label', 'Ask other volunteers on Groups.io', 'Volunteer discussion group link label.'),
  ('peer_bar_notice', 'Free Tax Prep Roundtable is an independent learning and reference resource for VITA (Volunteer Income Tax Assistance) and TCE (Tax Counseling for the Elderly) volunteers. It supports volunteers; it does not prepare taxpayer returns and is not an official IRS website.', 'Top announcement bar text.'),
  ('peer_bar_text', 'Free Tax Prep Roundtable is an independent learning and reference resource for VITA (Volunteer Income Tax Assistance) and TCE (Tax Counseling for the Elderly) volunteers. It supports volunteers; it does not prepare taxpayer returns and is not an official IRS website.', 'Top announcement bar text.'),
  ('footer_notice', 'For VITA (Volunteer Income Tax Assistance) and TCE (Tax Counseling for the Elderly) volunteers. The Roundtable does not prepare taxpayer returns and is not an official IRS website.', 'Footer disclaimer text.'),
  ('footer_disclaimer', 'For VITA (Volunteer Income Tax Assistance) and TCE (Tax Counseling for the Elderly) volunteers. The Roundtable does not prepare taxpayer returns and is not an official IRS website.', 'Footer disclaimer text.'),
  ('content_as_of', '2026-12-13', 'ISO date of latest primary-source verification.')
ON CONFLICT (setting_key) DO UPDATE SET
  value_text = EXCLUDED.value_text,
  description = EXCLUDED.description,
  updated_at = now();

INSERT INTO sync_state (source_key, source_type, target_url, last_status)
VALUES
  ('groupsio-main', 'groupsio_api', 'https://taxroundtable.groups.io/g/main', 'idle'),
  ('irs-pub-4012', 'irs_url', 'https://www.irs.gov/pub/irs-pdf/p4012.pdf', 'idle'),
  ('irs-pub-4491', 'irs_url', 'https://www.irs.gov/pub/irs-pdf/p4491.pdf', 'idle'),
  ('irs-volunteer-alerts', 'irs_url', 'https://www.irs.gov/individuals/quality-and-tax-alerts-for-irs-volunteer-programs', 'idle')
ON CONFLICT (source_key) DO NOTHING;
