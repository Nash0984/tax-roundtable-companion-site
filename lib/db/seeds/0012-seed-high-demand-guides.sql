-- 0012-seed-high-demand-guides.sql
-- Idempotent seed of 6 high-demand guides covering every topic area without a guide,
-- grounded in official IRS publications, Federal Register T.D. 10064, and Groups.io topic trends.

INSERT INTO guides (
  slug, title, topic_area, tax_year, status,
  summary, short_answer, scope, source_line, at_your_site,
  options_heading, options, sections, sources,
  references_list, starter_sets, keywords,
  last_reviewed_on, next_review_on, review_trigger
)
VALUES
  (
    'vita-tce-certification-and-form-13615',
    'Annual volunteer certification, Link & Learn Taxes, and Form 13615',
    'training-cert-and-errata',
    2026,
    'published',
    'Every VITA/TCE volunteer must pass Volunteer Standards of Conduct (80% or higher) before working at a site. Preparers, quality reviewers, instructors, and coordinators must also pass Intake/Interview & Quality Review and their tax law or coordinator test in Link & Learn Taxes, then sign Form 13615.',
    'Pass Volunteer Standards of Conduct and Intake/Interview & Quality Review first (80% minimum score, up to 2 attempts per test), pass your role''s tax law or Site Coordinator test on Link & Learn Taxes, and have your approving official verify photo ID and sign Form 13615.',
    'Federal {{guide_tax_year}} VITA/TCE certification requirements. Partners may set higher local standards, but never below IRS minimums.',
    '`IRS Pub. 5325` (Rev. 10-2026); `IRS Pub. 4961`; `IRS Pub. 5166`; `IRS Pub. 5379`; `IRS Form 13615`',
    'Link & Learn Taxes updated for the 2026 filing season on Dec. 23, 2026. Watch for IRS exam errata before submitting (for example, Basic Test Q#10 = C, OPI Test Q#4 = b. French, and Foreign Student pre-OBBBA test rules). In TaxSlayer Practice Lab, generate a return PDF to verify calculations because the live summary screen often lags form updates.',
    'If a volunteer needs to retest or certify on paper',
    '[{"title": "Use Form 6744 to work out scenarios first", "bestFor": "Volunteers preparing for their first or second online attempt.", "whatToDo": "Work through the test or retest scenarios in Form 6744 open-book with Publication 4012, then transcribe answers into Link & Learn Taxes (enter numbers only—no dollar signs, commas, or decimals).", "downside": "Each online test allows a maximum of two attempts."}]'::jsonb,
    '[
      {
        "heading": "Required certification order",
        "blocks": [
          {"kind": "steps", "items": [
            "Register or update your profile at VITA/TCE Central (linklearncertification.com) using your legal name and address matching government-issued photo ID.",
            "Pass Volunteer Standards of Conduct (VSC) with 80% or higher—this is required for every volunteer, including greeters and equipment coordinators.",
            "Pass Intake/Interview & Quality Review with 80% or higher (required for preparers, quality reviewers, instructors, coordinators, and screeners who assign returns or answer tax law questions).",
            "Pass Basic or Advanced tax law certification (Basic is not a prerequisite for Advanced), plus optional specialty tests (HSA requires Basic or Advanced; Military and International require Advanced).",
            "If serving as a Site Coordinator or Alternate Coordinator, complete Site Coordinator Training (Pub. 5088) and pass the Site Coordinator Test (80% or higher).",
            "Sign Form 13615 electronically or on paper and have your coordinator, sponsoring partner, or IRS contact verify photo ID and sign before you work at a site."
          ]}
        ]
      },
      {
        "heading": "Tests and passing rules",
        "blocks": [
          {"kind": "table", "caption": "IRS VITA/TCE certification rules", "columns": ["Rule", "IRS requirement"], "rows": [
            ["Passing score", "80% or higher on each required exam"],
            ["Maximum attempts", "2 attempts per exam (Test and Retest)"],
            ["Open-book references", "Allowed (Pub. 4012, Pub. 17, IRS forms and instructions)"],
            ["Site Coordinator renewal", "Annual (Pub. 5088 + Site Coordinator Test)"]
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 5325 (Rev. 10-2026)", "url": "https://www.irs.gov/pub/irs-pdf/p5325.pdf", "why": "Fact Sheet: Filing Season Training for SPEC Partners and Volunteers."},
      {"label": "IRS Pub. 5379", "url": "https://www.irs.gov/pub/irs-pdf/p5379.pdf", "why": "Link & Learn Taxes Volunteer Certification Test Q&A, attempts, and Form 13615 rules."},
      {"label": "IRS Pub. 4961", "url": "https://www.irs.gov/pub/irs-pdf/p4961.pdf", "why": "Volunteer Standards of Conduct ethics training and six VSC rules."},
      {"label": "IRS Pub. 5166", "url": "https://www.irs.gov/pub/irs-pdf/p5166.pdf", "why": "Quality Site Requirements (QSR) training and certification matrix."}
    ]'::jsonb,
    ARRAY['Pub. 5325', 'Pub. 5379', 'Pub. 4961', 'Pub. 5166', 'Form 6744', 'Form 13615'],
    ARRAY['New coordinator starter', 'Cert exam and guide updates'],
    ARRAY['certification', 'link and learn', '13615', '6744', '5325', '5379', '80%', 'retest', 'vsoc', 'vsc', 'site coordinator test'],
    '2026-12-24',
    '2027-10-01',
    'when annual Pub. 5325 and Form 6744 are released'
  ),
  (
    'handling-efile-rejects-and-form-8962-mismatches',
    'Handling e-file rejects, Form 1095-A/8962 mismatches, and paper fallback',
    'software-and-efile',
    2026,
    'published',
    'When a return rejects for prior-year AGI, a missing IP PIN, or a Marketplace Form 1095-A mismatch (Form 8962), fix the root data mismatch and re-transmit. Never deactivate a rejected e-filed return in TaxSlayer.',
    'Check the reject code first: confirm prior-year AGI or IP PIN with the taxpayer, or obtain Form 1095-A to reconcile Premium Tax Credit on Form 8962. If an e-file reject cannot be resolved electronically, convert the return to paper rather than deactivating it.',
    'VITA/TCE e-file reject troubleshooting for {{guide_tax_year}} and prior-year returns.',
    '`IRS Pub. 5683`; `IRS Pub. 4012`; `IRS Form 8962`; `IRS Form 1095-A`',
    'Critical software rule: once a return has been e-filed and rejected, do not deactivate it in TaxSlayer—if the taxpayer cannot resolve the e-file block (such as an unrecoverable IP PIN or duplicate SSN claim), print and assemble a paper return with Form 8948 or explanatory note and log the status in your site binder.',
    'If the taxpayer cannot locate Form 1095-A or an IP PIN',
    '[{"title": "Retrieve via Marketplace or IRS Online Account", "bestFor": "Taxpayer had Marketplace coverage or an IP PIN but did not bring the notice.", "whatToDo": "Have the taxpayer sign in to HealthCare.gov / state Marketplace for Form 1095-A, or IRS.gov Online Account for their current-year 6-digit IP PIN. Re-transmit after updating.", "downside": "Requires taxpayer identity verification and login access at the site or via follow-up."}]'::jsonb,
    '[
      {
        "heading": "Most common VITA/TCE e-file rejects",
        "blocks": [
          {"kind": "table", "caption": "Quick reject triage", "columns": ["Reject area", "What to check", "Next action"], "rows": [
            ["Prior-year AGI (IND-031 / IND-032)", "Prior-year return was filed late, amended, or taxpayer did not file", "Try exact original AGI; if prior return processed after November or never processed, try $0 AGI"],
            ["Missing or invalid IP PIN (IND-181 / IND-180)", "IRS issued an Identity Protection PIN to primary, spouse, or dependent", "Retrieve current-year 6-digit IP PIN from IRS Online Account or CP01A notice; otherwise paper file"],
            ["Marketplace 1095-A missing (F8962-070)", "IRS records show advance Premium Tax Credit (APTC) was paid", "Obtain Form 1095-A from Marketplace and complete Form 8962; if coverage was zero-APTC or voided, attach statement per instructions"]
          ]}
        ]
      },
      {
        "heading": "Paper fallback checklist",
        "blocks": [
          {"kind": "steps", "items": [
            "Confirm whether the reject can be corrected and re-transmitted first (for example, SSN typo or AGI fix).",
            "Do not deactivate a rejected return in TaxSlayer; keep the audit trail intact.",
            "If paper filing is required (such as duplicate dependent SSN or unavailable IP PIN), print the complete return, attach all W-2s/1099s with withholding, and obtain wet signatures.",
            "Explain mailing instructions and keep the taxpayer informed if they are unreachable by phone."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 5683", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf", "why": "Site coordinator e-file monitoring, acknowledgements, and reject handling responsibilities."},
      {"label": "IRS Form 8962", "url": "https://www.irs.gov/pub/irs-pdf/f8962.pdf", "why": "Premium Tax Credit reconciliation form required when Form 1095-A applies."},
      {"label": "IRS Form 1095-A", "url": "https://www.irs.gov/pub/irs-pdf/f1095a.pdf", "why": "Health Insurance Marketplace Statement used to complete Form 8962."}
    ]'::jsonb,
    ARRAY['Pub. 5683', 'Pub. 4012', 'Form 8962', 'Form 1095-A'],
    ARRAY['New coordinator starter'],
    ARRAY['e-file', 'reject', 'ind-031', 'ind-032', 'ind-181', 'f8962-070', '1095-a', '8962', 'ip pin', 'paper file', 'taxslayer'],
    '2026-12-24',
    '2027-10-01',
    'when IRS e-file reject codes or Form 8962 instructions change'
  ),
  (
    'irs-letters-identity-theft-and-litc-tas-referrals',
    'IRS letters, Form 14039 identity theft, and LITC or TAS referrals',
    'notices-transcripts-and-litc',
    2026,
    'published',
    'VITA/TCE volunteers can help explain IRS notices, assist with Form 14039 identity theft documentation, or help a taxpayer prepare Form 911 for the Taxpayer Advocate Service (TAS). Active IRS controversies and audits should be referred to a Low Income Taxpayer Clinic (LITC).',
    'Read the notice number and response deadline first. Refer active IRS disputes, audits, or collection controversies to a local LITC (Pub. 4134), use Form 911 for TAS when a taxpayer faces economic hardship or a 30+ day delay, and use Form 14039 only for tax-related identity theft.',
    'Post-filing IRS notice triage and referral boundaries for VITA/TCE sites.',
    '`IRS Pub. 4134`; `IRS Form 911`; `IRS Form 14039`',
    'Volunteers do not represent taxpayers before the IRS in audits, Appeals, or Tax Court. Explain the notice in plain language, check whether a prior return can be amended if needed, and give a warm handoff to LITC or TAS with copies of the notice and return.',
    'Choosing between LITC and TAS',
    '[
      {"title": "Refer to a Low Income Taxpayer Clinic (LITC)", "bestFor": "Audits, notices of deficiency, EITC/CTC denials, collection disputes, or innocent spouse claims (generally up to 250% FPL).", "whatToDo": "Look up the nearest clinic in IRS Publication 4134 and give the taxpayer the clinic phone number, notice copy, and deadline.", "downside": "LITCs do not generally handle routine return preparation without a controversy."},
      {"title": "Refer to the Taxpayer Advocate Service (TAS) via Form 911", "bestFor": "Economic hardship (including Offset Bypass Refund before e-filing), systemic IRS delays (30+ days), or unresolved IRS account issues—no income limit.", "whatToDo": "Help the taxpayer complete Form 911 explaining the hardship or delay, or call TAS directly; for Offset Bypass Refund, submit Form 911 BEFORE filing the return.", "downside": "OBR only applies to federal tax debts, not child support or state tax offsets."}
    ]'::jsonb,
    '[
      {
        "heading": "Identity theft and Form 14039",
        "blocks": [
          {"kind": "steps", "items": [
            "Confirm whether the reject or notice is actually tax-related identity theft (such as an e-file reject for an already-filed SSN or an IRS CP01/5071C notice for a return the taxpayer did not file).",
            "Do not file Form 14039 just because a dependent was claimed by another parent—follow IRS tie-breaker and paper-filing rules instead.",
            "When identity theft applies, help the taxpayer complete Form 14039 (Identity Theft Affidavit) and follow IRS identity verification instructions on the notice."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 4134 — Low Income Taxpayer Clinic List", "url": "https://www.irs.gov/pub/irs-pdf/p4134.pdf", "why": "Official nationwide directory of LITCs for controversy and audit referrals."},
      {"label": "IRS Form 911 — Request for Taxpayer Advocate Service Assistance", "url": "https://www.irs.gov/pub/irs-pdf/f911.pdf", "why": "Used to request TAS help for hardship, 30+ day delays, or Offset Bypass Refunds."},
      {"label": "IRS Form 14039 — Identity Theft Affidavit", "url": "https://www.irs.gov/pub/irs-pdf/f14039.pdf", "why": "Official form to report tax-related identity theft."}
    ]'::jsonb,
    ARRAY['Pub. 4134', 'Form 911', 'Form 14039'],
    ARRAY['New coordinator starter'],
    ARRAY['litc', 'tas', 'form 911', '14039', 'identity theft', 'irs letter', 'notice', 'transcript', 'offset', 'obr', '4134'],
    '2026-12-24',
    '2027-10-01',
    'when Pub. 4134 clinic directory or Form 911/14039 instructions update'
  ),
  (
    'itin-form-w7-and-prwora-refundable-credit-rules',
    'ITIN applications (Form W-7), CAAs, and TY2026 refundable credit rules',
    'itin-caa-and-immigrant-support',
    2026,
    'published',
    'Taxpayers ineligible for an SSN apply for or renew an ITIN using Form W-7 with a federal tax return (unless an exception applies), ideally through an IRS Certifying Acceptance Agent (CAA). For TY2026, Treasury final rule T.D. 10064 (91 FR 85190) also governs PRWORA citizenship/qualified-alien eligibility for the refunded portion of CTC, EITC, AOTC, and the Adoption Tax Credit.',
    'Prepare Form W-7 together with the federal tax return and route identity verification through a site with an IRS-authorized Certifying Acceptance Agent (CAA) or IRS Taxpayer Assistance Center so passports do not have to be mailed. Under T.D. 10064 (effective Feb. 22, 2027, applicable to TY2026), verify citizenship/qualified-alien rules for the refunded portion of affected refundable credits.',
    'Federal {{guide_tax_year}} ITIN and PRWORA refundable credit rules; check whether your site has an active CAA before accepting Form W-7.',
    '`IRS Pub. 1915`; `IRS Form W-7`; `T.D. 10064` (`91 FR 85190`, Dec. 23, 2026)',
    'Only sites with an authorized Certifying Acceptance Agent (CAA) can authenticate passports and original identity documents on-site for Form W-7. Use the site''s /prwora/ checker for TY2026 intake under T.D. 10064 (effective Feb. 22, 2027; Schedule 3-A). Under 26 U.S.C. § 6409, federal tax refunds remain excluded from income for SNAP and Medicaid. Two federal lawsuits (D.D.C. 1:26-cv-04508, filed Dec. 22, 2026; and D. Mass., filed Dec. 23, 2026, requesting a stay/preliminary injunction by Jan. 15, 2027) are pending with no stay or injunction entered as of Dec. 24, 2026.',
    'If your site does not have a Certifying Acceptance Agent (CAA)',
    '[{"title": "Refer to a CAA site or IRS TAC appointment", "bestFor": "Taxpayers who cannot mail original passports or birth certificates to Austin.", "whatToDo": "Locate a VITA site with a CAA or schedule an IRS Taxpayer Assistance Center (TAC) document-review appointment before filing.", "downside": "CAA sites often require dedicated appointments during peak season."}]'::jsonb,
    '[
      {
        "heading": "T.D. 10064 (PRWORA) rules for TY2026 refundable credits",
        "blocks": [
          {"kind": "paragraph", "text": "Published Dec. 23, 2026 (91 FR 85190, effective Feb. 22, 2027, applicable to TY2026), T.D. 10064 applies PRWORA restrictions to the refunded portion (aggregate affected credits exceeding income tax liability) of four credits: Child Tax Credit (CTC), Earned Income Tax Credit (EITC), American Opportunity Tax Credit (AOTC), and Adoption Tax Credit."},
          {"kind": "table", "caption": "Key T.D. 10064 rules at intake and review", "columns": ["Rule", "How it applies for TY2026"], "rows": [
            ["Qualifying status", "Taxpayer must be a U.S. citizen, U.S. national, or qualified alien on the filing date and declare eligibility under penalty of perjury"],
            ["Joint returns", "On a married filing jointly return, only one spouse needs to meet the qualifying status"],
            ["Non-refundable portions", "Non-refundable credit portions are not restricted by this rule"],
            ["Excluded credits", "Premium Tax Credit (PTC, IRC § 36B) and Trump Accounts (§ 6434) remain excluded from PRWORA restrictions"]
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 1915 — Understanding Your IRS ITIN", "url": "https://www.irs.gov/pub/irs-pdf/p1915.pdf", "why": "Official ITIN rules, renewal requirements, and CAA verification."},
      {"label": "IRS Form W-7", "url": "https://www.irs.gov/pub/irs-pdf/fw7.pdf", "why": "Application for IRS Individual Taxpayer Identification Number."},
      {"label": "91 FR 85190 (T.D. 10064, Dec. 23, 2026)", "url": "https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the", "why": "Final Treasury/IRS regulations on PRWORA and the refunded portion of federal refundable tax credits."}
    ]'::jsonb,
    ARRAY['Pub. 1915', 'Form W-7', 'T.D. 10064', '91 FR 85190'],
    ARRAY['New coordinator starter'],
    ARRAY['itin', 'w-7', 'w7', 'caa', 'prwora', 'td 10064', 'schedule 3a', 'qualified alien', '1915', 'immigrant'],
    '2026-12-24',
    '2027-03-01',
    'when IRS/SPEC issues Form 1040/Schedule 3-A instructions or court rulings change T.D. 10064 status'
  ),
  (
    'virtual-drop-off-returns-and-form-14446',
    'Virtual and drop-off VITA/TCE returns, Form 14446, and scope checks',
    'virtual-diy-and-scope',
    2026,
    'published',
    'Virtual, drop-off, and Facilitated Self-Assistance (FSA) models must meet all 10 Quality Site Requirements (QSR). Before a taxpayer leaves any documents behind or uploads files, they (and their spouse, if filing jointly) must sign Form 14446.',
    'Complete Form 13614-C and check scope early, have the taxpayer (and spouse, if MFJ) sign Form 14446 before leaving documents behind, verify photo IDs and SSNs/ITINs, and complete a separate Quality Review with the taxpayer before e-filing.',
    'Alternative filing models (drop-off, virtual, and FSA) for VITA/TCE sites.',
    '`IRS Pub. 5324`; `IRS Pub. 5450`; `IRS Pub. 5838`; `IRS Form 14446`; `IRS Form 13614-C`',
    'Keep out-of-scope screening at the front door. Scope depends on tax law topics in Publication 4012 (not income alone)—catch out-of-scope items like complex Schedule C losses, rental property (except military), or crypto/digital asset complexities during intake before accepting drop-off documents.',
    'If a taxpayer cannot return in person for Quality Review',
    '[{"title": "Conduct Quality Review by phone or secure video", "bestFor": "Drop-off or virtual sites where return prep and review happen asynchronously.", "whatToDo": "Review the completed return, Form 13614-C, and refund/balance due with the taxpayer by phone or video, confirm identity/TINs, and secure Form 8879 e-file authorization before transmitting.", "downside": "Requires clear contact tracking so returns do not stall waiting for Form 8879."}]'::jsonb,
    '[
      {
        "heading": "Virtual and drop-off intake steps",
        "blocks": [
          {"kind": "steps", "items": [
            "Explain the site''s virtual or drop-off workflow and timeline before collecting documents.",
            "Have the taxpayer complete Form 13614-C (and sign Form 14446, Virtual VITA/TCE Taxpayer Consent—both spouses must sign for MFJ).",
            "Verify photo ID and Social Security cards/ITIN letters for everyone on the return.",
            "Screen for scope against Publication 4012 and volunteer certification level before assigning the return.",
            "Complete independent Quality Review (no self-review) and review the return with the taxpayer before e-filing."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 5324", "url": "https://www.irs.gov/pub/irs-pdf/p5324.pdf", "why": "Fact Sheet: Quality Site Requirements for Alternative Filing Models."},
      {"label": "IRS Pub. 5450", "url": "https://www.irs.gov/pub/irs-pdf/p5450.pdf", "why": "VITA/TCE Site Operations guide including Form 14446 procedures."},
      {"label": "IRS Form 14446", "url": "https://www.irs.gov/pub/irs-pdf/f14446.pdf", "why": "Required Virtual VITA/TCE Taxpayer Consent form."},
      {"label": "IRS Pub. 5838", "url": "https://www.irs.gov/pub/irs-pdf/p5838.pdf", "why": "VITA/TCE Intake/Interview and Quality Review Handbook."}
    ]'::jsonb,
    ARRAY['Pub. 5324', 'Pub. 5450', 'Pub. 5838', 'Form 14446', 'Form 13614-C'],
    ARRAY['New coordinator starter'],
    ARRAY['virtual', 'drop-off', '14446', '5324', '5450', '5838', 'scope', 'self-prep', 'fsa', 'intake'],
    '2026-12-24',
    '2027-10-01',
    'when Pub. 5324 or Form 14446 is updated'
  ),
  (
    'quality-site-requirements-and-form-6729c-reviews',
    'Quality Site Requirements (QSR), SPEC site reviews, and Form 6729-C',
    'grants-compliance-and-spec',
    2026,
    'published',
    'Every VITA/TCE site must follow the 10 Quality Site Requirements (QSR) in Publication 5166, maintain current volunteer rosters (Form 13715 / Link & Learn certifications), and conduct internal quality reviews using Form 6729-C alongside SPEC oversight.',
    'Keep Form 13615 signed for every volunteer, enforce 100% Intake/Interview (Form 13614-C) and independent Quality Review, display required civil rights and VITA/TCE posters (Pub. 4053, Pub. 4836), and use Form 6729-C for internal return reviews.',
    'SPEC partner compliance, Quality Site Requirements, and site coordinator oversight.',
    '`IRS Pub. 5166`; `IRS Pub. 5683`; `IRS Pub. 5140`; `IRS Form 6729-C`; `IRS Form 13715`',
    'Non-adherence to a QSR becomes a Volunteer Standards of Conduct violation (VSC #1) if a volunteer refuses to correct it. Keep your site binder organized with signed Form 13615s, SIDN/EFIN verification, and corrective-action logs before a SPEC field or remote review.',
    'Preparing for a SPEC site or return review',
    '[{"title": "Run a pre-season QSR self-check with Form 6729-C", "bestFor": "Coordinators opening a site or onboarding new reviewers.", "whatToDo": "Sample returns early in the season using Form 6729-C, verify every return has a completed Form 13614-C and a separate quality reviewer, and confirm SIDN/EFIN accuracy in software.", "downside": "Requires coordinator time during opening week, but catches systemic errors before SPEC reviews."}]'::jsonb,
    '[
      {
        "heading": "Core site compliance checklist",
        "blocks": [
          {"kind": "steps", "items": [
            "Maintain signed Form 13615 (with photo ID verification) for every active volunteer.",
            "Confirm your site has an active EFIN and correct SIDN configured before transmitting returns.",
            "Post required notices visibly: Publication 4053 (Civil Rights), Publication 4836 (Free Tax Programs), and Publication 4299 privacy guidance.",
            "Enforce Form 13614-C intake and 100% independent Quality Review (never self-review).",
            "Spot-check completed returns using Form 6729-C and track corrective actions for SPEC reviews."
          ]}
        ]
      }
    ]'::jsonb,
    '[
      {"label": "IRS Pub. 5166 — VITA/TCE Volunteer Quality Site Requirements", "url": "https://www.irs.gov/pub/irs-pdf/p5166.pdf", "why": "Authoritative 10 Quality Site Requirements (QSR)."},
      {"label": "IRS Pub. 5683 — Handbook for Partners and Site Coordinators", "url": "https://www.irs.gov/pub/irs-pdf/p5683.pdf", "why": "Primary partner and site coordinator operations handbook."},
      {"label": "IRS Pub. 5140 — Site and Return Reviews for SPEC Partners", "url": "https://www.irs.gov/pub/irs-pdf/p5140.pdf", "why": "Explains how SPEC conducts site and return reviews."},
      {"label": "IRS Form 6729-C — VITA/TCE Return Review Sheet", "url": "https://www.irs.gov/pub/irs-pdf/f6729c.pdf", "why": "Standard worksheet for assessing return accuracy against Form 13614-C."},
      {"label": "IRS Form 13715 — Volunteer Site Information Sheet", "url": "https://www.irs.gov/pub/irs-pdf/f13715.pdf", "why": "Site information sheet used for SPEC site setup and locator updates."}
    ]'::jsonb,
    ARRAY['Pub. 5166', 'Pub. 5683', 'Pub. 5140', 'Form 6729-C', 'Form 13715'],
    ARRAY['New coordinator starter'],
    ARRAY['qsr', 'quality site requirements', '5166', '5683', '5140', '6729-c', '13715', 'spec', 'grant', 'site review', 'efin', 'sidn'],
    '2026-12-24',
    '2027-10-01',
    'when annual Pub. 5166 or Pub. 5683 updates are released'
  )
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  topic_area = EXCLUDED.topic_area,
  tax_year = EXCLUDED.tax_year,
  status = EXCLUDED.status,
  summary = EXCLUDED.summary,
  short_answer = EXCLUDED.short_answer,
  scope = EXCLUDED.scope,
  source_line = EXCLUDED.source_line,
  at_your_site = EXCLUDED.at_your_site,
  options_heading = EXCLUDED.options_heading,
  options = EXCLUDED.options,
  sections = EXCLUDED.sections,
  sources = EXCLUDED.sources,
  references_list = EXCLUDED.references_list,
  starter_sets = EXCLUDED.starter_sets,
  keywords = EXCLUDED.keywords,
  last_reviewed_on = EXCLUDED.last_reviewed_on,
  next_review_on = EXCLUDED.next_review_on,
  review_trigger = EXCLUDED.review_trigger;
