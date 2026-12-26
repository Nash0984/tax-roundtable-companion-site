-- 0033-separate-credit-rule-form-and-lawsuits.sql
-- The credits check shows the rule, the form and the lawsuits as three separate facts.
-- Update each one when a court rules or the IRS posts the final form.

BEGIN;

UPDATE site_settings SET value_text = 'Final, as of December 26, 2026. [Treasury Decision 10064](https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the) covers tax years that end on or after December 23, 2026, so it covers 2026 returns. Its effective date is February 22, 2027.'
WHERE setting_key = 'credits_check_rule_status'
  AND value_text LIKE 'As of December 25, 2026: the rule applies%';

INSERT INTO site_settings (setting_key, value_text, description)
VALUES
  ('credits_check_form_status', 'Draft, as of December 26, 2026. [Schedule 3-A](https://www.irs.gov/pub/irs-dft/f1040s3a--dft.pdf) is the new page of Form 1040 where filers say whether they, or their spouse, are a U.S. citizen, U.S. national or qualified alien. The IRS marks it “Do not file.” Wait for the final form in the tax software.', 'Shown on the refundable credits check. Update it when the IRS posts the final Schedule 3-A.'),
  ('credits_check_lawsuit_status', 'No court has paused the rule, as of December 26, 2026. Two lawsuits ask for a stay, which is a court order that pauses a rule while the case goes on. They are [Center for Taxpayer Rights v. IRS](https://www.courtlistener.com/docket/75563620/center-for-taxpayer-rights-v-internal-revenue-service/), No. 1:26-cv-04508 in Washington, D.C., and [Cambridge Economic Opportunity Committee v. IRS](https://www.courtlistener.com/docket/75565284/cambridge-economic-opportunity-committee-v-internal-revenue-service/), No. 1:26-cv-15634 in Massachusetts. The second one asks for a decision by January 15, 2027. Until a court acts, follow the rule.', 'Shown on the refundable credits check. Update it when a court rules.')
ON CONFLICT (setting_key) DO NOTHING;

UPDATE guides SET sections = sections || '[{"heading": "Who certifies, and what a volunteer does", "blocks": [{"kind": "bullets", "items": ["The filer certifies their own status on the return, under penalty of perjury. On a joint return, one spouse is enough.", "The rule does not ask a preparer to check immigration papers or decide someone''s status. The list of papers in our credits check helps a person find their own status.", "Ask about anything that does not fit together. Never prepare a return you know is wrong.", "A filer can choose not to take the refunded part. The draft form has a place to say so, and it covers all four credits together.", "No answer about status is needed when the credits do not go above the tax owed, because nothing is refunded.", "If the IRS questions the answer later, the filer gets a chance to send papers."]}]}, {"heading": "The day that counts", "blocks": [{"kind": "paragraph", "text": "Status counts on the day the filer sends the return that first claims the credit for that year. A return that claims only the part that lowers the tax is still the first claim. Someone who becomes a qualified alien later cannot get the refunded part by amending that year. Someone who never claimed the credit can still claim it for the first time on an amended return after the change."}, {"kind": "paragraph", "text": "A refund that includes the Earned Income Tax Credit or the Additional Child Tax Credit cannot go out before February 15. The hold covers the whole refund."}]}]'::jsonb
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND strpos(sections::text, 'Who certifies, and what a volunteer does') = 0;

UPDATE guides SET
  sources = sources || '[{"url": "https://www.irs.gov/pub/irs-dft/f1040s3a--dft.pdf", "why": "The questions on the new form. It is a draft, and the IRS says not to file it.", "label": "IRS draft 2026 Schedule 3-A (Form 1040)"}, {"url": "https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf", "why": "How the filer answers, how to turn down the refunded part, and what counts as the first claim.", "label": "IRS draft 2026 Form 1040 instructions, Schedule 3-A"}]'::jsonb,
  last_reviewed_on = '2026-12-26',
  updated_at = now()
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND strpos(sources::text, 'https://www.irs.gov/pub/irs-dft/f1040s3a--dft.pdf') = 0;

COMMIT;
