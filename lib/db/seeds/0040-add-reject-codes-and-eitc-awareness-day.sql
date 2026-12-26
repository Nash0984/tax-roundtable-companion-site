-- 0040-add-reject-codes-and-eitc-awareness-day.sql
-- Thirteen more e-file reject codes, two better fixes for duplicate claims, and EITC Awareness Day.

BEGIN;

INSERT INTO efile_reject_codes (
  code, title, category, severity, summary, fix_steps, taxslayer_path,
  authority_citation, authority_url, related_forms, tax_year, verified_on, is_active
)
VALUES
  ('FW2-502', 'Employer number on a W-2 does not match IRS records', 'Payer number', 'very-common',
   'The employer identification number (EIN) from Form W-2 box b is not one the IRS can match to that employer.',
   ARRAY['Check every W-2 on the return. Compare box b and the employer''s name with what was entered.', 'Fix a typing mistake and e-file again.', 'If the entry matches the W-2, ask the client to call the employer for the right number or a corrected Form W-2c.', 'If the employer cannot fix it, print the return and mail it.'],
   '', 'IRS: Business Rule FW2-502', 'https://www.irs.gov/filing/free-file-fillable-forms/fw2-502', ARRAY['Form W-2'], 2026, '2026-12-26', true),
  ('F1099R-502-02', 'Payer number on a 1099-R does not match IRS records', 'Payer number', 'very-common',
   'The payer''s identification number (EIN) from Form 1099-R is not one the IRS can match to that payer.',
   ARRAY['Check every 1099-R on the return. Compare the payer''s number and name with what was entered.', 'Use the payer''s number, not the state number or the account number.', 'Fix a typing mistake and e-file again.', 'If the entry matches the form, ask the client to call the payer. If the payer cannot fix it, print the return and mail it.'],
   '', 'IRS Pub. 4012-A (Rev. 2-2026), Rejected Returns', 'https://www.irs.gov/pub/irs-pdf/p4012a.pdf', ARRAY['Form 1099-R'], 2026, '2026-12-26', true),
  ('F1040-065-05', 'The main lines of Form 1040 are all zero', 'Return with no amounts', 'common',
   'Form 1040 shows zero for income, tax, credits and payments, so the IRS cannot accept it by e-file. The end of this code can change from year to year.',
   ARRAY['Check that every W-2, 1099 and credit was entered.', 'Ask why the person wants to file. Someone with no income often does not need a return.', 'If the return is right and really is all zeros, print it and mail it. Never add an amount that is not real.'],
   '', 'IRS: Business Rule F1040-065', 'https://www.irs.gov/filing/free-file-fillable-forms/f1040-065-05', ARRAY['Form 1040'], 2026, '2026-12-26', true),
  ('F1040-164-01', 'Form 8862 is needed to claim the EITC again', 'Credit denied before', 'common',
   'The IRS denied the Earned Income Tax Credit in an earlier year. The return claims it now without Form 8862. Some IRS books list this as IND-046 or as code 164.',
   ARRAY['Ask the client if they got a letter, such as CP79, CP79A or CP79B.', 'If the letter bans the credit for 2 or 10 years and the ban is not over, take the credit off.', 'If there is no ban and the client qualifies now, fill in Form 8862 with the EITC box checked, and e-file again.'],
   'Deductions -> Credits -> Claiming Refundable Credits after Disallowance', 'IRS Pub. 4012-A (Rev. 2-2026), Rejected Returns', 'https://www.irs.gov/pub/irs-pdf/p4012a.pdf', ARRAY['Form 8862', 'Schedule EIC'], 2026, '2026-12-26', true),
  ('IND-165-01', 'Form 8862 is needed to claim the Child Tax Credit again', 'Credit denied before', 'common',
   'The IRS denied the Child Tax Credit, the Additional Child Tax Credit or the Credit for Other Dependents in an earlier year. The return claims one of them now without Form 8862.',
   ARRAY['Ask the client if they got a letter, such as CP79, CP79A or CP79B.', 'If the letter bans the credit and the ban is not over, take the credit off.', 'If there is no ban and the client qualifies now, fill in Form 8862 with the Child Tax Credit box checked, and e-file again.'],
   'Deductions -> Credits -> Claiming Refundable Credits after Disallowance', 'TaxSlayer Pro: Reject Code IND-165-01', 'https://support.taxslayerpro.com/hc/en-us/articles/6429245853082-ProWeb-Reject-Code-IND-165-01', ARRAY['Form 8862', 'Schedule 8812'], 2026, '2026-12-26', true),
  ('IND-116-01', 'A child marked for the Child Tax Credit is 17 or older', 'Dependent / SSN', 'common',
   'A dependent is marked for the Child Tax Credit, but the birth date shows they were not under 17 at the end of the year.',
   ARRAY['Check the birth date against the child''s papers, and fix a typing mistake.', 'If the child was 17 or older on December 31, take off the Child Tax Credit for them.', 'Check the Credit for Other Dependents instead, then e-file again.'],
   'Basic Information -> Dependents / Qualifying Person', 'IRS: Business Rule IND-116', 'https://www.irs.gov/filing/free-file-fillable-forms/ind-116-01', ARRAY['Form 1040', 'Schedule 8812'], 2026, '2026-12-26', true),
  ('IND-300-01', 'Form 1310 is missing for a taxpayer who died', 'A taxpayer who died', 'situational',
   'The return has a date of death and a refund, and it is not a joint return. The IRS needs to know who can take the refund.',
   ARRAY['Check the date of death. If it was entered by mistake, take it out.', 'Find out who is claiming the refund, and use the Form 1310 table in our guide, When a taxpayer has died.', 'If Form 1310 is needed, add it. Only box C, for someone who is not a spouse or court-appointed, can be e-filed.', 'A court-appointed person attaches the court certificate instead, and may have to mail the return.'],
   'Miscellaneous Forms -> Statement of Person Claiming Refund Due a Deceased Taxpayer', 'IRS Pub. 4012-A (Rev. 2-2026), Deceased Taxpayer', 'https://www.irs.gov/pub/irs-pdf/p4012a.pdf', ARRAY['Form 1310'], 2026, '2026-12-26', true),
  ('IND-901', 'The taxpayer''s number is locked because records show a death', 'A taxpayer who died', 'situational',
   'Social Security records say the primary taxpayer has died, so the IRS locked the number.',
   ARRAY['Check the Social Security number for a typing mistake.', 'If the person did die, print the return and mail it.', 'If the person is alive, they need to ask Social Security to fix its record. Wait at least two weeks after that before you e-file again, or mail the return.', 'The IRS may send letter CP01H with the next steps.'],
   'Basic Information -> Personal Information', 'IRS Pub. 4012-A (Rev. 2-2026), Rejected Returns', 'https://www.irs.gov/pub/irs-pdf/p4012a.pdf', ARRAY['Form 1040'], 2026, '2026-12-26', true),
  ('IND-941-01', 'The spouse''s number is locked because records show a death', 'A taxpayer who died', 'situational',
   'Social Security records say the spouse has died, so the IRS locked the number.',
   ARRAY['Check the spouse''s Social Security number for a typing mistake.', 'If the spouse did die, print the return and mail it.', 'If the spouse is alive, they need to ask Social Security to fix its record. Wait at least two weeks after that before you e-file again, or mail the return.', 'The IRS may send letter CP01H with the next steps.'],
   'Basic Information -> Personal Information', 'IRS Pub. 4012-A (Rev. 2-2026), Rejected Returns', 'https://www.irs.gov/pub/irs-pdf/p4012a.pdf', ARRAY['Form 1040'], 2026, '2026-12-26', true),
  ('IND-511-01', 'Their number is on a spouse''s separate return', 'Identity / Duplicate', 'common',
   'The primary taxpayer''s Social Security number is on another accepted return as the spouse, and that return is married filing separately.',
   ARRAY['Check the number against the card.', 'Ask if the client is married and if the spouse already filed a separate return.', 'If so, this return is separate too, unless the client passes all five head of household tests in our guide, Married but living apart. The couple can also amend to a joint return.', 'If the status is right and it still rejects, print the return and mail it.', 'If the client does not know the other person, follow the IRS identity theft steps for Form 14039.'],
   'Basic Information -> Filing Status', 'IRS: Business Rule IND-511', 'https://www.irs.gov/filing/free-file-fillable-forms/ind-511-01', ARRAY['Form 1040'], 2026, '2026-12-26', true),
  ('IND-515-01', 'The taxpayer''s number is already on another return', 'Identity / Duplicate', 'common',
   'The IRS already has a return for this year with the same primary taxpayer number.',
   ARRAY['Check the number against the card.', 'Ask if the client already filed, with another preparer or on their own. If they did, use an amended return for any change.', 'If they did not file, print the return and mail it. Tell the site coordinator, and follow the IRS identity theft steps for Form 14039.'],
   'Basic Information -> Personal Information', 'IRS: Business Rule IND-515', 'https://www.irs.gov/filing/free-file-fillable-forms/ind-515-01', ARRAY['Form 1040'], 2026, '2026-12-26', true),
  ('IND-513-01', 'The spouse''s number is already the spouse on another return', 'Identity / Duplicate', 'common',
   'The IRS already accepted another return for this year that lists the same person as the spouse.',
   ARRAY['Check the spouse''s number against the card.', 'Ask if the couple already filed, or if a former spouse put this person on a return.', 'If this return is right, print it and mail it. Follow the IRS identity theft steps for Form 14039 if neither spouse knows the other return.'],
   'Basic Information -> Personal Information', 'IRS: Business Rule IND-513', 'https://www.irs.gov/filing/free-file-fillable-forms/ind-513-01', ARRAY['Form 1040'], 2026, '2026-12-26', true),
  ('IND-510-02', 'The spouse''s number is the main filer on another return', 'Identity / Duplicate', 'common',
   'The person listed here as the spouse is the primary taxpayer on another accepted return for this year.',
   ARRAY['Check the spouse''s number against the card.', 'Ask if the spouse already filed alone. If they did, the couple can amend to a joint return or both file separately.', 'If the spouse did not file, print this return and mail it, and follow the IRS identity theft steps for Form 14039.'],
   'Basic Information -> Personal Information', 'IRS: Business Rule IND-510', 'https://www.irs.gov/filing/free-file-fillable-forms/ind-510-02', ARRAY['Form 1040'], 2026, '2026-12-26', true)
ON CONFLICT (code) DO NOTHING;

-- An IP PIN for the primary taxpayer lets these returns be e-filed, for 2024 and later returns.
UPDATE efile_reject_codes SET
  fix_steps = ARRAY['Ask whether the dependent filed a return this year, for example a student with a summer job.', 'If they did, decide who has the right to the claim before you change anything.', 'If this taxpayer has the right to claim the dependent, add the primary taxpayer''s current IP PIN and e-file again, or print the return and mail it. The dependent amends their own return to say someone can claim them.', 'If the dependent did not file and no one else should claim them, do the same, and review the IRS identity theft pages.'],
  verified_on = '2026-12-26', updated_at = now()
WHERE code = 'IND-517-02' AND fix_steps[3] = 'To claim the dependent, print this return and mail it, or wait until the dependent''s amended return is accepted and e-file again.';

UPDATE efile_reject_codes SET
  fix_steps = ARRAY['Ask whether a parent or someone else can claim the filer this year. This often happens with students.', 'If someone can, mark "Someone can claim you as a dependent" and send the return again. The standard deduction and some credits will change.', 'If no one has the right to claim the filer, check the number for a typing error. Then add the filer''s current IP PIN and e-file again, or print the return and mail it.'],
  authority_citation = 'IRS Pub. 4012-A (Rev. 2-2026), Rejected Returns', authority_url = 'https://www.irs.gov/pub/irs-pdf/p4012a.pdf', verified_on = '2026-12-26', updated_at = now()
WHERE code = 'IND-516-01' AND fix_steps[3] = 'If no one has the right to claim the filer, check the number for a typing error, then print the return and mail it.';

UPDATE guides SET
  sections = replace(sections::text, 'If paper filing is required (such as duplicate dependent SSN or unavailable IP PIN)', 'If someone else already claimed a dependent, add the primary taxpayer''s IP PIN and e-file again. If you still have to file on paper')::jsonb,
  updated_at = now()
WHERE slug = 'handling-efile-rejects-and-form-8962-mismatches'
  AND strpos(sections::text, 'If paper filing is required (such as duplicate dependent SSN or unavailable IP PIN)') > 0;

INSERT INTO irs_calendar_milestones (
  id, tax_year, title, milestone_date, date_display, category, description, source_label, source_url, verified_on, sort_order, is_active
)
VALUES
  ('ty2026-eitc-awareness-day', 2026, 'EITC Awareness Day', '2027-01-29', '', 'support',
   'The IRS and its partners tell people about the Earned Income Tax Credit and free tax help. A good day for outreach.',
   'IRS: EITC Awareness Day', 'https://www.irs.gov/tax-professionals/eitc-central/eitc-awareness-day', '2026-12-26', 25, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('ein mismatch', ARRAY['employer number']),
  ('eitc awareness day', ARRAY['eitc awareness']),
  ('ind-046', ARRAY['form 8862']),
  ('wrong ein', ARRAY['employer number']),
  ('zero return', ARRAY['all zero'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
