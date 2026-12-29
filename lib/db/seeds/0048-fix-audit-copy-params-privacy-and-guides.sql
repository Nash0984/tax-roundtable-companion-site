-- 0048-fix-audit-copy-params-privacy-and-guides.sql
-- Content, tax-law, privacy, accessibility, and parity corrections from the full audit.
-- All statements are idempotent and match rows by stable natural keys.

BEGIN;

-- 1. Replace Form 15373 synonyms with Form 6729-C and align Form 8867 synonym.
DELETE FROM search_synonyms
WHERE phrase IN ('form 15373', '15373');

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('form 6729-c', ARRAY['quality review', '6729-c']),
  ('6729-c', ARRAY['quality review', 'form 6729-c'])
ON CONFLICT (phrase) DO UPDATE
SET means = EXCLUDED.means,
    updated_at = now();

UPDATE search_synonyms
SET means = ARRAY['intake slip', 'quality review'],
    updated_at = now()
WHERE phrase = 'form 8867';

-- 2. Tax parameter accuracy: EITC MFS, SALT MFS floor/threshold, OBBBA/student loan MFS notes, apostrophes.
UPDATE tax_parameters
SET notes = replace(notes, 'single/HoH/MFS', 'single/HoH (MFS does not qualify)'),
    updated_at = now()
WHERE parameter_key = 'eitc_max_0_children'
  AND jurisdiction = 'US-FED'
  AND tax_year IN (2025, 2026)
  AND status = 'active'
  AND notes LIKE '%single/HoH/MFS%';

UPDATE tax_parameters
SET notes = replace(notes, 'single/HoH/MFS', 'single/HoH (or MFS only under the separated-spouse exception)'),
    updated_at = now()
WHERE parameter_key IN ('eitc_max_1_child', 'eitc_max_2_children', 'eitc_max_3_plus_children')
  AND jurisdiction = 'US-FED'
  AND tax_year IN (2025, 2026)
  AND status = 'active'
  AND notes LIKE '%single/HoH/MFS%';

UPDATE tax_parameters
SET notes = 'Half of this ($20,000) on a married-separate return. Shrinks when income is over $500,000 ($250,000 MFS), but not below $10,000 ($5,000 MFS).',
    updated_at = now()
WHERE parameter_key = 'salt_cap'
  AND jurisdiction = 'US-FED'
  AND tax_year = 2025
  AND status = 'active';

UPDATE tax_parameters
SET notes = 'Half of this ($20,200) on a married-separate return. Shrinks when income is over $505,000 ($252,500 MFS), but not below $10,000 ($5,000 MFS).',
    updated_at = now()
WHERE parameter_key = 'salt_cap'
  AND jurisdiction = 'US-FED'
  AND tax_year = 2026
  AND status = 'active';

UPDATE tax_parameters
SET label = 'Overtime deduction maximum: single or Head of Household',
    notes = 'Shrinks when income is over $150,000. Not allowed on a married-separate return.',
    updated_at = now()
WHERE parameter_key = 'schedule_1a_overtime_max'
  AND jurisdiction = 'US-FED'
  AND tax_year IN (2025, 2026)
  AND status = 'active';

UPDATE tax_parameters
SET notes = 'Shrinks when income is over $150,000, or $300,000 on a joint return. Not allowed on a married-separate return.',
    updated_at = now()
WHERE parameter_key = 'schedule_1a_tips_max'
  AND jurisdiction = 'US-FED'
  AND tax_year IN (2025, 2026)
  AND status = 'active';

UPDATE tax_parameters
SET notes = 'On top of the extra standard deduction. Shrinks when income is over $75,000, or $150,000 on a joint return. Not allowed on a married-separate return.',
    updated_at = now()
WHERE parameter_key = 'schedule_1a_senior_max'
  AND jurisdiction = 'US-FED'
  AND tax_year IN (2025, 2026)
  AND status = 'active';

UPDATE tax_parameters
SET label = 'Student loan interest deduction shrinks: single or Head of Household',
    notes = 'Modified adjusted gross income. Not allowed on a married-separate return.',
    updated_at = now()
WHERE parameter_key = 'student_loan_interest_phaseout_single'
  AND jurisdiction = 'US-FED'
  AND tax_year IN (2025, 2026)
  AND status = 'active';

UPDATE tax_parameters
SET notes = 'There is also no penalty when withholding and estimated payments cover 90% of this year''s tax or 100% of last year''s, whichever is less. People with higher income need 110% of last year''s.',
    updated_at = now()
WHERE parameter_key = 'estimated_tax_penalty_floor'
  AND jurisdiction = 'US-FED'
  AND tax_year = 2026
  AND status = 'active';

-- 3. Update /privacy/ and /accessibility/ site_pages copy to match live behavior.
UPDATE site_pages
SET updated_on = DATE '2026-12-29',
    updated_at = now(),
    sections = $privacy$[
  {
    "heading": "Never enter client details",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "No part of this site needs a client's name, Social Security number, address, phone number, email or tax form. Forms, search and the assistant automatically flag common taxpayer-ID, email, phone, street-address and contextual-name patterns, but automatic checks may miss some details, so never enter client information."
      }
    ]
  },
  {
    "heading": "What stays on your device",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "These items stay on the device you use and are never sent to us. Clearing the site's data in your browser (or clearing app storage on mobile) removes them."
      },
      {
        "kind": "bullets",
        "items": [
          "Training steps you mark as done",
          "Forms you pin",
          "The checklist for opening a site",
          "Offline reference caches stored by the web service worker (roundtable-static-v1 and roundtable-data-v1) and the mobile companion app (AsyncStorage)",
          "A browser sign-in hint (roundtable.auth.signedIn) used only after a partner or moderator signs in"
        ]
      },
      {
        "kind": "paragraph",
        "text": "Answers you give to the calculators, the credits check and the laptop check are not saved at all. They are gone when you leave the page."
      }
    ]
  },
  {
    "heading": "What is sent, and to whom",
    "blocks": [
      {
        "kind": "table",
        "caption": "What each part of the site sends",
        "columns": ["When you", "What is sent", "Who gets it"],
        "rows": [
          [
            "Ask the tax law assistant",
            "Your question (and tokenized search keywords when the rules service is connected)",
            "Google's Gemini service, which generates query embeddings and writes the answer under the [Gemini API terms](https://ai.google.dev/gemini-api/terms), and our external benefit-and-tax-rules API (keywords only, when connected). Our database does not keep the question."
          ],
          [
            "Check where a car was built",
            "The VIN",
            "The federal [vehicle database](https://vpic.nhtsa.dot.gov/) at the National Highway Traffic Safety Administration"
          ],
          [
            "Report a mistake in a publication",
            "What you type in the form",
            "Our database, for the site's moderators. It holds no name or email."
          ],
          [
            "Say whether a guide helped",
            "Yes or no",
            "Our database, as a count"
          ],
          [
            "Submit a training event",
            "The event, your organization's name and the account you signed in with",
            "Our database, for the site's moderators"
          ],
          [
            "Send tax numbers or a date to Google",
            "Only what the page shows",
            "Your own Google account, after you agree. Google's sign-in loads only at that point."
          ]
        ]
      }
    ]
  },
  {
    "heading": "Signing in",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "Reading the site needs no account. Partners who submit events and moderators sign in with their Google account through Google Firebase, which keeps them signed in on that browser until they sign out. The site checks whether that Google account's email address belongs to a Groups.io member or moderator."
      }
    ]
  },
  {
    "heading": "Request logs",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "The site runs on Google Cloud. Like most hosts, Google records each request: the time, the page address, the internet address (IP) and the type of browser. A search link holds the words you searched for, so those words can be in that record if you open or reload the link. Our own server log leaves those words out."
      },
      {
        "kind": "paragraph",
        "text": "We use these records only to keep the site working and safe. The site has no advertising, no tracking cookies and no visitor analytics."
      }
    ]
  },
  {
    "heading": "The email group",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "The Roundtable's [email group](https://taxroundtable.groups.io/g/main) is a separate service with its own rules. Its messages and members' names are not published here."
      }
    ]
  },
  {
    "heading": "Questions",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "Write to the group's owner at [main+owner@taxroundtable.groups.io](mailto:main+owner@taxroundtable.groups.io). Please leave out client details."
      }
    ]
  }
]$privacy$::jsonb
WHERE id = 'privacy';

UPDATE site_pages
SET updated_on = DATE '2026-12-29',
    updated_at = now(),
    sections = $accessibility$[
  {
    "heading": "The standard",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "The goal is the [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/), level AA. The site partly meets it. That is our own assessment, and no outside group has audited the site."
      }
    ]
  },
  {
    "heading": "How it was checked",
    "blocks": [
      {
        "kind": "bullets",
        "items": [
          "Pages across phone and laptop sizes, including late-December 2026 routes such as /taxpayer-resources/, /mobile/, and the desk calculators, were checked with the axe accessibility checker. Problems found were fixed.",
          "The calculators, the credits check and the letter lookup use standard form controls, so they work with a keyboard.",
          "Printed sheets were checked at letter size."
        ]
      },
      {
        "kind": "paragraph",
        "text": "Not checked yet: screen readers, voice control and the Safari browser."
      }
    ]
  },
  {
    "heading": "Known problems",
    "blocks": [
      {
        "kind": "bullets",
        "items": [
          "The main site interface is in English. Five printable client handouts include bilingual English and Spanish versions with a language toggle, and site search recognizes common Spanish tax terms. A full Spanish site translation is planned.",
          "IRS publications and forms open on IRS.gov as PDF files. Some are hard to use with a screen reader. The IRS offers [accessible forms and publications](https://www.irs.gov/forms-pubs/accessible-products).",
          "The site needs JavaScript turned on."
        ]
      }
    ]
  },
  {
    "heading": "Report a problem",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "Write to the group's owner at [main+owner@taxroundtable.groups.io](mailto:main+owner@taxroundtable.groups.io). Say which page it was, what you were trying to do, and which browser or assistive technology you use. If you need something here in another format, ask at the same address."
      }
    ]
  }
]$accessibility$::jsonb
WHERE id = 'accessibility';

-- 4. Guides: Interpreter VSC/Form 13615 rule, W-4 2027 tax year, and credits-that-ended-or-start-soon details.
UPDATE guides
SET short_answer = 'Volunteer interpreters and translators do not need tax-law certification when providing language support alone, but under IRS Pub. 5166 QSR #1 every volunteer interpreter must pass the annual Volunteer Standards of Conduct (VSC) test (80%+) and sign Form 13615 before their first shift. Only unpaid family members or friends accompanying a taxpayer are exempt.',
    source_line = 'IRS Choose Your Tax Volunteer Role; `Pub. 5166` (QSR #1); `Pub. 5683` (Rev. 10-2026); `Pub. 4961` Volunteer Standards of Conduct',
    at_your_site = 'Every volunteer interpreter must pass the annual Volunteer Standards of Conduct test (80%+) and sign Form 13615 before their first shift (only unpaid family members or friends accompanying a taxpayer are exempt). Use IRS multilingual Form 13614-C intake sheets whenever available rather than improvising translations of intake questions.',
    sections = $interp$[
  {
    "heading": "Role boundaries and certification",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "Interpreters bridge communication between the taxpayer and certified volunteers during intake, return preparation, and quality review. Tax-law certification is not required unless you also answer tax-law questions or prepare returns, but annual Volunteer Standards of Conduct certification is mandatory for every volunteer interpreter."
      },
      {
        "kind": "steps",
        "items": [
          "Pass the annual Volunteer Standards of Conduct (VSC) test (80% or higher) and sign Form 13615 before your first shift, per IRS Pub. 5166 QSR #1 (only unpaid family members or friends accompanying a taxpayer are exempt).",
          "Translate what the taxpayer and the certified preparer or quality reviewer say accurately, without adding independent tax advice.",
          "Pause and ask the certified volunteer to clarify technical terms rather than guessing a legal or tax meaning."
        ]
      }
    ]
  },
  {
    "heading": "Confidentiality and IRS multilingual intake tools",
    "blocks": [
      {
        "kind": "paragraph",
        "text": "Taxpayer conversations and source documents are strictly confidential. Never retain notes with taxpayer names, identification numbers, or income figures after the session."
      },
      {
        "kind": "steps",
        "items": [
          "Ask the coordinator for official IRS multilingual versions of Form 13614-C so taxpayers can read intake questions in their preferred language.",
          "Verify that the taxpayer understands the final return summary and next steps during quality review before signing."
        ]
      }
    ]
  }
]$interp$::jsonb,
    sources = $interp_src$[
  {
    "url": "https://www.irs.gov/individuals/choose-your-tax-volunteer-role",
    "why": "Defines the Interpreter volunteer role and confirms tax-law certification is not required for language support alone.",
    "label": "IRS Choose Your Tax Volunteer Role"
  },
  {
    "url": "https://www.irs.gov/pub/irs-pdf/p5166.pdf",
    "why": "QSR #1 requires all volunteer interpreters to pass VSC (80%+) and sign Form 13615; only unpaid family or friends accompanying the taxpayer are exempt.",
    "label": "Pub. 5166 — VITA/TCE Quality Site Requirements"
  },
  {
    "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf",
    "why": "VITA/TCE Handbook for Partners and Site Coordinators covering volunteer roles, intake, and site operations.",
    "label": "Pub. 5683 (Rev. 10-2026)"
  },
  {
    "url": "https://www.irs.gov/pub/irs-pdf/p4961.pdf",
    "why": "Sets confidentiality and conduct standards for all VITA/TCE volunteers.",
    "label": "Pub. 4961 — Volunteer Standards of Conduct"
  }
]$interp_src$::jsonb,
    references_list = ARRAY['Pub 5166', 'Pub 5683', 'Pub 4961', 'Form 13614-C', 'Form 13615'],
    last_reviewed_on = DATE '2026-12-29',
    updated_at = now()
WHERE slug = 'interpreter-and-language-support-at-vita-sites';

UPDATE guides
SET tax_year = 2027,
    updated_at = now()
WHERE slug = 'form-w4-2027-withholding-and-credits-worksheet';

UPDATE guides
SET sections = replace(
      replace(
        sections::text,
        'The taxpayer and the student need Social Security numbers valid for work',
        'The taxpayer (at least one spouse on a joint return) and the student need Social Security numbers valid for work, issued by the return due date including extensions.'
      ),
      'A person who gives cash to an approved scholarship group in 2027 can get a credit of up to $1,700.',
      'A person who gives cash to an approved scholarship group in 2027 can get a credit of up to $1,700 per taxpayer ($3,400 on a joint return).'
    )::jsonb,
    last_reviewed_on = DATE '2026-12-29',
    updated_at = now()
WHERE slug = 'credits-that-ended-or-start-soon';

-- 5. Publication tax year parity for 2027 Form W-4.
UPDATE publications
SET tax_year = 2027,
    updated_at = now()
WHERE id = 'form-w4-2027';

-- 6. Populate verification status and dates on source-checked Pub. 4012 corrections.
UPDATE pub_corrections
SET status = 'Verified',
    reported_on = COALESCE(reported_on, DATE '2026-12-20'),
    verified_on = COALESCE(verified_on, DATE '2026-12-29'),
    updated_at = now()
WHERE id IN ('correction-pub-4012-p-b-25', 'correction-pub-4012-p-c-3');

-- 7. Sync English PII/coordinator-desk bullet in rejected-return-steps handout.
UPDATE handouts
SET sections = jsonb_set(
      sections,
      '{0,items}',
      (sections->0->'items') || '["Do not write names, SSNs, or ITINs on this sheet. Keep it at the coordinator''s desk."]'::jsonb
    ),
    reviewed_on = DATE '2026-12-29',
    updated_at = now()
WHERE id = 'rejected-return-steps'
  AND strpos((sections->0->'items')::text, 'Do not write names, SSNs, or ITINs') = 0;

-- 8. Clarify TY2026 filing season opening date is projected until officially announced.
UPDATE tax_seasons
SET notes = 'Active 2026 tax return year (2027 filing season). The late-January opening date is projected until the IRS officially announces it.',
    updated_at = now()
WHERE tax_year = 2026;

-- 9. Deep-link IRS letters and e-file rejects home tasks to their respective filter tabs.
UPDATE site_prompts
SET href = '/letters-and-rejects/?kind=letter',
    updated_at = now()
WHERE id = 'task-irs-letters';

UPDATE site_prompts
SET href = '/letters-and-rejects/?kind=reject',
    updated_at = now()
WHERE id = 'task-efile-reject';

-- 10. Clean up minor typography in tipped_occupations.
UPDATE tipped_occupations
SET title = 'Gas pump attendants',
    updated_at = now()
WHERE code = '810';

UPDATE tipped_occupations
SET title = replace(title, chr(160), ' '),
    examples = replace(examples, chr(160), ' '),
    updated_at = now()
WHERE code IN ('606', '807');

UPDATE tipped_occupations
SET description = replace(description, chr(8217), ''''),
    examples = replace(examples, chr(8217), ''''),
    updated_at = now()
WHERE code IN ('109', '202', '604', '605');

-- 11. Differentiate duplicate-looking TaxSlayer site link title without breaking foreign keys.
UPDATE site_links
SET title = 'TaxSlayer VITA/TCE training support portal',
    updated_at = now()
WHERE id = 'taxslayer-vita-support';

COMMIT;
