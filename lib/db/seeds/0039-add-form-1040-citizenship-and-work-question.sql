-- 0039-add-form-1040-citizenship-and-work-question.sql
-- The 2026 Form 1040 asks every filer about citizenship and permission to work.
-- Update the setting when a court rules or the IRS posts the final instructions.

BEGIN;

INSERT INTO site_settings (setting_key, value_text, description)
VALUES
  ('credits_check_form_1040_question_status', 'The final 2026 [Form 1040](https://www.irs.gov/pub/irs-pdf/f1040.pdf) asks every filer, and the spouse on a joint return, if they are a U.S. citizen, a U.S. national or lawfully allowed to work in the U.S. It is on every return, with or without a credit, and it is not the same as Schedule 3-A. The [draft instructions](https://www.irs.gov/pub/irs-dft/i1040gi--dft.pdf) do not say what happens if the answer is No or left blank. A lawsuit, [LULAC v. IRS](https://www.courtlistener.com/docket/75477384/league-of-united-latin-american-citizens-v-internal-revenue-service/), No. 1:26-cv-04317 in Washington, D.C., asks a court to pause the question. The hearing is set for January 4, 2027. No court has paused it, as of December 26, 2026.', 'Shown on the refundable credits check. Update it when a court rules or the IRS posts the final Form 1040 instructions.')
ON CONFLICT (setting_key) DO NOTHING;

UPDATE guides SET
  sections = sections || '[{"heading": "The citizenship and work question on Form 1040", "blocks": [{"kind": "paragraph", "text": "Page 1 of the final 2026 Form 1040 has a new yes or no question for the filer, and for the spouse on a joint return. It asks if they are a U.S. citizen, a U.S. national or an alien lawfully authorized to work in the U.S. Everyone sees it, even with no credit on the return."}, {"kind": "bullets", "items": ["Yes is the answer for a citizen, a national, or someone who has or can get a Social Security number that is valid for work. A green card holder is one example.", "Answer for the day the return is filed. For a late return, use the due date, including any extension.", "The question does not ask which of the three the person is, or anything about dependents.", "The answer is the filer''s own, under penalty of perjury. Read the question out, and never pick an answer for them or check Yes to be safe.", "An ITIN does not show permission to work. Someone who answers No still has to file if their income requires it."]}, {"kind": "paragraph", "text": "This is a different question from Schedule 3-A. That form asks about qualified alien status, which is narrower. Someone with a work permit may answer Yes here and No there."}, {"kind": "paragraph", "text": "The instructions for this question are still a draft. They do not say what happens if the answer is No or left blank, so do not promise a client either way. A client who is worried can talk to a Low Income Taxpayer Clinic or an immigration lawyer before filing. A lawsuit asks a court to pause the question, and our [credits check](/prwora/) shows where it stands."}]}]'::jsonb,
  keywords = keywords || ARRAY['citizenship question', 'citizen question', 'work authorization', 'authorized to work', 'work permit question', '1040 question'],
  updated_at = now()
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND strpos(sections::text, 'The citizenship and work question on Form 1040') = 0;

UPDATE guides SET
  sources = sources || '[{"label": "IRS 2026 Form 1040 (final)", "url": "https://www.irs.gov/pub/irs-pdf/f1040.pdf", "why": "The question itself, on page 1 under Other Information."}, {"label": "LULAC v. IRS, court docket", "url": "https://www.courtlistener.com/docket/75477384/league-of-united-latin-american-citizens-v-internal-revenue-service/", "why": "The lawsuit over the question, and the hearing date."}, {"label": "IRS: Individual taxpayer identification number", "url": "https://www.irs.gov/individuals/general-itin-information", "why": "An ITIN does not authorize anyone to work."}]'::jsonb
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND strpos(sources::text, 'https://www.irs.gov/pub/irs-pdf/f1040.pdf') = 0;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('allowed to work', ARRAY['citizenship and work question']),
  ('are you a citizen', ARRAY['citizenship and work question']),
  ('authorized to work', ARRAY['citizenship and work question']),
  ('citizen question', ARRAY['citizenship and work question']),
  ('citizenship question', ARRAY['citizenship and work question']),
  ('legal to work', ARRAY['citizenship and work question']),
  ('lulac', ARRAY['citizenship and work question']),
  ('work authorization', ARRAY['citizenship and work question'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
