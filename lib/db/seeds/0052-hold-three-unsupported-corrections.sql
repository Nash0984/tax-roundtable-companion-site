-- The source each of these cites does not say what the correction says, checked Jan. 1, 2027:
-- Pub. 5325 never names Pub. 4189, Pub. 4011 says nothing about which law the test uses, and
-- Pub. 3 covers neither the training slides nor the decedent filing rules they describe.
-- They return to the moderator queue and leave the public site until a source supports them.
UPDATE pub_corrections
SET status = 'Reported', show_on_site = false, verified_on = NULL, updated_at = now()
WHERE id IN (
  'correction-2026-pub-4189-update',
  'correction-2026-foreign-student-pre-obbba',
  'correction-2026-military-cert-training'
);
