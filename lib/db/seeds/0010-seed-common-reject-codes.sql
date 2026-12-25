-- 0010-seed-common-reject-codes.sql
-- Idempotent seed of common IRS MeF e-file reject codes for VITA/TCE volunteers.

INSERT INTO efile_reject_codes (
  code,
  title,
  category,
  severity,
  summary,
  fix_steps,
  taxslayer_path,
  authority_citation,
  authority_url,
  related_forms,
  tax_year,
  verified_on,
  is_active
)
VALUES
  (
    'IND-031-04',
    'Primary taxpayer prior-year AGI or Self-Select PIN mismatch',
    'Prior-Year AGI',
    'very-common',
    'The prior-year Adjusted Gross Income (AGI) or prior-year Self-Select PIN entered to sign the return does not match IRS records.',
    ARRAY[
      'Confirm the taxpayer''s prior-year Form 1040, Line 11 (AGI) from a signed copy or IRS Get Transcript.',
      'If the taxpayer did not file last year, filed late, or had an unamended return still processing by November, enter $0 for prior-year AGI.',
      'If the taxpayer has an IP PIN, verify it is entered correctly in place of relying only on prior-year AGI.'
    ],
    'E-File -> Prior Year AGI / PIN',
    'IRS Publication 4012, Tab K (Finishing the Return)',
    'https://www.irs.gov/pub/irs-pdf/p4012.pdf',
    ARRAY['Form 1040'],
    2026,
    '2026-12-24',
    true
  ),
  (
    'IND-181-01',
    'Primary taxpayer Identity Protection PIN (IP PIN) missing or invalid',
    'Identity & IP PIN',
    'very-common',
    'IRS records show an Identity Protection PIN (IP PIN) is required for the primary taxpayer, but none was entered or the 6-digit PIN does not match.',
    ARRAY[
      'Ask the taxpayer for their CP01A notice or have them retrieve their current-year 6-digit IP PIN through their IRS Online Account.',
      'Do not reuse a prior year''s IP PIN—the IRS issues a new 6-digit IP PIN every calendar year.',
      'If the taxpayer cannot retrieve the IP PIN at the site, prepare the return as a paper return or pause until they obtain the current IP PIN.'
    ],
    'Basic Information -> Personal Information -> Identity Protection PIN',
    'IRS Get an Identity Protection PIN (IP PIN)',
    'https://www.irs.gov/identity-theft-fraud-scams/get-an-identity-protection-pin',
    ARRAY['Form 1040', 'Notice CP01A'],
    2026,
    '2026-12-24',
    true
  ),
  (
    'IND-516-01',
    'Dependent SSN already claimed on another accepted return',
    'Dependent / SSN',
    'very-common',
    'A dependent''s Social Security Number on this return has already been claimed on another tax return accepted by the IRS.',
    ARRAY[
      'Double-check the dependent''s Social Security card for typos in the SSN, last name, or date of birth.',
      'Ask the taxpayer whether another parent or relative may have claimed the dependent, or if the dependent filed their own return and forgot to check "Someone can claim you as a dependent."',
      'If the taxpayer is legally entitled to claim the dependent, print and mail a paper return (or use an IP PIN if the primary taxpayer has one, per current IRS e-file rules).'
    ],
    'Basic Information -> Dependents / Qualifying Person',
    'IRS Age, Name, SSN, and Dependent Rejects',
    'https://www.irs.gov/faqs/electronic-filing-e-file/age-name-or-ssn-rejects-errors-correction-procedures',
    ARRAY['Form 1040'],
    2026,
    '2026-12-24',
    true
  ),
  (
    'F8962-070',
    'Form 8962 (Premium Tax Credit) required for Marketplace coverage',
    'ACA / Form 1095-A',
    'very-common',
    'IRS records indicate the taxpayer or a household member had Health Insurance Marketplace coverage (Form 1095-A), so Form 8962 must be attached.',
    ARRAY[
      'Ask the taxpayer for all Forms 1095-A from HealthCare.gov or their state Marketplace.',
      'Enter Form 1095-A monthly amounts in Health Insurance -> Advanced Premium Tax Credit (Form 8962).',
      'If the taxpayer believes they never enrolled or shared a policy with someone outside the tax household, verify policy allocation rules and scope limits with the site coordinator.'
    ],
    'Health Insurance -> Advanced Premium Tax Credit (1095-A)',
    'IRS Instructions for Form 8962',
    'https://www.irs.gov/instructions/i8962',
    ARRAY['Form 1040', 'Form 8962', 'Form 1095-A'],
    2026,
    '2026-12-24',
    true
  ),
  (
    'R0000-500-01',
    'Primary taxpayer SSN and Name Control do not match IRS records',
    'Name / SSN Match',
    'common',
    'The first four letters of the primary taxpayer''s last name (Name Control) and SSN do not match Social Security Administration / IRS records.',
    ARRAY[
      'Inspect the taxpayer''s physical Social Security card and match the exact spelling and order of the last name.',
      'For hyphenated or compound last names, confirm which name appears first on the Social Security card.',
      'If the taxpayer recently changed their name and has not updated SSA, e-file using the name on their current Social Security card and advise them to contact SSA.'
    ],
    'Basic Information -> Personal Information',
    'IRS Publication 4012, Tab B (Starting a Return)',
    'https://www.irs.gov/pub/irs-pdf/p4012.pdf',
    ARRAY['Form 1040'],
    2026,
    '2026-12-24',
    true
  ),
  (
    'SH-F1040-520-01',
    'Primary taxpayer SSN has already been used on an accepted return',
    'Identity / Duplicate',
    'common',
    'The primary taxpayer''s Social Security Number has already been accepted on another return for this tax year.',
    ARRAY[
      'Verify the primary SSN directly against the taxpayer''s Social Security card to rule out a data-entry typo.',
      'Confirm whether the taxpayer already filed earlier (or via another preparer/software).',
      'If the taxpayer did not file, follow IRS identity theft procedures: prepare a paper return with Form 14039 (Identity Theft Affidavit) or refer to the site coordinator.'
    ],
    'Basic Information -> Personal Information',
    'IRS Identity Theft Central',
    'https://www.irs.gov/identity-theft-central',
    ARRAY['Form 1040', 'Form 14039'],
    2026,
    '2026-12-24',
    true
  )
ON CONFLICT (code) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  severity = EXCLUDED.severity,
  summary = EXCLUDED.summary,
  fix_steps = EXCLUDED.fix_steps,
  taxslayer_path = EXCLUDED.taxslayer_path,
  authority_citation = EXCLUDED.authority_citation,
  authority_url = EXCLUDED.authority_url,
  related_forms = EXCLUDED.related_forms,
  tax_year = EXCLUDED.tax_year,
  verified_on = EXCLUDED.verified_on,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();
