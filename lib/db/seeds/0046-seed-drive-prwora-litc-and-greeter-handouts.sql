-- 0046-seed-drive-prwora-litc-and-greeter-handouts.sql
-- Syncs Dec. 26, 2026 T.D. 10064 / Schedule 3-A / Form 1040 lawsuit guidance, adds bilingual EN/ES
-- PRWORA greeter card, LITC warm-handoff sheet, CP75/5071C/4883C proof checklist, and search synonyms.

BEGIN;

UPDATE guides
SET at_your_site = 'Only sites with an authorized Certifying Acceptance Agent (CAA) can authenticate passports and original identity documents on-site for Form W-7. Use the site''s /prwora/ checker for TY2026 intake under T.D. 10064 (effective Feb. 22, 2027). Schedule 3-A remains in draft (marked "Do not file"); wait for the final form in tax software. Refunds of federal income tax withheld from wages are unaffected by T.D. 10064, and under 26 U.S.C. 6409 federal tax refunds remain excluded from income for SNAP and Medicaid. As of Dec. 26, 2026, no court has issued a stay or injunction: Center for Taxpayer Rights v. IRS (No. 1:26-cv-04508, D.D.C.) and Cambridge Economic Opportunity Committee v. IRS (No. 1:26-cv-15634-ADB, D. Mass., ruling requested by Jan. 15, 2027) challenge T.D. 10064, while LULAC v. IRS (No. 1:26-cv-04317, D.D.C., hearing Jan. 4, 2027) separately challenges the citizenship/work question on Form 1040.',
    last_reviewed_on = '2026-12-26',
    updated_at = now()
WHERE slug = 'itin-form-w7-and-prwora-refundable-credit-rules'
  AND strpos(at_your_site, 'Dec. 24, 2026') > 0;

INSERT INTO handouts (id, title, audience, summary, volunteer_note, intro, sections, sources, reviewed_on, sort_order)
VALUES
(
  'prwora-greeter-card-en-es',
  '2026 Refundable Credits Greeter Card (English / Español)',
  'client',
  'One-page bilingual EN/ES card explaining T.D. 10064, draft Schedule 3-A, the Form 1040 citizenship/work question, self-certification, and wage-withholding refunds.',
  'Status as of Dec. 26, 2026: no court has paused T.D. 10064 or the Form 1040 question. Check /prwora/ for updates after Jan. 4 and Jan. 15, 2027.',
  'Give this card to filers at intake so everyone gets the same plain-language facts in English and Spanish before sitting with a preparer.',
  '[
  {
    "heading": "English: Four facts for 2026 returns",
    "kind": "bullets",
    "items": [
      "Two separate questions: Draft Schedule 3-A covers the refunded part (amount above tax owed) of four credits (CTC, EITC, AOTC, and Adoption Tax Credit) under T.D. 10064. Page 1 of Form 1040 separately asks every filer if they are a U.S. citizen, U.S. national, or lawfully authorized to work in the U.S.",
      "Do not file draft forms: As of Dec. 26, 2026, Schedule 3-A is still a draft marked Do not file. Wait for the final form in tax software.",
      "You answer for yourself: You certify your own status under penalty of perjury. Volunteers do not inspect immigration papers to decide your status or give legal advice.",
      "What is not restricted: Refunds of federal income tax withheld from your paycheck are unaffected by T.D. 10064. Under 26 U.S.C. 6409, federal tax refunds do not count as income for SNAP or Medicaid."
    ]
  },
  {
    "heading": "Español: Tarjeta de bienvenida (Créditos reembolsables 2026)",
    "kind": "bullets",
    "items": [
      "Dos preguntas distintas: El borrador del Anexo 3-A (Schedule 3-A) trata sobre la parte reembolsable (el monto por encima del impuesto debido) de cuatro créditos (CTC, EITC, AOTC y crédito por adopción) bajo T.D. 10064. La página 1 del Formulario 1040 pregunta por separado a cada contribuyente si es ciudadano estadounidense, nacional de EE. UU. o tiene autorización legal para trabajar en EE. UU.",
      "No presente borradores: Al 26 de diciembre de 2026, el Anexo 3-A sigue en borrador y dice No presentar (Do not file). Espere la versión final en el programa de impuestos.",
      "Usted responde por sí mismo: Usted certifica su propio estatus bajo pena de perjurio. Los voluntarios no revisan documentos migratorios para decidir su estatus ni dan asesoría legal.",
      "Lo que no está limitado: Los reembolsos del impuesto federal retenido de su salario no cambian por T.D. 10064. Según 26 U.S.C. 6409, los reembolsos federales no cuentan como ingreso para SNAP ni Medicaid."
    ]
  },
  {
    "heading": "Before you leave / Antes de irse",
    "kind": "checklist",
    "items": [
      "If you have questions about your status, ask a Low Income Taxpayer Clinic (IRS.gov/litc) or an immigration lawyer before filing. / Si tiene dudas sobre su estatus, consulte a una clínica LITC (IRS.gov/litc) o a un abogado de inmigración antes de presentar.",
      "Refunds that include EITC or ACTC cannot be sent before Feb. 15. / Los reembolsos con EITC o ACTC no se envían antes del 15 de febrero."
    ]
  }
]'::jsonb,
  '[
  {
    "label": "Treasury Decision 10064 (91 FR 85190)",
    "url": "https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the"
  },
  {
    "label": "IRS draft 2026 Schedule 3-A (Form 1040)",
    "url": "https://www.irs.gov/pub/irs-dft/f1040s3a--dft.pdf"
  },
  {
    "label": "IRS 2026 Form 1040",
    "url": "https://www.irs.gov/pub/irs-pdf/f1040.pdf"
  },
  {
    "label": "IRS Low Income Taxpayer Clinics",
    "url": "https://www.irs.gov/advocate/low-income-taxpayer-clinics"
  }
]'::jsonb,
  '2026-12-26',
  12
),
(
  'litc-warm-handoff-brief',
  'Low Income Taxpayer Clinic (LITC) warm-handoff sheet',
  'client',
  'Zero-PII intake handoff note to help a client contact a free or low-cost Low Income Taxpayer Clinic or the Taxpayer Advocate Service.',
  'Never write a Social Security number, ITIN, date of birth, or bank account number on this sheet. Hand the completed paper directly to the client.',
  'Use this sheet when an IRS notice, audit, deficiency, levy, credit ban, or legal question goes beyond free tax prep scope. Low Income Taxpayer Clinics are independent from the IRS.',
  '[
  {
    "heading": "How to get help",
    "kind": "steps",
    "items": [
      "Find a clinic near you at IRS.gov/litc (IRS Pub. 4134 list). Clinics help qualifying taxpayers with audits, appeals, collections, and tax court questions for free or a small fee.",
      "If the issue is causing financial hardship or a long IRS delay, call the Taxpayer Advocate Service at 877-777-4778.",
      "Keep every IRS envelope and send responses by certified mail with a receipt, or through the IRS portal listed on the letter."
    ]
  },
  {
    "heading": "Notes to share with the clinic (no SSN, ITIN, or bank numbers)",
    "kind": "fields",
    "items": [
      "Tax year(s) involved",
      "IRS notice number or e-file reject code",
      "Response deadline printed on the letter",
      "Short summary of the issue",
      "Papers already gathered (copies only)"
    ]
  },
  {
    "heading": "Privacy reminder",
    "kind": "bullets",
    "items": [
      "Do NOT write your Social Security number, ITIN, address, date of birth, or bank account number here.",
      "Bring the original IRS letter and copies of your tax return, W-2s, and 1099s when you meet with the clinic."
    ]
  }
]'::jsonb,
  '[
  {
    "label": "IRS: Low Income Taxpayer Clinics (Pub. 4134)",
    "url": "https://www.irs.gov/advocate/low-income-taxpayer-clinics"
  },
  {
    "label": "Taxpayer Advocate Service",
    "url": "https://www.taxpayeradvocate.irs.gov/"
  }
]'::jsonb,
  '2026-12-26',
  13
),
(
  'notice-proof-checklist-cp75-5071c-4883c',
  'Frozen-refund & identity check proof checklist (CP75, 5071C, 4883C)',
  'client',
  'Printable checklist of papers to gather when an IRS refund is held for a credit audit (CP75/CP75A) or identity check (5071C/6331C, 4883C/6330C).',
  'Remind clients to send copies only (never originals) and never write SSNs, ITINs, or bank numbers on this checklist.',
  'Check the notice number in the top or bottom right corner of your IRS letter, then gather only the items listed for that notice. Always send copies, never originals.',
  '[
  {
    "heading": "CP75 or CP75A (Credit audit, Form 886-H-EIC)",
    "kind": "checklist",
    "items": [
      "Copy of the CP75 or CP75A letter and IRS response form",
      "Relationship proof: birth certificates, marriage certificate, or adoption/court records",
      "Residency proof (more than half the year, same address): school, daycare, medical, or lease records showing child and parent names and dates",
      "Support or income proof if requested: Form W-2, Form 1099, bank statements, or signed business logs",
      "If you do not have a document, ask a school or doctor for a letter on official letterhead showing dates and address"
    ]
  },
  {
    "heading": "Letter 5071C or 6331C (Verify identity online or by phone)",
    "kind": "checklist",
    "items": [
      "The 5071C or 6331C letter with the control number",
      "The tax return named in the letter",
      "Your prior-year tax return, if you filed one",
      "All income forms for that year (W-2, 1099, 1098)",
      "Photo ID (for online ID.me verification, plus mobile phone or webcam if needed)"
    ]
  },
  {
    "heading": "Letter 4883C or 6330C (Call the IRS to verify identity)",
    "kind": "checklist",
    "items": [
      "The 4883C or 6330C letter with the phone number and control number",
      "The tax return named in the letter",
      "Your prior-year tax return, if you filed one",
      "All income forms (W-2, 1099) so you can confirm amounts asked on the call"
    ]
  },
  {
    "heading": "Safety and help",
    "kind": "bullets",
    "items": [
      "Do not write Social Security numbers, ITINs, or bank account numbers on this sheet.",
      "Do not miss the deadline printed on your letter. If you need free help replying to an audit, visit IRS.gov/litc."
    ]
  }
]'::jsonb,
  '[
  {
    "label": "IRS: Understanding your CP75 notice",
    "url": "https://www.irs.gov/individuals/understanding-your-cp75-notice"
  },
  {
    "label": "IRS: Form 886-H-EIC, Documents you need to send",
    "url": "https://www.irs.gov/pub/irs-pdf/f886heic.pdf"
  },
  {
    "label": "IRS: Understanding Letter 5071C or 6331C",
    "url": "https://www.irs.gov/individuals/understanding-your-letter-5071c-or-6331c"
  },
  {
    "label": "IRS: Understanding Letter 4883C or 6330C",
    "url": "https://www.irs.gov/individuals/understanding-your-letter-4883c-or-6330c"
  }
]'::jsonb,
  '2026-12-26',
  14
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('13614-c', ARRAY['intake checklist', 'quality review']),
  ('aptc payback', ARRAY['form 8962', 'marketplace']),
  ('bank on', ARRAY['unbanked', 'form 8888']),
  ('bilingual greeter', ARRAY['refundable credits check', 'prwora']),
  ('cp75a', ARRAY['cp75', 'audit']),
  ('cure packet', ARRAY['irs letters', 'cp75']),
  ('espanol', ARRAY['refundable credits check', 'spanish']),
  ('form 8867', ARRAY['due diligence', 'quality review']),
  ('form 8888', ARRAY['split refund', 'direct deposit']),
  ('litc handoff', ARRAY['low income taxpayer clinic', 'litc']),
  ('spanish', ARRAY['refundable credits check', 'bilingual greeter'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
