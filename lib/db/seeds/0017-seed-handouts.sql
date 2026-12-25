-- 0017-seed-handouts.sql
-- Idempotent seed for the one-page printable handouts. Run after migrations/0013-handouts.sql.

INSERT INTO handouts (id, title, audience, summary, volunteer_note, intro, sections, sources, reviewed_on, sort_order)
VALUES
(
  'you-owe-now-what',
  'You owe tax. Now what?',
  'client',
  'For a client with a balance due: file on time, pay what they can, and choose a payment plan.',
  'Payment plan fees can change. Confirm them at IRS.gov/paymentplan before each season.',
  'File your return on time even if you cannot pay everything today. The penalty for filing late is usually much larger than the penalty for paying late.',
  '[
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
  }
]'::jsonb,
  '[
  {
    "label": "IRS Topic 202, Tax payment options",
    "url": "https://www.irs.gov/taxtopics/tc202"
  },
  {
    "label": "IRS Topic 653, Penalties and interest",
    "url": "https://www.irs.gov/taxtopics/tc653"
  },
  {
    "label": "IRS payment plans",
    "url": "https://www.irs.gov/payments/payment-plans-installment-agreements"
  },
  {
    "label": "IRS temporary delay",
    "url": "https://www.irs.gov/businesses/small-businesses-self-employed/temporarily-delay-the-collection-process"
  }
]'::jsonb,
  '2026-12-25',
  1
),
(
  'check-your-w-2',
  'Check your W-2 before you file',
  'client',
  'For any client with wages: what to check on Form W-2, which boxes matter, and how to fix a mistake.',
  'Box codes are for the 2026 Form W-2. Codes TP and TT and box 14b support the Schedule 1-A deductions.',
  'A W-2 shows what you earned and the tax taken from your pay. Check each one before your return is prepared.',
  '[
  {
    "heading": "Check every W-2",
    "kind": "checklist",
    "items": [
      "I have a W-2 from every job I had during the year.",
      "The tax year printed on the form is the year I am filing for.",
      "My name matches my Social Security card.",
      "My Social Security number is right. The form may show only the last four digits.",
      "The wages in box 1 look close to my last pay stub. They can be lower if I paid into a retirement or health plan."
    ]
  },
  {
    "heading": "Boxes to point out to your volunteer",
    "kind": "table",
    "columns": [
      "Box",
      "What it means"
    ],
    "rows": [
      [
        "Box 2",
        "Federal income tax already taken from your pay."
      ],
      [
        "Box 8",
        "Tips your employer assigned to you. They are not included in box 1."
      ],
      [
        "Box 10",
        "Dependent care benefits from your employer."
      ],
      [
        "Box 12, code D",
        "Money you put into a 401(k)."
      ],
      [
        "Box 12, code DD",
        "Cost of your health coverage. It is not taxable."
      ],
      [
        "Box 12, code TP",
        "Cash tips you reported. Used for the tips deduction."
      ],
      [
        "Box 12, code TT",
        "Qualified overtime pay. Used for the overtime deduction."
      ],
      [
        "Box 14b",
        "The code for your tipped job."
      ]
    ]
  },
  {
    "heading": "If something is wrong or missing",
    "kind": "steps",
    "items": [
      "Look for the form in your IRS online account: IRS.gov/account.",
      "Ask your employer for the missing form. If the form is wrong, ask for a corrected one, called a W‑2c.",
      "If you still do not have it by the end of February, call the IRS at 800-829-1040. Have your employer''s name and address ready.",
      "If it does not come in time to file, ask your volunteer about Form 4852, a substitute for the W‑2."
    ]
  },
  {
    "heading": "Notes for my volunteer",
    "kind": "fields",
    "items": [
      "Employer to call",
      "Date I called"
    ]
  }
]'::jsonb,
  '[
  {
    "label": "2026 Form W-2 and employee instructions",
    "url": "https://www.irs.gov/pub/irs-prior/fw2--2026.pdf"
  },
  {
    "label": "IRS Topic 154, Missing or incorrect W-2",
    "url": "https://www.irs.gov/taxtopics/tc154"
  }
]'::jsonb,
  '2026-12-25',
  2
),
(
  'please-contact-us',
  'Please contact us about your tax return',
  'letter',
  'A letter for a client the site cannot reach by phone, with blanks to fill in by hand.',
  'Fill in the blanks by hand after printing. Leave out Social Security numbers, dollar amounts and the reject code. If the IRS rejected the return, Pub. 1345 calls for reasonable steps to tell the client within 24 hours.',
  'We tried to reach you about the tax return we prepared with you. We need to hear from you before it can be finished.',
  '[
  {
    "heading": "",
    "kind": "fields",
    "items": [
      "Date",
      "To",
      "From (tax site name)",
      "Call us at",
      "Days and hours we answer",
      "Please reply by"
    ]
  },
  {
    "heading": "Why we are writing",
    "kind": "checklist",
    "items": [
      "The IRS did not accept your electronic return. The IRS treats a rejected return as not filed.",
      "Your state did not accept your electronic return.",
      "We are missing a document or an answer from you.",
      "We still need your signature.",
      "Other: ______________________________________________"
    ]
  },
  {
    "heading": "What to do",
    "kind": "steps",
    "items": [
      "Call us at the number above, or come to the tax site during open hours.",
      "Bring this letter, your photo ID, your copy of the return, and any letters you received from the IRS or your state.",
      "Please reply by the date above. Waiting can delay a refund, or add penalties if you owe tax."
    ]
  },
  {
    "heading": "Protect your information",
    "kind": "bullets",
    "items": [
      "Do not send your Social Security number or bank details by text or regular email.",
      "If you are not sure this letter is real, call the tax site using the number you were given at your visit."
    ]
  }
]'::jsonb,
  '[
  {
    "label": "IRS Pub. 1345, rejected returns",
    "url": "https://www.irs.gov/pub/irs-pdf/p1345.pdf"
  },
  {
    "label": "IRS Pub. 4299, privacy",
    "url": "https://www.irs.gov/pub/irs-pdf/p4299.pdf"
  }
]'::jsonb,
  '2026-12-25',
  3
),
(
  'tax-refund-and-benefits',
  'Your federal tax refund and your benefits',
  'client',
  'For a client who gets public benefits: a federal refund is not income and does not count as a resource for 12 months.',
  'The rule covers federal refunds only. State refund treatment differs, so send those questions to the benefits agency.',
  'A federal tax refund does not count as income for benefits that use federal money. It also does not count as a resource, such as savings, for 12 months after you receive it. This is federal law: 26 U.S.C. 6409.',
  '[
  {
    "heading": "What the rule means",
    "kind": "table",
    "columns": [
      "Question",
      "Answer"
    ],
    "rows": [
      [
        "Which benefits?",
        "Any federal program, and any state or local program paid for in whole or in part with federal money. Examples are SNAP, Medicaid, SSI and TANF."
      ],
      [
        "Which money?",
        "Your whole federal refund, including the Earned Income Tax Credit and the Child Tax Credit."
      ],
      [
        "Is it income?",
        "No. It does not count as income in the month you get it or later."
      ],
      [
        "Is it savings?",
        "Not for 12 months. After 12 months, any part you still have may count toward a savings limit."
      ],
      [
        "What about a state refund?",
        "This law covers federal refunds only. Ask your benefits agency about state refunds."
      ]
    ]
  },
  {
    "heading": "Protect your benefits",
    "kind": "steps",
    "items": [
      "Write down the date your refund arrived.",
      "Keep your bank statement and a copy of your tax return.",
      "If you can, keep the refund in a separate account so it is easy to show what is left.",
      "Answer your agency''s questions truthfully. If they ask about the money, say it is a federal tax refund and show this page."
    ]
  },
  {
    "heading": "If your benefits are cut because of a refund",
    "kind": "bullets",
    "items": [
      "Ask for the decision in writing and ask how to appeal. Appeal deadlines can be short.",
      "Contact your local legal aid office for free help."
    ]
  },
  {
    "heading": "My dates",
    "kind": "fields",
    "items": [
      "Date my federal refund arrived",
      "12 months after that date"
    ]
  }
]'::jsonb,
  '[
  {
    "label": "26 U.S.C. 6409",
    "url": "https://www.law.cornell.edu/uscode/text/26/6409"
  }
]'::jsonb,
  '2026-12-25',
  4
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  audience = EXCLUDED.audience,
  summary = EXCLUDED.summary,
  volunteer_note = EXCLUDED.volunteer_note,
  intro = EXCLUDED.intro,
  sections = EXCLUDED.sections,
  sources = EXCLUDED.sources,
  reviewed_on = EXCLUDED.reviewed_on,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();
