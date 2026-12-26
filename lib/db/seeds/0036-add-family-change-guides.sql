-- 0036-add-family-change-guides.sql
-- Two guides: a taxpayer who died, and a couple living apart. Sources are named in each guide.

BEGIN;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'when-a-taxpayer-has-died',
  'When a taxpayer has died',
  'tax-law-and-forms', 2026, 'published',
  'Who files and signs the final return, which filing status fits, when Form 1310 is needed, and what stays in scope.',
  'A final Form 1040 is due on the usual date. A surviving spouse can file jointly for the year of death if they did not remarry that year. A surviving spouse who files jointly does not need Form 1310.',
  'Federal 2026 returns. The final Form 1040 and Form 1310 are in scope. Form 56, Form 2848 and estate returns are not.',
  '`IRS Pub. 4012` (Rev. 10-2026), Tab K; `IRS Pub. 559`; `Form 1310` (Rev. 12-2026)',
  'Start by saying you are sorry for their loss. Ask who has the legal right to act, and look for a court paper that names that person. A will is not enough.',
  '',
  '[]'::jsonb,
  '[{"heading": "Who signs", "blocks": [{"kind": "table", "caption": "Who files and signs the final return", "columns": ["Situation", "Who signs"], "rows": [["A court named a personal representative", "That person signs. On a joint return the surviving spouse signs too."], ["Joint return, no representative", "The surviving spouse signs and writes \"Filing as surviving spouse\"."], ["No representative and no spouse", "The person in charge of the property signs as personal representative."]]}]}, {"heading": "Steps", "blocks": [{"kind": "steps", "items": ["Check the Deceased box at the top of Form 1040 and enter the date of death. The 2026 form has a box for each spouse.", "Report the income the person received up to the date of death. On a joint return, add the spouse''s income for the whole year.", "Use the full standard deduction. It is not cut for part of a year.", "Add the age 65 amount only if the person reached 65 before they died. A person reaches 65 on the day before their 65th birthday. The $6,000 deduction for age 65 follows the same test.", "Decide whether Form 1310 is needed, with the table below.", "E-file if you can. Mail the return if it rejects because the Social Security number is locked.", "Keep the death certificate with the client''s papers. Do not attach it."]}]}, {"heading": "Form 1310, to claim the refund", "blocks": [{"kind": "table", "caption": "Who needs Form 1310", "columns": ["Who is filing", "Form 1310"], "rows": [["Surviving spouse on a joint return, first or amended", "Not needed"], ["Court-appointed representative on a first return", "Not needed. Attach the court certificate."], ["Court-appointed representative on an amended return", "Needed, box B. Attach the certificate again, and mail it."], ["Spouse with a refund check in both names", "Needed, box A. Return the check marked VOID."], ["Anyone else, such as an adult child", "Needed, box C. Fill in Part II. This one can be e-filed in the VITA software."]]}]}, {"heading": "Filing status", "blocks": [{"kind": "table", "caption": "Filing status for the surviving spouse", "columns": ["Year", "Status"], "rows": [["The year of death, not remarried by December 31", "Joint return with the spouse who died, or separate"], ["The year of death, remarried that year", "A return with the new spouse. The spouse who died is married filing separately."], ["The next two years, with a dependent child or stepchild at home all year", "Qualifying surviving spouse, if they pay more than half the cost of the home and did not remarry"], ["After that, or with no child", "Head of household or single"]]}]}, {"heading": "Money that comes after the death", "blocks": [{"kind": "bullets", "items": ["A last paycheck or other money paid after the death is usually income to the estate or the person who gets it.", "An estate with $600 or more of income needs Form 1041. Refer that out.", "Medical bills the estate pays within a year after the death can count on the final return, if the return itemizes."]}]}, {"heading": "Credits", "blocks": [{"kind": "bullets", "items": ["The EITC is allowed on a final return, even though it covers less than 12 months.", "For the EITC with no child, a person reaches 65 on the birthday itself. That is a day later than for the age 65 deduction."]}]}, {"heading": "A baby who was born and died in the same year", "blocks": [{"kind": "paragraph", "text": "The parents can claim a baby who was born alive, if the baby lived with them. Without a Social Security number, enter Died in the Dependents section and attach the birth certificate, death certificate or hospital record. That return has to be mailed."}]}, {"heading": "Who else to tell", "blocks": [{"kind": "bullets", "items": ["A power of attorney ends when the person dies. Form 56 tells the IRS who is acting now. A volunteer cannot prepare it.", "The family can send a death certificate to a credit bureau and ask for a deceased alert, to prevent identity theft.", "Suggest leaving the birth date and address out of an obituary."]}]}]'::jsonb,
  '[{"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "Final returns, Form 1310 and scope at a site."}, {"label": "IRS Pub. 559", "url": "https://www.irs.gov/publications/p559", "why": "Final returns for someone who died. This is the 2025 edition."}, {"label": "IRS Form 1310", "url": "https://www.irs.gov/pub/irs-pdf/f1310.pdf", "why": "Who has to file it, and what to attach."}, {"label": "IRS draft 2026 Form 1040 instructions", "url": "https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf", "why": "The Deceased box, the age 65 test and a baby who died. Recheck when the final instructions come out."}, {"label": "IRS identity theft guide", "url": "https://www.irs.gov/identity-theft-central/identity-theft-guide-for-individuals", "why": "Protecting the identity of someone who died."}]'::jsonb,
  ARRAY['Pub. 559', 'Form 1310', 'Pub. 4012 Tab K'],
  ARRAY['New coordinator starter'],
  ARRAY['deceased', 'died', 'death', '1310', 'final return', 'surviving spouse', 'widow', 'widower', 'personal representative', 'estate', '1041', 'decedent', 'qualifying surviving spouse'],
  '2026-12-26', '2027-10-01', 'when the IRS revises Form 1310 or Pub. 559'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'head-of-household-when-separated',
  'Married but living apart: head of household and credits',
  'tax-law-and-forms', 2026, 'published',
  'The five tests for head of household when a client is still married, the separate EITC test, and what a separate return gives up.',
  'A married client can file as head of household only if the spouse did not live in the home for the last six months of the year, a child lived there more than half the year, and the client paid more than half the cost of the home. The EITC has its own test, so check it even when head of household does not fit.',
  'Federal 2026 returns. Marital status is decided on December 31.',
  '`IRS Pub. 501`; `IRS Pub. 596` (2026); `IRS Pub. 4012` (Rev. 10-2026), Tab B',
  'Ask for the date the spouse moved out, and whether they came back. Ask in private, and never in front of the other spouse.',
  '',
  '[]'::jsonb,
  '[{"heading": "Head of household: all five tests", "blocks": [{"kind": "steps", "items": ["The client files a separate return.", "The client paid more than half the cost of keeping up the home for the year.", "The spouse did not live in the home at any time in the last six months of the year. Time away for work, school, illness, military service or jail still counts as living there.", "The home was the main home of the client''s child, stepchild or foster child for more than half the year. A grandchild or a parent does not count for a married client.", "The client can claim the child as a dependent, or could if they had not let the other parent claim the child."]}]}, {"heading": "What counts as the cost of the home", "blocks": [{"kind": "table", "caption": "Costs that count and costs that do not", "columns": ["Counts", "Does not count"], "rows": [["Rent, mortgage interest, property tax and home insurance", "Clothing, school, medical care and vacations"], ["Repairs and utilities", "Life insurance and transportation"], ["Food eaten at home", "The value of the client''s own work at home"]]}]}, {"heading": "EITC on a separate return", "blocks": [{"kind": "paragraph", "text": "A married client who files separately can get the EITC if a qualifying child lived with them for more than half the year and one of these is true:"}, {"kind": "bullets", "items": ["They lived apart from the spouse for the last six months of the year.", "They are legally separated under a written agreement or court order, and did not live in the same home as the spouse at the end of the year."]}, {"kind": "paragraph", "text": "There is no test for the cost of the home. A client can get the EITC and still not be head of household. The EITC with no child is not allowed on a separate return."}]}, {"heading": "Married, divorced or separated on December 31", "blocks": [{"kind": "bullets", "items": ["A final divorce or separate maintenance decree by December 31 means unmarried for the whole year.", "A decree that is not final yet does not change anything.", "A common-law marriage counts if the state where it began, or where the couple lives, recognizes it.", "A client whose spouse is a nonresident alien can sometimes be head of household. The spouse is not the qualifying person."]}]}, {"heading": "What a separate return gives up", "blocks": [{"kind": "bullets", "items": ["Tips, overtime and age 65 deductions, education credits and the student loan interest deduction are not allowed.", "The standard deduction is not allowed if the other spouse itemizes.", "The premium tax credit is not allowed, except for domestic abuse or abandonment.", "Up to 85% of Social Security is taxed if the couple lived together at any time in the year.", "The capital loss limit is $1,500, half the usual amount.", "A married person filing separately usually has to file at $5 of income."]}]}, {"heading": "When two people claim the same child", "blocks": [{"kind": "steps", "items": ["A parent comes before anyone who is not a parent.", "Between two parents who do not file together, the parent the child lived with longer comes first. If the time was equal, the parent with the higher income does.", "If no parent can claim the child, the person with the highest income does.", "If a parent could claim but does not, someone else can only if their income is higher than the parent''s."]}]}, {"heading": "Form 8332: what the other parent can claim", "blocks": [{"kind": "table", "caption": "Benefits a release does and does not move", "columns": ["Moves to the other parent", "Stays with the parent the child lived with"], "rows": [["Child Tax Credit and its refundable part", "Head of household"], ["Credit for Other Dependents", "EITC"], ["Nothing more", "Dependent care credit and tax-free care benefits"]]}, {"kind": "paragraph", "text": "For a divorce after 2008, pages from the decree cannot take the place of Form 8332. The rule also covers parents who never married and lived apart for the last six months."}]}, {"heading": "Older children", "blocks": [{"kind": "bullets", "items": ["A child counts up to age 18, or up to 23 if they were a full-time student in some part of five months. A child who is permanently and totally disabled counts at any age.", "Someone who is too old can still be a [qualifying relative](/guides/qualifying-relative-gross-income-test/) if their gross income is under {{param:qualifying_relative_gross_income_limit}}."]}]}, {"heading": "A refund taken for the other spouse''s debt", "blocks": [{"kind": "bullets", "items": ["Form 8379, for an injured spouse, gets back one spouse''s share of a joint refund. It is in scope.", "Form 8857, for an innocent spouse, asks for relief from tax the other spouse got wrong. It is out of scope. Refer to a Low Income Taxpayer Clinic."]}]}]'::jsonb,
  '[{"label": "IRS Pub. 501", "url": "https://www.irs.gov/publications/p501", "why": "Filing status, dependents and the cost of keeping up a home. This is the 2025 edition."}, {"label": "IRS Pub. 596 (2026)", "url": "https://www.irs.gov/publications/p596", "why": "The EITC test for a separated spouse."}, {"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "Tab B covers filing status, and Tab M covers Form 8379."}, {"label": "26 U.S.C. 7703", "url": "https://www.govinfo.gov/link/uscode/26/7703", "why": "When a married person is treated as unmarried."}, {"label": "26 U.S.C. 32", "url": "https://www.govinfo.gov/link/uscode/26/32", "why": "The EITC rule for separated spouses."}, {"label": "IRS Form 8332", "url": "https://www.irs.gov/pub/irs-pdf/f8332.pdf", "why": "Releasing a claim to a child, and taking it back."}]'::jsonb,
  ARRAY['Pub. 501', 'Pub. 596', 'Form 8332', 'Form 8379'],
  ARRAY['New coordinator starter', 'Cert exam and guide updates'],
  ARRAY['head of household', 'separated', 'married filing separately', 'lived apart', 'considered unmarried', 'divorce', 'custody', '8332', 'tie-breaker', 'tiebreaker', 'noncustodial', 'custodial', 'eitc', 'injured spouse', '8379', 'innocent spouse', '8857', 'full-time student', 'who can claim the child'],
  '2026-12-26', '2027-10-01', 'when the IRS posts the 2026 edition of Pub. 501'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  ('correction-pub-4491-form-1310', NULL, 'Pub 4491', 2026, 'Completing the Return lesson, and the Military version', 'Court-appointed representatives',
   'The lesson says anyone other than the surviving spouse must file Form 1310.',
   'A court-appointed representative who files the first return and attaches the court certificate does not need Form 1310.',
   'when-a-taxpayer-has-died', 'Source checked', true, '2026-12-26',
   '[{"label": "IRS Pub. 4491 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4491.pdf"}, {"label": "IRS Form 1310 (Rev. 12-2026)", "url": "https://www.irs.gov/pub/irs-pdf/f1310.pdf"}]'::jsonb,
   'Primary-source check')
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('both parents', ARRAY['the same child']),
  ('college student dependent', ARRAY['full-time student']),
  ('custody', ARRAY['the same child', 'form 8332']),
  ('dead', ARRAY['died']),
  ('deceased', ARRAY['died']),
  ('decedent', ARRAY['died']),
  ('divorced', ARRAY['divorced or separated', 'who claims the child']),
  ('divorced parents', ARRAY['when two people claim the same child']),
  ('ex claimed', ARRAY['ind-507', 'the same child']),
  ('ex-spouse', ARRAY['form 8332']),
  ('final return', ARRAY['died']),
  ('garnished refund', ARRAY['injured spouse']),
  ('married but separated', ARRAY['living apart']),
  ('passed away', ARRAY['died']),
  ('qualifying child', ARRAY['the child lived']),
  ('separated', ARRAY['living apart']),
  ('split up', ARRAY['living apart']),
  ('tie breaker', ARRAY['tie-breaker']),
  ('widower', ARRAY['surviving spouse', 'died'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
