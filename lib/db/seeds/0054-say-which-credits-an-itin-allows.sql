-- The ITIN guide now says which credits a person with an ITIN can claim.
-- Sources, read January 1, 2027: IRS Pub. 596 (2026), Rule 2, and the Schedule 8812 instructions.

UPDATE guides
SET sections = '[{"heading": "Which credits an ITIN allows", "blocks": [{"kind": "bullets", "items": [
      "A person with an ITIN cannot claim the Earned Income Tax Credit.",
      "For the Earned Income Tax Credit, the filer needs a valid Social Security number by the due date of the return, including extensions. On a joint return, both spouses need one.",
      "For the Child Tax Credit, the filer and the child need Social Security numbers that are valid for work. On a joint return, one spouse with that number is enough, and the other can have an ITIN.",
      "For the Credit for Other Dependents, an ITIN is enough for the filer and the dependent."
    ]}]}]'::jsonb || sections,
    sources = sources || '[
      {"url": "https://www.irs.gov/pub/irs-pdf/p596.pdf", "label": "IRS Pub. 596 (2026)", "why": "Rule 2: who needs a Social Security number for the Earned Income Tax Credit."},
      {"url": "https://www.irs.gov/pub/irs-pdf/i1040s8.pdf", "label": "IRS Schedule 8812 instructions", "why": "The numbers needed for the Child Tax Credit and the Credit for Other Dependents."}
    ]'::jsonb,
    updated_at = now()
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND strpos(sections::text, 'Which credits an ITIN allows') = 0;
