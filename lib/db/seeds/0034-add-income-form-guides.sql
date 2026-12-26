-- 0034-add-income-form-guides.sql
-- Two guides on income forms, two tax numbers and three IRS publication corrections.
-- Scope comes from the Pub. 4012 chart (Rev. 10-2026). Line numbers come from the 2026 Form 1040 and Schedule 1.

BEGIN;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'income-forms-scope-and-where-they-go',
  'Income forms: what is in scope, and where each one goes',
  'virtual-diy-and-scope', 2026, 'published',
  'Every common income form, whether a volunteer can prepare it, the certification it needs, and its line on the 2026 return.',
  'Find the form in the tables below. If a form is not in the Pub. 4012 scope chart, it is out of scope. One out-of-scope form makes the whole return out of scope.',
  'Federal 2026 returns at VITA and TCE sites. A site can choose to do less than this list. Line numbers are from the 2026 Form 1040 and Schedule 1.',
  '`IRS Pub. 4012` (Rev. 10-2026), Scope of Service; `2026 Form 1040`; `2026 Schedule 1`',
  'Check every form against this list at intake, before the client waits. When a form is out of scope, say so early and give the client a place to go.',
  'When a form is out of scope',
  '[{"title": "Refer the client before the return is started", "bestFor": "Any form in the last list, or any form not in the Pub. 4012 chart.", "whatToDo": "Use the [free filing check](/tools/?tab=triage) for other free ways to file. For an IRS dispute, refer to a [Low Income Taxpayer Clinic](https://www.irs.gov/advocate/low-income-taxpayer-clinics).", "downside": "Some clients will need a paid preparer."}]'::jsonb,
  '[{"heading": "Wages, benefits and retirement", "blocks": [{"kind": "table", "caption": "Wages, benefits and retirement forms", "columns": ["Form", "In scope, level and limits", "Where it goes"], "rows": [["W-2", "Yes, Basic. Code W needs Advanced and code Q needs Military. Codes R, T and Z are out, and so are ministers.", "Line 1a"], ["SSA-1099, or blue RRB-1099", "Yes, Basic. Canadian and German social security is out.", "Lines 6a and 6b"], ["1099-R with a taxable amount", "Yes, Basic. Box 7 codes 5, 9, A, E, J, K, N, P, R, T and U are out. Roth conversions are out too.", "IRA: lines 4a and 4b. Pension: lines 5a and 5b."], ["1099-R with no taxable amount", "Yes, Advanced, when the Simplified Method fits. General Rule pensions are out.", "Lines 5a and 5b"], ["1099-R code 3, before the employer''s minimum retirement age", "Yes, Basic", "Line 1h, as wages. It counts for the EITC."], ["Green RRB-1099-R", "Yes, Advanced", "Lines 5a and 5b"], ["1099-G, unemployment", "Yes, Basic", "Schedule 1, line 7"], ["1099-G, state refund", "Yes, Basic, for a refund of last year''s tax. It is taxable only if the person itemized and deducted state income tax.", "Schedule 1, line 1"], ["1099-G box 10, paid family leave (new)", "Ask your coordinator. The Pub. 4012 scope chart does not mention box 10.", "Schedule 1, line 8z, in the draft instructions"]]}]}, {"heading": "Interest, investments and homes", "blocks": [{"kind": "table", "caption": "Interest, investment and home forms", "columns": ["Form", "In scope, level and limits", "Where it goes"], "rows": [["1099-INT and 1099-OID", "Yes, Basic. Out when an amount needs an adjustment or belongs to someone else.", "Lines 2a and 2b"], ["1099-DIV", "Yes, Basic. Advanced if Schedule D is needed.", "Lines 3a and 3b. Box 2a goes to line 7a."], ["1099-B", "Yes, Advanced. Options, futures, digital assets and ordinary gains are out.", "Form 8949, Schedule D, then line 7a"], ["1099-S, sale of a home", "Yes, Advanced, for a home the person lived in. Out if it was ever rented or used for business.", "Form 8949, Schedule D, then line 7a"], ["Schedule K-1", "Yes, Advanced, only for interest, dividends, capital gains and royalties with no expenses", "Lines 2, 3, Schedule D or Schedule E"], ["1099-Q and 1099-QA", "Yes, Basic, when all the money paid qualified costs. A taxable part is out.", "Not on the return"], ["1099-SA, health savings account", "Yes, Advanced. Archer and Medicare Advantage accounts are out.", "Form 8889"], ["1099-LTC", "Yes, Advanced", "Form 8853"]]}]}, {"heading": "Self-employment, gambling and other income", "blocks": [{"kind": "table", "caption": "Self-employment and other income forms", "columns": ["Form", "In scope, level and limits", "Where it goes"], "rows": [["1099-NEC", "Yes, Advanced. Pay for an athlete''s name, image or likeness is out.", "Schedule C, then Schedule 1, line 3"], ["1099-K, for a business", "Yes, Advanced", "Schedule C"], ["1099-K, sent in error or for things sold at a loss", "Yes, Advanced", "The line at the top of Schedule 1"], ["1099-MISC box 3", "Yes, Basic. Hobby income is out.", "Usually Schedule 1, line 8z"], ["1099-MISC box 2, royalties", "Yes, Advanced, with no expenses", "Schedule E, then Schedule 1, line 5"], ["W-2G and other gambling", "Yes, Basic. Professional gamblers are out.", "Schedule 1, line 8b"], ["1099-C, credit card debt", "Yes, Advanced, if the person could pay their debts before the debt was cancelled. Bankruptcy and insolvency are out.", "Schedule 1, line 8c"], ["1098-T", "Yes, Basic. Boxes 4 and 6 are out.", "Form 8863. A taxable scholarship goes on Schedule 1, line 8r."], ["1098-E", "Yes, Basic", "Schedule 1, line 21"], ["Alimony", "Yes, Basic. Divorces before 1985 are out.", "Schedule 1, line 2a received, line 19a paid"], ["Jury duty pay", "Yes, Basic", "Schedule 1, line 8h"], ["Rent from a home", "Only for active-duty military, by a volunteer with Military certification. Fewer than 15 days of rent is in scope with Advanced, and is not taxed.", "Schedule E"]]}]}, {"heading": "Schedule C limits", "blocks": [{"kind": "paragraph", "text": "A volunteer needs Advanced certification. Expenses can be up to $50,000."}, {"kind": "bullets", "items": ["A net loss is out of scope.", "Employees, contract labor, inventory, depreciation and a home office are out of scope.", "Actual car costs are out of scope. Use the mileage rate.", "A business that has to send Forms 1099 is out of scope."]}]}, {"heading": "Always refer these out", "blocks": [{"kind": "bullets", "items": ["Form 1099-DA, or a Yes to the digital asset question. A No answer keeps the return in scope.", "Form 1099-A, and Form 1099-C for a home loan.", "Foreign retirement plans and pensions, including Canadian slips.", "Canadian or German social security.", "Hobby income.", "Form 982, for bankruptcy or insolvency.", "Rental income, except the military case above.", "Savings bond interest left out for education, Form 8815."]}]}]'::jsonb,
  '[{"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "The Scope of Service chart decides what a volunteer can prepare."}, {"label": "IRS 2026 Form 1040", "url": "https://www.irs.gov/pub/irs-pdf/f1040.pdf", "why": "The line numbers used here."}, {"label": "IRS 2026 Schedule 1 (Form 1040)", "url": "https://www.irs.gov/pub/irs-pdf/f1040s1.pdf", "why": "Line numbers for other income and adjustments."}, {"label": "IRS draft 2026 Form 1040 instructions", "url": "https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf", "why": "Where paid family leave and other new boxes go. Recheck when the final instructions come out."}]'::jsonb,
  ARRAY['Pub. 4012', 'Form 1040', 'Schedule 1'],
  ARRAY['New coordinator starter', 'Cert exam and guide updates'],
  ARRAY['scope of service', 'in scope', 'out of scope', 'income form', '1099', '1099-r', '1099-g', '1099-b', '1099-da', '1099-k', '1099-c', '1099-s', '1099-misc', '1099-nec', 'k-1', 'w-2', 'ssa-1099', 'rrb-1099', '1099-int', '1099-div', '1099-sa', '1099-q', '1099-ltc', '1098-t', '1098-e', 'rental', 'schedule c', 'nr4', 'foreign pension'],
  '2026-12-26', '2027-10-01', 'when the IRS posts the final 2026 instructions or a new Pub. 4012'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'income-questions-volunteers-ask',
  'Income questions that come up most',
  'tax-law-and-forms', 2026, 'published',
  'Short answers on care payments, payment apps, family leave, bonds, rollovers, home sales, cancelled debt, scholarships and more.',
  'Look for the topic below. Each answer gives the rule, where the income goes, and when to refer the client out.',
  'Federal 2026 returns. Some answers rest on IRS draft instructions, which can still change.',
  '`IRS Pub. 4012` (Rev. 10-2026); `IRS Pub. 525`, `523`, `550`, `575`, `970` and `4681`',
  'A form can be wrong. Report what the income really was, and keep a note in the return of why.',
  '',
  '[]'::jsonb,
  '[{"heading": "Medicaid waiver payments for care", "blocks": [{"kind": "bullets", "items": ["These payments are not taxed when the caregiver and the person getting care live in the same home. A caregiver with a separate home of their own cannot leave them out.", "If they are in Form W-2 box 1, report them on line 1a and take them off on Schedule 1, line 8s.", "If Form W-2 shows them only in box 12 with code II, leave that W-2 off, unless the person wants to count the pay for a credit.", "The person can choose to count all of the pay, or none of it, as earned income for the EITC and the Additional Child Tax Credit. Try it both ways."]}]}, {"heading": "Form 1099-K for gifts, shared costs or personal items", "blocks": [{"kind": "bullets", "items": ["Money from friends, shared costs and things sold for less than they cost are not income.", "Enter the amount on the line at the top of Schedule 1 for amounts that were sent in error or for personal items sold at a loss.", "Example: a $1,000 refrigerator is sold for $600. Enter $600 there.", "A personal item sold for more than it cost is a taxable gain, and that return is out of scope."]}]}, {"heading": "State paid family and medical leave", "blocks": [{"kind": "bullets", "items": ["Family leave paid by a state program is taxed. It is not wages for Social Security and Medicare tax.", "Medical leave is taxed only for the share the employer paid for. The share the worker paid for is not taxed.", "The 2026 Form 1099-G has a new box 10 for family leave. The draft instructions put it on Schedule 1, line 8z.", "Some people will get no form, because states can wait on some reporting. The income still counts."]}]}, {"heading": "Unemployment and state refunds", "blocks": [{"kind": "bullets", "items": ["All unemployment pay is taxed. If the person paid some back in the same year, report the net amount.", "If a Form 1099-G is wrong, report only what the person really got, and have them ask the state for a corrected form.", "A state refund is not taxed if the person took the standard deduction last year, or deducted sales tax."]}]}, {"heading": "Savings bonds", "blocks": [{"kind": "bullets", "items": ["Most people report all the interest in the year they cash the bond.", "When a child is the only owner, the interest is the child''s, even if someone else bought the bond.", "An heir usually reports all the interest that was never reported, unless the final return of the person who died reported it.", "Leaving out interest used for college, on Form 8815, is out of scope."]}]}, {"heading": "Rollovers and Form 1099-R code G", "blocks": [{"kind": "bullets", "items": ["Code G with zero or nothing in box 2a is not taxed. Report the total on line 5a and the taxable part on line 5b, and check box 1 on line 5c. IRAs use line 4.", "If the person got the money themselves, they have 60 days to put it in another plan.", "Only one IRA-to-IRA rollover is allowed in 12 months. A transfer straight between trustees does not count."]}]}, {"heading": "Pensions and disability pay", "blocks": [{"kind": "bullets", "items": ["Code 3 before the employer''s minimum retirement age is wages, on line 1h. It counts for the EITC. After that age it is a pension.", "When Form 1099-R shows no taxable amount, the Simplified Method usually applies. Use the person''s age when the pension started.", "Ask which year the pension started and what the person paid in."]}]}, {"heading": "Selling a home", "blocks": [{"kind": "bullets", "items": ["A person can leave out up to {{param:home_sale_exclusion}} of gain, or {{param:home_sale_exclusion_joint}} on most joint returns, if they owned the home and lived in it for 2 of the last 5 years.", "Report the sale if a Form 1099-S came, if some of the gain is taxed, or if the person chooses to.", "A loss on a home is not deductible. Report it when a Form 1099-S came.", "A home that was ever rented or used for business is out of scope. So is a partial exclusion.", "For an inherited home, the cost is its value on the day the owner died. It is in scope only if the taxpayer or spouse lived in it."]}]}, {"heading": "Cancelled debt", "blocks": [{"kind": "bullets", "items": ["Cancelled credit card debt is income, on Schedule 1, line 8c, even without a form.", "Refer the client out if they owed more than they owned before the debt was cancelled. They may not owe tax on it, and Form 982 is out of scope.", "The rule that left out forgiven debt on a main home ended with 2025. A debt forgiven later can still qualify if the deal was in writing before January 1, 2026. That return is out of scope.", "Most student loans forgiven in 2026 are taxed again. Public Service Loan Forgiveness, teacher programs, death and total disability are still not taxed."]}]}, {"heading": "Hobbies, alimony and volunteer firefighters", "blocks": [{"kind": "bullets", "items": ["Hobby income is taxed with no expenses taken off. It is out of scope.", "Alimony is income to the person who gets it only under an agreement made by December 31, 2018. An older agreement changed later follows the new rule only if the change says so.", "Volunteer firefighters and emergency medical responders can leave out up to $50 for each month of service, and state or local tax breaks for that service."]}]}, {"heading": "Scholarships and Form 1098-T", "blocks": [{"kind": "bullets", "items": ["Scholarship money for room, board or travel, and pay for teaching or research, is taxed to the student. It goes on Schedule 1, line 8r, unless it is on a Form W-2.", "Box 5 above box 1 is a sign to look closer. Ask for the school account and the cost of books.", "A student can sometimes choose to count part of a grant as income, so that up to $4,000 of tuition counts for the American Opportunity Credit. The grant''s terms have to allow living costs.", "Over $2,700 of unearned income can bring in Form 8615, which is out of scope for most students."]}]}, {"heading": "Education credits: books, years and missing forms", "blocks": [{"kind": "bullets", "items": ["Books bought anywhere count for the American Opportunity Credit. For the Lifetime Learning Credit they count only if the school required the student to pay the school for them.", "The American Opportunity Credit has two four-year limits. It can be claimed for only four tax years, and the student cannot have finished four years of college before the year began.", "With no Form 1098-T, the student has to ask the school for it first. Keep proof of enrollment and payment.", "The taxpayer, or one spouse on a joint return, and the student each need a Social Security number valid for work."]}]}, {"heading": "Digital assets", "blocks": [{"kind": "paragraph", "text": "Everyone answers the digital asset question on page 1 of Form 1040. No is right for someone who only held digital assets, moved them between their own accounts, or bought them with ordinary money. A Yes answer is out of scope."}]}, {"heading": "Canadian pensions", "blocks": [{"kind": "paragraph", "text": "For someone who lives in the United States, the Canada Pension Plan and Old Age Security are taxed only here, in the same way as Social Security. Both are out of scope. So are private Canadian pensions."}]}, {"heading": "The wrong Form 1099", "blocks": [{"kind": "bullets", "items": ["Report by what the work was. Self-employment pay on a Form 1099-MISC still goes on Schedule C.", "Pay on a Form 1099-NEC to someone who is not self-employed can go on Schedule 1 as other income.", "Someone who was really an employee may need Forms 8919 and SS-8. Ask your coordinator first, because the Pub. 4012 scope chart does not list Form 8919."]}]}]'::jsonb,
  '[{"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "Scope, care payments, Form 1099-K, home sales and education credits."}, {"label": "IRS draft 2026 Form 1040 instructions", "url": "https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf", "why": "Family leave, code II and rollover lines. Recheck when the final instructions come out."}, {"label": "IRS: Medicaid waiver payments", "url": "https://www.irs.gov/individuals/certain-medicaid-waiver-payments-may-be-excludable-from-income", "why": "Who can leave the payments out, and the choice to count them."}, {"label": "Rev. Rul. 2025-4", "url": "https://www.irs.gov/pub/irs-drop/rr-25-04.pdf", "why": "How state family and medical leave is taxed."}, {"label": "IRS Pub. 550", "url": "https://www.irs.gov/pub/irs-pdf/p550.pdf", "why": "Savings bond interest."}, {"label": "IRS Pub. 575", "url": "https://www.irs.gov/pub/irs-pdf/p575.pdf", "why": "Rollovers and the Simplified Method."}, {"label": "IRS Pub. 523", "url": "https://www.irs.gov/pub/irs-pdf/p523.pdf", "why": "Selling a home, and inherited homes."}, {"label": "IRS draft 2026 Pub. 4681", "url": "https://www.irs.gov/pub/irs-dft/p4681--dft.pdf", "why": "Cancelled debt after 2025."}, {"label": "26 U.S.C. 108", "url": "https://www.govinfo.gov/link/uscode/26/108", "why": "The end date for forgiven debt on a main home."}, {"label": "26 U.S.C. 139B", "url": "https://www.govinfo.gov/link/uscode/26/139B", "why": "Benefits for volunteer firefighters."}, {"label": "IRS Pub. 970", "url": "https://www.irs.gov/pub/irs-pdf/p970.pdf", "why": "Scholarships and education credits."}, {"label": "IRS Pub. 915", "url": "https://www.irs.gov/pub/irs-pdf/p915.pdf", "why": "Canadian social security."}]'::jsonb,
  ARRAY['Pub. 525', 'Pub. 523', 'Pub. 550', 'Pub. 575', 'Pub. 970', 'Pub. 4681'],
  ARRAY['New coordinator starter', 'Cert exam and guide updates'],
  ARRAY['medicaid waiver', 'difficulty of care', '1099-k', 'venmo', 'gift', 'paid family leave', 'unemployment', '1099-g', 'savings bond', 'rollover', 'code g', '1099-r', 'disability', 'simplified method', 'pension', 'sale of home', 'main home', 'inherited home', 'cancelled debt', '1099-c', 'hobby', 'alimony', 'scholarship', '1098-t', 'books', 'digital asset', 'crypto', 'canadian pension', 'nr4', 'cpp', 'firefighter', 'misclassified', '8919'],
  '2026-12-26', '2027-10-01', 'when the IRS posts the final 2026 instructions or Congress changes these rules'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  ('home_sale_exclusion', 'Gain on a main home that is not taxed: not a joint return', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 250000, '$250,000', 'USD',
   '26 U.S.C. 121(b)', 'https://www.govinfo.gov/link/uscode/26/121', 'active', '2026-12-26', 'The person must have owned the home and lived in it for 2 of the last 5 years.'),
  ('home_sale_exclusion_joint', 'Gain on a main home that is not taxed: joint return', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 500000, '$500,000', 'USD',
   '26 U.S.C. 121(b)', 'https://www.govinfo.gov/link/uscode/26/121', 'active', '2026-12-26', 'Both spouses must have lived in the home for 2 of the last 5 years. Either one can own it.'),
  ('home_sale_exclusion', 'Gain on a main home that is not taxed: not a joint return', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 250000, '$250,000', 'USD',
   '26 U.S.C. 121(b)', 'https://www.govinfo.gov/link/uscode/26/121', 'active', '2026-12-26', 'The person must have owned the home and lived in it for 2 of the last 5 years.'),
  ('home_sale_exclusion_joint', 'Gain on a main home that is not taxed: joint return', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 500000, '$500,000', 'USD',
   '26 U.S.C. 121(b)', 'https://www.govinfo.gov/link/uscode/26/121', 'active', '2026-12-26', 'Both spouses must have lived in the home for 2 of the last 5 years. Either one can own it.')
ON CONFLICT DO NOTHING;

INSERT INTO tax_number_topics (parameter_key, topic, sort_order)
VALUES
  ('home_sale_exclusion', 'Social Security, investments and itemizing', 9155),
  ('home_sale_exclusion_joint', 'Social Security, investments and itemizing', 9156)
ON CONFLICT (parameter_key) DO NOTHING;

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  ('correction-pub-4491-gambling-losses', NULL, 'Pub 4491', 2026, 'Itemized Deductions lesson', 'Anyone who itemizes and had gambling losses',
   'One sentence says losses are limited to 90% of gambling winnings.',
   'The limit is the lesser of 90% of the losses or all of the winnings. The same lesson says this correctly just above.',
   NULL, 'Source checked', true, '2026-12-26',
   '[{"label": "IRS Pub. 4491 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4491.pdf"}, {"label": "26 U.S.C. 165(d)", "url": "https://www.govinfo.gov/link/uscode/26/165"}]'::jsonb,
   'Primary-source check'),
  ('correction-pub-4012-tab-d-gambling', NULL, 'Pub 4012', 2026, 'Tab D, Less Common Income, and Tab F, Other Itemized Deductions', 'Gambling losses',
   'Both pages say losses can be deducted up to the amount of winnings.',
   'For 2026, use the lesser of 90% of the losses or the winnings. The Important Changes pages have this right.',
   NULL, 'Source checked', true, '2026-12-26',
   '[{"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "26 U.S.C. 165(d)", "url": "https://www.govinfo.gov/link/uscode/26/165"}]'::jsonb,
   'Primary-source check'),
  ('correction-pub-4491-home-debt', NULL, 'Pub 4491', 2026, 'Income, Other Income: Cancellation of Debt, Principal Residence', 'Home loan debt forgiven in 2026',
   'The lesson says the exclusion for forgiven debt on a main home expired on December 31, 2025, and gives no exception.',
   'A debt forgiven in 2026 can still qualify if the deal was in writing before January 1, 2026. The return is out of scope, so refer the client out.',
   'income-questions-volunteers-ask', 'Source checked', true, '2026-12-26',
   '[{"label": "IRS Pub. 4491 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4491.pdf"}, {"label": "26 U.S.C. 108(a)(1)(E)", "url": "https://www.govinfo.gov/link/uscode/26/108"}]'::jsonb,
   'Primary-source check')
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('bitcoin', ARRAY['digital assets']),
  ('can vita do', ARRAY['in scope']),
  ('can we prepare', ARRAY['in scope']),
  ('canceled debt', ARRAY['cancelled debt']),
  ('caregiver', ARRAY['medicaid waiver']),
  ('cash app', ARRAY['1099-k']),
  ('child support', ARRAY['alimony']),
  ('crypto', ARRAY['digital assets']),
  ('cryptocurrency', ARRAY['digital assets']),
  ('debt forgiveness', ARRAY['cancelled debt']),
  ('difficulty of care', ARRAY['medicaid waiver']),
  ('ee bond', ARRAY['savings bonds']),
  ('emt', ARRAY['firefighters']),
  ('forgiven debt', ARRAY['cancelled debt']),
  ('home care', ARRAY['medicaid waiver']),
  ('home sale', ARRAY['selling a home']),
  ('i bond', ARRAY['savings bonds']),
  ('ihss', ARRAY['medicaid waiver']),
  ('in-home care', ARRAY['medicaid waiver']),
  ('inherited house', ARRAY['inherited home']),
  ('lottery', ARRAY['gambling']),
  ('maternity leave', ARRAY['paid family leave']),
  ('nft', ARRAY['digital assets']),
  ('paypal', ARRAY['1099-k']),
  ('pfml', ARRAY['paid family leave']),
  ('sale of home', ARRAY['selling a home']),
  ('sold home', ARRAY['selling a home']),
  ('sold house', ARRAY['selling a home']),
  ('sold main home', ARRAY['selling a home']),
  ('sold my house', ARRAY['selling a home']),
  ('stock sale', ARRAY['1099-b']),
  ('stocks', ARRAY['1099-b']),
  ('student loan forgiveness', ARRAY['cancelled debt']),
  ('textbooks', ARRAY['books']),
  ('venmo', ARRAY['1099-k']),
  ('zelle', ARRAY['1099-k'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
