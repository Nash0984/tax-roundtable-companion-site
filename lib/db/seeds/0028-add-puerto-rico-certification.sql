-- 0028-add-puerto-rico-certification.sql
-- English only. No test question or answer appears here.

BEGIN;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'puerto-rico-certification',
  'Puerto Rico certification: Level I and Level II',
  'training-cert-and-errata', 2026, 'published',
  'How to certify for returns of people who live in Puerto Rico, which level each topic needs, and the federal rules that differ.',
  'Pass Basic or Advanced first, then Puerto Rico Level I, then Level II if your returns need it. Each Puerto Rico test has 15 questions, and you need 12 right.',
  'Federal returns for {{guide_tax_year}} of bona fide residents of Puerto Rico. Returns filed with Puerto Rico''s own tax agency are not covered.',
  '`IRS Pub. 4695` and `IRS Pub. 4696` (Rev. 10-2026); `IRS Pub. 1321` (Rev. 11-2026)',
  'Check each volunteer''s level on Form 13615 before giving them one of these returns. The form has a box for Puerto Rico 1 and a box for Puerto Rico 2.',
  'If you do not pass',
  '[{"title": "Take the test in the other language", "bestFor": "Someone who missed the passing score in English or Spanish.", "whatToDo": "Study the topics you missed in Publication 4696, then take the other version.", "downside": "There is no retest in the same language. If you miss both, ask your site coordinator what other work you can do this season."}]'::jsonb,
  '[{"heading": "Steps to certify", "blocks": [{"kind": "steps", "items": ["Pass the Volunteer Standards of Conduct test, with at least 8 of 10 right.", "Pass the Intake/Interview and Quality Review test.", "Pass Basic or Advanced. Either one is enough.", "Pass Puerto Rico Level I, with at least 12 of 15 right.", "If your returns need it, pass Puerto Rico Level II, also with at least 12 of 15 right. Level I comes first.", "Sign Form 13615, Volunteer Standards of Conduct Agreement, and have your site or partner sign it before you help anyone."]}, {"kind": "paragraph", "text": "Take the tests at [VITA/TCE Central](https://linklearncertification.com/), under the Puerto Rico tab. They are open book. Anyone who works them on paper first must still enter the answers online."}]}, {"heading": "Which level you need", "blocks": [{"kind": "table", "caption": "What Level I and Level II cover", "columns": ["Topic on the return", "Level"], "rows": [["Who must file", "Level I"], ["Where the income comes from", "Level I"], ["Standard deduction", "Level I"], ["Child Tax Credit and other credits", "Level I"], ["Adjustments to income", "Level II"], ["Itemized deductions", "Level II"], ["Social Security benefits", "Level II"], ["Foreign tax credit, Form 1116", "Level II"], ["Self-employment tax and other taxes", "Level II"]]}, {"kind": "paragraph", "text": "Quality reviewers need the same level as the return they review."}, {"kind": "paragraph", "text": "One chart in the IRS test booklet lists only Basic or Advanced before Level II. The booklet''s own instructions, the IRS partner handbook and the test site all say that Level I comes first, so follow that order."}]}, {"heading": "Who has to file a federal return", "blocks": [{"kind": "paragraph", "text": "These rules are for a bona fide resident of Puerto Rico for the whole year. That generally means the person was present in Puerto Rico long enough, had no main place of work elsewhere, and had no closer ties to another place."}, {"kind": "table", "caption": "Which federal form fits", "columns": ["Income during the year", "What to file"], "rows": [["Only from Puerto Rico sources", "Usually no federal income tax return. Look at the next two rows first."], ["Self-employment of $400 or more, or wages with no Social Security and Medicare tax withheld", "Form 1040-SS, if no Form 1040 is due"], ["Only from Puerto Rico, with at least one qualifying child", "Form 1040-SS to claim the Additional Child Tax Credit. Social Security and Medicare tax must have been withheld or paid."], ["Pay from the U.S. government, civilian or military", "Form 1040, if that income reaches the filing threshold worked out in Publication 1321"], ["Any income from outside Puerto Rico", "Form 1040, if that income reaches the filing threshold worked out in Publication 1321"]]}, {"kind": "paragraph", "text": "Form 1040-SS also comes in Spanish, as Form 1040-SS (sp)."}]}, {"heading": "Rules that differ from other returns", "blocks": [{"kind": "bullets", "items": ["Income from Puerto Rico sources is left off the federal return under section 933 of the tax code. Pay from the U.S. government is not.", "The standard deduction shrinks when some income is left off. Multiply it by the income taxed by the United States, divided by all income. Example: a single person under 65 has $30,000 taxed by the United States and $10,000 left off. The share is 75%, so the deduction is $12,075 instead of $16,100.", "The filing threshold shrinks by the same share.", "Itemized deductions that are not tied to one kind of income are split the same way.", "The taxable part of Social Security benefits is worked out on Worksheet 1 in Publication 915, not the worksheet in the Form 1040 instructions.", "Self-employment tax can be due even when the income itself is left off the federal return.", "Tax paid to Puerto Rico can count toward the foreign tax credit on Form 1116, but not the part paid on income that was left off."]}, {"kind": "paragraph", "text": "Out of scope: Form 8898, for people who move to or from Puerto Rico with more than $75,000 of worldwide income."}]}, {"heading": "Guides and tests", "blocks": [{"kind": "table", "caption": "IRS materials for Puerto Rico", "columns": ["Publication", "Language and year"], "rows": [["[Publication 4696, Puerto Rico Resource Guide](https://www.irs.gov/pub/irs-pdf/p4696pr.pdf)", "English, for 2026 returns"], ["[Publication 4695, Puerto Rico Test](https://www.irs.gov/pub/irs-pdf/p4695pr.pdf)", "English and Spanish, for 2026 returns"], ["[Publication 1321, instructions for residents who file Form 1040](https://www.irs.gov/pub/irs-pdf/p1321.pdf)", "English, for 2026 returns"], ["[Publication 4696 (sp), Gu\u00eda de recursos para Puerto Rico](https://www.irs.gov/pub/irs-pdf/p4696prs.pdf)", "Spanish, for 2024 returns. The amounts are out of date, so take them from the English guide."]]}]}]'::jsonb,
  '[{"label": "IRS Pub. 4695 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4695pr.pdf", "why": "The tests, the passing score, the topics in each level and the rule on retests."}, {"label": "IRS Pub. 4696 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4696pr.pdf", "why": "The tax rules for residents of Puerto Rico, and who must file."}, {"label": "IRS Pub. 1321 (Rev. 11-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p1321.pdf", "why": "Adjusted filing thresholds and deductions when income is left off the return."}, {"label": "IRS Pub. 5683 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf", "why": "Says Level II requires Level I."}, {"label": "IRS Topic 901", "url": "https://www.irs.gov/taxtopics/tc901", "why": "Who with Puerto Rico income files a federal return."}]'::jsonb,
  ARRAY['Pub. 4695', 'Pub. 4696', 'Pub. 1321', 'Form 1040-SS', 'Form 13615'],
  ARRAY['Cert exam and guide updates'],
  ARRAY['puerto rico', 'pr', 'level 1', 'level 2', '1040-ss', '1040-pr', 'section 933', '933', 'bona fide resident', 'w-2pr', '499r-2', 'certification', '4695', '4696', '1321'],
  '2026-12-25', '2027-10-01', 'when the IRS posts the next Pub. 4695 or 4696'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO training_tracks (id, kicker, title, description, guide_label, guide_href, sort_order)
VALUES (
  'puerto-rico', 'Tax-law certification options', 'Puerto Rico Level I and Level II',
  'For federal returns of people who live in Puerto Rico. Pass Basic or Advanced first, then Level I, then Level II.',
  'See the steps and rules', '/guides/puerto-rico-certification/',
  (SELECT COALESCE(MAX(sort_order), 0) FROM training_tracks WHERE is_active) + 1
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('1040-pr', ARRAY['1040-ss']),
  ('boricua', ARRAY['puerto rico']),
  ('pr certification', ARRAY['puerto rico certification']),
  ('pr test', ARRAY['puerto rico certification'])
ON CONFLICT (phrase) DO NOTHING;

-- Pub. 1321 is final and prints the right amount, so cite it for the Pub. 4012 correction.
UPDATE pub_corrections SET
  primary_sources = primary_sources || '[{"label": "Pub. 1321 (Rev. 11-2026), Who Must File", "url": "https://www.irs.gov/pub/irs-pdf/p1321.pdf"}]'::jsonb,
  updated_at = now()
WHERE id = 'correction-pub-4012-tab-a-single-65'
  AND NOT primary_sources::text LIKE '%p1321.pdf%';

COMMIT;
