-- 0047-seed-tools-params-and-bilingual-handouts.sql
-- Adds Social Security upper threshold parameters, bilingual EN/ES sections for four key handouts,
-- and search synonyms for new calculators and IRS forms.

BEGIN;

INSERT INTO tax_parameters (
  parameter_key, label, jurisdiction, tax_year, effective_from, effective_to,
  value_type, value_numeric, value_text, unit,
  authority_citation, authority_url, status, verified_on, notes
)
VALUES
  ('social_security_upper_single', 'Social Security benefits 85% tier: not a joint return, over', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 34000, '$34,000', 'USD',
   '26 U.S.C. 86(c)(2)', 'https://www.govinfo.gov/link/uscode/26/86', 'active', '2026-12-29', 'Above this provisional income, up to 85% of Social Security benefits can be taxable. For married-separate filers who lived together at any time in the year, the base and upper amounts are $0.'),
  ('social_security_upper_single', 'Social Security benefits 85% tier: not a joint return, over', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 34000, '$34,000', 'USD',
   '26 U.S.C. 86(c)(2)', 'https://www.govinfo.gov/link/uscode/26/86', 'active', '2026-12-29', 'Above this provisional income, up to 85% of Social Security benefits can be taxable. For married-separate filers who lived together at any time in the year, the base and upper amounts are $0.'),
  ('social_security_upper_joint', 'Social Security benefits 85% tier: joint return, over', 'US-FED', 2026, '2026-01-01', '2026-12-31', 'currency', 44000, '$44,000', 'USD',
   '26 U.S.C. 86(c)(2)', 'https://www.govinfo.gov/link/uscode/26/86', 'active', '2026-12-29', 'Above this provisional income, up to 85% of Social Security benefits can be taxable.'),
  ('social_security_upper_joint', 'Social Security benefits 85% tier: joint return, over', 'US-FED', 2025, '2025-01-01', '2025-12-31', 'currency', 44000, '$44,000', 'USD',
   '26 U.S.C. 86(c)(2)', 'https://www.govinfo.gov/link/uscode/26/86', 'active', '2026-12-29', 'Above this provisional income, up to 85% of Social Security benefits can be taxable.')
ON CONFLICT DO NOTHING;

INSERT INTO tax_number_topics (parameter_key, topic, sort_order)
VALUES
  ('social_security_upper_single', 'Social Security, investments and itemizing', 9115),
  ('social_security_upper_joint', 'Social Security, investments and itemizing', 9125)
ON CONFLICT (parameter_key) DO NOTHING;

UPDATE handouts
SET
  title = 'Frozen-refund & identity check proof checklist (CP75, 5071C, 4883C) (English / Español)',
  sections = '[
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
  },
  {
    "heading": "Español: Lista de documentos (CP75, 5071C y 4883C)",
    "kind": "checklist",
    "items": [
      "Envíe solo copias, nunca originales. No escriba SSN, ITIN ni números de cuenta bancaria en esta hoja.",
      "CP75 o CP75A (auditoría de créditos, Formulario 886-H-EIC): copia de la carta, prueba de parentesco (actas de nacimiento, matrimonio o corte), prueba de residencia por más de la mitad del año (escuela, médico, guardería o contrato de alquiler con nombres, dirección y fechas) y prueba de ingresos (W-2, 1099 o registros firmados).",
      "Carta 5071C o 6331C (verificación de identidad en línea o por teléfono): la carta con el número de control, la declaración nombrada, la declaración del año anterior (si presentó), todos los formularios W-2/1099/1098 y una identificación con foto.",
      "Carta 4883C o 6330C (llame al IRS para verificar su identidad): la carta con el teléfono y número de control, la declaración nombrada, la del año anterior (si presentó) y todos los formularios W-2 y 1099.",
      "No pierda la fecha límite impresa en la carta. Para ayuda gratuita con una auditoría, visite IRS.gov/litc."
    ]
  }
]'::jsonb,
  reviewed_on = '2026-12-29',
  updated_at = now()
WHERE id = 'notice-proof-checklist-cp75-5071c-4883c' AND title = 'Frozen-refund & identity check proof checklist (CP75, 5071C, 4883C)' AND strpos(sections::text, 'Español:') = 0;

UPDATE handouts
SET
  title = 'Low Income Taxpayer Clinic (LITC) warm-handoff sheet (English / Español)',
  sections = '[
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
  },
  {
    "heading": "Español: Hoja de referencia para clínica LITC",
    "kind": "steps",
    "items": [
      "Busque una clínica independiente del IRS en IRS.gov/litc (lista Pub. 4134). Ayudan gratis o a bajo costo con auditorías, apelaciones y cobros.",
      "Si el problema causa dificultad económica o una demora larga del IRS, llame al Servicio del Defensor del Contribuyente (TAS) al 877-777-4778.",
      "Guarde todos los sobres del IRS y envíe respuestas por correo certificado con recibo o por el portal oficial indicado en la carta.",
      "No escriba su SSN, ITIN, dirección, fecha de nacimiento ni cuenta bancaria en esta hoja. Lleve la carta original y copias de su declaración, W-2 y 1099 a la clínica."
    ]
  }
]'::jsonb,
  reviewed_on = '2026-12-29',
  updated_at = now()
WHERE id = 'litc-warm-handoff-brief' AND title = 'Low Income Taxpayer Clinic (LITC) warm-handoff sheet' AND strpos(sections::text, 'Español:') = 0;

UPDATE handouts
SET
  title = 'You owe tax. Now what? (English / Español)',
  sections = '[
  {
    "heading": "Do these three things",
    "kind": "steps",
    "items": [
      "File by the April deadline. An extension gives you more time to file. It does not give you more time to pay.",
      "Pay what you can now. IRS.gov/directpay takes money from your bank account at no cost.",
      "Set up a plan for the rest at IRS.gov/paymentplan, or call the IRS at 800-829-1040."
    ]
  },
  {
    "heading": "Ways to pay over time",
    "kind": "table",
    "columns": [
      "Option",
      "When it fits",
      "Setup fee"
    ],
    "rows": [
      [
        "Short-term plan",
        "You can pay in full within 180 days. Apply online if you owe less than $100,000.",
        "$0"
      ],
      [
        "Monthly plan, automatic bank payments",
        "You need longer. Apply online if you owe $50,000 or less and have filed all required returns.",
        "$29 online. Waived for low income."
      ],
      [
        "Monthly plan, you send each payment",
        "Same as above, without automatic payments.",
        "$69 online. $43 for low income."
      ],
      [
        "Temporary delay",
        "You cannot pay because of financial hardship. The IRS may ask for proof of income and expenses.",
        "Call 800-829-1040"
      ]
    ]
  },
  {
    "heading": "What waiting costs",
    "kind": "bullets",
    "items": [
      "Filing late: usually 5% of the unpaid tax for each month or part of a month, up to 25%.",
      "Paying late: usually 0.5% of the unpaid tax for each month or part of a month, up to 25%.",
      "Interest is added every day until you pay in full, even on a payment plan."
    ]
  },
  {
    "heading": "Get help and stay safe",
    "kind": "bullets",
    "items": [
      "If you disagree with the IRS or face collection, a Low Income Taxpayer Clinic may help for free or a small fee: IRS.gov/litc.",
      "Scammers demand payment \"now or else\" and threaten arrest. Check what you owe yourself at IRS.gov/account."
    ]
  },
  {
    "heading": "My plan",
    "kind": "fields",
    "items": [
      "Amount I owe",
      "Amount I will pay today",
      "Date of my next payment"
    ]
  },
  {
    "heading": "Español: Debe impuestos, ¿qué hacer ahora?",
    "kind": "steps",
    "items": [
      "Presente su declaración antes de la fecha límite de abril, aunque no pueda pagar todo hoy. Una prórroga da más tiempo para presentar, no para pagar.",
      "Pague lo que pueda hoy gratis en IRS.gov/directpay usando su cuenta bancaria.",
      "Solicite un plan de pago en IRS.gov/paymentplan o llame al IRS al 800-829-1040 (corto plazo de hasta 180 días sin cargo; plan mensual con descuento o exención para bajos ingresos; o aplazamiento temporal por dificultad económica).",
      "La multa por presentar tarde (usualmente 5% al mes) es mucho mayor que la multa por pagar tarde (usualmente 0.5% al mes). Los intereses se acumulan cada día.",
      "Si no está de acuerdo con la deuda o enfrenta cobros, consulte una clínica LITC gratuita o de bajo costo en IRS.gov/litc. Desconfíe de estafas que amenazan con arresto; revise su saldo en IRS.gov/account."
    ]
  }
]'::jsonb,
  reviewed_on = '2026-12-29',
  updated_at = now()
WHERE id = 'you-owe-now-what' AND title = 'You owe tax. Now what?' AND strpos(sections::text, 'Español:') = 0;

UPDATE handouts
SET
  title = 'Rejected return: tell the client and check signatures (English / Español)',
  sections = '[
  {
    "heading": "When the IRS rejects a return",
    "kind": "steps",
    "items": [
      "Find the reject code on this site and fix the cause if you can.",
      "If the site cannot fix it, take reasonable steps to tell the taxpayer within 24 hours.",
      "Use the table to see whether the taxpayer must sign again.",
      "Send the corrected return, and give the taxpayer a copy of it.",
      "If the IRS cannot accept it electronically, the taxpayer must file on paper."
    ]
  },
  {
    "heading": "New signatures are needed if any amount changes by more than this",
    "kind": "table",
    "columns": [
      "Amount on the return",
      "Limit"
    ],
    "rows": [
      ["Total income", "$50"],
      ["Adjusted gross income (AGI)", "$50"],
      ["Total tax", "$14"],
      ["Federal income tax withheld", "$14"],
      ["Refund", "$14"],
      ["Amount you owe", "$14"]
    ]
  },
  {
    "heading": "For this return",
    "kind": "fields",
    "items": [
      "Reject code",
      "Date and time rejected",
      "Taxpayer told on",
      "Told by"
    ]
  },
  {
    "heading": "Español: Declaración rechazada (aviso y nuevas firmas)",
    "kind": "steps",
    "items": [
      "Una declaración rechazada por el IRS no cuenta como presentada hasta que se corrija y acepte (o se envíe en papel).",
      "Si el sitio no puede corregir el rechazo de inmediato, debe tomar pasos razonables para avisarle al contribuyente dentro de 24 horas.",
      "Se requieren nuevas firmas si cambian: ingresos totales o AGI en más de $50, o impuesto total, retención federal, reembolso o monto debido en más de $14.",
      "No escriba nombres, SSN ni ITIN en esta hoja. Guarde la hoja en el escritorio del coordinador."
    ]
  }
]'::jsonb,
  reviewed_on = '2026-12-29',
  updated_at = now()
WHERE id = 'rejected-return-steps' AND title = 'Rejected return: tell the client and check signatures' AND strpos(sections::text, 'Español:') = 0;

INSERT INTO search_synonyms (phrase, means)
VALUES
  ('form 15373', ARRAY['quality review', '15373']),
  ('15373', ARRAY['quality review', 'form 15373']),
  ('form 8863', ARRAY['education credits', 'aotc', 'llc']),
  ('8863', ARRAY['education credits', 'aotc', 'llc']),
  ('ssa-1099', ARRAY['social security', 'provisional income']),
  ('filing status', ARRAY['head of household', 'considered unmarried', 'qualifying surviving spouse']),
  ('1099-da', ARRAY['digital assets', 'out of scope']),
  ('provisional income', ARRAY['social security', 'ssa-1099']),
  ('aotc', ARRAY['american opportunity', 'education credits']),
  ('llc', ARRAY['lifetime learning', 'education credits']),
  ('considered unmarried', ARRAY['head of household', 'filing status'])
ON CONFLICT (phrase) DO NOTHING;

COMMIT;
