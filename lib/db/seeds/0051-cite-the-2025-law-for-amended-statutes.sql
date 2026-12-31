-- govinfo's statute links serve the 2024 edition of the U.S. Code, which is older than
-- Pub. L. 119-21 (July 4, 2025). Figures that law set now link to its text.
UPDATE tax_parameters p
SET authority_url = 'https://www.govinfo.gov/content/pkg/PLAW-119publ21/pdf/PLAW-119publ21.pdf',
    authority_citation = p.authority_citation || '; Pub. L. 119-21, sec. ' || law.section,
    updated_at = now()
FROM (VALUES
  ('151', '70103', 0),
  ('163', '70203', 0),
  ('164', '70120', 0),
  ('165', '70114', 2026),
  ('170', '70424', 2026),
  ('199A', '70105', 0),
  ('224', '70201', 0),
  ('225', '70202', 0),
  ('24', '70104', 2026),
  ('23', '70402', 0)
) AS law(code, section, first_year)
WHERE p.authority_url = 'https://www.govinfo.gov/link/uscode/26/' || law.code
  AND p.tax_year >= law.first_year
  -- Section 170(i), the charity mileage rate, was not changed.
  AND p.parameter_key <> 'mileage_charity';

UPDATE pub_corrections c
SET primary_sources = (
      SELECT jsonb_agg(
        CASE WHEN s.value->>'url' = 'https://www.govinfo.gov/link/uscode/26/165'
          THEN s.value || jsonb_build_object(
                 'url', 'https://www.govinfo.gov/content/pkg/PLAW-119publ21/pdf/PLAW-119publ21.pdf',
                 'label', '26 U.S.C. 165(d), as amended by Pub. L. 119-21, sec. 70114')
          ELSE s.value
        END ORDER BY s.position)
      FROM jsonb_array_elements(c.primary_sources) WITH ORDINALITY AS s(value, position)
    ),
    updated_at = now()
WHERE c.primary_sources @> '[{"url": "https://www.govinfo.gov/link/uscode/26/165"}]';
