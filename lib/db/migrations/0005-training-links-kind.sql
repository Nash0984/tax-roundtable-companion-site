-- 0005-training-links-kind.sql
-- Additive migration: allow 'training' kind in site_links for official IRS training resources.

ALTER TABLE site_links
  DROP CONSTRAINT IF EXISTS site_links_kind_check;

ALTER TABLE site_links
  ADD CONSTRAINT site_links_kind_check
  CHECK (kind IN ('starter-link', 'tool', 'training'));
