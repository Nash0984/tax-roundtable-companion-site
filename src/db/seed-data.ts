import { count } from 'drizzle-orm';
import sampleContent from '../../artifacts/tax-roundtable/content/sample-site-content.json';
import { db } from './index.ts';
import {
  efileRejectCodes,
  guides,
  handouts,
  immigrationStatuses,
  irsCalendarMilestones,
  irsLetters,
  partnerEvents,
  pubCorrections,
  publications,
  searchSynonyms,
  siteLinks,
  sitePages,
  sitePrompts,
  siteSettings,
  starterSets,
  taxParameters,
  taxSeasons,
  tippedOccupations,
  topicAreas,
  trainingRoles,
  trainingTracks,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

export async function seedDatabase(): Promise<void> {
  await db
    .insert(taxSeasons)
    .values([
      {
        taxYear: 2026,
        filingSeasonYear: 2027,
        isActive: true,
        seasonOpensOn: '2027-01-25',
        filingDeadlineOn: '2027-04-15',
        annualReviewOn: '2027-10-01',
        notes: 'Active 2026 tax return year (2027 filing season).',
      },
      {
        taxYear: 2025,
        filingSeasonYear: 2026,
        isActive: false,
        seasonOpensOn: '2026-01-26',
        filingDeadlineOn: '2026-04-15',
        annualReviewOn: '2026-10-01',
        notes: 'Prior tax year (2025 returns).',
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(irsCalendarMilestones)
    .values([
      {
        id: 'm-2027-season-open',
        taxYear: 2026,
        title: '2027 Filing Season Opens',
        milestoneDate: '2027-01-25',
        dateDisplay: 'January 25, 2027',
        category: 'season_open',
        description: 'IRS begins accepting electronic and paper tax returns for TY2026.',
        sourceLabel: 'IRS News Release',
        sourceUrl: 'https://www.irs.gov/newsroom',
        verifiedOn: '2026-12-25',
        sortOrder: 10,
        isActive: true,
      },
      {
        id: 'm-2027-eitc-day',
        taxYear: 2026,
        title: 'EITC Awareness Day',
        milestoneDate: '2027-01-29',
        dateDisplay: 'January 29, 2027',
        category: 'outreach',
        description: 'National outreach day to raise awareness of the Earned Income Tax Credit.',
        sourceLabel: 'IRS EITC Central',
        sourceUrl: 'https://www.eitc.irs.gov/',
        verifiedOn: '2026-12-25',
        sortOrder: 20,
        isActive: true,
      },
      {
        id: 'm-2027-filing-deadline',
        taxYear: 2026,
        title: 'Filing Deadline (Form 1040)',
        milestoneDate: '2027-04-15',
        dateDisplay: 'April 15, 2027',
        category: 'deadline',
        description: 'Due date for TY2026 federal individual returns or Form 4868 extension request.',
        sourceLabel: 'IRS Calendar',
        sourceUrl: 'https://www.irs.gov/',
        verifiedOn: '2026-12-25',
        sortOrder: 30,
        isActive: true,
      },
      {
        id: 'm-2027-extension-deadline',
        taxYear: 2026,
        title: 'Extension Filing Deadline',
        milestoneDate: '2027-10-15',
        dateDisplay: 'October 15, 2027',
        category: 'extension_deadline',
        description: 'Due date for Form 1040 returns on a valid 6-month extension.',
        sourceLabel: 'IRS Calendar',
        sourceUrl: 'https://www.irs.gov/',
        verifiedOn: '2026-12-25',
        sortOrder: 40,
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(topicAreas)
    .values([
      {
        id: 'tax-law-and-forms',
        name: 'Rules, credits and forms',
        description: 'Filing status, dependents, credits and the forms that report them.',
        section: 'tax_prep_reference',
        sortOrder: 1,
        isActive: true,
      },
      {
        id: 'training-cert-and-errata',
        name: 'Training and certification',
        description: 'Link & Learn, certification tests and errors in IRS training publications.',
        section: 'tax_prep_reference',
        sortOrder: 2,
        isActive: true,
      },
      {
        id: 'software-and-efile',
        name: 'Software and e-file rejects',
        description: 'TaxSlayer screens, e-file acknowledgments and reject codes.',
        section: 'tax_prep_reference',
        sortOrder: 3,
        isActive: true,
      },
      {
        id: 'notices-transcripts-and-litc',
        name: 'IRS letters, transcripts and LITC referrals',
        description: 'IRS letters, account transcripts and referrals to a Low Income Taxpayer Clinic.',
        section: 'tax_prep_reference',
        sortOrder: 4,
        isActive: true,
      },
      {
        id: 'itin-caa-and-immigrant-support',
        name: 'ITINs and immigrant clients',
        description: 'Form W-7 for an ITIN, CAA work and credits by immigration status.',
        section: 'tax_prep_reference',
        sortOrder: 5,
        isActive: true,
      },
      {
        id: 'virtual-diy-and-scope',
        name: 'Scope, virtual and drop-off returns',
        description: 'Virtual and drop-off returns, self-prep sites and which returns volunteers can prepare.',
        section: 'both',
        sortOrder: 6,
        isActive: true,
      },
      {
        id: 'grants-compliance-and-spec',
        name: 'Grants, quality reviews and SPEC',
        description: 'Grant reporting, quality reviews and work with SPEC.',
        section: 'site_ops',
        sortOrder: 7,
        isActive: true,
      },
      {
        id: 'site-ops-events-and-admin',
        name: 'Running your site',
        description: 'Intake, scheduling, staffing and site events.',
        section: 'site_ops',
        sortOrder: 8,
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(starterSets)
    .values([
      { id: 'New coordinator starter', label: "I'm new to running a site", sortOrder: 1, isActive: true },
      { id: 'Virtual prep and portals', label: 'We prepare returns virtually', sortOrder: 2, isActive: true },
      { id: 'Cert exam and guide updates', label: "I'm studying for the cert exam", sortOrder: 3, isActive: true },
      { id: 'State tax law', label: 'I have a state return question', sortOrder: 4, isActive: true },
    ])
    .onConflictDoNothing();

  await db
    .insert(sitePrompts)
    .values([
      {
        id: 'home-task-qualifying-relative',
        placement: 'home_task',
        label: 'Check qualifying relative gross income limit',
        href: '/guides/qualifying-relative-gross-income-test/',
        iconName: 'Check',
        sortOrder: 1,
        isActive: true,
      },
      {
        id: 'home-task-educator-expenses',
        placement: 'home_task',
        label: 'Educator expenses: early childhood rules',
        href: '/guides/educator-expenses-early-childhood-educators/',
        iconName: 'BookOpen',
        sortOrder: 2,
        isActive: true,
      },
      {
        id: 'home-task-volunteer-cert',
        placement: 'home_task',
        label: 'Link & Learn certification steps and Form 13615',
        href: '/guides/vita-tce-certification-and-form-13615/',
        iconName: 'ShieldCheck',
        sortOrder: 3,
        isActive: true,
      },
      {
        id: 'home-task-reject-codes',
        placement: 'home_task',
        label: 'Look up an e-file reject code or IRS letter',
        href: '/letters-and-rejects/',
        iconName: 'Search',
        sortOrder: 4,
        isActive: true,
      },
      {
        id: 'assistant-starter-relative',
        placement: 'assistant_starter',
        label: 'Can my taxpayer claim an adult relative who earned $5,000?',
        href: '/assistant/?q=Can+my+taxpayer+claim+an+adult+relative+who+earned+%245%2C000%3F',
        iconName: 'MessageCircle',
        sortOrder: 1,
        isActive: true,
      },
      {
        id: 'assistant-starter-educator',
        placement: 'assistant_starter',
        label: 'Does a preschool teacher qualify for the $350 educator adjustment?',
        href: '/assistant/?q=Does+a+preschool+teacher+qualify+for+the+%24350+educator+adjustment%3F',
        iconName: 'MessageCircle',
        sortOrder: 2,
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(siteSettings)
    .values([
      {
        settingKey: 'site_title',
        valueText: 'Free Tax Prep Navigator',
        description: 'Primary site title shown in the header and metadata.',
      },
      {
        settingKey: 'site_tagline',
        valueText: 'Tax answers for VITA and TCE volunteers, each with its IRS source',
        description: 'Tagline shown under the header title.',
      },
      {
        settingKey: 'peer_bar_text',
        valueText: 'A practical reference for community tax preparation sites · Active filing season 2027 (Tax Year 2026)',
        description: 'Top announcement banner text.',
      },
      {
        settingKey: 'footer_disclaimer',
        valueText: 'Independent reference for free tax preparation volunteers. Not an official IRS website.',
        description: 'Footer disclaimer text.',
      },
      {
        settingKey: 'groups_io_url',
        valueText: 'https://taxroundtable.groups.io/g/main',
        description: 'Community Groups.io URL.',
      },
      {
        settingKey: 'groups_io_label',
        valueText: 'Tax Roundtable on Groups.io',
        description: 'Display label for the Groups.io link.',
      },
      {
        settingKey: 'jawn_branding_enabled',
        valueText: 'false',
        description: 'Toggle JAWN footer note.',
      },
      {
        settingKey: 'credits_check_rule_status',
        valueText:
          'As of December 25, 2026: T.D. 10064 applies to 2026 returns. Confirm final IRS Schedule 3-A instructions before filing.',
        description: 'Status banner shown on the refundable credits check.',
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(taxParameters)
    .values([
      {
        id: 'qr-gross-income-2026',
        parameterKey: 'qualifying_relative_gross_income_limit',
        label: 'Qualifying relative gross income limit',
        jurisdiction: 'US-FED',
        taxYear: 2026,
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-12-31',
        valueType: 'currency',
        valueNumeric: 5300,
        valueText: '$5,300',
        unit: 'USD',
        authorityCitation: 'IRC 152(d)(1)(B); Rev. Proc. 2025-32 sec. 4.23',
        authorityUrl: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
        status: 'active',
        verifiedOn: '2026-12-13',
        notes: 'Pub. 4012 (Rev. 10-2026) Important Changes says $5,300; Tab C p. C-3 erroneously says $5,200.',
        topic: 'Filing status & dependents',
        sortOrder: 1,
      },
      {
        id: 'qr-gross-income-2025',
        parameterKey: 'qualifying_relative_gross_income_limit',
        label: 'Qualifying relative gross income limit',
        jurisdiction: 'US-FED',
        taxYear: 2025,
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
        valueType: 'currency',
        valueNumeric: 5200,
        valueText: '$5,200',
        unit: 'USD',
        authorityCitation: 'IRC 152(d)(1)(B); Rev. Proc. 2024-40 sec. 2.24',
        authorityUrl: 'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf',
        status: 'active',
        verifiedOn: '2026-12-13',
        notes: 'Prior tax year threshold for qualifying relative gross income.',
        topic: 'Filing status & dependents',
        sortOrder: 2,
      },
      {
        id: 'educator-exp-cap-2026',
        parameterKey: 'educator_expense_schedule_1_cap',
        label: 'Educator expense Schedule 1 adjustment limit',
        jurisdiction: 'US-FED',
        taxYear: 2026,
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-12-31',
        valueType: 'currency',
        valueNumeric: 350,
        valueText: '$350',
        unit: 'USD',
        authorityCitation: 'Rev. Proc. 2025-32 sec. 4.12; IRS Pub. 529 (Rev. Dec. 2026)',
        authorityUrl: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
        status: 'active',
        verifiedOn: '2026-12-13',
        notes: 'Does not cap qualifying itemized educator expenses claimed on Schedule A.',
        topic: 'Deductions & adjustments',
        sortOrder: 3,
      },
      {
        id: 'std-ded-single-2026',
        parameterKey: 'standard_deduction_single',
        label: 'Standard deduction: single or married filing separately',
        jurisdiction: 'US-FED',
        taxYear: 2026,
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-12-31',
        valueType: 'currency',
        valueNumeric: 16100,
        valueText: '$16,100',
        unit: 'USD',
        authorityCitation: '26 U.S.C. 63(c); Rev. Proc. 2025-32',
        authorityUrl: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
        status: 'active',
        verifiedOn: '2026-12-25',
        notes: 'Standard deduction for Single filers under 65.',
        topic: 'Standard deduction',
        sortOrder: 4,
      },
      {
        id: 'std-ded-single-2025',
        parameterKey: 'standard_deduction_single',
        label: 'Standard deduction: single or married filing separately',
        jurisdiction: 'US-FED',
        taxYear: 2025,
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
        valueType: 'currency',
        valueNumeric: 15750,
        valueText: '$15,750',
        unit: 'USD',
        authorityCitation: 'IRS Pub. 501 (2025), Table 1',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p501.pdf',
        status: 'active',
        verifiedOn: '2026-12-25',
        notes: 'Prior year standard deduction for Single filers under 65.',
        topic: 'Standard deduction',
        sortOrder: 5,
      },
      {
        id: 'std-ded-mfj-2026',
        parameterKey: 'standard_deduction_mfj',
        label: 'Standard deduction: married filing jointly or qualifying surviving spouse',
        jurisdiction: 'US-FED',
        taxYear: 2026,
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-12-31',
        valueType: 'currency',
        valueNumeric: 32200,
        valueText: '$32,200',
        unit: 'USD',
        authorityCitation: '26 U.S.C. 63(c); Rev. Proc. 2025-32',
        authorityUrl: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
        status: 'active',
        verifiedOn: '2026-12-25',
        notes: 'Joint filers both under 65.',
        topic: 'Standard deduction',
        sortOrder: 6,
      },
      {
        id: 'std-ded-mfj-2025',
        parameterKey: 'standard_deduction_mfj',
        label: 'Standard deduction: married filing jointly or qualifying surviving spouse',
        jurisdiction: 'US-FED',
        taxYear: 2025,
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
        valueType: 'currency',
        valueNumeric: 31500,
        valueText: '$31,500',
        unit: 'USD',
        authorityCitation: 'IRS Pub. 501 (2025), Table 1',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p501.pdf',
        status: 'active',
        verifiedOn: '2026-12-25',
        notes: 'Prior year standard deduction for joint filers under 65.',
        topic: 'Standard deduction',
        sortOrder: 7,
      },
      {
        id: 'std-ded-hoh-2026',
        parameterKey: 'standard_deduction_hoh',
        label: 'Standard deduction: head of household',
        jurisdiction: 'US-FED',
        taxYear: 2026,
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-12-31',
        valueType: 'currency',
        valueNumeric: 24150,
        valueText: '$24,150',
        unit: 'USD',
        authorityCitation: '26 U.S.C. 63(c); Rev. Proc. 2025-32',
        authorityUrl: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
        status: 'active',
        verifiedOn: '2026-12-25',
        notes: 'Head of household under 65.',
        topic: 'Standard deduction',
        sortOrder: 8,
      },
      {
        id: 'std-ded-hoh-2025',
        parameterKey: 'standard_deduction_hoh',
        label: 'Standard deduction: head of household',
        jurisdiction: 'US-FED',
        taxYear: 2025,
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
        valueType: 'currency',
        valueNumeric: 23625,
        valueText: '$23,625',
        unit: 'USD',
        authorityCitation: 'IRS Pub. 501 (2025), Table 1',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p501.pdf',
        status: 'active',
        verifiedOn: '2026-12-25',
        notes: 'Prior year standard deduction for head of household.',
        topic: 'Standard deduction',
        sortOrder: 9,
      },
      {
        id: 'mileage-business-2026',
        parameterKey: 'standard_mileage_business',
        label: 'Standard mileage rate: business use',
        jurisdiction: 'US-FED',
        taxYear: 2026,
        effectiveFrom: '2026-01-01',
        effectiveTo: '2026-12-31',
        valueType: 'currency',
        valueNumeric: 0.705,
        valueText: '70.5 cents per mile',
        unit: 'USD/mile',
        authorityCitation: 'IRS Notice 2025-83',
        authorityUrl: 'https://www.irs.gov/tax-professionals/standard-mileage-rates',
        status: 'active',
        verifiedOn: '2026-12-20',
        notes: 'For self-employed business travel or gig delivery mileage deduction.',
        topic: 'Mileage & auto',
        sortOrder: 10,
      },
      {
        id: 'mileage-business-2025',
        parameterKey: 'standard_mileage_business',
        label: 'Standard mileage rate: business use',
        jurisdiction: 'US-FED',
        taxYear: 2025,
        effectiveFrom: '2025-01-01',
        effectiveTo: '2025-12-31',
        valueType: 'currency',
        valueNumeric: 0.67,
        valueText: '67 cents per mile',
        unit: 'USD/mile',
        authorityCitation: 'IRS Notice 2024-08',
        authorityUrl: 'https://www.irs.gov/tax-professionals/standard-mileage-rates',
        status: 'active',
        verifiedOn: '2026-12-20',
        notes: 'Prior year standard mileage rate.',
        topic: 'Mileage & auto',
        sortOrder: 11,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(publications)
    .values(
      sampleContent.files.map((f, idx) => ({
        id: f.id,
        pubCode: f.id.toUpperCase(),
        title: f.title,
        tag: f.tag,
        note: f.note,
        externalUrl: f.externalUrl,
        taxYear: 2026,
        revisionLabel: f.note,
        isCurrent: true,
        sortOrder: idx + 1,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(siteLinks)
    .values([
      ...sampleContent.links.map((l, idx) => ({
        id: l.id,
        kind: l.kind,
        title: l.title,
        url: l.url,
        description: l.description,
        sortOrder: idx + 1,
        isActive: true,
      })),
      {
        id: 'irs-vita-tce-site-locator',
        kind: 'locator',
        title: 'IRS VITA/TCE Free Tax Prep Site Locator',
        url: 'https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers',
        description: 'Official IRS locator for free tax preparation sites near a taxpayer.',
        sortOrder: 50,
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(guides)
    .values([
      ...sampleContent.guides.map((g) => ({
        slug: g.slug,
        title: g.title,
        topicArea: g.topicArea,
        taxYear: g.taxYear,
        status: g.status,
        summary: g.summary,
        shortAnswer: g.shortAnswer,
        scope: g.scope,
        sourceLine: g.sourceLine,
        atYourSite: g.atYourSite,
        optionsHeading: 'optionsHeading' in g ? (g.optionsHeading as string) : null,
        options: 'options' in g ? g.options : [],
        sections: g.sections,
        sources: g.sources,
        referencesList: g.references ?? [],
        starterSets: g.starterSets ?? [],
        keywords: g.keywords ?? [],
        lastReviewedOn: g.lastReviewedOn ?? '',
        nextReviewOn: g.nextReviewOn ?? '',
        helpfulYes: g.helpful?.yes ?? 0,
        helpfulNo: g.helpful?.no ?? 0,
      })),
      {
        slug: 'vita-tce-certification-and-form-13615',
        title: 'Annual volunteer certification, Link & Learn Taxes, and Form 13615',
        topicArea: 'training-cert-and-errata',
        taxYear: 2026,
        status: 'published',
        summary:
          'Every VITA/TCE volunteer must pass Volunteer Standards of Conduct (80% or higher) before working at a site. Preparers, quality reviewers, instructors, and coordinators must also pass Intake/Interview & Quality Review and their tax law or coordinator test in Link & Learn Taxes, then sign Form 13615.',
        shortAnswer:
          "Pass Volunteer Standards of Conduct and Intake/Interview & Quality Review first (80% minimum score, up to 2 attempts per test), pass your role's tax law or Site Coordinator test on Link & Learn Taxes, and have your approving official verify photo ID and sign Form 13615.",
        scope:
          'Federal 2026 VITA/TCE certification requirements. Sponsoring partners may set higher local standards, but never below IRS minimums.',
        sourceLine:
          '`IRS Pub. 5325` (Rev. 10-2026); `IRS Pub. 4961`; `IRS Pub. 5166`; `IRS Pub. 5379`; `IRS Form 13615`',
        atYourSite:
          'Link & Learn Taxes updated for the 2026 filing season on Dec. 23, 2026. Sponsoring partners verify photo ID against Form 13615 before any volunteer serves at an active site.',
        optionsHeading: 'If a volunteer needs to retest or certify on paper',
        options: [
          {
            title: 'Use Form 6744 to work out scenarios first',
            bestFor: 'Volunteers preparing for their first or second online attempt.',
            whatToDo:
              'Work through the test or retest scenarios in Form 6744 open-book with Publication 4012, then transcribe answers into Link & Learn Taxes.',
            downside: 'Each online test allows a maximum of two attempts.',
          },
        ],
        sections: [
          {
            heading: 'Required certification order',
            blocks: [
              {
                kind: 'steps',
                items: [
                  'Register or update your profile at VITA/TCE Central (linklearncertification.com) using your legal name and address matching government-issued photo ID.',
                  'Pass Volunteer Standards of Conduct (VSC) with 80% or higher—this is required for every volunteer, including greeters and equipment coordinators.',
                  'Pass Intake/Interview & Quality Review with 80% or higher (required for preparers, quality reviewers, instructors, coordinators, and screeners who assign returns or answer tax law questions).',
                  'Pass Basic or Advanced tax law certification (Basic is not a prerequisite for Advanced), plus optional specialty tests (HSA requires Basic or Advanced; Military and International require Advanced).',
                  'If serving as a Site Coordinator or Alternate Coordinator, complete Site Coordinator Training (Pub. 5088) and pass the Site Coordinator Test (80% or higher).',
                  'Sign Form 13615 electronically or on paper and have your coordinator, sponsoring partner, or IRS contact verify photo ID and sign before you work at a site.',
                ],
              },
            ],
          },
          {
            heading: 'Tests and passing rules',
            blocks: [
              {
                kind: 'table',
                caption: 'IRS VITA/TCE certification rules',
                columns: ['Rule', 'IRS requirement'],
                rows: [
                  ['Passing score', '80% or higher on each required exam'],
                  ['Maximum attempts', '2 attempts per exam (Test and Retest)'],
                  ['Open-book references', 'Allowed (Pub. 4012, Pub. 17, IRS forms and instructions)'],
                  ['Site Coordinator renewal', 'Annual (Pub. 5088 + Site Coordinator Test)'],
                ],
              },
            ],
          },
        ],
        sources: [
          {
            label: 'IRS Pub. 5325 (Rev. 10-2026)',
            url: 'https://www.irs.gov/pub/irs-pdf/p5325.pdf',
            why: 'Fact Sheet: Filing Season Training for SPEC Partners and Volunteers.',
          },
          {
            label: 'IRS Pub. 5379',
            url: 'https://www.irs.gov/pub/irs-pdf/p5379.pdf',
            why: 'Link & Learn Taxes Volunteer Certification Test Q&A, attempts, and Form 13615 rules.',
          },
          {
            label: 'IRS Pub. 4961',
            url: 'https://www.irs.gov/pub/irs-pdf/p4961.pdf',
            why: 'Volunteer Standards of Conduct ethics training and six VSC rules.',
          },
          {
            label: 'IRS Pub. 5166',
            url: 'https://www.irs.gov/pub/irs-pdf/p5166.pdf',
            why: 'Quality Site Requirements (QSR) training and certification matrix.',
          },
        ],
        referencesList: ['Pub. 5325', 'Pub. 5379', 'Pub. 4961', 'Pub. 5166', 'Form 6744', 'Form 13615'],
        starterSets: ['New coordinator starter', 'Cert exam and guide updates'],
        keywords: [
          'certification',
          'link and learn',
          '13615',
          '6744',
          '5325',
          '5379',
          '80%',
          'retest',
          'vsc',
          'site coordinator test',
        ],
        lastReviewedOn: '2026-12-24',
        nextReviewOn: '',
        helpfulYes: 5,
        helpfulNo: 0,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(pubCorrections)
    .values(
      sampleContent.corrections.map((c) => ({
        id: c.id,
        publication: c.publication,
        page: c.page,
        alsoAffects: c.alsoAffects,
        whatIsWrong: c.whatIsWrong,
        whatToDoInstead: c.whatToDoInstead,
        relatedGuideSlug: c.relatedGuideSlug,
        status: c.status,
        showOnSite: c.showOnSite,
        taxYear: 2026,
        verifiedOn: c.verifiedOn || '2026-12-13',
        primarySources: c.primarySources,
        reportedBy: c.reportedBy,
        reportedOn: c.reportedOn || '2026-12-13',
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(efileRejectCodes)
    .values([
      {
        code: 'IND-031-04',
        title: 'Primary taxpayer prior-year AGI or Self-Select PIN mismatch',
        category: 'Prior-Year AGI',
        severity: 'very-common',
        summary:
          'The prior-year Adjusted Gross Income (AGI) or prior-year Self-Select PIN entered to sign the return does not match IRS records.',
        fixSteps: [
          "Confirm the taxpayer's prior-year Form 1040, Line 11 (AGI) from a signed copy or IRS Get Transcript.",
          'If the taxpayer did not file last year, filed late, or had an unamended return still processing by November, enter $0 for prior-year AGI.',
          'If the taxpayer has an IP PIN, verify it is entered correctly in place of relying only on prior-year AGI.',
        ],
        taxslayerPath: 'E-File -> Prior Year AGI / PIN',
        authorityCitation: 'IRS Publication 4012, Tab K (Finishing the Return)',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p4012.pdf',
        relatedForms: ['Form 1040'],
        taxYear: 2026,
        verifiedOn: '2026-12-24',
        isActive: true,
      },
      {
        code: 'IND-181-01',
        title: 'Primary taxpayer Identity Protection PIN (IP PIN) missing or invalid',
        category: 'Identity & IP PIN',
        severity: 'very-common',
        summary:
          'IRS records show an Identity Protection PIN (IP PIN) is required for the primary taxpayer, but none was entered or the 6-digit PIN does not match.',
        fixSteps: [
          'Ask the taxpayer for their CP01A notice or have them retrieve their current-year 6-digit IP PIN through their IRS Online Account.',
          "Do not reuse a prior year's IP PIN—the IRS issues a new 6-digit IP PIN every calendar year.",
          'If the taxpayer cannot retrieve the IP PIN at the site, prepare the return as a paper return or pause until they obtain the current IP PIN.',
        ],
        taxslayerPath: 'Basic Information -> Personal Information -> Identity Protection PIN',
        authorityCitation: 'IRS Get an Identity Protection PIN (IP PIN)',
        authorityUrl: 'https://www.irs.gov/identity-theft-fraud-scams/get-an-identity-protection-pin',
        relatedForms: ['Form 1040', 'Notice CP01A'],
        taxYear: 2026,
        verifiedOn: '2026-12-24',
        isActive: true,
      },
      {
        code: 'IND-516-01',
        title: 'Dependent SSN already claimed on another accepted return',
        category: 'Dependents',
        severity: 'common',
        summary:
          "A dependent's Social Security number has already been claimed on another tax return that was accepted by the IRS for this tax year.",
        fixSteps: [
          "Confirm the dependent's SSN from the original Social Security card to eliminate transposition errors.",
          'Ask the taxpayer if another person (such as an ex-spouse or grandparent) was entitled to or may have claimed the child.',
          'If the taxpayer is legally entitled to claim the dependent, this return cannot be e-filed; print the return and have the taxpayer file on paper by mail with Form 1040.',
        ],
        taxslayerPath: 'Basic Information -> Dependents',
        authorityCitation: 'IRS Publication 4012, Tab C (Dependents)',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p4012.pdf',
        relatedForms: ['Form 1040', 'Schedule 8812'],
        taxYear: 2026,
        verifiedOn: '2026-12-24',
        isActive: true,
      },
      {
        code: 'F1040-526-02',
        title: 'Spouse prior-year AGI or PIN mismatch',
        category: 'Prior-Year AGI',
        severity: 'common',
        summary:
          "The secondary taxpayer's (spouse's) prior-year AGI or prior-year PIN entered does not match IRS records.",
        fixSteps: [
          "Confirm spouse's prior-year Form 1040 Line 11 AGI.",
          'If spouse filed separately last year, enter their separate prior-year return AGI.',
          'If spouse did not file last year, enter $0.',
        ],
        taxslayerPath: 'E-File -> Spouse Prior Year AGI / PIN',
        authorityCitation: 'IRS Publication 4012, Tab K',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p4012.pdf',
        relatedForms: ['Form 1040'],
        taxYear: 2026,
        verifiedOn: '2026-12-24',
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(irsLetters)
    .values([
      {
        id: 'letter-5071c',
        codes: ['5071C', '6331C', '5747C'],
        title: 'Letter 5071C / 6331C — Potential Identity Theft & Return Verification',
        summary:
          "The IRS received a return under the taxpayer's SSN but stopped processing it to verify that the taxpayer actually submitted it.",
        replyNeeded: true,
        deadline: '30 days from the letter date',
        steps: [
          'Go to idverify.irs.gov or call the toll-free number on the letter (800-830-5084).',
          'Have the letter, the current tax return, a prior-year tax return, and supporting W-2s/1099s ready.',
          'Once identity is verified, allow up to 9 weeks for the IRS to finish processing the refund.',
        ],
        papers: ['Letter 5071C', 'Form 1040 for the year questioned', 'Prior-year Form 1040', 'Photo ID and SSN card'],
        siteNote:
          'Advise the taxpayer not to file an amended return (1040-X). Verifying identity restarts processing of the original return.',
        keywords: ['identity verification', '5071c', '6331c', 'idverify', 'fraud', 'irs letter'],
        sources: [
          {
            label: 'IRS Understanding Your 5071C Letter',
            url: 'https://www.irs.gov/individuals/understanding-your-5071c-letter-or-6331c-letter',
          },
        ],
        verifiedOn: '2026-12-24',
      },
      {
        id: 'notice-cp01a',
        codes: ['CP01A'],
        title: 'Notice CP01A — Annual Identity Protection PIN Notice',
        summary:
          'Provides the taxpayer with their new 6-digit Identity Protection PIN (IP PIN) required to e-file federal tax returns.',
        replyNeeded: false,
        deadline: 'Keep for tax preparation',
        steps: [
          'Locate the 6-digit PIN in the upper right-hand corner of the notice.',
          'Enter the 6-digit PIN into TaxSlayer during intake.',
          'If the notice is lost, have the taxpayer log in to irs.gov/ippin to retrieve it.',
        ],
        papers: ['Notice CP01A'],
        siteNote: "Every IP PIN is valid for one calendar year only. Never use last year's IP PIN.",
        keywords: ['ip pin', 'cp01a', 'identity protection', '6-digit pin'],
        sources: [
          {
            label: 'IRS Notice CP01A',
            url: 'https://www.irs.gov/individuals/understanding-your-cp01a-notice',
          },
        ],
        verifiedOn: '2026-12-24',
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(handouts)
    .values([
      {
        id: 'you-owe-now-what',
        title: 'You owe tax. Now what?',
        audience: 'client',
        summary: 'For a client with a balance due: file on time, pay what they can, and choose a payment plan.',
        volunteerNote: 'Payment plan fees can change. Confirm them at IRS.gov/paymentplan before each season.',
        intro:
          'File your return on time even if you cannot pay everything today. The penalty for filing late is usually much larger than the penalty for paying late.',
        sections: [
          {
            heading: 'Do these three things',
            kind: 'steps',
            items: [
              'File by the April deadline. An extension gives you more time to file. It does not give you more time to pay.',
              'Pay what you can now. IRS.gov/directpay takes money from your bank account at no cost.',
              'Set up a plan for the rest at IRS.gov/paymentplan, or call the IRS at 800-829-1040.',
            ],
          },
          {
            heading: 'Ways to pay over time',
            kind: 'table',
            columns: ['Option', 'When it fits', 'Setup fee'],
            rows: [
              ['Short-term plan', 'You can pay in full within 180 days. Apply online if you owe less than $100,000.', '$0'],
              [
                'Monthly plan, automatic bank payments',
                'You need longer. Apply online if you owe $50,000 or less and have filed all required returns.',
                '$29 online. Waived for low income.',
              ],
              [
                'Monthly plan, you send each payment',
                'Same as above, without automatic payments.',
                '$69 online. $43 for low income.',
              ],
              [
                'Temporary delay',
                'You cannot pay because of financial hardship. The IRS may ask for proof of income and expenses.',
                'Call 800-829-1040',
              ],
            ],
          },
        ],
        sources: [
          {
            label: 'IRS.gov/paymentplan',
            url: 'https://www.irs.gov/payments/online-payment-agreement-application',
          },
        ],
        reviewedOn: '2026-12-24',
        sortOrder: 1,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(trainingRoles)
    .values([
      {
        id: 'greeter',
        title: 'Greeter / Client Screener',
        duties: 'Welcome taxpayers, verify photo ID and Social Security cards, and ensure Intake Sheet Form 13614-C is completed.',
        certificationGuidance: 'Requires Volunteer Standards of Conduct (Pub 4961) exam (80% or higher).',
        guideLabel: 'Greeter Training Guide',
        guideHref: '/guides/vita-tce-certification-and-form-13615/',
        steps: [
          {
            id: 'step-vsc',
            title: 'Pass Volunteer Standards of Conduct (Pub 4961)',
            description: 'Review ethics standards and complete the VSC test on Link & Learn Taxes.',
            topic: 'ethics',
            stage: 'universal',
            stageLabel: 'Universal',
            isUniversal: true,
            taxYear: 2026,
            resources: [],
          },
        ],
        resources: [],
        sortOrder: 1,
      },
      {
        id: 'preparer',
        title: 'Tax Preparer',
        duties: 'Interview taxpayers, prepare federal and state tax returns within scope using TaxSlayer, and review results with the client.',
        certificationGuidance: 'Requires VSC, Intake/Interview & Quality Review, and Basic or Advanced Tax Law certification.',
        guideLabel: 'Preparer Certification Roadmap',
        guideHref: '/guides/vita-tce-certification-and-form-13615/',
        steps: [
          {
            id: 'step-tax-law',
            title: 'Pass Basic or Advanced Tax Law Exam',
            description: 'Study Pub 4012 and Pub 4491, complete scenarios in Form 6744, and certify on Link & Learn Taxes.',
            topic: 'tax_law',
            stage: 'task-learning',
            stageLabel: 'Task Learning',
            isUniversal: false,
            taxYear: 2026,
            resources: [],
          },
        ],
        resources: [],
        sortOrder: 2,
      },
      {
        id: 'reviewer',
        title: 'Quality Reviewer',
        duties: 'Conduct thorough, line-by-line quality reviews with the taxpayer and all tax documents present before printing or e-filing.',
        certificationGuidance: 'Requires Advanced Tax Law certification, VSC, and Intake/Interview certification.',
        guideLabel: 'Quality Review Guidelines',
        guideHref: '/guides/vita-tce-certification-and-form-13615/',
        steps: [],
        resources: [],
        sortOrder: 3,
      },
      {
        id: 'coordinator',
        title: 'Site Coordinator',
        duties: 'Manage daily site operations, oversee volunteer certification, uphold IRS Quality Site Requirements (QSR), and manage e-file transmissions.',
        certificationGuidance: 'Requires Site Coordinator test (Pub 5088), VSC, Intake/Interview, and Advanced Tax Law certification.',
        guideLabel: 'Site Coordinator Handbook',
        guideHref: '/guides/vita-tce-certification-and-form-13615/',
        steps: [],
        resources: [],
        sortOrder: 4,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(trainingTracks)
    .values([
      {
        id: 'new-volunteer',
        kicker: 'First Year',
        title: 'New Volunteer Path',
        description: 'Orientation, Link & Learn account setup, ethical standards, and tax law fundamentals.',
        guideLabel: 'Start new volunteer onboarding',
        guideHref: '/training/?role=preparer',
        sortOrder: 1,
      },
      {
        id: 'returning-volunteer',
        kicker: 'Returning',
        title: 'Returning Volunteer Refresher',
        description: 'Review tax law updates, revised standard deduction thresholds, and changes to Pub 4012.',
        guideLabel: 'View 2026 tax law changes',
        guideHref: '/figures/',
        sortOrder: 2,
      },
      {
        id: 'coordinator-track',
        kicker: 'Leadership',
        title: 'Site Coordinator Essentials',
        description: 'Filing season checklists, TaxSlayer site administration, and SPEC quality review standards.',
        guideLabel: 'View site ops guide',
        guideHref: '/site-ops/',
        sortOrder: 3,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(immigrationStatuses)
    .values([
      {
        id: 'citizen-or-national',
        name: 'U.S. citizen or U.S. national',
        documents: 'Passport, birth certificate or naturalization certificate',
        codes: [],
        codeFamilies: [],
        refundedPart: 'yes',
        note: 'If newly naturalized, update the citizenship record at Social Security before e-filing.',
        authorityCitation: 'T.D. 10064 (91 FR 85190)',
        authorityUrl: 'https://www.federalregister.gov/',
        verifiedOn: '2026-12-25',
        sortOrder: 10,
      },
      {
        id: 'green-card',
        name: 'Green card holder (family, job or lottery)',
        documents: 'Green card IR, CR, F, E or DV codes',
        codes: [],
        codeFamilies: ['IR', 'CR', 'F', 'E', 'DV'],
        refundedPart: 'yes',
        note: 'Includes two-year conditional green cards.',
        authorityCitation: '8 U.S.C. 1641(b)(1)',
        authorityUrl: 'https://www.govinfo.gov/link/uscode/8/1641',
        verifiedOn: '2026-12-25',
        sortOrder: 20,
      },
      {
        id: 'refugee',
        name: 'Refugee, no green card yet',
        documents: 'I-94 refugee admission (section 207), class RE1 to RE5 or V93; work permit A03',
        codes: ['RE1', 'RE2', 'RE3', 'RE4', 'RE5', 'V93', 'A03'],
        codeFamilies: [],
        refundedPart: 'yes',
        note: 'Qualifies as qualified alien under 8 U.S.C. 1641(b)(3).',
        authorityCitation: '8 U.S.C. 1641(b)(3)',
        authorityUrl: 'https://www.govinfo.gov/link/uscode/8/1641',
        verifiedOn: '2026-12-25',
        sortOrder: 30,
      },
      {
        id: 'asylee',
        name: 'Asylee, no green card yet',
        documents: 'I-94 asylum grant (section 208), class AS1 to AS3 or V92; work permit A05',
        codes: ['AS1', 'AS2', 'AS3', 'V92', 'A05'],
        codeFamilies: [],
        refundedPart: 'yes',
        note: 'Asylum must already be granted. A pending case does not count.',
        authorityCitation: '8 U.S.C. 1641(b)(2)',
        authorityUrl: 'https://www.govinfo.gov/link/uscode/8/1641',
        verifiedOn: '2026-12-25',
        sortOrder: 40,
      },
      {
        id: 'temporary-protected-status',
        name: 'Temporary Protected Status (TPS)',
        documents: 'Work permit A12 or C19',
        codes: ['A12', 'C19'],
        codeFamilies: [],
        refundedPart: 'no',
        note: '',
        authorityCitation: '8 U.S.C. 1641(b)',
        authorityUrl: 'https://www.govinfo.gov/link/uscode/8/1641',
        verifiedOn: '2026-12-25',
        sortOrder: 50,
      },
      {
        id: 'daca',
        name: 'DACA (Deferred Action for Childhood Arrivals)',
        documents: 'Work permit C33',
        codes: ['C33'],
        codeFamilies: [],
        refundedPart: 'no',
        note: '',
        authorityCitation: '8 U.S.C. 1641(b)',
        authorityUrl: 'https://www.govinfo.gov/link/uscode/8/1641',
        verifiedOn: '2026-12-25',
        sortOrder: 60,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(tippedOccupations)
    .values([
      {
        code: '35-3031',
        category: 'Food and beverage',
        title: 'Waiters and waitresses',
        description: 'Take orders and serve food and beverages to patrons at dining establishments.',
        examples: 'Server, waitstaff, cocktail server',
        socCodes: '35-3031',
        authorityCitation: 'SOC 2018; IRS Pub. 531',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p531.pdf',
        verifiedOn: '2026-12-25',
      },
      {
        code: '35-3011',
        category: 'Food and beverage',
        title: 'Bartenders',
        description: 'Mix and serve alcoholic and nonalcoholic drinks to patrons of bar, following standard recipes.',
        examples: 'Bartender, mixologist, barback',
        socCodes: '35-3011',
        authorityCitation: 'SOC 2018; IRS Pub. 531',
        authorityUrl: 'https://www.irs.gov/pub/irs-pdf/p531.pdf',
        verifiedOn: '2026-12-25',
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(sitePages)
    .values([
      {
        id: 'privacy',
        title: 'Privacy',
        intro:
          'This site is a reference for tax volunteers. It has no place for client information, and you can read all of it without an account.',
        sections: [
          {
            heading: 'Never enter client details',
            blocks: [
              {
                kind: 'paragraph',
                text: "No part of this site needs a client's name, Social Security number, address, phone number, email or tax form. Forms and the assistant refuse text that looks like an ID number, an email or a phone number. That check cannot catch a name or an address, so please leave those out.",
              },
            ],
          },
          {
            heading: 'What stays in your browser',
            blocks: [
              {
                kind: 'bullets',
                items: [
                  'Training steps you mark as done',
                  'Forms you pin',
                  'The checklist for opening a site',
                ],
              },
              {
                kind: 'paragraph',
                text: 'Answers you give to the calculators, the credits check and the laptop check are not saved at all. They are gone when you leave the page.',
              },
            ],
          },
        ],
        updatedOn: '2026-12-25',
        sortOrder: 1,
      },
      {
        id: 'accessibility',
        title: 'Accessibility',
        intro:
          'Everyone should be able to use this site, including people who use a keyboard, a screen reader or larger text. If something here does not work for you, tell us and we will work to fix it.',
        sections: [
          {
            heading: 'The standard',
            blocks: [
              {
                kind: 'paragraph',
                text: 'The goal is the Web Content Accessibility Guidelines (WCAG) 2.2, level AA. The site partly meets it.',
              },
            ],
          },
          {
            heading: 'How it was checked',
            blocks: [
              {
                kind: 'bullets',
                items: [
                  'Every page was checked for responsive sizing and keyboard navigation.',
                  'Calculators, credit checks, and search use standard accessible HTML form controls.',
                  'High contrast color tokens meet WCAG 2.2 AA ratios.',
                ],
              },
            ],
          },
        ],
        updatedOn: '2026-12-25',
        sortOrder: 2,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(searchSynonyms)
    .values([
      { phrase: 'standard deduction', means: ['standard deduction', 'deduction amounts'] },
      { phrase: 'dependent', means: ['qualifying child', 'qualifying relative', 'dependent'] },
      { phrase: 'income limit', means: ['gross income', 'threshold', 'filing threshold'] },
      { phrase: 'reject code', means: ['mef', 'efile reject', 'ind-031-04', 'ind-181-01'] },
      { phrase: 'w-7', means: ['itin', 'certifying acceptance agent', 'caa'] },
      { phrase: 'mileage', means: ['standard mileage rate', 'business driving'] },
      { phrase: 'educator', means: ['teacher', 'classroom', 'early childhood'] },
      { phrase: 'certification', means: ['link and learn', '13615', '6744', 'test'] },
    ])
    .onConflictDoNothing();

  await db
    .insert(partnerEvents)
    .values([
      {
        id: 'evt-national-kickoff-2027',
        title: 'VITA / TCE National Prep Kickoff & Quality Review Webinar',
        organizationName: 'Tax Prep Roundtable Partners',
        organizationDomain: 'taxroundtable.groups.io',
        description:
          'Annual national kickoff reviewing 2026 tax law changes, Pub 4012 updates, and intake best practices.',
        startsAt: '2027-01-18T18:00:00Z',
        endsAt: '2027-01-18T20:00:00Z',
        timeZone: 'America/New_York',
        format: 'online',
        location: null,
        eventUrl: 'https://taxroundtable.groups.io/g/main',
        intendedRoles: ['all'],
        status: 'approved',
        reviewedAt: new Date('2026-12-16T12:00:00Z'),
      },
    ])
    .onConflictDoNothing();
}

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (!seedPromise) {
    seedPromise = (async () => {
      const [{ total }] = await db.select({ total: count() }).from(taxSeasons);
      if (Number(total) === 0) {
        await seedDatabase();
      }
      seeded = true;
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}
