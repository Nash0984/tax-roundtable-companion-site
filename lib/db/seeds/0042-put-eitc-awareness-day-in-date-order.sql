-- 0042-put-eitc-awareness-day-in-date-order.sql
-- January 29 comes before the February 1 deadline for Form W-2.

BEGIN;

UPDATE irs_calendar_milestones SET sort_order = (
  SELECT w2.sort_order - 1 FROM irs_calendar_milestones AS w2 WHERE w2.id = 'ty2026-w2-1099-nec-due'
), updated_at = now()
WHERE id = 'ty2026-eitc-awareness-day'
  AND EXISTS (SELECT 1 FROM irs_calendar_milestones WHERE id = 'ty2026-w2-1099-nec-due');

COMMIT;
