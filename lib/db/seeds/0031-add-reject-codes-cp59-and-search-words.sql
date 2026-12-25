-- 0031-add-reject-codes-cp59-and-search-words.sql
-- Codes and a notice that volunteers see and the site did not explain, plus more everyday search words.

BEGIN;

INSERT INTO efile_reject_codes (
  code, title, category, severity, summary, fix_steps, taxslayer_path,
  authority_citation, authority_url, related_forms, tax_year, verified_on, is_active
)
VALUES
  ('F8962-001-01', 'Family size on Form 8962 does not match the return', 'ACA / Form 1095-A', 'common',
   'The family size on Form 8962 line 1 is not the same as the number of people on the return.',
   ARRAY['Count the taxpayer, the spouse on a joint return, and every dependent claimed.', 'Make Form 8962 line 1 match that number, or fix the dependents if one is missing or extra.', 'E-file again.'],
   'Health Insurance -> Advanced Premium Tax Credit (1095-A)', 'IRS: Business Rule F8962-001', 'https://www.irs.gov/filing/free-file-fillable-forms/f8962-001-01', ARRAY['Form 1040', 'Form 8962'], 2026, '2026-12-25', true),
  ('F1040-525-04', 'Birth date for the primary taxpayer does not match IRS records', 'Identity', 'common',
   'The birth date on the return for the primary taxpayer is not the one the IRS has.',
   ARRAY['Check the birth date against photo ID or a Social Security record.', 'Fix it if it is wrong, and e-file again.', 'If it is right, the person can ask Social Security at 800-772-1213 to check its record. Until that is fixed, print the return and mail it.'],
   'Basic Information -> Personal Information', 'IRS: Business Rule F1040-525', 'https://www.irs.gov/filing/free-file-fillable-forms/f1040-525-04', ARRAY['Form 1040'], 2026, '2026-12-25', true),
  ('F1040-526-04', 'Birth date for the spouse does not match IRS records', 'Identity', 'common',
   'The birth date on the return for the spouse is not the one the IRS has.',
   ARRAY['Check the birth date against photo ID or a Social Security record.', 'Fix it if it is wrong, and e-file again.', 'If it is right, the spouse can ask Social Security at 800-772-1213 to check its record. Until that is fixed, print the return and mail it.'],
   'Basic Information -> Personal Information', 'IRS: Business Rule F1040-526', 'https://www.irs.gov/filing/free-file-fillable-forms/f1040-526-04', ARRAY['Form 1040'], 2026, '2026-12-25', true),
  ('S1A-F1040-026', 'Age 65 deduction claimed, but records show the taxpayer is under 65', 'Schedule 1-A', 'common',
   'Schedule 1-A claims the $6,000 deduction for the primary taxpayer, and the birth year on record makes them too young.',
   ARRAY['For a 2026 return, the person must be born before January 2, 1962.', 'Check the birth date and Social Security number against the documents, fix any mistake, and e-file again.', 'If both are right, the person can call Social Security at 800-772-1213 to check its record. A fix can take about 10 days to reach the IRS.', 'If it cannot wait, print the return and mail it.'],
   'Basic Information -> Personal Information', 'TaxSlayer Pro: IRS Reject Code S1A-F1040-026', 'https://support.taxslayerpro.com/hc/en-us/articles/10325450707354-IRS-Reject-Code-S1A-F1040-026', ARRAY['Form 1040', 'Schedule 1-A'], 2026, '2026-12-25', true),
  ('S1A-F1040-029', 'Age 65 deduction claimed, but records show the spouse is under 65', 'Schedule 1-A', 'common',
   'Schedule 1-A claims the $6,000 deduction for the spouse, and the birth year on record makes them too young.',
   ARRAY['For a 2026 return, the spouse must be born before January 2, 1962.', 'Check the spouse''s birth date and Social Security number against the documents, fix any mistake, and e-file again.', 'If both are right, the spouse can call Social Security at 800-772-1213 to check its record.', 'If it cannot wait, print the return and mail it.'],
   'Basic Information -> Personal Information', 'Thomson Reuters: S1A-F1040-029 e-file error', 'https://www.thomsonreuters.com/en-us/help/ultratax-cs/1040/1040-e-file-errors/s1a-f1040-029.html', ARRAY['Form 1040', 'Schedule 1-A'], 2026, '2026-12-25', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO irs_letters (
  id, codes, title, summary, reply_needed, deadline, steps, papers, site_note, keywords, sources, verified_on, sort_order
)
VALUES
  ('return-not-received-cp59', ARRAY['CP59'], 'The IRS has no return from you for a past year',
   'The IRS has no record of a return for the year on the notice.',
   true, 'As soon as possible. A refund can be lost if the return comes too late.',
   ARRAY['Check the name, the Social Security number or ITIN, and the year on the notice against the return.', 'Find out if the return was e-filed and accepted. A rejected return was never filed.', 'If the return was not filed, or it was sent more than 8 weeks ago, mail a signed and dated copy. Include the IP PIN if the person has one.', 'If the person did not have to file, or already filed, fill in Form 15103 and mail it, fax it or send it through the IRS Online Account.'],
   ARRAY['The notice', 'A copy of the return, if there is one', 'The e-file acceptance or proof of mailing', 'W-2 and 1099 forms for that year'],
   'Look up the e-file status in the software first. If the return was rejected and never fixed, this notice is the result.',
   ARRAY['unfiled return', 'did not file', 'no record of return', 'missing return', '15103'],
   '[{"label": "IRS: understanding CP59", "url": "https://www.irs.gov/individuals/understanding-your-cp59-notice"}, {"label": "IRS Form 15103", "url": "https://www.irs.gov/pub/irs-pdf/f15103.pdf"}]'::jsonb,
   '2026-12-25', 105)
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('1099-k', ARRAY['form 1099-k']),
  ('asylum', ARRAY['refundable credits check']),
  ('cap', ARRAY['maximum']),
  ('date of birth', ARRAY['birth date']),
  ('daughter', ARRAY['child', 'dependent']),
  ('dependent care fsa', ARRAY['dependent care benefits']),
  ('dhs', ARRAY['refundable credits check']),
  ('did not file', ARRAY['cp59']),
  ('dob', ARRAY['birth date']),
  ('doctor', ARRAY['medical expenses']),
  ('driver', ARRAY['mileage']),
  ('fake letter', ARRAY['scam']),
  ('filing requirement single over 65', ARRAY['filing threshold single 65 or older']),
  ('fsa', ARRAY['dependent care benefits']),
  ('id me', ARRAY['ip pin']),
  ('id.me', ARRAY['ip pin']),
  ('instacart', ARRAY['self-employment', 'mileage']),
  ('itin renewal', ARRAY['w-7']),
  ('renew itin', ARRAY['w-7']),
  ('kid', ARRAY['child']),
  ('kids', ARRAY['children']),
  ('limit', ARRAY['maximum']),
  ('limits', ARRAY['maximum']),
  ('lyft', ARRAY['self-employment', 'mileage']),
  ('miles', ARRAY['mileage']),
  ('never got my return', ARRAY['cp59']),
  ('old return', ARRAY['prior year return']),
  ('parent', ARRAY['qualifying relative']),
  ('pay back', ARRAY['paying back']),
  ('paypal', ARRAY['1099-k']),
  ('pre-k', ARRAY['early childhood']),
  ('preschool', ARRAY['early childhood']),
  ('qbi', ARRAY['qualified business income']),
  ('refugee', ARRAY['refundable credits check']),
  ('rejected', ARRAY['reject']),
  ('rejection', ARRAY['reject']),
  ('repay', ARRAY['paying back']),
  ('repayment', ARRAY['paying back']),
  ('scam', ARRAY['fake']),
  ('schedule c expense', ARRAY['schedule c expenses']),
  ('son', ARRAY['child', 'dependent']),
  ('tps', ARRAY['refundable credits check']),
  ('venmo', ARRAY['1099-k']),
  ('w4', ARRAY['w-4']),
  ('work permit', ARRAY['refundable credits check'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
