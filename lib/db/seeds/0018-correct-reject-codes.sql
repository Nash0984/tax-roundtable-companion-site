-- 0018-correct-reject-codes.sql
-- Two codes carried another code's meaning. IND-516-01 is about the filer's own
-- number, and SH-F1040-520-01 is about household employment. This corrects both
-- and adds the codes that do mean what those rows said, with the IRS page for each.
-- Rows a moderator has changed since are left alone.

BEGIN;

UPDATE efile_reject_codes SET
  title = 'Filer is claimed as a dependent on another return',
  severity = 'very-common',
  summary = 'The filer''s own Social Security number is a dependent on another accepted return, and this return does not say someone else can claim them.',
  fix_steps = ARRAY[
    'Ask whether a parent or someone else can claim the filer this year. This often happens with students.',
    'If someone can, mark "Someone can claim you as a dependent" and send the return again. The standard deduction and some credits will change.',
    'If no one has the right to claim the filer, check the number for a typing error, then print the return and mail it.'
  ],
  taxslayer_path = 'Basic Information -> Personal Information',
  authority_citation = 'TaxSlayer Pro: common Form 1040 e-file reject codes',
  authority_url = 'https://support.taxslayerpro.com/hc/en-us/articles/360009294953-Common-Form-1040-e-File-Reject-Codes',
  verified_on = '2026-12-25',
  updated_at = now()
WHERE code = 'IND-516-01'
  AND summary = 'A dependent''s Social Security Number on this return has already been claimed on another tax return accepted by the IRS.';

UPDATE efile_reject_codes SET
  title = 'Schedule H employer number does not match',
  category = 'Household employment',
  severity = 'situational',
  summary = 'The employer identification number (EIN) and name on Schedule H, Household Employment Taxes, do not match IRS records.',
  fix_steps = ARRAY[
    'Ask whether the taxpayer paid someone to work in their home. If not, Schedule H was added by mistake: remove it.',
    'If they did, check the EIN and name against the IRS letter that assigned the EIN. A Social Security number does not work here.',
    'Ask the site coordinator whether your site can prepare this return.'
  ],
  taxslayer_path = '',
  authority_citation = 'TaxSlayer Pro: reject code SH-F1040-520-01',
  authority_url = 'https://support.taxslayerpro.com/hc/en-us/articles/8473522986778-ProWeb-IRS-Reject-Code-SH-F1040-520-01',
  related_forms = ARRAY['Schedule H'],
  verified_on = '2026-12-25',
  updated_at = now()
WHERE code = 'SH-F1040-520-01'
  AND summary = 'The primary taxpayer''s Social Security Number has already been accepted on another return for this tax year.';

UPDATE efile_reject_codes SET
  title = 'Primary taxpayer IP PIN missing',
  summary = 'The primary taxpayer has an Identity Protection PIN (IP PIN), and the return does not include a valid one.',
  authority_citation = 'IRS: Business Rule IND-181',
  authority_url = 'https://www.irs.gov/filing/free-file-fillable-forms/ind-181-01',
  verified_on = '2026-12-25',
  updated_at = now()
WHERE code = 'IND-181-01'
  AND summary = 'IRS records show an Identity Protection PIN (IP PIN) is required for the primary taxpayer, but none was entered or the 6-digit PIN does not match.';

INSERT INTO efile_reject_codes (
  code, title, category, severity, summary, fix_steps, taxslayer_path,
  authority_citation, authority_url, related_forms, tax_year, verified_on, is_active
)
VALUES
  (
    'IND-507-01',
    'Dependent already claimed on another accepted return',
    'Dependent / SSN',
    'very-common',
    'Another accepted return for this tax year already claims this dependent.',
    ARRAY[
      'Check the dependent''s Social Security number against the card.',
      'Ask who else could have claimed the dependent, such as the other parent or a relative.',
      'If this taxpayer has the right to claim the dependent, add the primary taxpayer''s current IP PIN and e-file again. The primary taxpayer can get one at IRS.gov/ippin. This works for 2024 and later returns.',
      'If the taxpayer cannot get an IP PIN, or the return is for 2023 or earlier, print the return and mail it. Do not attach proof. The IRS writes later if it needs any.'
    ],
    'Basic Information -> Dependents / Qualifying Person',
    'IRS: Business Rule IND-507',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-507-01',
    ARRAY['Form 1040'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'IND-517-02',
    'Dependent filed their own return',
    'Dependent / SSN',
    'very-common',
    'This dependent is the main filer or spouse on another accepted return, and that return does not say someone else can claim them.',
    ARRAY[
      'Ask whether the dependent filed a return this year, for example a student with a summer job.',
      'If they did, decide who has the right to the claim before you change anything.',
      'To claim the dependent, print this return and mail it, or wait until the dependent''s amended return is accepted and e-file again.',
      'If the dependent did not file and no one else should claim them, mail the return and review the IRS identity theft pages.'
    ],
    'Basic Information -> Dependents / Qualifying Person',
    'IRS: Business Rule IND-517',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-517-01',
    ARRAY['Form 1040', 'Form 1040-X'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'IND-452',
    'Taxpayer already has an accepted return for this year',
    'Identity / Duplicate',
    'common',
    'The primary taxpayer''s Social Security number is already on another accepted return for this tax year.',
    ARRAY[
      'Check the Social Security number against the card.',
      'Ask whether the taxpayer already filed, with another preparer or on their own. If they did, prepare an amended return if something needs to change.',
      'If they did not file, someone may have used their number. Tell the site coordinator, and follow the IRS identity theft steps for Form 14039.'
    ],
    'Basic Information -> Personal Information',
    'IRS: Business Rule IND-452',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-452-0',
    ARRAY['Form 1040', 'Form 1040-X', 'Form 14039'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'R0000-902-01',
    'Return already accepted for this taxpayer and year',
    'Identity / Duplicate',
    'common',
    'The IRS has already accepted an electronic return for this taxpayer identification number and tax year.',
    ARRAY[
      'Check the Social Security number or ITIN against the card or IRS letter.',
      'Ask whether the taxpayer already filed. If they did, prepare an amended return if something needs to change.',
      'If they did not file, someone may have used their number. Tell the site coordinator, and follow the IRS identity theft steps for Form 14039.'
    ],
    'Basic Information -> Personal Information',
    'IRS: Business Rule R0000-902',
    'https://www.irs.gov/filing/free-file-fillable-forms/r0000-902-01',
    ARRAY['Form 1040', 'Form 1040-X', 'Form 14039'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'IND-180-01',
    'Primary taxpayer IP PIN does not match',
    'Identity & IP PIN',
    'very-common',
    'The Identity Protection PIN (IP PIN) entered for the primary taxpayer is not the one the IRS issued.',
    ARRAY[
      'Enter the 6 digits again from this year''s CP01A notice.',
      'Use the IP PIN issued this calendar year, even for a prior-year return. The IRS issues a new one each year.',
      'If the notice is lost, the taxpayer can see the number in their IRS Online Account.'
    ],
    'Basic Information -> Personal Information -> Identity Protection PIN',
    'IRS: Business Rule IND-180',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-180-01',
    ARRAY['Form 1040', 'Notice CP01A'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'IND-183-01',
    'Spouse IP PIN missing',
    'Identity & IP PIN',
    'common',
    'The spouse has an Identity Protection PIN (IP PIN), and the return does not include it.',
    ARRAY[
      'Ask the spouse for this year''s CP01A notice, or have them look in their own IRS Online Account.',
      'Enter the spouse''s 6-digit IP PIN and send the return again.',
      'If they cannot get the number, print the return and mail it.'
    ],
    'Basic Information -> Personal Information -> Identity Protection PIN',
    'IRS: Business Rule IND-183',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-183-01',
    ARRAY['Form 1040', 'Notice CP01A'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'IND-996',
    'Dependent IP PIN missing or wrong',
    'Identity & IP PIN',
    'common',
    'A dependent or qualifying person has an Identity Protection PIN (IP PIN), and the number entered is missing or not valid.',
    ARRAY[
      'Ask the parent or guardian for the dependent''s CP01A notice.',
      'Enter the dependent''s 6-digit IP PIN with the dependent, and also on Form 2441 and Schedule EIC if the return has them.',
      'Send the return again. If they cannot get the number, print the return and mail it.'
    ],
    'Basic Information -> Dependents / Qualifying Person',
    'IRS: Business Rule IND-996',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-996',
    ARRAY['Form 1040', 'Form 2441', 'Schedule EIC', 'Notice CP01A'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'IND-032-04',
    'Spouse prior-year AGI or PIN does not match',
    'Prior-Year AGI',
    'common',
    'The prior-year adjusted gross income (AGI) or PIN used to sign for the spouse does not match IRS records.',
    ARRAY[
      'Use the AGI from the spouse''s own prior-year return. If they filed jointly last year, use the full joint amount for both spouses.',
      'If the spouse did not file last year, or the IRS processed that return late, enter $0.',
      'If it still does not match, the spouse can get an IP PIN at IRS.gov/ippin and use it to sign.'
    ],
    'E-File -> Prior Year AGI / PIN',
    'IRS: Business Rule IND-032',
    'https://www.irs.gov/filing/free-file-fillable-forms/ind-032-04',
    ARRAY['Form 1040'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'R0000-503-02',
    'Spouse name or SSN does not match',
    'Name / SSN Match',
    'common',
    'The spouse''s name or Social Security number is missing, or it does not match IRS records.',
    ARRAY[
      'Copy the spouse''s name and number exactly from the Social Security card.',
      'If they married recently, the record may still show the earlier last name. Use the name on the card.',
      'For a separate return, enter the spouse''s name and number too.',
      'If the card is right and the reject repeats, the spouse needs to contact the Social Security Administration.'
    ],
    'Basic Information -> Personal Information',
    'IRS: Business Rule R0000-503',
    'https://www.irs.gov/filing/free-file-fillable-forms/r0000-503-02',
    ARRAY['Form 1040'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'R0000-504-02',
    'Dependent name or SSN does not match',
    'Name / SSN Match',
    'very-common',
    'A dependent''s last name and Social Security number do not match Social Security records.',
    ARRAY[
      'Copy the dependent''s last name and number exactly from the Social Security card.',
      'Check for a hyphen, a second last name or a name changed by adoption.',
      'If the card is right, the family can call Social Security at 800-772-1213 to check the record. After a correction, wait about 2 weeks and e-file again, or mail the return to meet the deadline.'
    ],
    'Basic Information -> Dependents / Qualifying Person',
    'IRS: Business Rule R0000-504',
    'https://www.irs.gov/filing/free-file-fillable-forms/r0000-504-02',
    ARRAY['Form 1040'],
    2026,
    '2026-12-25',
    true
  ),
  (
    'SEIC-F1040-501-02',
    'Schedule EIC child name or SSN does not match',
    'Name / SSN Match',
    'common',
    'The name or Social Security number of a child on Schedule EIC does not match IRS records.',
    ARRAY[
      'Copy the child''s name and number exactly from the Social Security card.',
      'Check that the dependent list and Schedule EIC show the same name, number and birth date.',
      'Send the return again.'
    ],
    'Basic Information -> Dependents / Qualifying Person',
    'IRS: Business Rule SEIC-F1040-501',
    'https://www.irs.gov/filing/free-file-fillable-forms/seic-f1040-501-02',
    ARRAY['Schedule EIC'],
    2026,
    '2026-12-25',
    true
  )
ON CONFLICT (code) DO NOTHING;

COMMIT;
