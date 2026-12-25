-- 0030-correct-tips-and-marketplace-guides.sql
-- Corrects two guides and lists more Pub. 4012 and Pub. 4491 errors, each checked at the source named with it.
-- Each guide change applies only where the original words are still there, so a moderator's edit stays.

BEGIN;

UPDATE guides SET scope = replace(scope, 'Married taxpayers must file jointly to claim the overtime deduction and the enhanced deduction for seniors.', 'Married taxpayers must file jointly to claim the deductions for tips, overtime and age 65. Those three also need a Social Security number that is valid for work.'), updated_at = now()
WHERE slug = 'working-families-tax-cuts-schedule-1a' AND strpos(scope, 'Married taxpayers must file jointly to claim the overtime deduction and the enhanced deduction for seniors.') > 0;

UPDATE guides SET sections = replace(sections::text, '["Part II — No Tax on Tips", "Up to $25,000", "$150,000 ($300,000 MFJ)"]', '["Part II — No Tax on Tips", "Up to $25,000", "$150,000 ($300,000 MFJ); MFJ required if married"]')::jsonb, updated_at = now()
WHERE slug = 'working-families-tax-cuts-schedule-1a' AND strpos(sections::text, '["Part II — No Tax on Tips", "Up to $25,000", "$150,000 ($300,000 MFJ)"]') > 0;

UPDATE guides SET sections = sections || '[{"heading": "Tips and overtime on 2026 returns: what counts", "blocks": [{"kind": "steps", "items": ["Check that the person has a Social Security number that is valid for work. The tips, overtime and age 65 deductions all need one. On a joint return, the spouse who earned the tips or overtime, or who is 65 or older, needs it.", "If the person is married, the return must be joint for tips, overtime and age 65. The car loan deduction has no such rule.", "Find the tips on the form. They are in Form W-2 box 12 with code TP, Form 1099-NEC box 1b, Form 1099-MISC box 13a, or Form 1099-K box 1c. An employee can also count tips reported on Form 4137.", "Check the job code beside the tips, such as Form W-2 box 14b. The job must be on the IRS list of tipped jobs. Code 0000 means the tips do not count.", "If someone who is self-employed got cash tips that no Form 1099 shows, those tips are income but do not count for the 2026 deduction.", "For a self-employed person, tips count only up to the net income of that business.", "Find overtime in Form W-2 box 12 with code TT, Form 1099-NEC box 1d, or Form 1099-MISC box 14."]}]}]'::jsonb, last_reviewed_on = '2026-12-25', updated_at = now()
WHERE slug = 'working-families-tax-cuts-schedule-1a' AND strpos(sections::text, 'Tips and overtime on 2026 returns: what counts') = 0;

UPDATE guides SET sources = sources || '[{"url": "https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf", "why": "Where tips and overtime appear on 2026 forms, and the Social Security number and joint return rules.", "label": "IRS draft 2026 Form 1040 instructions, Schedule 1-A"}]'::jsonb, updated_at = now()
WHERE slug = 'working-families-tax-cuts-schedule-1a' AND strpos(sources::text, 'https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf') = 0;

UPDATE guides SET sections = sections || '[{"heading": "What changed for 2026: the income limit and paying back advance credit", "blocks": [{"kind": "steps", "items": ["Compare household income with 400% of the federal poverty line. In the 48 states and DC that is $62,600 for one person, $84,600 for two, $106,600 for three and $128,600 for four. Alaska and Hawaii are higher.", "If household income is over that limit, no premium tax credit is allowed and all advance payments are paid back.", "If household income is under the limit, any extra advance credit is still paid back in full. The cap that lower-income households had through 2025 is gone.", "Look for an adjustment that lowers household income, such as a deductible IRA contribution, before you finish a return that is just over the limit.", "If the person still has Marketplace coverage, suggest that they update their 2027 income with the Marketplace now."]}]}]'::jsonb, last_reviewed_on = '2026-12-25', updated_at = now()
WHERE slug = 'marketplace-form-1095a-and-form-8962' AND strpos(sections::text, 'What changed for 2026: the income limit and paying back advance credit') = 0;

UPDATE guides SET short_answer = replace(short_answer, 'Net PTC is claimed on Schedule 3; excess APTC is added on Schedule 2.', 'Net PTC is claimed on Schedule 3; excess APTC is added on Schedule 2. For 2026, all excess APTC is paid back, and no credit is allowed when household income is over 400% of the federal poverty line.'), updated_at = now()
WHERE slug = 'marketplace-form-1095a-and-form-8962' AND strpos(short_answer, 'Net PTC is claimed on Schedule 3; excess APTC is added on Schedule 2.') > 0;

UPDATE guides SET sources = sources || '[{"url": "https://www.irs.gov/pub/irs-dft/i8962--dft.pdf", "why": "The 400% income limit, the poverty line tables and the end of the repayment cap.", "label": "IRS draft 2026 Form 8962 instructions"}]'::jsonb, updated_at = now()
WHERE slug = 'marketplace-form-1095a-and-form-8962' AND strpos(sources::text, 'https://www.irs.gov/pub/irs-dft/i8962--dft.pdf') = 0;

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  ('correction-pub-4012-tab-d-mileage', NULL, 'Pub 4012', 2026, 'Tab D, Schedule C Car and Truck Expenses', 'Business miles driven after June 30, 2026',
   'The page says the 2026 business rate is 72.5 cents per mile. That rate ended on June 30.',
   'Use 72.5 cents for January to June and 76 cents for July to December. Ask for the miles in each half of the year. The Important Changes pages have both rates.',
   NULL, 'Source checked', true, '2026-12-25',
   '[{"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "IRS Announcement 2026-11", "url": "https://www.irs.gov/pub/irs-irbs/irb26-29.pdf"}]'::jsonb,
   'Primary-source check'),
  ('correction-pub-4012-moving-medical-mileage', NULL, 'Pub 4012', 2026, 'Tab E, Moving Expenses, and Tab F, Medical Expenses', 'Medical miles and active-duty military moves after June 30, 2026',
   'Both pages give 20.5 cents per mile for all of 2026.',
   'Use 20.5 cents for January to June and 23.5 cents for July to December.',
   NULL, 'Source checked', true, '2026-12-25',
   '[{"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "IRS Announcement 2026-11", "url": "https://www.irs.gov/pub/irs-irbs/irb26-29.pdf"}]'::jsonb,
   'Primary-source check'),
  ('correction-pub-4012-tab-e-educators', NULL, 'Pub 4012', 2026, 'Tab E, Educator Expenses', 'Preschool and other early childhood teachers',
   'The page says only kindergarten through grade 12 staff can claim educator expenses.',
   'For 2026, early childhood educators can also qualify. Check the 900 hours and the facility rules in our guide.',
   'educator-expenses-early-childhood-educators', 'Source checked', true, '2026-12-25',
   '[{"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "Public Law 119-111", "url": "https://www.govinfo.gov/content/pkg/PLAW-119publ111/html/PLAW-119publ111.htm"}, {"label": "IRS Pub. 529 (Rev. Dec. 2026)", "url": "https://www.irs.gov/pub/irs-pdf/p529.pdf"}]'::jsonb,
   'Primary-source check'),
  ('correction-pub-4012-tab-h-repayment-cap', NULL, 'Pub 4012', 2026, 'Tab H, Premium Tax Credit, Form 8962', 'Married filing separately with Marketplace coverage',
   'The page says someone who files separately pays back advance premium tax credit "subject to the repayment limitation". That limit ended with 2025 returns.',
   'For 2026, all extra advance credit is paid back. Tab H says this correctly under Special Situations.',
   'marketplace-form-1095a-and-form-8962', 'Source checked', true, '2026-12-25',
   '[{"label": "Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "IRS draft 2026 Form 8962 instructions", "url": "https://www.irs.gov/pub/irs-dft/i8962--dft.pdf"}]'::jsonb,
   'Primary-source check'),
  ('correction-pub-4491-repayment-cap', NULL, 'Pub 4491', 2026, 'Premium Tax Credit lesson', 'Households under 400% of the poverty line that got too much advance credit',
   'The lesson still describes a cap on paying back advance premium tax credit, and an example and an exercise use it.',
   'For 2026, there is no cap at any income. Use the Important Changes section of Pub. 4491, which has this right.',
   'marketplace-form-1095a-and-form-8962', 'Source checked', true, '2026-12-25',
   '[{"label": "Pub. 4491 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4491.pdf"}, {"label": "IRS draft 2026 Form 8962 instructions", "url": "https://www.irs.gov/pub/irs-dft/i8962--dft.pdf"}]'::jsonb,
   'Primary-source check')
ON CONFLICT (id) DO NOTHING;

COMMIT;
