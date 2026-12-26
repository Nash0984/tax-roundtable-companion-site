-- 0041-add-household-table-and-shorten-emergency-sheet.sql
-- A head of household yes or no table, the 2026 number rule for education credits, and a one-page emergency sheet.

BEGIN;

UPDATE guides SET
  sections = replace(sections::text, 'The taxpayer, or one spouse on a joint return, and the student each need a Social Security number valid for work.', 'New for 2026: the taxpayer, or one spouse on a joint return, needs a Social Security number valid for work, issued by the due date of the return. So does a student who is a dependent. An ITIN no longer works. The [IRS page on the new rule](https://www.irs.gov/tax-professionals/eitc-central/new-social-security-number-requirements-for-education-tax-credits) has the details.')::jsonb,
  updated_at = now()
WHERE slug = 'income-questions-volunteers-ask' AND strpos(sections::text, 'The taxpayer, or one spouse on a joint return, and the student each need a Social Security number valid for work.') > 0;

-- Goes right after the five tests.
UPDATE guides SET
  sections = jsonb_insert(sections, '{1}', '{"heading": "Head of household: quick yes or no", "blocks": [{"kind": "table", "caption": "Common situations, when the client paid more than half the cost of the home", "columns": ["Who is asking", "Head of household?"], "rows": [["Married, and the spouse was gone for the last six months. The client''s child lived there more than half the year.", "Yes, with a separate return and all five tests above"], ["Married, and the spouse still lived in the home at any time from July to December", "No"], ["Married and living apart, raising a grandchild or a niece", "No. Only a child, stepchild or foster child counts for a married client."], ["Not married, raising a grandchild who lived there more than half the year", "Yes, if the grandchild is the client''s qualifying child"], ["Not married, and the parents of the same child live together", "Only the one who paid more than half the cost. If neither did, neither can."], ["Shared custody", "Only the parent the child lived with for more than half the year, even if the other parent claims the child with Form 8332"], ["Not married, supporting a partner or a partner''s child", "No. They are not related to the client in a way that counts."], ["Not married, paying more than half the cost of a parent''s own home", "Yes, if the client can claim the parent as a dependent. The parent can live elsewhere."]]}]}'::jsonb),
  updated_at = now()
WHERE slug = 'head-of-household-when-separated' AND strpos(sections::text, 'Head of household: quick yes or no') = 0;

-- The sheet prints on one page.
UPDATE handouts SET
  intro = 'Keep one copy at the front desk and one by the exit. Before opening day, walk everyone to both exits, and have your organization''s lawyer read the steps for officers.',
  sections = '[{"kind": "fields", "heading": "This site", "items": ["Site name and address", "Site coordinator and phone", "Backup and phone", "Building contact and phone", "Organization''s lawyer and phone", "IRS territory office contact and phone"]}, {"kind": "fields", "heading": "If people have to leave", "items": ["Nearest exit", "Second exit", "Where everyone meets outside", "Who counts people", "Who helps anyone who needs it"]}, {"kind": "fields", "heading": "If people have to stay in", "items": ["Safest room for bad weather", "Room that locks", "First aid kit and defibrillator", "Who gives first aid"]}, {"kind": "steps", "heading": "In any emergency", "items": ["Call 911 if anyone is hurt or in danger.", "Tell everyone what to do, in a calm voice. Use the exits or rooms above.", "Leave papers and computers behind if there is no time. Lock screens only if it is safe.", "Count everyone. Tell the first responders who is missing.", "Call the site coordinator."]}, {"kind": "steps", "heading": "If a police or immigration officer comes", "items": ["Stay calm and do not block anyone.", "Say: \"I will get the person in charge.\" Call the coordinator.", "The coordinator asks for names, agency and any paper, and calls the lawyer.", "Do not hand over records or talk about any client.", "Do not lie, hide anyone or destroy papers.", "Write down the time, names, badge numbers and what was taken."]}, {"kind": "fields", "heading": "If the site has to close", "items": ["Who decides", "How volunteers are told", "How clients are told", "Nearest open site to send people to"]}]'::jsonb
WHERE id = 'site-emergency-plan' AND sections -> -1 ->> 'heading' = 'Before opening day';

COMMIT;
