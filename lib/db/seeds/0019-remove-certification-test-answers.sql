-- 0019-remove-certification-test-answers.sql
-- Volunteers certify by passing the IRS tests themselves, so this site gives no
-- answers. It keeps the one published IRS alert about the tests.

BEGIN;

UPDATE pub_corrections
SET show_on_site = false, updated_at = now()
WHERE id IN ('correction-2026-advanced-test-q35', 'correction-2026-opi-test-q4');

UPDATE pub_corrections SET
  what_is_wrong = 'One answer choice in Basic Test, Scenario 5, Question 10 was printed with the wrong wording.',
  what_to_do_instead = 'Read IRS Volunteer Tax Alert 2027-01 for the corrected wording before you take the test.',
  primary_sources = '[{"label": "IRS VTA 2027-01", "url": "https://www.irs.gov/pub/irs-wi/vta-2027-01.pdf"}]'::jsonb,
  status = 'Verified',
  verified_on = '2026-12-25',
  updated_at = now()
WHERE id = 'correction-2026-basic-test-q10';

UPDATE pub_corrections SET
  page = 'Scenarios 7 to 9',
  what_is_wrong = 'Earlier 2026 copies of Pub. 4189 left out the forms for Scenarios 7, 8 and 9.',
  what_to_do_instead = 'Use the edition dated December 19, 2026.',
  updated_at = now()
WHERE id = 'correction-2026-pub-4189-update';

UPDATE guides SET
  at_your_site = replace(
    at_your_site,
    'Watch for IRS exam errata before submitting (for example, Basic Test Q#10 = C, OPI Test Q#4 = b. French, and Foreign Student pre-OBBBA test rules).',
    'Read the IRS Volunteer Tax Alerts before you test, because they list known problems with the tests.'
  ),
  updated_at = now()
WHERE slug = 'vita-tce-certification-and-form-13615'
  AND at_your_site LIKE '%Basic Test Q#10 = C%';

COMMIT;
