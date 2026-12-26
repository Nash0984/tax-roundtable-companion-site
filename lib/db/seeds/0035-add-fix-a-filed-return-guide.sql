-- 0035-add-fix-a-filed-return-guide.sql
-- How to amend, change filing status, and get copies. Sources are named in the guide.

BEGIN;

INSERT INTO guides (
  slug, title, topic_area, tax_year, status, summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources, references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES (
  'fix-a-return-already-filed',
  'Fix a return that was already filed',
  'software-and-efile', 2026, 'published',
  'When to amend, when not to, how to send Form 1040-X, how long it takes, and how to get copies and transcripts.',
  'Use Form 1040-X to change filing status, income, deductions, credits or dependents. Do not amend for a math error or a missing form, because the IRS fixes those or writes to ask. A rejected return was never filed, so fix it and send it again.',
  'Federal individual returns. Amended returns need Advanced certification, and the topics on the return have to be in scope.',
  '`IRS Pub. 4012` (Rev. 10-2026), Tab M; `Form 1040-X instructions` (Rev. 12-2025)',
  'A site can choose to amend a return it did not prepare. Ask for the return as filed and every IRS letter about it. Remind the client that the state return may need the same change.',
  '',
  '[]'::jsonb,
  '[{"heading": "Do you need to amend?", "blocks": [{"kind": "table", "caption": "What to do for each problem", "columns": ["What happened", "What to do"], "rows": [["The return was rejected", "It was never filed. Fix it and e-file again. See [fixing a reject](/guides/handling-efile-rejects-and-form-8962-mismatches/)."], ["Math error, or a form was left off", "Do not amend. The IRS corrects it or [sends a letter](/letters-and-rejects/)."], ["The IRS sent a notice with a change you agree with", "Usually answer the notice. No amended return."], ["Another W-2 or 1099 came", "Amend, unless the first return is not in yet."], ["Wrong filing status, dependent, income or credit", "Amend."], ["A scheduled bank payment is wrong", "An amended return does not cancel it. See the last section."]]}]}, {"heading": "Steps", "blocks": [{"kind": "steps", "items": ["Wait until the IRS has accepted the first return. If a refund is due, wait until it is processed too. The client can cash or keep the first refund.", "If the change means more tax, file and pay by the due date, even if the first return is still being processed.", "Use a separate Form 1040-X for each year.", "E-file when you can. Send every form again, and have the client sign a new Form 8879.", "On paper, attach a complete updated Form 1040 and any new W-2 or 1099 that shows tax withheld.", "Say in plain words what changed and why.", "Do not work out interest or penalties. The IRS sends a bill for them.", "Check whether the state return needs to change."]}]}, {"heading": "E-file or paper", "blocks": [{"kind": "paragraph", "text": "Form 1040-X can be e-filed for the current tax year and the two before it. In the 2027 filing season those are 2024, 2025 and 2026. Up to three e-filed amended returns are accepted for each year."}, {"kind": "bullets", "items": ["Mail it if the first return was filed on paper this year.", "Mail it if a Social Security number on the return changed.", "Mail it if you are answering a notice and changing something else.", "Mail it if a court-appointed person is claiming the refund of someone who died.", "A refund from an e-filed Form 1040-X can go to a bank account. A paper one cannot use direct deposit."]}]}, {"heading": "Time limits", "blocks": [{"kind": "table", "caption": "Time limits for changes", "columns": ["Change", "Last day"], "rows": [["Claim a refund", "The later of 3 years after filing or 2 years after paying. A return filed early counts as filed on the due date. See [the refund deadline check](/tools/?tab=refund-cutoff)."], ["Separate returns to a joint return", "3 years from the original due date, not counting extensions"], ["Joint return to separate returns", "The due date of the return. After that it cannot be changed. The representative of a spouse who died has one more year."], ["Add a credit that needs a Social Security number", "Only if the number was issued by the due date of that year''s return, including extensions"]]}]}, {"heading": "From separate returns to a joint return", "blocks": [{"kind": "steps", "items": ["Check that the couple was married on December 31 of that year.", "Start from one spouse''s return. Their own amounts go in column A of Form 1040-X.", "Add the other spouse''s amounts in column B, whether or not they filed.", "Write in the explanation that the filing status is changing.", "Both spouses sign."]}]}, {"heading": "A second return before the deadline", "blocks": [{"kind": "paragraph", "text": "A corrected return sent by the due date replaces the first one. The IRS calls it a superseding return. Paying any added tax by the due date can avoid interest and penalties. Check whether your software can mark it, because IRS sources do not agree on that for Form 1040."}]}, {"heading": "How long it takes", "blocks": [{"kind": "bullets", "items": ["Most amended returns take 8 to 12 weeks. Some take 16.", "An amended return shows up about 3 weeks after filing at [Where''s My Amended Return](https://www.irs.gov/filing/wheres-my-amended-return), or by phone at 866-464-2050.", "The client needs their Social Security number, date of birth and ZIP code to check."]}]}, {"heading": "Credits and immigration status", "blocks": [{"kind": "paragraph", "text": "For the refunded part of four credits, status counts on the day of the first return that claims the credit for that year. Amending after a change in status does not reopen an earlier claim. See [ITINs and which credits fit](/guides/itin-form-w7-and-prwora-refundable-credit-rules/)."}]}, {"heading": "Prior-year returns", "blocks": [{"kind": "bullets", "items": ["A volunteer can prepare a prior-year return when the topics are in scope and fit their certification. They do not need that year''s certification.", "The software covers the five years before this one. Only the two most recent prior years can be e-filed.", "Use the forms and numbers for that year."]}]}, {"heading": "Copies and transcripts", "blocks": [{"kind": "table", "caption": "Ways to get a past return", "columns": ["What the client needs", "How to get it"], "rows": [["A free transcript, right away", "[IRS Online Account](https://www.irs.gov/individuals/get-transcript)"], ["A free transcript by mail", "Order online or call 800-908-9946. Allow 5 to 10 days."], ["A wage and income transcript, without an online account", "Form 4506-T"], ["A full copy of a filed return", "Form 4506. It costs $30 a return and can take 75 days."]]}, {"kind": "paragraph", "text": "A return transcript shows the return as first filed. An account transcript also shows later changes."}]}, {"heading": "A bank payment that did not go through", "blocks": [{"kind": "bullets", "items": ["The client still owes the tax by the due date. They can pay at [irs.gov/payments](https://www.irs.gov/payments).", "Call 888-353-4537 to ask about a payment, 7 to 10 days after the return is accepted.", "The same number cancels a payment, up to 11:59 p.m. Eastern time two business days before the date."]}]}]'::jsonb,
  '[{"label": "IRS Pub. 4012 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p4012.pdf", "why": "Tab M covers amended and prior-year returns at a site."}, {"label": "IRS Form 1040-X instructions", "url": "https://www.irs.gov/pub/irs-pdf/i1040x.pdf", "why": "How to fill in each column, and filing status changes."}, {"label": "IRS: amended return questions", "url": "https://www.irs.gov/filing/amended-return-frequently-asked-questions", "why": "E-filing, the three-return limit and Form 8879."}, {"label": "IRS: Where''s My Amended Return", "url": "https://www.irs.gov/filing/wheres-my-amended-return", "why": "Processing time and status."}, {"label": "26 U.S.C. 6511", "url": "https://www.govinfo.gov/link/uscode/26/6511", "why": "The time limit to claim a refund."}, {"label": "26 U.S.C. 6013", "url": "https://www.govinfo.gov/link/uscode/26/6013", "why": "Changing from separate returns to a joint one."}, {"label": "IRS Form 4506", "url": "https://www.irs.gov/pub/irs-pdf/f4506.pdf", "why": "The cost and wait for a full copy."}, {"label": "IRS: pay by electronic funds withdrawal", "url": "https://www.irs.gov/payments/pay-taxes-by-electronic-funds-withdrawal", "why": "Checking on or cancelling a bank payment."}]'::jsonb,
  ARRAY['Form 1040-X', 'Pub. 4012 Tab M', 'Form 4506', 'Form 4506-T'],
  ARRAY['New coordinator starter'],
  ARRAY['amend', 'amended return', '1040-x', 'superseding', 'separate to joint', 'change filing status', 'where is my amended return', 'transcript', '4506', '4506-t', 'copy of return', 'prior year return', 'direct debit', 'add a dependent', 'forgot a w-2'],
  '2026-12-26', '2027-10-01', 'when the IRS revises Form 1040-X or a new filing season opens'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('back taxes', ARRAY['prior-year returns']),
  ('change filing status', ARRAY['filing status']),
  ('copy of old return', ARRAY['copies and transcripts', '4506']),
  ('copy of return', ARRAY['copies and transcripts', '4506']),
  ('correct a return', ARRAY['amended return']),
  ('direct debit', ARRAY['bank payment']),
  ('fix a return', ARRAY['already filed']),
  ('fix my return', ARRAY['amended return']),
  ('forgot a w-2', ARRAY['another w-2']),
  ('missing w-2', ARRAY['another w-2']),
  ('mistake on return', ARRAY['amended return']),
  ('not withdrawn', ARRAY['bank payment did not go through']),
  ('old tax return', ARRAY['copies and transcripts', 'prior-year return']),
  ('payment not taken', ARRAY['bank payment']),
  ('replace return', ARRAY['superseding']),
  ('separate to joint', ARRAY['separate returns to a joint return']),
  ('tax return copy', ARRAY['copies and transcripts']),
  ('unfiled', ARRAY['prior-year returns', 'cp59']),
  ('wmar', ARRAY['amended return'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
