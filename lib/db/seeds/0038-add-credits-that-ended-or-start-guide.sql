-- 0038-add-credits-that-ended-or-start-guide.sql
-- What ended, changed or starts soon. Sources are named in the guide.

BEGIN;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'credits-that-ended-or-start-soon',
  'Credits and deductions that ended, changed or start soon',
  'tax-law-and-forms', 2026, 'published',
  'What is gone on 2026 returns, what is new, and what to tell clients about 2027.',
  'Home energy and clean vehicle credits have ended, with a few exceptions that are out of scope. Forgiven student loans are taxed again in most cases. Gifts to charity, mortgage insurance and care costs have better rules for 2026. The Saver''s Match and the scholarship credit start in 2027.',
  'Federal 2026 returns, with a look at 2027. No law had brought back the ended credits as of December 17, 2026.',
  '`IRS Pub. 4012` (Rev. 10-2026); Public Law 119-21; the IRS pages named below',
  'Ask about energy work, a new car and forgiven loans at intake. Clients who heard about these credits in earlier years will expect them.',
  '',
  '[]'::jsonb,
  '[{"heading": "Ended", "blocks": [{"kind": "table", "caption": "Credits and rules that ended", "columns": ["What", "Last day", "What can still come up on a 2026 return"], "rows": [["Solar panels and other home clean energy (25D)", "Installed by December 31, 2025", "Only an unused amount carried over from 2025, on Form 5695. Out of scope."], ["Windows, doors, heat pumps and other home improvements (25C)", "In use by December 31, 2025", "Nothing"], ["New and used clean vehicles", "Bought by September 30, 2025, with a signed contract and a payment", "A car bought by then and delivered in 2026. Out of scope."], ["Home car charger", "In use by June 30, 2026", "A charger put in from January to June 2026, in certain areas. Out of scope."], ["Tax-free forgiveness for most student loans", "December 31, 2025", "Public Service Loan Forgiveness, teacher programs, death and total disability are still tax-free."], ["Tax-free forgiven debt on a main home", "December 31, 2025", "A deal put in writing before 2026. Out of scope."], ["Bigger premium tax credit, and any credit above 400% of the poverty line", "December 31, 2025", "See [Marketplace coverage](/guides/marketplace-form-1095a-and-form-8962/)."], ["Paying back the 2008 homebuyer credit, Form 5405", "The 2024 return", "Nothing. No one makes this payment on a 2026 return."], ["Paper refund checks, in most cases", "September 30, 2025", "A refund with no bank account waits for a [CP53E notice](/letters-and-rejects/?q=CP53E)."]]}, {"kind": "paragraph", "text": "A person who bought a clean car by September 30, 2025, gave the credit to the dealer, and got the car in 2026 has to file a 2026 return. Refer them out."}]}, {"heading": "Better or new on 2026 returns", "blocks": [{"kind": "table", "caption": "Rules that are better or new for 2026", "columns": ["What", "The rule"], "rows": [["Cash gifts to charity, without itemizing", "Up to {{param:charity_deduction_no_itemizing}}, or {{param:charity_deduction_no_itemizing_joint}} on a joint return. Goods and donor-advised funds do not count."], ["Dependent care credit", "50% down to 20% of costs, by income. See [tax numbers](/figures/?q=dependent%20care)."], ["Dependent care account at work", "Up to {{param:dependent_care_benefits_max}}, if the employer raised its limit"], ["Mortgage insurance premiums", "Deductible again for people who itemize. The amount shrinks above $100,000 of income."], ["Health savings accounts", "Bronze and catastrophic Marketplace plans now count. So does direct primary care up to $150 a month for one person."], ["ABLE accounts", "Open to people whose disability began before age 46. It was 26."], ["Educator expenses", "Early childhood educators can qualify. See [the guide](/guides/educator-expenses-early-childhood-educators/)."], ["Disaster losses", "State-declared disasters count too. A September 2026 law helps people with losses in major federal disasters. Out of scope, so refer them out."]]}]}, {"heading": "Tighter on 2026 returns", "blocks": [{"kind": "table", "caption": "Rules that are tighter for 2026", "columns": ["What", "The rule"], "rows": [["Gambling losses", "90% of losses, up to the winnings"], ["Gifts to charity, for people who itemize", "Only the part above 0.5% of adjusted gross income counts"], ["American Opportunity and Lifetime Learning Credits", "The taxpayer and the student need Social Security numbers valid for work"], ["Refunded part of four credits", "The filer or spouse has to be a citizen, national or qualified alien. See [the credits check](/prwora/)."]]}]}, {"heading": "Saver''s Match, starting with 2027", "blocks": [{"kind": "paragraph", "text": "For 2026, the [Saver''s Credit](/figures/?q=saver) still lowers tax for people who save for retirement. For 2027 the Saver''s Match takes its place. The government adds up to $1,000 a person to a retirement account, even for someone who owes no tax."}, {"kind": "table", "caption": "Saver''s Match income limits for 2027", "columns": ["Filing status", "Full match up to", "No match from"], "rows": [["Joint return or surviving spouse", "$41,000", "$71,000"], ["Head of household", "$30,750", "$53,250"], ["Single or married filing separately", "$20,500", "$35,500"]]}, {"kind": "bullets", "items": ["The match is half of the first $2,000 saved. The client claims it on the 2027 return, filed in 2028.", "The person has to be 18 or older, not a full-time student, and not someone''s dependent.", "The match cannot go into a Roth IRA. Someone with only a Roth IRA may want another account.", "Money put in an IRA from January 1, 2027 to the April filing date can count for 2026 or 2027. Ask the client which one helps more."]}]}, {"heading": "Scholarship credit, starting with 2027", "blocks": [{"kind": "bullets", "items": ["A person who gives cash to an approved scholarship group in 2027 can get a credit of up to $1,700.", "Gifts made in 2026 do not count.", "States choose whether to take part. The donor can live in any state.", "The IRS plans to list the approved groups. Wait for that list."]}]}, {"heading": "Accounts for children", "blocks": [{"kind": "paragraph", "text": "A child born from 2025 through 2028 who is a U.S. citizen with a Social Security number can get a one-time $1,000 federal deposit. A parent has to ask for it on Form 4547, even if the account is already open. That form is in scope for every volunteer. See [530A accounts](/tools/?tab=530a)."}]}, {"heading": "Free filing in 2027", "blocks": [{"kind": "paragraph", "text": "IRS Direct File is not on the IRS list of free ways to file for 2027. The free ways are IRS Free File, VITA and TCE sites, and help for the military. Use the [free filing check](/tools/?tab=triage)."}]}]'::jsonb,
  '[{"label": "IRS: energy and vehicle credits after Public Law 119-21", "url": "https://www.irs.gov/newsroom/faqs-for-modification-of-sections-25c-25d-25e-30c-30d-45l-45w-and-179d-under-public-law-119-21-139-stat-72-july-4-2025-commonly-known-as-the-one-big-beautiful-bill-obbb", "why": "The last day for each credit."}, {"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "Scope, and the changes for 2026."}, {"label": "IRS: Saver''s Match", "url": "https://www.irs.gov/credits-deductions/savers-match", "why": "Who can get it, how much and how it is paid."}, {"label": "IRS Notice 2026-48", "url": "https://www.irs.gov/pub/irs-drop/n-26-48.pdf", "why": "Planned rules for the Saver''s Match."}, {"label": "IRS: Federal Scholarship Tax Credit", "url": "https://www.irs.gov/newsroom/irs-announces-new-resources-for-the-federal-scholarship-tax-credit", "why": "The start date and the amount."}, {"label": "IRS: Form 5405 is no longer used", "url": "https://www.irs.gov/forms-pubs/form-5405-will-no-longer-be-revised", "why": "The end of homebuyer credit payments."}, {"label": "IRS: health savings account changes", "url": "https://www.irs.gov/newsroom/treasury-irs-provide-guidance-on-new-tax-benefits-for-health-savings-account-participants-under-the-one-big-beautiful-bill", "why": "Bronze plans, telehealth and direct primary care."}, {"label": "IRS: ABLE accounts", "url": "https://www.irs.gov/government-entities/federal-state-local-governments/able-accounts-tax-benefit-for-people-with-disabilities", "why": "The new age limit."}, {"label": "IRS draft 2026 Pub. 936", "url": "https://www.irs.gov/pub/irs-dft/p936--dft.pdf", "why": "Mortgage insurance premiums."}, {"label": "Public Law 119-108", "url": "https://www.congress.gov/119/plaws/publ108/PLAW-119publ108.htm", "why": "Losses in federal disasters."}, {"label": "IRS: accounts for children", "url": "https://www.irs.gov/trumpaccounts", "why": "The $1,000 deposit and Form 4547."}, {"label": "IRS: how to file", "url": "https://www.irs.gov/filing/individuals/how-to-file", "why": "Free ways to file."}]'::jsonb,
  ARRAY['Public Law 119-21', 'Form 5695', 'Form 8936', 'Form 8880', 'Form 4547'],
  ARRAY['New coordinator starter', 'Cert exam and guide updates'],
  ARRAY['energy credit', 'solar', 'heat pump', 'windows', 'electric vehicle', 'ev', 'clean vehicle', '8936', '5695', 'charger', 'saver''s match', 'savers match', 'saver''s credit', 'scholarship tax credit', '25f', 'homebuyer credit', '5405', 'student loan forgiveness', 'hsa', 'bronze plan', 'able', 'mortgage insurance', 'pmi', 'charity', 'disaster', 'direct file', 'paper check', '530a'],
  '2026-12-26', '2027-10-01', 'when Congress passes a tax law, and each fall'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  ('correction-pub-4012-homebuyer-credit', NULL, 'Pub 4012', 2026, 'Other Taxes menu', 'Clients who bought a home in 2008',
   'The menu still lists repayment of the first-time homebuyer credit on Form 5405.',
   'Skip it. The last payments were on 2024 returns.',
   'credits-that-ended-or-start-soon', 'Source checked', true, '2026-12-26',
   '[{"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf"}, {"label": "IRS: Form 5405 is no longer used", "url": "https://www.irs.gov/forms-pubs/form-5405-will-no-longer-be-revised"}]'::jsonb,
   'Primary-source check')
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('bronze plan', ARRAY['bronze']),
  ('donation', ARRAY['charity']),
  ('donations', ARRAY['charity']),
  ('electric car', ARRAY['clean vehicles']),
  ('electric vehicle', ARRAY['clean vehicles']),
  ('energy credit', ARRAY['home clean energy']),
  ('ev', ARRAY['clean vehicles']),
  ('ev credit', ARRAY['clean vehicles']),
  ('expired credits', ARRAY['credits ended']),
  ('first time homebuyer', ARRAY['2008 homebuyer credit']),
  ('heat pump', ARRAY['home improvements']),
  ('homebuyer credit', ARRAY['2008 homebuyer credit']),
  ('insulation', ARRAY['home improvements']),
  ('new windows', ARRAY['home improvements']),
  ('pmi', ARRAY['mortgage insurance']),
  ('retirement match', ARRAY['saver''s match']),
  ('saver match', ARRAY['saver''s match']),
  ('savers match', ARRAY['saver''s match']),
  ('scholarship tax credit', ARRAY['scholarship credit']),
  ('school choice credit', ARRAY['scholarship credit']),
  ('solar', ARRAY['solar panels']),
  ('solar credit', ARRAY['solar panels']),
  ('tesla', ARRAY['clean vehicles']),
  ('what changed', ARRAY['ended, changed'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
