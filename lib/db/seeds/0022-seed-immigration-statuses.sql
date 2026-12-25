-- 0022-seed-immigration-statuses.sql
-- 8 U.S.C. 1641 lists who is a qualified alien. T.D. 10064 (91 FR 85190) uses that list.

BEGIN;

INSERT INTO immigration_statuses (
  id, name, documents, codes, code_families, refunded_part, note,
  authority_citation, authority_url, verified_on, sort_order
)
VALUES
  ('citizen-or-national', 'U.S. citizen or U.S. national', 'Passport, birth certificate or naturalization certificate', '{}', '{}', 'yes', 'If newly naturalized, update the citizenship record at Social Security before e-filing.', 'T.D. 10064 (91 FR 85190)', 'https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the', '2026-12-25', 10),
  ('green-card', 'Green card holder (family, job or lottery)', 'Green card IR, CR, F, E or DV codes', '{}', ARRAY['IR','CR','F','E','DV']::TEXT[], 'yes', 'Includes two-year conditional green cards.', '8 U.S.C. 1641(b)(1)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 20),
  ('green-card-after-refugee-or-asylee', 'Green card holder who came as a refugee, asylee or entrant', 'Green card RE, AS, CU, CH or HA codes', '{}', ARRAY['RE','AS','CU','CH','HA']::TEXT[], 'yes', '', '8 U.S.C. 1641(b)(1)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 30),
  ('special-immigrant-afghan-or-iraqi', 'Afghan or Iraqi special immigrant', 'Green card SQ, SI or CQ codes', '{}', ARRAY['SQ','SI','CQ']::TEXT[], 'yes', '', '8 U.S.C. 1641(b)(1)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 40),
  ('amerasian', 'Amerasian', 'Green card AM or AR codes; I-94 class AM1 to AM3', ARRAY['AM1','AM2','AM3']::TEXT[], ARRAY['AM','AR']::TEXT[], 'yes', '', '8 U.S.C. 1641(b)(1)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 50),
  ('refugee', 'Refugee, no green card yet', 'I-94 refugee admission (section 207), class RE1 to RE5 or V93; work permit A03', ARRAY['RE1','RE2','RE3','RE4','RE5','V93','A03']::TEXT[], '{}', 'yes', '', '8 U.S.C. 1641(b)(3)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 60),
  ('asylee', 'Asylee, no green card yet', 'I-94 asylum grant (section 208), class AS1 to AS3 or V92; work permit A05', ARRAY['AS1','AS2','AS3','V92','A05']::TEXT[], '{}', 'yes', 'Asylum must already be granted. A pending case does not count.', '8 U.S.C. 1641(b)(2)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 70),
  ('withholding-of-removal', 'Withholding of removal', 'Immigration judge''s order; work permit A10', ARRAY['A10']::TEXT[], '{}', 'yes', 'The judge''s order must say withholding of removal. Work permit A10 is also used for the Convention Against Torture.', '8 U.S.C. 1641(b)(5)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 80),
  ('cuban-or-haitian-entrant', 'Cuban or Haitian entrant', 'I-94 Cuban/Haitian Entrant', '{}', '{}', 'yes', '', '8 U.S.C. 1641(b)(7)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 90),
  ('compact-of-free-association', 'COFA citizen (Micronesia, Marshall Islands or Palau)', 'I-94 CFA/FSM, CFA/RMI or CFA/PAL; work permit A08', ARRAY['CFA/FSM','CFA/RMI','CFA/PAL','A08']::TEXT[], '{}', 'yes', '', '8 U.S.C. 1641(b)(8)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 100),
  ('trafficking-survivor', 'Trafficking survivor (T visa or HHS letter)', 'I-94 T1 to T6; HHS letter; work permit A16, C25 or C40', ARRAY['T1','T2','T3','T4','T5','T6','A16','C25','C40']::TEXT[], '{}', 'yes', 'Includes a pending T visa application that shows a basic case for approval.', '8 U.S.C. 1641(c)(4)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 110),
  ('conditional-entrant', 'Conditional entrant, before 1980', 'I-94 section 203(a)(7)', '{}', '{}', 'yes', '', '8 U.S.C. 1641(b)(6)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 120),
  ('parole-one-year-or-more', 'Parolee for a year or more', 'I-94 parole under section 212(d)(5); work permit C11', ARRAY['C11']::TEXT[], '{}', 'yes', 'The parole must be for at least one year. Check the dates on Form I-94.', '8 U.S.C. 1641(b)(4)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 130),
  ('afghan-or-ukrainian-parole', 'Afghan or Ukrainian humanitarian parolee', 'I-94 parole notation; work permit C11', ARRAY['C11']::TEXT[], '{}', 'conditions', 'Counts only if the parole is for at least one year. Check the dates on Form I-94.', '8 U.S.C. 1641(b)(4)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 140),
  ('abuse-survivor-self-petitioner', 'VAWA self-petitioner (abuse survivor)', 'I-797 approval or prima facie notice; work permit C31', ARRAY['C31']::TEXT[], '{}', 'conditions', 'Counts only if the abuse is connected to the need for the benefit and the abuser no longer lives in the household.', '8 U.S.C. 1641(c)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 150),
  ('convention-against-torture', 'Protection under the Convention Against Torture', 'Immigration judge''s order; work permit A10 or C18', ARRAY['A10','C18']::TEXT[], '{}', 'unsettled', 'The rule does not say whether this counts. Deferral of removal is a different status from withholding of removal.', '8 U.S.C. 1641(b)(5)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 160),
  ('temporary-protected-status', 'Temporary Protected Status (TPS)', 'Work permit A12 or C19', ARRAY['A12','C19']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 170),
  ('daca', 'DACA (Deferred Action for Childhood Arrivals)', 'Work permit C33', ARRAY['C33']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 180),
  ('asylum-pending', 'Asylum applicant, case pending', 'I-797C receipt for Form I-589; work permit C08', ARRAY['C08']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 190),
  ('green-card-pending', 'Green card applicant, case pending', 'I-797C receipt for Form I-485; work permit C09', ARRAY['C09']::TEXT[], '{}', 'no', 'The pending application does not count. An earlier status, such as refugee, still does.', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 200),
  ('u-visa', 'U visa holder (crime survivor)', 'I-94 U1 to U5; work permit A19 or A20', ARRAY['U1','U2','U3','U4','U5','A19','A20']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 210),
  ('temporary-visa', 'Visa holder, such as H-1B or F-1', 'I-94 class such as B1, B2, H1B, F1 or J1', ARRAY['B1','B2','H1B','F1','J1']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 220),
  ('temporary-resident', 'Lawful temporary resident (1986 legalization)', 'Work permit category A02', ARRAY['A02']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 230),
  ('no-lawful-status', 'No lawful status', 'No status document, or work permit C18 under an order of supervision', ARRAY['C18']::TEXT[], '{}', 'no', '', '8 U.S.C. 1641(b)', 'https://www.govinfo.gov/link/uscode/8/1641', '2026-12-25', 240)
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_settings (setting_key, value_text, description)
VALUES (
  'credits_check_rule_status',
  'As of December 25, 2026: the rule applies to 2026 returns. Two lawsuits ask federal courts to pause it, and neither court has ruled. The IRS has posted Schedule 3-A as a draft only.',
  'Shown on the refundable credits check. Update it when a court rules or the IRS posts the final Schedule 3-A.'
)
ON CONFLICT (setting_key) DO NOTHING;

UPDATE guides SET
  short_answer = 'Prepare Form W-7 together with the federal tax return. A site with an IRS Certifying Acceptance Agent (CAA), or an IRS Taxpayer Assistance Center, can check a passport so that it does not have to be mailed. For the refunded part of the Child Tax Credit, EITC, American Opportunity Credit and Adoption Credit, T.D. 10064 also asks whether a filer is a U.S. citizen, U.S. national or qualified alien.',
  at_your_site = 'Only sites with an authorized Certifying Acceptance Agent (CAA) can check passports and other original identity documents on site for Form W-7. Use the check below for the refunded part of 2026 credits. Under 26 U.S.C. 6409, federal tax refunds do not count as income for SNAP, Medicaid and other federally funded programs, and do not count as resources for 12 months.',
  updated_at = NOW()
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND at_your_site LIKE '%as of Dec. 24, 2026.%';

COMMIT;
