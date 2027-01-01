-- Brings dated text up to January 1, 2027. Each change applies only where the old words still stand.
-- Checked January 1, 2027 at the IRS form lists, the IRS scholarship list and the three court dockets.

BEGIN;

-- 1. The credit rule, its form, the lawsuits and the Form 1040 question.
UPDATE site_settings
SET value_text = replace(value_text, 'as of December 26, 2026', 'as of January 1, 2027'), updated_at = now()
WHERE setting_key IN ('credits_check_rule_status', 'credits_check_form_status',
                      'credits_check_lawsuit_status', 'credits_check_form_1040_question_status')
  AND strpos(value_text, 'as of December 26, 2026') > 0;

UPDATE site_settings
SET value_text = replace(value_text,
      'The second one asks for a decision by January 15, 2027.',
      'The Washington case has a hearing on January 13, 2027. The Massachusetts case has its last papers due on January 8 and asks for a decision by January 15, 2027.'),
    updated_at = now()
WHERE setting_key = 'credits_check_lawsuit_status'
  AND strpos(value_text, 'The second one asks for a decision by January 15, 2027.') > 0;

UPDATE handouts
SET sections = replace(replace(sections::text,
      'As of Dec. 26, 2026, Schedule 3-A', 'As of Jan. 1, 2027, Schedule 3-A'),
      'Al 26 de diciembre de 2026, el Anexo 3-A', 'Al 1 de enero de 2027, el Anexo 3-A')::jsonb,
    volunteer_note = 'Status as of Jan. 1, 2027: no court has paused T.D. 10064 or the Form 1040 question. Hearings are set for Jan. 4 (the question) and Jan. 13 (the rule). Check /prwora/ for updates after those dates and Jan. 15.',
    reviewed_on = DATE '2027-01-01', updated_at = now()
WHERE id = 'prwora-greeter-card-en-es'
  AND strpos(sections::text, 'As of Dec. 26, 2026, Schedule 3-A') > 0;

-- 2. The security plan date has passed, so say what a late site does (IRS Pubs. 4299 and 5166, Rev. 10-2026).
UPDATE guides
SET short_answer = replace(short_answer,
      'Send it to your IRS territory office before you open and no later than December 31.',
      'It is due at your IRS territory office before you open, and no later than December 31 each year. If yours has not gone in, send it now and call them. The site cannot open until the IRS approves it.'),
    sections = replace(replace(sections::text,
      'The coordinator signs it and sends it to the IRS territory office by December 31.',
      'The coordinator signs it and sends it to the IRS territory office before the site opens, and by December 31 each year. If that date has passed, send it now and call them.'),
      'A site that keeps Form 13614-C has to destroy it by December 31.',
      'A site that keeps Form 13614-C has to destroy it by December 31 of that year. Destroy any that are left from last season now.')::jsonb,
    updated_at = now()
WHERE slug = 'site-security-and-emergency-plans'
  AND strpos(short_answer, 'Send it to your IRS territory office before you open and no later than December 31.') > 0;

-- 3. Credits that start with 2027 have now started, and the IRS has posted its scholarship group list.
UPDATE guides
SET title = 'Credits and deductions that ended, changed or just started',
    scope = replace(scope, 'as of December 17, 2026', 'as of January 1, 2027'),
    short_answer = replace(short_answer,
      'The Saver''s Match and the scholarship credit start in 2027.',
      'The Saver''s Match and the scholarship credit started on January 1, 2027. They count on 2027 returns, not 2026 ones.'),
    sections = replace(sections::text,
      'The IRS plans to list the approved groups. Wait for that list.',
      'The group has to be on a state''s approved list on the day of the gift. Check the [IRS list](https://www.irs.gov/government-entities/federal-state-local-governments/federal-scholarship-tax-credit-fstc-participating-states-and-irs-sgo-list) first. It is updated twice a week, and states can change theirs until February 16, 2027.')::jsonb,
    sources = sources || '[{"url": "https://www.irs.gov/government-entities/federal-state-local-governments/federal-scholarship-tax-credit-fstc-participating-states-and-irs-sgo-list", "label": "IRS: participating states and approved scholarship groups", "why": "Which groups a gift can go to."}]'::jsonb,
    updated_at = now()
WHERE slug = 'credits-that-ended-or-start-soon'
  AND strpos(sections::text, 'The IRS plans to list the approved groups. Wait for that list.') > 0;

-- 4. Final 2026 instructions replace the drafts for Forms 2441 (posted December 15) and 8995 (December 31).
-- Every figure below was read again in the final text, and none changed.
UPDATE tax_parameters
SET authority_citation = replace(authority_citation, 'draft 2026 Form 2441 instructions', '2026 Form 2441 instructions'),
    authority_url = 'https://www.irs.gov/pub/irs-pdf/i2441.pdf', verified_on = DATE '2027-01-01', updated_at = now()
WHERE authority_url = 'https://www.irs.gov/pub/irs-dft/i2441--dft.pdf';

UPDATE tax_parameters
SET authority_citation = replace(authority_citation, 'draft 2026 Form 8995 instructions', '2026 Form 8995 instructions'),
    authority_url = 'https://www.irs.gov/pub/irs-pdf/i8995.pdf', verified_on = DATE '2027-01-01', updated_at = now()
WHERE authority_url = 'https://www.irs.gov/pub/irs-dft/i8995--dft.pdf';

UPDATE pub_corrections
SET primary_sources = replace(replace(primary_sources::text,
      'https://www.irs.gov/pub/irs-dft/i2441--dft.pdf', 'https://www.irs.gov/pub/irs-pdf/i2441.pdf'),
      'IRS draft 2026 Form 2441 instructions', 'IRS 2026 Form 2441 instructions')::jsonb,
    verified_on = DATE '2027-01-01', updated_at = now()
WHERE id = 'correction-pub-4491-dependent-care-rate'
  AND strpos(primary_sources::text, 'irs-dft/i2441--dft.pdf') > 0;

-- 5. Old dates that no longer help a reader.
UPDATE guides
SET at_your_site = replace(at_your_site, 'Link & Learn Taxes updated for the 2026 filing season on Dec. 23, 2026. ', ''), updated_at = now()
WHERE slug = 'vita-tce-certification-and-form-13615'
  AND strpos(at_your_site, 'Link & Learn Taxes updated for the 2026 filing season on Dec. 23, 2026. ') > 0;

UPDATE site_pages
SET sections = replace(sections::text, 'including late-December 2026 routes such as /taxpayer-resources/', 'including /taxpayer-resources/')::jsonb, updated_at = now()
WHERE id = 'accessibility' AND strpos(sections::text, 'late-December 2026 routes such as') > 0;

UPDATE site_links
SET description = 'Official IRS page for current and prior volunteer alerts.', updated_at = now()
WHERE id = 'irs-volunteer-alerts' AND strpos(description, 'currently lists VTA 2027-01') > 0;

UPDATE tax_seasons
SET notes = 'The IRS had not announced its opening day for 2026 returns as of January 1, 2027. In recent years it came in late January.', updated_at = now()
WHERE tax_year = 2026 AND strpos(notes, 'The late-January opening date is projected') > 0;

COMMIT;
