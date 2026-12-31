-- 0050-add-plain-question-search-words.sql
-- Words from questions that found nothing. A phrase a moderator already added is left alone.

BEGIN;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('kiddie tax', ARRAY['unearned income']),
  ('girlfriend', ARRAY['qualifying relative']),
  ('boyfriend', ARRAY['qualifying relative']),
  ('spouse died', ARRAY['qualifying surviving spouse', 'taxpayer has died']),
  ('how much can i earn', ARRAY['income guideline'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
