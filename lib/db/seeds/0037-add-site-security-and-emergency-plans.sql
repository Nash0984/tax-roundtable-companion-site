-- 0037-add-site-security-and-emergency-plans.sql
-- One guide, one sheet to print, and one IRS publication correction.

BEGIN;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'site-security-and-emergency-plans',
  'Security plan and emergency plan for a tax site',
  'site-ops-events-and-admin', 2026, 'published',
  'The security plan every site sends the IRS each year, what to do about lost data, and a simple emergency plan for the day something goes wrong.',
  'Every VITA and TCE site needs an approved security plan, on Form 15272 or a document with the same information. Send it to your IRS territory office before you open and no later than December 31. The IRS has no form for an emergency plan, so use our [one-page sheet](/handouts/site-emergency-plan/).',
  'VITA and TCE sites, including virtual ones. Sites that only help people file on their own from home do not need Form 15272. This page is not legal advice.',
  '`IRS Pub. 4299`, `5166` and `5683` (Rev. 10-2026); `Form 15272`; `29 CFR 1910.38`',
  'Fill in the emergency sheet with your team before opening day, and keep a copy at the front desk and one at the exit. Have your organization''s lawyer read the part on officers.',
  '',
  '[]'::jsonb,
  '[{"heading": "Form 15272, step by step", "blocks": [{"kind": "steps", "items": ["Get Form 15272, or write your own document that covers the same points.", "List the site, the partner, the coordinator and a backup, and how many computers and printers belong to the IRS, the partner and volunteers.", "Answer the questions on software access, Wi-Fi, screens and papers, lost computers, data breaches, throwing away papers and closing the site. Explain any No.", "A virtual or drop-off site also fills in Section II.", "Every partner approves it. The coordinator signs it and sends it to the IRS territory office by December 31.", "Do not open until the IRS has signed it.", "Keep a copy. The IRS keeps the approved one, and a site does not have to, but it helps when someone asks."]}]}, {"heading": "Data is lost, stolen or given to the wrong person", "blocks": [{"kind": "table", "caption": "Who to tell and how fast", "columns": ["What happened", "What to do"], "rows": [["Taxpayer information was seen, lost or given out, even by mistake", "Call your IRS territory office as soon as you confirm it. Do not send them any taxpayer information."], ["A computer or IRS printer is lost or stolen", "Tell the IRS right away, and no later than the next business day. For a theft, call the police at once."], ["The data breach affects taxpayers", "File a police report, write to StateAlert@taxadmin.org, and tell the attorney general of each state involved."], ["Someone was given another person''s return", "This is a data breach too. Get the papers back and follow the first row."]]}, {"kind": "paragraph", "text": "Write down the date, what was lost, how many people it covers, the serial number, whether the device was encrypted, and who you told. State law may also say when you have to tell the taxpayers, so ask your organization''s lawyer."}]}, {"heading": "Every day at the site", "blocks": [{"kind": "bullets", "items": ["Give each volunteer their own username and password. Never share one, and never write it on or near the computer.", "Lock the screen when you step away. Turn it so other people cannot read it.", "Do not use public Wi-Fi. A wired connection is best.", "Encrypt the whole drive of every laptop.", "Never leave a laptop in a car overnight. Carry it in the trunk or covered.", "Lock up any paper that stays after the client leaves. Shred or burn what you throw away.", "Turn off a volunteer''s username the day they stop.", "Do not type a client''s information into a public chatbot or AI tool."]}]}, {"heading": "What a site may keep", "blocks": [{"kind": "bullets", "items": ["Give the client Form 8879 and all their papers. A VITA or TCE site does not have to keep copies.", "A site that keeps Form 13614-C has to destroy it by December 31. Using it for anything else needs the client''s signed consent.", "Keep signed consent forms for at least three years. The IRS suggests that, and it is not a rule."]}]}, {"heading": "At the end of the season", "blocks": [{"kind": "bullets", "items": ["Delete taxpayer information from every device, including the partner''s own.", "Send IRS laptops back so that they arrive by May 15, unless your territory office agreed to a later date. The last day is November 1.", "Leave no taxpayer papers at the site."]}]}, {"heading": "Your emergency plan", "blocks": [{"kind": "paragraph", "text": "The IRS asks sites to plan how to tell clients about a closing, and gives no other form. These parts come from the federal workplace rule on emergency plans, which is a good model."}, {"kind": "bullets", "items": ["How to report a fire or another emergency.", "Which way people leave, and where they meet outside.", "Who counts everyone and checks that they are out.", "Where to shelter in bad weather, and how to lock down.", "Who gives first aid, and where the kit is.", "Who decides to close, and how clients and volunteers are told.", "How to lock screens and papers, if there is time. People come first."]}, {"kind": "paragraph", "text": "After a closing or a change of hours, tell your IRS territory office, so that people looking for a site see the right hours."}]}, {"heading": "Threats and upset visitors", "blocks": [{"kind": "steps", "items": ["If someone threatens a volunteer, call 911 or the local police first.", "Move people away. Do not try to hold the person.", "Afterward, report it to the Treasury Inspector General for Tax Administration at 800-366-4484, to your IRS territory office, and to ts.voltax@irs.gov.", "A site can tell the police what they need to know about a crime. Leave the person''s tax information out unless the police need it for that."]}]}, {"heading": "If police or immigration officers come", "blocks": [{"kind": "paragraph", "text": "This applies to any officer. The rules below come from federal law. Your organization should have a lawyer check its own steps."}, {"kind": "bullets", "items": ["Officers can enter areas that are open to the public, such as a waiting room.", "A Homeland Security rule says its officers need a warrant, or consent from the person in charge, to enter non-public areas of a business to question people about their right to be in the country.", "A warrant signed by a judge is different from one signed by an immigration officer, such as Form I-200 or I-205. Ask to see the paper and check who signed it, the address and the date.", "Tax information is protected by federal law. A volunteer can be punished for giving it out without the client''s consent, except in cases the law lists, such as a court order. Confirming that someone is a client can count.", "In January 2025, Homeland Security ended its limits on actions near places such as churches and community groups. Some court orders still protect places run by the religious groups that sued. If a church hosts your site, ask it."]}]}, {"heading": "What a volunteer does when officers come", "blocks": [{"kind": "steps", "items": ["Stay calm. Do not block, touch or argue.", "Say that you will get the person in charge, and call the site coordinator.", "The coordinator asks for each officer''s name, agency and any paper, and calls the organization''s lawyer.", "Do not agree to a search or hand over records. The person in charge decides that with the lawyer.", "If officers have an order from a judge, do not get in the way.", "Do not lie, hide anyone, or throw away or shred papers.", "Write down the time, names, badge numbers and anything taken. If taxpayer information was taken, tell your IRS territory office."]}]}, {"heading": "Required signs and help", "blocks": [{"kind": "paragraph", "text": "Post the current IRS civil rights notice, [Publication 4053](https://www.irs.gov/pub/irs-pdf/p4053esp.pdf), where clients first meet a volunteer. Virtual sites have to send it. Help with a disability or a language is free to the client."}]}]'::jsonb,
  '[{"label": "IRS Pub. 4299 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4299.pdf", "why": "Privacy and security rules, data breaches, threats, and a copy of Form 15272."}, {"label": "IRS Pub. 5166 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5166.pdf", "why": "The security plan deadline, who signs, and what a site may keep."}, {"label": "IRS Pub. 5683 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf", "why": "Lost equipment, returning IRS laptops and closing a site for the season."}, {"label": "29 CFR 1910.38", "url": "https://www.ecfr.gov/current/title-29/section-1910.38", "why": "The parts of an emergency action plan. A good model for a small site."}, {"label": "Ready.gov: emergency response plan", "url": "https://www.ready.gov/business/emergency-plans/emergency-response-plan", "why": "Evacuate, shelter, shelter in place and lock down."}, {"label": "26 CFR 301.7216-2", "url": "https://www.ecfr.gov/current/title-26/section-301.7216-2", "why": "When tax information can be given out without consent."}, {"label": "8 CFR 287.8", "url": "https://www.ecfr.gov/current/title-8/section-287.8", "why": "Where immigration officers need a warrant or consent."}, {"label": "ICE: frequently asked questions", "url": "https://www.ice.gov/immigration-enforcement-frequently-asked-questions", "why": "Who signs Forms I-200 and I-205."}, {"label": "Homeland Security memo, January 20, 2025", "url": "https://www.dhs.gov/sites/default/files/2025-03/25_0120_S1_enforcement-actions-in-near-protected-areas.pdf", "why": "The end of the limits on actions near protected areas."}]'::jsonb,
  ARRAY['Form 15272', 'Pub. 4299', 'Pub. 5166', 'Pub. 5683'],
  ARRAY['New coordinator starter'],
  ARRAY['security plan', '15272', 'data breach', 'lost laptop', 'stolen laptop', 'emergency plan', 'emergency', 'evacuation', 'fire', 'weather closing', 'threat', 'police', 'ice', 'immigration officers', 'law enforcement', 'warrant', 'subpoena', '7216', 'shred', 'password', 'encryption', 'ai', 'chatbot', '4053', 'civil rights'],
  '2026-12-26', '2027-10-01', 'before each season, and when a court or Homeland Security changes the rules on officers'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO handouts (id, title, audience, summary, volunteer_note, intro, sections, sources, reviewed_on, sort_order)
VALUES
  ('site-emergency-plan', 'Site emergency plan', 'site',
   'One sheet to fill in with your team before opening day: exits, contacts, and what to do.',
   'Fill it in by hand. Do not write any client''s name or information on it.',
   'Keep one copy at the front desk and one by the exit. Go over it at the start of the season.',
   '[{"kind": "fields", "heading": "This site", "items": ["Site name and address", "Site coordinator and phone", "Backup and phone", "Building contact and phone", "Organization''s lawyer and phone", "IRS territory office contact and phone"]}, {"kind": "fields", "heading": "If people have to leave", "items": ["Nearest exit", "Second exit", "Where everyone meets outside", "Who counts people", "Who helps anyone who needs it"]}, {"kind": "fields", "heading": "If people have to stay in", "items": ["Safest room for bad weather", "Room that locks", "First aid kit and defibrillator", "Who gives first aid"]}, {"kind": "steps", "heading": "In any emergency", "items": ["Call 911 if anyone is hurt or in danger.", "Tell everyone what to do, in a calm voice. Use the exits or rooms above.", "Leave papers and computers behind if there is no time. Lock screens only if it is safe.", "Count everyone. Tell the first responders who is missing.", "Call the site coordinator."]}, {"kind": "steps", "heading": "If a police or immigration officer comes", "items": ["Stay calm and do not block anyone.", "Say: \"I will get the person in charge.\" Call the coordinator.", "The coordinator asks for names, agency and any paper, and calls the lawyer.", "Do not hand over records or talk about any client.", "Do not lie, hide anyone or destroy papers.", "Write down the time, names, badge numbers and what was taken."]}, {"kind": "fields", "heading": "If the site has to close", "items": ["Who decides", "How volunteers are told", "How clients are told", "Nearest open site to send people to"]}, {"kind": "checklist", "heading": "Before opening day", "items": ["Every volunteer has read this sheet and walked to both exits.", "The security plan, Form 15272, is approved by the IRS.", "A copy of this sheet is at the front desk and by the exit.", "Your organization''s lawyer has read the steps for officers."]}]'::jsonb,
   '[{"label": "29 CFR 1910.38", "url": "https://www.ecfr.gov/current/title-29/section-1910.38"}, {"label": "Ready.gov: emergency response plan", "url": "https://www.ready.gov/business/emergency-plans/emergency-response-plan"}, {"label": "IRS Pub. 4299 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4299.pdf"}, {"label": "IRS Pub. 5683 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf"}]'::jsonb,
   '2026-12-26', 7)
ON CONFLICT (id) DO NOTHING;

INSERT INTO pub_corrections (
  id, publication_id, publication_label, tax_year, page, also_affects,
  what_is_wrong, what_to_do_instead, related_guide_slug,
  status, show_on_site, verified_on, primary_sources, reported_by
)
VALUES
  ('correction-pub-5683-security-plan-copy', NULL, 'Pub 5683', 2026, 'Chapter 1-2, Timeline for Operating VITA/TCE Sites', 'Site security plans, Form 15272',
   'The timeline says a copy of the approved security plan must be kept at the site.',
   'The IRS dropped that rule in 2024. The same book says so under Quality Site Requirement 10. Publication 4299 still has to be at the site.',
   'site-security-and-emergency-plans', 'Source checked', true, '2026-12-26',
   '[{"label": "Pub. 5683 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf"}, {"label": "Pub. 5166 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5166.pdf"}]'::jsonb,
   'Primary-source check')
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('ai', ARRAY['chatbot']),
  ('angry client', ARRAY['threats']),
  ('chatgpt', ARRAY['chatbot']),
  ('close the site', ARRAY['emergency plan']),
  ('evacuate', ARRAY['emergency plan']),
  ('form 15272', ARRAY['security plan']),
  ('hacked', ARRAY['data breach']),
  ('ice', ARRAY['immigration officers']),
  ('lost laptop', ARRAY['data is lost']),
  ('police', ARRAY['immigration officers']),
  ('poster', ARRAY['civil rights notice']),
  ('raid', ARRAY['immigration officers']),
  ('safety plan', ARRAY['emergency plan']),
  ('snow day', ARRAY['emergency plan']),
  ('stolen computer', ARRAY['data is lost']),
  ('stolen laptop', ARRAY['data is lost']),
  ('subpoena', ARRAY['immigration officers']),
  ('threat', ARRAY['threats']),
  ('warrant', ARRAY['immigration officers']),
  ('wifi', ARRAY['wi-fi']),
  ('wrong return', ARRAY['data breach'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
