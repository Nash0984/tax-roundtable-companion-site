import 'dotenv/config';
import { db } from './index.ts';
import {
  guides,
  handouts,
  irsCalendarMilestones,
  searchSynonyms,
  sitePrompts,
  siteSettings,
  taxParameters,
} from './schema.ts';

async function main() {
  console.log('Seeding 2027 primary-source law, court watch, and tax-to-benefits records...');

  // 1. Add 3 authoritative 2027 guides grounded in enacted statutes, regulations, court dockets & oversight reports
  const newGuides = [
    {
      slug: 'taxpayer-assistance-and-service-act-hr-11373',
      title: 'Taxpayer Assistance and Service Act (H.R. 11373): What changes and when',
      topicArea: 'tax-law-and-forms',
      taxYear: 2026,
      status: 'published',
      summary:
        'Effective-date breakdown of Title II of H.R. 11373 (signed December 28, 2026), separating protections that apply right now from milestones taking effect in June 2027, December 2027, 2028, and 2029.',
      shortAnswer:
        'Most filing-season workflow rules in H.R. 11373 phase in between June 2027 and January 2029, but three major protections apply right now: immediate Tax Court jurisdiction over credit bans (Sec. 2305(b)), the $100,000 Tax Court S-case threshold (Sec. 2312), and expanded Low Income Taxpayer Clinic funding (Sec. 2110, effective CY 2027).',
      scope:
        'Applies to VITA/TCE volunteers, site coordinators, LITC referrals, and individual filers asking how the Taxpayer Assistance and Service Act (Title II of H.R. 11373, 119th Congress, signed Dec. 28, 2026) affects 2026 returns filed in 2027 and future filing seasons.',
      sourceLine:
        'H.R. 11373 Title II (119th Cong., signed Dec. 28, 2026); White House Signing Statement (Dec. 30, 2026)',
      atYourSite:
        'Do not tell filers that the CNC EITC offset bypass, $0 installment-plan fee, or 3-day electronic mailbox rule applies today—those start December 28, 2027. Do refer filers facing an EITC/CTC/AOTC ban or Tax Court dispute to an LITC right away, because immediate Tax Court jurisdiction and the $100,000 S-case cap are already live.',
      optionsHeading: 'Effective-date timeline at a glance',
      options: [
        {
          title: 'Effective now (Dec. 28, 2026 / CY 2027)',
          bestFor: 'Filers facing an EITC/CTC/AOTC ban, Tax Court dispute under $100,000, or needing LITC legal help today.',
          whatToDo: 'Refer immediately to an LITC (Pub. 4134): Sec. 2305(b) (26 U.S.C. 6214(e)) grants immediate Tax Court credit-ban jurisdiction, Sec. 2312 (26 U.S.C. 7463) raises S-case disputes to $100,000, and Sec. 2110 expands CY 2027 LITC funding.',
          downside: 'Does not yet include the CNC EITC offset bypass or $0 installment-plan fee, which start Dec. 28, 2027.',
        },
        {
          title: 'June 26, 2027 milestone',
          bestFor: 'Taxpayers residing abroad with math-error notices and paid-preparer oversight inquiries.',
          whatToDo: 'Apply the 120-day abroad-only math-error abatement window (Sec. 2203, 26 U.S.C. 6213(b)(2)(A)); note paid-preparer PTIN suitability and <=18 hrs/yr CE (Sec. 2504) and the IRS EFIN validation plan (Sec. 2502).',
          downside: 'The 120-day math-error window applies only to taxpayers abroad, not domestic filers.',
        },
        {
          title: 'December 28, 2027 milestone',
          bestFor: 'Low-income filers with IRS tax debt, collection hardship, credit-ban audits, or refund delays.',
          whatToDo: 'Watch for CNC EITC tax-debt offset bypass (Sec. 2106), $0 installment fee at <=250% FPL (Sec. 2107), hardship PPIA/OIC/CNC disclosures (Sec. 2108), written supervisory sign-off on credit bans (Sec. 2112), $100K Tax Court refund suits (Sec. 2310), 12-month refund clock (Sec. 2603), 3-business-day e-mailbox rule (Sec. 2802), and 45-day third-party contact notice (Sec. 2803).',
          downside: 'Not in effect for Tax Year 2026 returns filed during the spring 2027 season.',
        },
        {
          title: '2028–2029 IRS digital & e-file rules',
          bestFor: 'Site coordinators planning future-season e-file integrity, transcripts, and Form 1099 timing.',
          whatToDo: 'Track Jan. 1, 2028 paper OCR (Sec. 2101) and IRS web/mobile return/refund/suspension tracker (Sec. 2103, 26 U.S.C. 6103, no public API); June/Dec. 2028 real-time EFIN validation & software pre-submission block (Sec. 2502); Dec. 28, 2028 public wait-time tool & API (Sec. 2102); Jan. 1, 2029 Online Account archive/upload (Sec. 2105); Jan. 31, 2029 e-filed 1099 deadline (Sec. 2905).',
          downside: 'Multi-year rollout means legacy IRS transcript and phone workflows remain in place throughout 2027.',
        },
      ],
      sections: [
        {
          heading: 'What volunteers should tell filers in the 2027 filing season',
          blocks: [
            {
              kind: 'paragraph',
              text: 'H.R. 11373 passed the House 355-9 on December 14, 2026, passed the Senate by unanimous consent on December 16, 2026, and was signed on December 28, 2026. Because different sections take effect on staggered statutory dates, always verify whether a provision applies to Tax Year 2026 returns filed in early 2027 before citing it to a taxpayer.',
            },
            {
              kind: 'steps',
              items: [
                'Credit bans (EITC, CTC, AOTC): Under Sec. 2305(b) (26 U.S.C. 6214(e)), Tax Court jurisdiction over credit bans is immediate. Refer affected filers to a Low Income Taxpayer Clinic (Pub. 4134). Written supervisory sign-off on credit bans (Sec. 2112) begins after December 28, 2027.',
                'Tax Court small-case disputes: Under Sec. 2312 (26 U.S.C. 7463), the streamlined Tax Court S-case threshold rises to $100,000 after December 28, 2026.',
                'Low-income collection relief: Hardship options (CNC, PPIA, OIC) already exist today, but the statutory CNC EITC tax-debt offset bypass (Sec. 2106), $0 installment fee at or below 250% FPL (Sec. 2107), and mandatory hardship disclosure program (Sec. 2108) take effect after December 28, 2027.',
                'Paid preparer accountability: Volunteers remain unpaid and certified under VITA/TCE rules, while paid preparers face new PTIN suitability and continuing education rules starting June 26, 2027 (Sec. 2504) and $1,000 base due-diligence penalties plus 100% refund-misappropriation penalties (Sec. 2503).',
              ],
            },
          ],
        },
        {
          heading: 'IRS digital tools and privacy boundaries in Title II',
          blocks: [
            {
              kind: 'bullets',
              items: [
                'Return, refund, and suspension tracker (Sec. 2103): Required on IRS web and mobile by January 1, 2028 for individuals (January 1, 2030 for businesses). Strictly governed by 26 U.S.C. 6103 with no public API.',
                'Phone wait-time tool (Sec. 2102): Public wait-time dashboard and public API take effect after December 28, 2028; Sec. 2104 sets a 5-minute callback Sense of Congress.',
                'Online Account upgrades (Sec. 2105): Archive access, notice upload, paid-preparer multi-account access (26 U.S.C. 7701(a)(36)), and mandatory pre-launch user focus groups take effect January 1, 2029.',
              ],
            },
          ],
        },
      ],
      sources: [
        {
          label: 'H.R. 11373 Enrolled Bill (119th Congress, Title II)',
          url: 'https://www.congress.gov/bill/119th-congress/house-bill/11373/text',
          why: 'Enrolled statutory text for Title II, Taxpayer Assistance and Service Act, signed December 28, 2026.',
        },
        {
          label: 'IRS Publication 4134 — Low Income Taxpayer Clinic List',
          url: 'https://www.irs.gov/pub/irs-pdf/p4134.pdf',
          why: 'Directory for referring filers with credit bans, Tax Court petitions, or collection disputes.',
        },
      ],
      referencesList: ['H.R. 11373 Title II', '26 U.S.C. 6214(e)', '26 U.S.C. 7463', '26 U.S.C. 6402', 'Pub 4134'],
      starterSets: ['Cert exam and guide updates', 'New coordinator starter'],
      keywords: [
        'taxpayer assistance and service act',
        'hr 11373',
        'tasa',
        'credit ban',
        'tax court',
        's-case',
        '100000',
        'litc',
        'cnc',
        'eitc offset',
        'installment fee',
        'e-mailbox',
        'ptin',
        'efin',
        '1099 deadline',
      ],
      lastReviewedOn: '2027-01-01',
      nextReviewOn: '2027-06-26',
    },
    {
      slug: 'refund-asset-shield-benefits-and-consent-rules',
      title: 'Tax refunds, public benefits (SNAP & Medicaid), and taxpayer consent rules',
      topicArea: 'itin-caa-and-immigrant-support',
      taxYear: 2026,
      status: 'published',
      summary:
        'How 26 U.S.C. 6409 shields federal tax refunds from benefits resource tests for 12 months, accurate 2027 Medicaid and SNAP status for referrals, and strict 26 U.S.C. 6103 / 7216 unbundled consent rules.',
      shortAnswer:
        'Under 26 U.S.C. 6409, federal tax refunds do not count as income or countable assets for 12 months from receipt across federal and federally assisted programs (including SNAP, Medicaid, and SSI)—and Final Rule T.D. 10064 expressly confirms that protection remains unchanged.',
      scope:
        'For VITA/TCE volunteers, greeters, and site coordinators answering common filer questions about whether filing taxes or receiving EITC/CTC refunds harms SNAP, Medicaid, or SSI, and managing compliant warm-handoff benefits referrals.',
      sourceLine:
        '26 U.S.C. 6409; T.D. 10064 (91 FR 85193); 26 U.S.C. 6103(c)-(d) & 7216; P.L. 119-21 Sec. 71119; H.R. 11270; Taylor v. Kennedy, Jr. (D. Md. Dec. 28, 2026)',
      atYourSite:
        'Never tell a taxpayer to skip a refundable credit to stay under a SNAP or Medicaid asset cap—give them the 12-month refund shield sheet instead. Never bundle benefits-navigation data sharing into tax preparation intake; any disclosure of tax return information requires separate, unbundled written consent under 26 U.S.C. 7216 and 26 CFR 301.7216-3.',
      optionsHeading: 'Four facts to keep straight in 2027',
      options: [
        {
          title: '12-Month Refund Asset Shield (26 U.S.C. 6409)',
          bestFor: 'Filers asking whether an EITC, CTC, or federal tax refund will disqualify them from SNAP, Medicaid, or SSI.',
          whatToDo: 'Hand out the 12-month refund protection sheet: federal refunds do not count as income or countable resources for 12 months from receipt (confirmed unchanged in T.D. 10064 at 91 FR 85193).',
          downside: 'Applies to federal tax refunds; state tax refunds follow state benefit rules and unspent money after 12 months can count as a resource.',
        },
        {
          title: 'Medicaid community engagement (Jan. 1, 2027)',
          bestFor: 'Medicaid expansion adults worried about new 2027 community-engagement or medical-frailty requirements.',
          whatToDo: 'Share accurate dates: P.L. 119-21 Sec. 71119 takes effect Jan. 1, 2027 with CMS state hold-harmless through June 30, 2027, and Taylor v. Kennedy, Jr. (D. Md., Dec. 28, 2026) vacated four CMS medical-frailty restrictions.',
          downside: 'State implementation timelines vary; refer filers to a trained local Medicaid navigator for individualized exemption screening.',
        },
        {
          title: 'SNAP status & rulemaking (2027–2029)',
          bestFor: 'SNAP households concerned by December 2026 headlines about SNAP verification or state error-rate penalties.',
          whatToDo: 'Clarify that the Farm Bill (H.R. 11270) delayed state cost-sharing to Oct. 1, 2029, New York v. Rollins extends H.R. 1 hold-harmless through April 2, 2027, and the Dec. 23 SNAP EO sets 90-day (March 23) and 180-day (June 21) proposed rule deadlines with no immediate eligibility cutoff.',
          downside: 'Proposed federal rules could still change documentation rules after notice-and-comment later in 2027.',
        },
        {
          title: 'Unbundled consent & warm handoffs (26 U.S.C. 7216)',
          bestFor: 'Site coordinators building tax-to-benefits referral partnerships.',
          whatToDo: 'Keep benefits data-sharing consent strictly separate and optional (26 CFR 301.7216-3; 26 U.S.C. 6103(c)), and pair referrals with live warm-handoff navigation rather than passive check-the-box forms.',
          downside: 'Warm handoffs require partner coordination, though RCT evidence shows they triple SNAP enrollment (6% control vs. 11% info-only vs. 18% assisted).',
        },
      ],
      sections: [
        {
          heading: 'What to tell a filer worried about losing benefits',
          blocks: [
            {
              kind: 'steps',
              items: [
                'Confirm the 12-month federal protection: Federal tax refunds do not count as income in the month received and do not count as a resource for 12 months from receipt under 26 U.S.C. 6409.',
                'Encourage keeping a copy of the IRS refund deposit record or Form 1040 summary so the filer can document the refund amount and receipt date if a caseworker asks.',
                'Do not give individualized SNAP or Medicaid eligibility determinations at your VITA/TCE site; offer a warm handoff to a trained local benefits navigator or legal aid office.',
                'Clarify that news about the December 23, 2026 SNAP Executive Order starts a federal rulemaking timeline (March 23 and June 21, 2027)—it does not immediately cut off existing SNAP benefits.',
              ],
            },
          ],
        },
        {
          heading: 'Site coordinator checklist for compliant tax-to-benefits referrals',
          blocks: [
            {
              kind: 'bullets',
              items: [
                'Keep tax preparation completely unconditional: never require a filer to sign a 26 U.S.C. 7216 disclosure consent as a condition of free VITA/TCE return preparation.',
                'Use standalone, plain-language consent forms that name the exact recipient, exact data shared, and duration, following 26 CFR 301.7216-3 and IRS Pub. 4299.',
                'Prefer live warm handoffs (on-site navigator or scheduled assisted call) over passive flyer drops or asynchronous checkboxes, which empirical evaluations show rarely convert to enrollment.',
              ],
            },
          ],
        },
      ],
      sources: [
        {
          label: '26 U.S.C. 6409 — Refunds disregarded in administration of federal programs',
          url: 'https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title26-section6409&num=0&edition=prelim',
          why: 'Establishes the permanent 12-month federal income and resource exclusion for federal tax refunds.',
        },
        {
          label: 'Final Rule T.D. 10064 (91 FR 85190, Dec. 23, 2026)',
          url: 'https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the',
          why: 'Confirms at 91 FR 85193 that 26 U.S.C. 6409 refund asset protection remains unchanged.',
        },
        {
          label: '26 CFR 301.7216-3 — Disclosure or use permitted only with taxpayer consent',
          url: 'https://www.ecfr.gov/current/title-26/chapter-I/subchapter-F/part-301/section-301.7216-3',
          why: 'Sets mandatory unbundled consent requirements for sharing tax return data with third parties.',
        },
      ],
      referencesList: ['26 U.S.C. 6409', '26 U.S.C. 7216', '26 U.S.C. 6103', 'T.D. 10064', 'P.L. 119-21', 'H.R. 11270'],
      starterSets: ['New coordinator starter', 'State tax law'],
      keywords: [
        '6409',
        'refund asset shield',
        'snap',
        'medicaid',
        'ssi',
        'benefits',
        'public benefits',
        '7216',
        '6103',
        'consent',
        'taylor v kennedy',
        'medical frailty',
        'hold harmless',
        'farm bill',
        'hr 11270',
      ],
      lastReviewedOn: '2027-01-01',
      nextReviewOn: '2027-04-02',
    },
    {
      slug: 'litc-tas-and-identity-theft-escalation-benchmarks',
      title: 'When to escalate to TAS (Form 911) or an LITC (Pub. 4134)',
      topicArea: 'notices-transcripts-and-litc',
      taxYear: 2026,
      status: 'published',
      summary:
        'Evidence-based escalation triggers for identity theft backlogs (582-day IDTVA average), EITC audits and credit bans, and hardship collection cases using Form 911 and LITC referrals.',
      shortAnswer:
        'Do not wait passively on stalled identity-theft cases or refundable credit exams. With IRS identity-theft victim resolution averaging 582 days (TIGTA 2026-100-050), escalate financial-hardship or stalled cases via Form 911 to the Taxpayer Advocate Service and refer any EITC audit, credit ban, or Tax Court notice immediately to a Low Income Taxpayer Clinic (Pub. 4134).',
      scope:
        'For VITA/TCE quality reviewers, site coordinators, and preparers encountering unresolved IRS letters, identity theft holds, EITC correspondence exams, credit bans, or tax debt hardship.',
      sourceLine:
        'TIGTA 2026-100-050 (Sept. 21, 2026); GAO-24-106126; TIGTA 2025-308-020; H.R. 11373 Secs. 2110, 2112, 2305(b), 2312; IRS Form 911 & Pub. 4134',
      atYourSite:
        'VITA/TCE sites cannot represent taxpayers before IRS Exam, Appeals, or Tax Court. Your job is to spot the statutory deadline on the notice, help the taxpayer gather documentation, and hand off cleanly to TAS (Form 911) or a local LITC (Pub. 4134).',
      optionsHeading: 'Escalation paths by issue',
      options: [
        {
          title: 'Identity theft & stalled refunds (Form 911 -> TAS)',
          bestFor: 'Filers stuck in IRS Identity Theft Victim Assistance (IDTVA) delays averaging 582 days (TIGTA 2026-100-050).',
          whatToDo: 'Help the taxpayer document financial hardship or systemic delay and file Form 911 with the Taxpayer Advocate Service rather than waiting silently.',
          downside: 'TAS prioritizes hardship and systemic delays; filers still need to keep copies of Form 14039 and identity verification notices.',
        },
        {
          title: 'EITC correspondence audits & credit bans (Pub. 4134 -> LITC)',
          bestFor: 'Filers receiving CP75/CP75A, credit-ban notices, or Statutory Notices of Deficiency.',
          whatToDo: 'Refer immediately to a Low Income Taxpayer Clinic (Pub. 4134). Immediate Tax Court credit-ban jurisdiction (H.R. 11373 Sec. 2305(b)) and the $100,000 S-case limit (Sec. 2312) apply today.',
          downside: 'Statutory 90-day Tax Court petition deadlines cannot be extended—do not wait for informal IRS phone callbacks.',
        },
        {
          title: 'Collection hardship: CNC, PPIA, OIC (LITC / TAS)',
          bestFor: 'Taxpayers who owe tax they cannot pay without sacrificing basic housing, food, or medical needs.',
          whatToDo: 'Refer to an LITC or TAS for Currently Not Collectible (CNC) status, Partial Payment Installment Agreement, or Offer in Compromise. Note CNC EITC offset bypass (Sec. 2106) and $0 installment fee at <=250% FPL (Sec. 2107) take effect after Dec. 28, 2027.',
          downside: 'Interest and some penalties continue accruing during CNC status; collection alternatives require documenting household income and expenses.',
        },
      ],
      sections: [
        {
          heading: 'Fast intake triage for IRS notices at your site',
          blocks: [
            {
              kind: 'steps',
              items: [
                'Check the notice code and response deadline first (30 days for most CP75/CP2000 letters; 90 days—never extendable—for a Statutory Notice of Deficiency).',
                'Check whether the filer needs an IP PIN or already submitted Form 14039; if an IDTVA case is causing hardship during the multi-hundred-day backlog, complete Form 911 for TAS.',
                'Look up the nearest Low Income Taxpayer Clinic in IRS Pub. 4134 and hand the filer the phone number, clinic name, and a checklist of documents to bring.',
                'Remind filers with Tax Court disputes under $100,000 that H.R. 11373 Sec. 2312 expanded the streamlined S-case limit to $100,000 after December 28, 2026.',
              ],
            },
          ],
        },
      ],
      sources: [
        {
          label: 'TIGTA Report 2026-100-050 — Identity Theft Case Resolution (Sept. 21, 2026)',
          url: 'https://www.tigta.gov/reports/audit/process-resolve-identity-theft-cases-long-costly-and-burdensome',
          why: 'Documents the 582-day IDTVA resolution average justifying prompt TAS Form 911 escalation for hardship cases.',
        },
        {
          label: 'GAO-24-106126 — IRS Audit Selection Processes for Refundable Credits',
          url: 'https://www.gao.gov/products/gao-24-106126',
          why: 'Documents EITC audit concentration and the importance of timely LITC representation.',
        },
        {
          label: 'IRS Form 911 — Request for Taxpayer Advocate Service Assistance',
          url: 'https://www.irs.gov/pub/irs-pdf/f911.pdf',
          why: 'Official request form for TAS hardship or systemic-delay intervention.',
        },
        {
          label: 'IRS Publication 4134 — Low Income Taxpayer Clinic List',
          url: 'https://www.irs.gov/pub/irs-pdf/p4134.pdf',
          why: 'Official directory of free or low-cost independent legal representation for qualifying taxpayers.',
        },
      ],
      referencesList: ['Form 911', 'Pub 4134', 'TIGTA 2026-100-050', 'GAO-24-106126', 'H.R. 11373 Sec. 2305(b)'],
      starterSets: ['New coordinator starter', 'Cert exam and guide updates'],
      keywords: [
        'tas',
        'form 911',
        'litc',
        'pub 4134',
        'identity theft',
        'idtva',
        '582 days',
        'eitc audit',
        'credit ban',
        'tax court',
        'hardship',
        'cnc',
        'oic',
      ],
      lastReviewedOn: '2027-01-01',
      nextReviewOn: '2027-12-28',
    },
  ];

  for (const g of newGuides) {
    await db
      .insert(guides)
      .values(g)
      .onConflictDoUpdate({
        target: guides.slug,
        set: {
          title: g.title,
          topicArea: g.topicArea,
          taxYear: g.taxYear,
          status: g.status,
          summary: g.summary,
          shortAnswer: g.shortAnswer,
          scope: g.scope,
          sourceLine: g.sourceLine,
          atYourSite: g.atYourSite,
          optionsHeading: g.optionsHeading,
          options: g.options,
          sections: g.sections,
          sources: g.sources,
          referencesList: g.referencesList,
          starterSets: g.starterSets,
          keywords: g.keywords,
          lastReviewedOn: g.lastReviewedOn,
          nextReviewOn: g.nextReviewOn,
        },
      });
  }

  // 2. Add printable Client Handout for 26 U.S.C. 6409 Refund Asset Shield
  await db
    .insert(handouts)
    .values({
      id: 'refund-asset-shield-6409-client-sheet',
      title: 'Will my tax refund affect SNAP, Medicaid, or SSI?',
      audience: 'client',
      summary:
        'One-page client handout explaining the 12-month federal tax refund exclusion under 26 U.S.C. 6409 and accurate 2027 SNAP and Medicaid timelines.',
      volunteerNote:
        'Give this sheet to any filer worried that claiming EITC, CTC, or a tax refund will put them over a SNAP, Medicaid, or SSI asset limit. Confirmed unchanged by T.D. 10064 (91 FR 85193).',
      intro:
        'Federal law protects your federal tax refund—including the Earned Income Tax Credit (EITC) and Child Tax Credit (CTC)—from hurting your public benefits.',
      sections: [
        {
          heading: 'Your 12-month federal protection (26 U.S.C. § 6409)',
          bullets: [
            'Your federal tax refund does NOT count as income when you receive it for SNAP, Medicaid, SSI, TANF, or federal housing programs.',
            'Any money you save from your federal tax refund does NOT count as an asset or resource for 12 full months from the date you receive it.',
            'Recent federal tax rules (including T.D. 10064) did NOT change this 12-month protection.',
          ],
        },
        {
          heading: 'Simple steps to protect your record',
          bullets: [
            'Keep a copy of your tax return summary and the bank statement or check stub showing the date and exact amount of your federal refund.',
            'If a benefits caseworker asks about a higher bank balance, show your refund deposit date and cite federal law 26 U.S.C. § 6409.',
            'Remember: state tax refunds follow your state’s own rules—ask a local benefits navigator if you have questions about a state refund.',
          ],
        },
        {
          heading: '2027 SNAP & Medicaid updates to know',
          bullets: [
            'SNAP: No immediate rule change cuts off SNAP from the Dec. 23, 2026 executive order—federal agencies must go through public rulemaking first (proposed rules due March 23 and June 21, 2027).',
            'Medicaid: New community-engagement rules start Jan. 1, 2027, but states have a federal hold-harmless window through June 30, 2027, and a federal court on Dec. 28, 2026 blocked four restrictions on medical-frailty exemptions.',
          ],
        },
      ],
      sources: [
        {
          label: '26 U.S.C. 6409 — Federal refund exclusion',
          url: 'https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title26-section6409&num=0&edition=prelim',
        },
        {
          label: 'T.D. 10064 (91 FR 85193)',
          url: 'https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the',
        },
      ],
      reviewedOn: '2027-01-01',
      sortOrder: 12,
    })
    .onConflictDoUpdate({
      target: handouts.id,
      set: {
        title: 'Will my tax refund affect SNAP, Medicaid, or SSI?',
        summary:
          'One-page client handout explaining the 12-month federal tax refund exclusion under 26 U.S.C. 6409 and accurate 2027 SNAP and Medicaid timelines.',
        reviewedOn: '2027-01-01',
      },
    });

  // 3. Add 2027 statutory, court-watch, and rulemaking milestones to irs_calendar_milestones
  const newMilestones = [
    {
      id: 'ty2026-lulac-1040-hearing',
      taxYear: 2026,
      title: 'LULAC v. IRS hearing on Form 1040 citizenship question',
      milestoneDate: '2027-01-04',
      dateDisplay: 'Jan 4, 2027',
      category: 'review',
      description:
        'Hearing in LULAC v. IRS (No. 1:26-cv-04317-RJL, D.D.C.) challenging the Form 1040 page-1 citizenship question; government response also due in Cambridge EOC v. IRS (D. Mass.).',
      sourceLabel: 'D.D.C. No. 1:26-cv-04317-RJL / D. Mass. No. 1:26-cv-15634-ADB',
      sourceUrl: 'https://www.courtlistener.com/docket/75565284/cambridge-economic-opportunity-committee-v-internal-revenue-service/',
      verifiedOn: '2027-01-01',
      sortOrder: 5,
      isActive: true,
    },
    {
      id: 'ty2026-prwora-stay-rulings',
      taxYear: 2026,
      title: 'PRWORA refundable-credit stay hearings (CTR & Cambridge EOC)',
      milestoneDate: '2027-01-13',
      dateDisplay: 'Jan 13–15, 2027',
      category: 'review',
      description:
        'Jan. 13 hearing in Center for Taxpayer Rights v. IRS (No. 1:26-cv-04508, D.D.C.) and Jan. 15 target stay ruling in Cambridge Economic Opportunity Committee v. IRS (No. 1:26-cv-15634-ADB, D. Mass.) on T.D. 10064.',
      sourceLabel: 'CTR v. IRS (D.D.C.) & Cambridge EOC v. IRS (D. Mass.)',
      sourceUrl: 'https://www.courtlistener.com/docket/75563620/center-for-taxpayer-rights-v-internal-revenue-service/',
      verifiedOn: '2027-01-01',
      sortOrder: 8,
      isActive: true,
    },
    {
      id: 'ty2026-td-10064-effective',
      taxYear: 2026,
      title: 'T.D. 10064 PRWORA refundable credits final rule effective date',
      milestoneDate: '2027-02-22',
      dateDisplay: 'Feb 22, 2027',
      category: 'refund_rule',
      description:
        'Scheduled effective date for Final Rule T.D. 10064 (91 FR 85190; 26 CFR 1.23-2, 1.24-3, 1.25A-7, 1.32-4) covering tax years ending on or after Dec. 23, 2026 unless paused by court order. Confirms 26 U.S.C. 6409 refund shield unchanged.',
      sourceLabel: 'T.D. 10064 (91 FR 85190)',
      sourceUrl: 'https://www.federalregister.gov/documents/2026/12/23/2026-26208/application-of-the-personal-responsibility-and-work-opportunity-reconciliation-act-of-1996-to-the',
      verifiedOn: '2027-01-01',
      sortOrder: 32,
      isActive: true,
    },
    {
      id: 'ty2026-hr11373-june-2027',
      taxYear: 2026,
      title: 'H.R. 11373 June milestone: PTIN CE, EFIN plan & abroad math-error window',
      milestoneDate: '2027-06-26',
      dateDisplay: 'Jun 26, 2027',
      category: 'review',
      description:
        'Taxpayer Assistance and Service Act Sec. 2203 (120-day abroad-only math-error abatement), Sec. 2504 (paid-preparer PTIN suitability & <=18 hrs/yr CE), and Sec. 2502 (IRS EFIN validation plan).',
      sourceLabel: 'H.R. 11373 Title II (119th Cong.)',
      sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/11373/text',
      verifiedOn: '2027-01-01',
      sortOrder: 45,
      isActive: true,
    },
    {
      id: 'ty2026-cms-medicaid-hold-harmless-ends',
      taxYear: 2026,
      title: 'CMS Medicaid community-engagement state hold-harmless window ends',
      milestoneDate: '2027-06-30',
      dateDisplay: 'Jun 30, 2027',
      category: 'support',
      description:
        'End of CMS November 13, 2026 state hold-harmless notice for Medicaid expansion adult community-engagement rules (P.L. 119-21 Sec. 71119), subject to the Dec. 28, 2026 Taylor v. Kennedy vacatur of four medical-frailty limits.',
      sourceLabel: 'CMS IFR (91 FR 33348) & Taylor v. Kennedy (D. Md.)',
      sourceUrl: 'https://www.federalregister.gov/d/2026-10256',
      verifiedOn: '2027-01-01',
      sortOrder: 46,
      isActive: true,
    },
    {
      id: 'ty2026-hr11373-dec-2027',
      taxYear: 2026,
      title: 'H.R. 11373 major taxpayer-rights effective date',
      milestoneDate: '2027-12-28',
      dateDisplay: 'Dec 28, 2027',
      category: 'refund_rule',
      description:
        'Takes effect: CNC EITC tax-debt offset bypass (Sec. 2106), $0 installment fee at <=250% FPL (Sec. 2107), hardship PPIA/OIC/CNC disclosures (Sec. 2108), written supervisory sign-off on credit bans (Sec. 2112), $100K Tax Court refund suits (Sec. 2310), 12-month refund clock (Sec. 2603), 3-business-day e-mailbox rule (Sec. 2802), and 45-day third-party contact notice (Sec. 2803).',
      sourceLabel: 'H.R. 11373 Title II (119th Cong.)',
      sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/11373/text',
      verifiedOn: '2027-01-01',
      sortOrder: 65,
      isActive: true,
    },
  ];

  for (const m of newMilestones) {
    await db
      .insert(irsCalendarMilestones)
      .values(m)
      .onConflictDoUpdate({
        target: irsCalendarMilestones.id,
        set: {
          title: m.title,
          milestoneDate: m.milestoneDate,
          dateDisplay: m.dateDisplay,
          category: m.category,
          description: m.description,
          sourceLabel: m.sourceLabel,
          sourceUrl: m.sourceUrl,
          verifiedOn: m.verifiedOn,
          sortOrder: m.sortOrder,
          isActive: m.isActive,
        },
      });
  }

  // 4. Add key 2027 statutory & taxpayer-rights parameters to tax_parameters
  const newParams = [
    {
      id: 'refund_asset_shield_months-US-FED-2026-active',
      parameterKey: 'refund_asset_shield_months',
      label: 'Federal tax refund exclusion from public-benefits resource limits',
      jurisdiction: 'US-FED',
      taxYear: 2026,
      effectiveFrom: '2026-01-01',
      effectiveTo: null,
      valueType: 'integer',
      valueNumeric: 12,
      valueText: '12 months from receipt',
      unit: 'months',
      authorityCitation: '26 U.S.C. 6409; confirmed unchanged by T.D. 10064 (91 FR 85193)',
      authorityUrl: 'https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title26-section6409&num=0&edition=prelim',
      status: 'active',
      verifiedOn: '2027-01-01',
      notes: 'Federal tax refunds are disregarded as income and countable resources for 12 months across federal and federally assisted programs (SNAP, Medicaid, SSI, TANF, housing).',
      topic: 'Taxpayer rights & benefits',
      sortOrder: 85,
    },
    {
      id: 'tax_court_s_case_limit-US-FED-2026-active',
      parameterKey: 'tax_court_s_case_limit',
      label: 'U.S. Tax Court streamlined S-case dispute threshold',
      jurisdiction: 'US-FED',
      taxYear: 2026,
      effectiveFrom: '2026-12-29',
      effectiveTo: null,
      valueType: 'currency',
      valueNumeric: 100000,
      valueText: '$100,000',
      unit: 'USD',
      authorityCitation: '26 U.S.C. 7463, amended by H.R. 11373 Sec. 2312 (signed Dec. 28, 2026)',
      authorityUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/11373/text',
      status: 'active',
      verifiedOn: '2027-01-01',
      notes: 'Applies after December 28, 2026, expanding simplified Tax Court small-case procedures to $100,000.',
      topic: 'Taxpayer rights & benefits',
      sortOrder: 86,
    },
    {
      id: 'installment_fee_waiver_fpl_threshold-US-FED-2027-active',
      parameterKey: 'installment_fee_waiver_fpl_threshold',
      label: 'IRS $0 installment agreement fee income cap (effective after Dec. 28, 2027)',
      jurisdiction: 'US-FED',
      taxYear: 2026,
      effectiveFrom: '2027-12-29',
      effectiveTo: null,
      valueType: 'percent',
      valueNumeric: 250,
      valueText: '250% FPL ($0 user fee)',
      unit: 'percent FPL',
      authorityCitation: '26 U.S.C. 6159(f)(2), amended by H.R. 11373 Sec. 2107',
      authorityUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/11373/text',
      status: 'active',
      verifiedOn: '2027-01-01',
      notes: 'Waives IRS installment agreement setup fees for taxpayers at or below 250% of the Federal Poverty Level after December 28, 2027.',
      topic: 'Taxpayer rights & benefits',
      sortOrder: 87,
    },
    {
      id: 'unauthorized_disclosure_min_damages-US-FED-2026-active',
      parameterKey: 'unauthorized_disclosure_min_damages',
      label: 'Minimum civil statutory damages for unauthorized taxpayer-data disclosure',
      jurisdiction: 'US-FED',
      taxYear: 2026,
      effectiveFrom: '2026-12-28',
      effectiveTo: null,
      valueType: 'currency',
      valueNumeric: 5000,
      valueText: '$5,000 minimum',
      unit: 'USD',
      authorityCitation: '26 U.S.C. 7431(c)(1)(A), amended by H.R. 11373 Sec. 2906',
      authorityUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/11373/text',
      status: 'active',
      verifiedOn: '2027-01-01',
      notes: 'Statutory floor raised by H.R. 11373 Sec. 2906 alongside 26 U.S.C. 7213(a) and 7213B protections.',
      topic: 'Taxpayer rights & benefits',
      sortOrder: 88,
    },
  ];

  for (const p of newParams) {
    await db
      .insert(taxParameters)
      .values(p)
      .onConflictDoUpdate({
        target: taxParameters.id,
        set: {
          label: p.label,
          valueNumeric: p.valueNumeric,
          valueText: p.valueText,
          authorityCitation: p.authorityCitation,
          authorityUrl: p.authorityUrl,
          verifiedOn: p.verifiedOn,
          notes: p.notes,
          topic: p.topic,
          sortOrder: p.sortOrder,
        },
      });
  }

  // 5. Store structured 2027 Law, Court Watch & Benefits Watch data in site_settings so the UI is 100% DB-driven
  const watchData = {
    asOf: '2027-01-01',
    courtWatch: [
      {
        id: 'ctr-v-irs',
        caseName: 'Center for Taxpayer Rights, et al. v. IRS',
        docket: 'No. 1:26-cv-04508 (D.D.C., Judge Trevor N. McFadden)',
        subject: 'T.D. 10064 PRWORA refundable tax credit restrictions',
        statusToday: 'No stay yet — T.D. 10064 stands until court orders otherwise',
        appliesToday: true,
        nextDate: 'Jan 13, 2027',
        nextAction: 'D.D.C. hearing on motion to stay / block rule (filed Dec. 22, 2026 on behalf of CTR and CASH Campaign of Maryland).',
        sourceLabel: 'D.D.C. Docket 1:26-cv-04508',
        sourceUrl: 'https://www.courtlistener.com/docket/75563620/center-for-taxpayer-rights-v-internal-revenue-service/',
      },
      {
        id: 'cambridge-v-irs',
        caseName: 'Cambridge Economic Opportunity Committee, et al. v. IRS',
        docket: 'No. 1:26-cv-15634-ADB (D. Mass., Judge Allison D. Burroughs)',
        subject: 'T.D. 10064 PRWORA refundable tax credit restrictions',
        statusToday: 'Briefing active — stay ruling requested by Jan. 15, 2027',
        appliesToday: true,
        nextDate: 'Jan 4 / Jan 8 / Jan 15, 2027',
        nextAction: 'Government response due Jan. 4; reply due Jan. 8; plaintiffs requested a stay ruling by Jan. 15, 2027 ahead of Feb. 22 effective date.',
        sourceLabel: 'D. Mass. Docket 1:26-cv-15634-ADB',
        sourceUrl: 'https://www.courtlistener.com/docket/75565284/cambridge-economic-opportunity-committee-v-internal-revenue-service/',
      },
      {
        id: 'lulac-v-irs',
        caseName: 'LULAC, et al. v. IRS',
        docket: 'No. 1:26-cv-04317-RJL (D.D.C.)',
        subject: 'Form 1040 page-1 citizenship question',
        statusToday: 'No injunction yet — hearing set Jan. 4, 2027',
        appliesToday: true,
        nextDate: 'Jan 4, 2027',
        nextAction: 'Hearing on challenge to Form 1040 page-1 citizenship question (filed Dec. 9, 2026). Check before filing season opens.',
        sourceLabel: 'D.D.C. Docket 1:26-cv-04317-RJL',
        sourceUrl: 'https://www.irs.gov/pub/irs-dft/f1040--dft.pdf',
      },
      {
        id: 'taylor-v-kennedy',
        caseName: 'Taylor v. Kennedy, Jr.',
        docket: 'No. GLR-26-3705 (D. Md., Chief Judge George L. Russell III)',
        subject: 'CMS Medicaid community-engagement medical-frailty limits',
        statusToday: 'Four CMS medical-frailty restrictions VACATED (Dec. 28, 2026)',
        appliesToday: false,
        nextDate: 'Jun 30, 2027',
        nextAction: 'Order Doc. 90 vacated the extra impairment test, 5-year SUD recovery exclusion, 12-month claims lookback cap, and Jan. 1, 2028 self-attestation cap. CMS state hold-harmless runs through June 30, 2027.',
        sourceLabel: 'D. Md. Order Doc. 90 (Dec. 28, 2026)',
        sourceUrl: 'https://www.federalregister.gov/d/2026-10256',
      },
      {
        id: 'ny-v-rollins',
        caseName: 'New York v. Rollins & Dec. 23, 2026 SNAP EO',
        docket: 'D. Or. (Sept. 17, 2026) & White House SNAP Verification EO',
        subject: 'SNAP H.R. 1 hold-harmless and verification rulemaking',
        statusToday: 'No immediate eligibility change prior to rulemaking',
        appliesToday: false,
        nextDate: 'Mar 23 / Apr 2 / Jun 21, 2027',
        nextAction: 'Rollins hold-harmless runs through Apr. 2, 2027; Farm Bill (H.R. 11270) delayed state error-rate cost-sharing to Oct. 1, 2029; Dec. 23 EO sets 90-day (Mar. 23) and 180-day (Jun. 21) proposed rule deadlines.',
        sourceLabel: 'H.R. 11270 & White House Fact Sheet (Dec. 23, 2026)',
        sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/11270/text',
      },
    ],
    hr11373Timeline: [
      {
        phase: 'Active now (Dec. 28, 2026 / CY 2027)',
        status: 'active',
        items: [
          { cite: 'Sec. 2305(b) · 26 U.S.C. 6214(e)', title: 'Immediate Tax Court jurisdiction over refundable credit bans', note: 'Filers facing an EITC, CTC, or AOTC ban can seek immediate Tax Court review.' },
          { cite: 'Sec. 2312 · 26 U.S.C. 7463', title: '$100,000 Tax Court S-case threshold', note: 'Doubles simplified small-case Tax Court limit after Dec. 28, 2026.' },
          { cite: 'Sec. 2110 · 26 U.S.C. 7526(c)', title: 'LITC funding cap repeal & 25% match floor', note: 'Effective CY 2027 to expand free legal representation for low-income taxpayers.' },
          { cite: 'Sec. 2906 · 26 U.S.C. 7431(c)(1)(A)', title: '$5,000 minimum civil statutory damages', note: 'Strengthens statutory remedies for unauthorized tax-data disclosure alongside 26 U.S.C. 7213(a) and 7213B.' },
        ],
      },
      {
        phase: 'June 26, 2027',
        status: 'upcoming',
        items: [
          { cite: 'Sec. 2203 · 26 U.S.C. 6213(b)(2)(A)', title: '120-day abroad-only math-error abatement', note: 'Extends abatement request window for taxpayers residing outside the United States.' },
          { cite: 'Sec. 2504 · 26 U.S.C. 6109(a)(4), (e)', title: 'Paid-preparer PTIN suitability & ≤18 hrs/yr CE', note: 'Applies to paid preparers; VITA/TCE volunteers continue under IRS Link & Learn certification.' },
          { cite: 'Sec. 2502', title: 'IRS EFIN validation plan due', note: 'First milestone toward real-time EFIN verification and pre-submission software blocking.' },
        ],
      },
      {
        phase: 'December 28, 2027',
        status: 'upcoming',
        items: [
          { cite: 'Sec. 2106 · 26 U.S.C. 6402(a)(2)-(3)', title: 'CNC EITC tax-debt offset bypass', note: 'Protects EITC refunds from federal tax-debt offset for Currently Not Collectible accounts.' },
          { cite: 'Sec. 2107 · 26 U.S.C. 6159(f)(2)', title: '$0 installment agreement fee at ≤250% FPL', note: 'Eliminates setup fee for qualifying low-income payment plans.' },
          { cite: 'Sec. 2108', title: 'Hardship PPIA / OIC / CNC disclosure program', note: 'Requires clear IRS notice of hardship collection options.' },
          { cite: 'Sec. 2112 · 26 U.S.C. 6751(b), (d)', title: 'Written supervisory sign-off on credit bans', note: 'Requires individualized written managerial approval before imposing EITC/CTC/AOTC bans.' },
          { cite: 'Sec. 2310 · 26 U.S.C. 7442(b)', title: '$100,000 Tax Court refund-suit jurisdiction', note: 'Allows refund suits up to $100,000 in Tax Court without prepayment barriers.' },
          { cite: 'Sec. 2603 · 26 U.S.C. 6402(l)', title: '12-month refund-claim clock', note: 'Sets statutory timeframe on refund claim processing.' },
          { cite: 'Sec. 2802 & 2803 · 26 U.S.C. 7502 / 7602', title: '3-business-day e-mailbox rule & 45-day third-party contact notice', note: 'Modernizes timely electronic submission and third-party contact notice protections.' },
        ],
      },
      {
        phase: '2028–2029 IRS Modernization & E-File Integrity',
        status: 'planned',
        items: [
          { cite: 'Sec. 2101 & 2103 (Jan. 1, 2028)', title: 'Paper OCR & IRS return/refund/suspension tracker', note: 'Web & mobile tracker for individuals by Jan. 1, 2028 (business Jan. 1, 2030); governed by 26 U.S.C. 6103 with no public API.' },
          { cite: 'Sec. 2502 (Jun. 28 & Dec. 28, 2028)', title: 'EFIN pre-acceptance cure, $250 penalty & real-time software block', note: 'Pre-acceptance cure & penalties June 28, 2028; real-time EFIN validation & pre-submission block Dec. 28, 2028.' },
          { cite: 'Sec. 2102 (After Dec. 28, 2028)', title: 'Public phone wait-time tool & public API', note: 'Companion to Sec. 2104 Sense of Congress for 5-minute callback target.' },
          { cite: 'Sec. 2105 (Jan. 1, 2029) & Sec. 2905 (Jan. 31, 2029)', title: 'Online Account archive/upload & Jan. 31 e-filed 1099 deadline', note: 'Includes mandatory pre-launch focus groups for Online Account and Jan. 31 e-filed 1099 deadline starting TY 2028.' },
        ],
      },
    ],
    oversightBenchmarks: [
      {
        metric: '582 days',
        label: 'Average IRS IDTVA identity-theft case resolution time',
        source: 'TIGTA 2026-100-050 (Sept. 21, 2026)',
        action: 'Escalate hardship cases promptly with Form 911 to TAS.',
      },
      {
        metric: '78%',
        label: 'Share of estimated racial audit disparity driven by EITC exams',
        source: 'GAO-24-106126 (May 21, 2024)',
        action: 'Refer CP75/CP75A and credit-ban notices immediately to an LITC (Pub. 4134).',
      },
      {
        metric: '12 months',
        label: 'Federal tax refund exclusion from SNAP, Medicaid & SSI resource caps',
        source: '26 U.S.C. 6409 · T.D. 10064 (91 FR 85193)',
        action: 'Hand filers the 12-month refund shield sheet so they keep earned credits.',
      },
      {
        metric: '6% -> 18%',
        label: 'SNAP enrollment rate: passive info vs. live assisted navigation',
        source: 'Finkelstein & Notowidigdo (QJE 2019); MD Easy Enrollment',
        action: 'Use unbundled 26 U.S.C. 7216 consent with warm-handoff navigation.',
      },
    ],
  };

  await db
    .insert(siteSettings)
    .values({
      settingKey: 'law_watch_2027_json',
      valueText: JSON.stringify(watchData),
      description: 'Structured 2027 statutory timeline, active court dockets, and oversight benchmarks.',
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.settingKey,
      set: {
        valueText: JSON.stringify(watchData),
        description: 'Structured 2027 statutory timeline, active court dockets, and oversight benchmarks.',
        updatedAt: new Date(),
      },
    });

  // Update site tagline & prompts cleanly
  await db
    .insert(siteSettings)
    .values({
      settingKey: 'site_tagline',
      valueText: 'IRS-cited field reference for VITA & TCE volunteers',
      description: 'Short editorial subtitle for the site.',
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: siteSettings.settingKey,
      set: {
        valueText: 'IRS-cited field reference for VITA & TCE volunteers',
        updatedAt: new Date(),
      },
    });

  // Add helpful search synonyms for the new 2027 laws & benefits bridge
  const newSynonyms = [
    { phrase: 'hr 11373', means: ['taxpayer assistance and service act', 'credit ban', 'tax court', 'installment fee', 'litc'] },
    { phrase: 'tasa', means: ['taxpayer assistance and service act', 'hr 11373', 'effective date'] },
    { phrase: 'refund shield', means: ['6409', 'snap', 'medicaid', 'ssi', 'asset limit', 'public benefits'] },
    { phrase: '6409', means: ['refund asset shield', '12 months', 'snap', 'medicaid', 'public benefits'] },
    { phrase: '7216', means: ['consent', 'unbundled', 'benefits referral', 'privacy', '6103'] },
    { phrase: 'taylor v kennedy', means: ['medicaid', 'medical frailty', 'community engagement', 'hold harmless'] },
    { phrase: 'idtva', means: ['identity theft', '582 days', 'form 911', 'tas', 'taxpayer advocate'] },
  ];

  for (const syn of newSynonyms) {
    await db
      .insert(searchSynonyms)
      .values(syn)
      .onConflictDoUpdate({
        target: searchSynonyms.phrase,
        set: { means: syn.means },
      });
  }

  // Add assistant starter prompt for H.R. 11373 / 6409
  await db
    .insert(sitePrompts)
    .values({
      id: 'assistant-hr11373-6409',
      placement: 'assistant_starter',
      label: 'Does a tax refund count against SNAP or Medicaid, and what in H.R. 11373 applies today?',
      href: '/law-watch/',
      iconName: 'Scale',
      sortOrder: 4,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: sitePrompts.id,
      set: {
        label: 'Does a tax refund count against SNAP or Medicaid, and what in H.R. 11373 applies today?',
        href: '/law-watch/',
        sortOrder: 4,
        isActive: true,
      },
    });

  console.log('2027 primary-source law, court watch, and tax-to-benefits records synced cleanly.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Failed seeding 2027 dossier records:', err);
  process.exit(1);
});
