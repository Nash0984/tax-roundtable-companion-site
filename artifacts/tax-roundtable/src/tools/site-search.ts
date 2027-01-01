import type { HandoutRecord, SiteBootstrapData, SiteTrainingData, TaxParameterRecord } from "@/lib/site-data";
import { plain } from "@/lib/site-data";
import { lookupEntries } from "@/tools/letter-and-reject-lookup";
import { SMALL_WORDS } from "@/tools/small-words";

/** In the order they are listed when results tie. */
export const SEARCH_GROUPS = [
  "Tax numbers",
  "IRS letters and e-file rejects",
  "Calculators and checks",
  "Tax prep guides",
  "Handouts to print",
  "Training",
  "Corrections to IRS publications",
  "IRS forms and publications",
  "Links",
] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

export interface SearchDocument {
  id: string;
  group: SearchGroup;
  title: string;
  summary: string;
  badge?: string;
  href: string;
  external?: boolean;
  taxYear?: number;
  /** Which tax number this is, for the tax numbers page. */
  numberKey?: string;
  /** Extra words that should count almost as much as the title. */
  keywords: string;
  /** Everything else that can match. */
  body: string;
}

export interface Synonym {
  phrase: string;
  means: string[];
}

export interface SearchHit extends SearchDocument {
  score: number;
  /** True when only some of the typed words match. */
  partial?: boolean;
}

const PAGES: Array<Pick<SearchDocument, "id" | "title" | "summary" | "href" | "keywords">> = [
  {
    id: "page-credits",
    title: "Refundable credits check",
    summary: "Who can claim each credit, by Social Security number and immigration status.",
    href: "/prwora/",
    keywords:
      "prwora schedule 3-a itin ssn immigration status qualified alien citizen child tax credit eitc american opportunity adoption asylum pending asylee refugee parole tps daca green card visa valid for work only with dhs authorization lawsuit court stay certify perjury",
  },
  {
    id: "page-scope",
    title: "Can this site prepare the return?",
    summary: "Free filing options that fit the person's income and forms.",
    href: "/tools/?tab=triage",
    keywords: "out of scope free file vita income limit triage direct file",
  },
  {
    id: "page-schedule-1a",
    title: "Tips, overtime, car loan and senior deductions",
    summary: "Works out the Schedule 1-A deductions, with the income limits.",
    href: "/tools/?tab=obbba",
    keywords: "schedule 1-a tips overtime car loan interest 65 or older senior deduction calculator",
  },
  {
    id: "page-tipped-jobs",
    title: "Tipped jobs lookup (TTOC)",
    summary: "Check the 71 IRS Treasury Tipped Occupation Codes for the Schedule 1-A qualified tips deduction.",
    href: "/tools/?tab=tipped-jobs",
    keywords:
      "ttoc tipped occupations qualified tips box 14b schedule 1-a bartender wait staff server hairstylist barber rideshare delivery td 10044 1.224-1",
  },
  {
    id: "page-w4-step3",
    title: "Form W-4 Step 3 Credits",
    summary: "Estimate Step 3 paycheck withholding credits using the current Form W-4 amounts.",
    href: "/tools/?tab=w4-step3",
    keywords: "w-4 w4 2027 step 3 credits worksheet withholding paycheck 2300 child tax credit",
  },
  {
    id: "page-vin",
    title: "Where was this car built?",
    summary: "Checks a VIN for the car loan interest deduction.",
    href: "/tools/?tab=vin",
    keywords: "vin vehicle car loan final assembly",
  },
  {
    id: "page-refund-deadline",
    title: "Is it too late to claim a refund?",
    summary: "The last day to file for an old refund, by tax year.",
    href: "/tools/?tab=refund-cutoff",
    keywords: "prior year old return refund deadline three years statute late",
  },
  {
    id: "page-presence",
    title: "Substantial presence test",
    summary: "Counts days in the United States to see if someone files as a resident.",
    href: "/tools/?tab=spt",
    keywords: "resident nonresident alien days 1040-nr visa",
  },
  {
    id: "page-530a",
    title: "530A accounts for children",
    summary: "Who can get the federal deposit, and Form 4547.",
    href: "/tools/?tab=530a",
    keywords: "530a 4547 child account $1,000 deposit",
  },
  {
    id: "page-dependent",
    title: "Can they claim a dependent?",
    summary: "Checks the qualifying child and qualifying relative tests, with the active year income limit.",
    href: "/tools/?tab=dependent",
    keywords:
      "dependent qualifying child qualifying relative gross income test support test form 8332 form 2120 multiple support tie breaker pub 501 pub 4012 tab c",
  },
  {
    id: "page-1099r",
    title: "Pension tax-free part (1099-R)",
    summary: "Simplified Method worksheet for qualified pensions and annuities, box 9b and Form 1040 line 5b.",
    href: "/tools/?tab=1099r",
    keywords:
      "1099-r 1099r pension annuity simplified method worksheet box 9b box 2b taxable amount tax-free recovery pub 575 notice 98-2 table 1 table 2",
  },
  {
    id: "page-site-ops",
    title: "Site opening and laptop privacy checks",
    summary: "Checklists for opening a tax site and for shared laptops.",
    href: "/site-ops/",
    keywords: "coordinator readiness privacy check laptop workstation 13715",
  },
  {
    id: "page-calendar",
    title: "IRS dates and training events",
    summary: "Filing deadlines, and events from partner programs.",
    href: "/calendar/",
    keywords: "deadline due date april extension calendar event",
  },
  {
    id: "page-taxpayer-resources",
    title: "LITC & TAS referrals",
    summary: "Offset Bypass Refund, Currently Not Collectible, Offer in Compromise, and Pub. 4134 clinic directory.",
    href: "/taxpayer-resources/",
    keywords: "litc tas taxpayer advocate pub 4134 form 911 offset bypass refund obr cnc offer in compromise oic 6 year compliance",
  },
  {
    id: "page-aca-payback",
    title: "ACA Form 1095-A payback cliff check",
    summary: "Checks household MAGI against the 400% FPL cliff and IRA or HSA mitigation options.",
    href: "/tools/?tab=aca-payback",
    keywords: "aca 1095-a 1095a 8962 aptc payback cliff fpl ira hsa marketplace",
  },
  {
    id: "page-gig-schedule-c",
    title: "Gig and rideshare Schedule C scope & mileage",
    summary: "Split-year business mileage calculator and VITA Schedule C out-of-scope check.",
    href: "/tools/?tab=gig-schedule-c",
    keywords: "gig rideshare uber lyft doordash schedule c mileage 1099-nec 1099-k 1099k expenses",
  },
  {
    id: "page-unbanked-refund",
    title: "Unbanked refund and Form 8888 router",
    summary: "Safe direct deposit, Bank On, prepaid card, and split-refund guidance with zero bank numbers.",
    href: "/tools/?tab=unbanked-refund",
    keywords: "unbanked bank on form 8888 split refund direct deposit cp53e",
  },
  {
    id: "page-intake-qr-slip",
    title: "Form 13614-C intake & QR slip",
    summary: "Generates certification tier, documents to verify, and Quality Review checkpoints.",
    href: "/tools/?tab=intake-qr-slip",
    keywords: "13614-c 13614c 8867 intake slip qr checkpoints certification",
  },
  {
    id: "page-qr-runner",
    title: "Form 6729-C Quality Review runner",
    summary: "Interactive 18-point Pub. 5838 / Form 6729-C quality review checklist with copyable note.",
    href: "/tools/?tab=qr-runner",
    keywords: "6729-c 6729c form 6729-c quality review qr checklist pub 5838 18 point",
  },
  {
    id: "page-filing-status",
    title: "Filing status decision tree",
    summary: "Determines Single, MFJ, MFS, Head of Household (including considered-unmarried), or QSS.",
    href: "/tools/?tab=filing-status",
    keywords: "filing status single mfj mfs hoh head of household qss considered unmarried nonresident alien spouse pub 501",
  },
  {
    id: "page-education-credits",
    title: "Education credits (AOTC vs. LLC) estimator",
    summary: "Compares Form 8863 American Opportunity and Lifetime Learning credits with phaseouts and SSN rules.",
    href: "/tools/?tab=education-credits",
    keywords: "form 8863 8863 1098-t 1098t aotc american opportunity llc lifetime learning education credit",
  },
  {
    id: "page-pre-queue-guard",
    title: "Before you e-file: EFIN, PTIN & Form 8879 check",
    summary: "Checks site EFIN, paid-preparer PTIN, client-owned bank accounts, and Form 8879 re-signing after quality review changes.",
    href: "/tools/?tab=pre-queue-guard",
    keywords: "efin ptin form 8879 8879 re-signature 6695 sec 2502 sec 2503 sec 2504 bank blocklist e-file",
  },
  {
    id: "page-balance-due-hardship",
    title: "Hardship & payment options (250% poverty guideline & OBR)",
    summary: "Checks 250% of the federal poverty guideline for fee waivers, CNC, OIC, and pre-file Form 911 Offset Bypass Refund warnings.",
    href: "/tools/?tab=balance-due-hardship",
    keywords: "250% fpl hardship ppia oic cnc installment agreement fee waiver form 13844 form 911 obr offset bypass refund sec 2106 sec 2107 sec 2108 balance due",
  },
  {
    id: "page-post-filing-flags",
    title: "IRS letter due dates & Tax Court flags",
    summary: "Checks paper IRS letter deadlines, Small Tax Case eligibility ($100,000 or less), and immediate 2- or 10-year credit ban review.",
    href: "/tools/?tab=post-filing-flags",
    keywords: "tax court s-case 100000 sec 2312 sec 2305 credit ban 2 year 10 year eitc ctc aotc math error 60 day 120 day 90 day notice deficiency cp3219a lt11",
  },
  {
    id: "page-ss-tax",
    title: "Social Security taxation (SSA-1099) estimator",
    summary: "Calculates provisional income and the taxable share of Social Security benefits (0%, 50%, 85%).",
    href: "/tools/?tab=ss-tax",
    keywords: "ssa-1099 ssa1099 social security taxable provisional income pub 915 line 6b",
  },
];

export function taxNumberDocuments(parameters: readonly TaxParameterRecord[]): SearchDocument[] {
  return parameters.map((item) => ({
    id: `number-${item.id}`,
    group: "Tax numbers",
    title: item.label,
    summary: plain(item.notes) || item.authorityCitation,
    badge: item.valueText,
    href: `/figures/?q=${encodeURIComponent(item.label)}`,
    taxYear: item.taxYear,
    numberKey: item.parameterKey,
    keywords: `${item.parameterKey.replace(/_/g, " ")} ${item.topic} ${item.taxYear}`,
    body: `${item.valueText} ${item.authorityCitation} ${item.notes}`,
  }));
}

export function buildSearchDocuments(
  data: SiteBootstrapData,
  handouts: HandoutRecord[] = [],
  training?: SiteTrainingData,
): SearchDocument[] {
  const steps = new Map(
    [
      ...(training?.trainingSteps ?? []).map((step) => ({ step, role: "Every volunteer" })),
      ...(training?.trainingRoles ?? []).flatMap((role) => role.steps.map((step) => ({ step, role: role.title }))),
    ].map((item) => [item.step.id, item]),
  );
  return [
    ...taxNumberDocuments(data.parameters),
    ...lookupEntries(data.letters, data.rejectCodes ?? []).map((entry) => ({
      id: `lookup-${entry.key}`,
      group: "IRS letters and e-file rejects" as const,
      title: `${entry.codes[0]}: ${entry.title}`,
      summary: entry.summary,
      badge: entry.tag,
      href: `/letters-and-rejects/?q=${encodeURIComponent(entry.codes[0]!)}`,
      keywords: `${entry.codes.join(" ")} ${entry.keywords.join(" ")}`,
      body: [entry.summary, entry.deadline, entry.siteNote, entry.where, ...entry.steps, ...entry.papers].join(" "),
    })),
    ...PAGES.map((page) => ({ ...page, group: "Calculators and checks" as const, body: page.summary })),
    ...data.guides.map((guide) => ({
      id: `guide-${guide.slug}`,
      group: "Tax prep guides" as const,
      title: plain(guide.title),
      summary: plain(guide.summary || guide.shortAnswer),
      badge: String(guide.taxYear),
      href: `/guides/${guide.slug}/`,
      taxYear: guide.taxYear,
      keywords: `${guide.keywords.join(" ")} ${guide.references.join(" ")}`,
      body: plain(
        [
          guide.shortAnswer,
          guide.scope,
          guide.atYourSite,
          guide.sourceLine,
          // Section and option text sits in nested lists, so collect every string in them.
          ...strings(guide.sections),
          ...strings(guide.options),
        ].join(" "),
      ),
    })),
    ...handouts.map((handout) => ({
      id: `handout-${handout.id}`,
      group: "Handouts to print" as const,
      title: handout.title,
      summary: handout.summary,
      href: `/handouts/${handout.id}/`,
      keywords: `handout ${handout.audience === "letter" ? "letter" : ""}`,
      body: [handout.intro, handout.volunteerNote, ...strings(handout.sections)].join(" "),
    })),
    ...[...steps.values()].map(({ step, role }) => ({
      id: `training-${step.id}`,
      group: "Training" as const,
      title: plain(step.title),
      summary: plain(step.description),
      badge: role,
      href: "/training/",
      keywords: `training ${step.topic} ${step.stageLabel} ${role}`,
      body: step.resources.map((item) => `${item.title} ${item.description}`).join(" "),
    })),
    ...data.corrections.map((item) => ({
      id: `correction-${item.id}`,
      group: "Corrections to IRS publications" as const,
      title: `${item.publication}, ${item.page}`,
      summary: plain(item.whatIsWrong),
      badge: item.status,
      href: "/errata/",
      keywords: item.alsoAffects,
      body: plain(item.whatToDoInstead),
    })),
    ...data.files.map((file) => ({
      id: `file-${file.id}`,
      group: "IRS forms and publications" as const,
      title: file.title,
      summary: file.note,
      badge: file.tag,
      href: file.externalUrl ?? "",
      external: true,
      keywords: file.pubCode ?? "",
      body: "",
    })),
    ...data.links.map((link) => ({
      id: `link-${link.id}`,
      group: "Links" as const,
      title: plain(link.title),
      summary: plain(link.description),
      href: link.url,
      external: true,
      keywords: "",
      body: "",
    })),
  ].filter((doc: SearchDocument) => !doc.external || doc.href.startsWith("https://"));
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

/** Lowercase words. "1095-A" gives 1095, a and 1095a, so any way of typing it matches. */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    // Drops commas inside numbers: turns "$5,300" into "$5300".
    .replace(/(\d),(?=\d{3})/g, "$1")
    .split(/\s+/)
    .flatMap((chunk) => {
      const parts = chunk.split(/[^a-z0-9]+/).filter(Boolean);
      return parts.length > 1 ? [...parts, parts.join("")] : parts;
    });
}

/** Lets a plural find the singular: "credits" becomes "credit", "taxes" becomes "tax". */
function stem(word: string): string {
  if (word.length < 4 || /\d/.test(word)) return word;
  return word.replace(/ies$/, "").replace(/(x|ch|sh|ss)es$/, "$1").replace(/([^s])s$/, "$1");
}

/** Each typed chunk becomes one term. "ind-507" stays together as ind507. */
function queryTerms(query: string): string[] {
  const terms = query
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/(\d),(?=\d{3})/g, "$1")
    .split(/\s+/)
    .map((chunk) => chunk.replace(/[^a-z0-9]+/g, ""))
    .filter(Boolean);
  const useful = terms.filter((term) => !SMALL_WORDS.has(term));
  return [...new Set((useful.length > 0 ? useful : terms).map(stem))];
}

/** Normalizes spaced IRS codes and abbreviations anywhere in a query. */
export function normalizeIrsCodes(raw: string): string {
  return raw
    .replace(/\bsched(?:ule)?\s+([0-9]+[a-z]?|[a-z])\b/g, "schedule $1")
    .replace(/\bsch\s+([0-9]+)\s+([a-z])\b/g, "schedule $1$2")
    .replace(/\bsch\s+([0-9]+[a-z]?|[a-z])\b/g, "schedule $1")
    .replace(/\b(cp|lt|ind|f|w|form)\s+(\d{1,5})\s+([a-z]{1,2})\b/g, "$1$2$3")
    .replace(/\b(cp|lt|ind|w)\s+(\d{1,5}[a-z]?)\b/g, "$1$2")
    .replace(/\b(\d{3,4})\s+([a-z]{1,2})\b/g, "$1$2")
    .replace(/\b([a-z]\d{4})\s+(\d{3})\b/g, "$1$2");
}

/** The typed words, then the same words with each everyday phrase swapped for the site's words. */
export function expandQuery(query: string, synonyms: readonly Synonym[]): string[][] {
  const cleaned = query
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[?!.]+(?=\s|$)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
  const text = ` ${cleaned} `;
  const normalizedText = ` ${normalizeIrsCodes(cleaned)} `;
  const versions = normalizedText !== text ? [text, normalizedText] : [text];
  // Longest phrase first, so "education credit" wins over a shorter phrase inside it.
  const sourcePool = normalizedText !== text ? [text, normalizedText] : [text];
  for (const base of sourcePool) {
    const phrases = synonyms
      .filter((item) => base.includes(` ${item.phrase} `))
      .sort((a, b) => b.phrase.length - a.phrase.length);
    for (const { phrase, means } of phrases) {
      for (const meaning of means) versions.push(base.replace(` ${phrase} `, ` ${meaning} `));
    }
  }
  const terms = versions.map(queryTerms);
  const joined = text.replace(/[^a-z0-9]+/g, "");
  // "cp 75" is printed CP75, "5071 c" is 5071C.
  if (/^(?:[a-z]{1,4}\d+[a-z]?|\d{3,5}[a-z]{1,2})$/.test(joined)) terms.push([joined]);
  const deduped = new Map<string, string[]>();
  for (const list of terms) {
    if (list.length === 0) continue;
    const key = list.join(" ");
    if (!deduped.has(key)) deduped.set(key, list);
  }
  return [...deduped.values()];
}

interface Indexed {
  doc: SearchDocument;
  title: Set<string>;
  keywords: Set<string>;
  body: Set<string>;
}

export type SearchIndex = Indexed[];

export function indexDocuments(documents: readonly SearchDocument[]): SearchIndex {
  const words = (text: string) => new Set(searchWords(text));
  return documents.map((doc) => ({
    doc,
    title: words(doc.title),
    keywords: words(doc.keywords),
    body: words(`${doc.summary} ${doc.body} ${doc.badge ?? ""}`),
  }));
}

/** 1 for the whole word or its plural, 0.8 for the start of a longer word, 0 for no match. */
function matches(words: Set<string>, term: string): number {
  if (words.has(term) || words.has(`${term}s`)) return 1;
  // One or two letters must match a whole word, or "w2" and "ip" would match too much.
  if (term.length < 3) return 0;
  for (const word of words) if (word.startsWith(term)) return 0.8;
  return 0;
}

const scoreTerm = (item: Indexed, term: string): number =>
  Math.max(10 * matches(item.title, term), 7 * matches(item.keywords, term), 2 * matches(item.body, term));

/** 0 unless every word matches. */
function scoreTerms(item: Indexed, terms: string[]): number {
  const scores = terms.map((term) => scoreTerm(item, term));
  return scores.includes(0) ? 0 : scores.reduce((sum, score) => sum + score, 0) / terms.length;
}

/** With this many full matches or more, results that match only some of the words are left out. */
const ENOUGH_FULL_MATCHES = 3;
/** A partial match must cover this share of the typed words, counting rare words for more. */
const LEAST_SHARE = 0.4;
/** The weight of a typed word that is nowhere on the site. High, so a question on a topic the site lacks finds little. */
const UNKNOWN_WORD_WEIGHT = 3;
const MOST_PARTIAL_HITS = 12;

/** Scores pages that match only some of the words. A word found on few pages counts for more. */
function partialScorer(index: SearchIndex, versions: string[][]): (item: Indexed) => number {
  const weights = new Map(
    [...new Set(versions.flat())].map((term) => {
      const found = index.filter((item) => scoreTerm(item, term) > 0).length;
      return [term, found === 0 ? UNKNOWN_WORD_WEIGHT : Math.log(1 + index.length / found)] as const;
    }),
  );
  return (item) =>
    Math.max(
      0,
      ...versions.map((terms) => {
        let all = 0;
        let matched = 0;
        let total = 0;
        for (const term of terms) {
          const weight = weights.get(term) ?? UNKNOWN_WORD_WEIGHT;
          const score = scoreTerm(item, term);
          all += weight;
          if (score > 0) matched += weight;
          total += weight * score;
        }
        const share = matched / all;
        return share < LEAST_SHARE ? 0 : (total / all) * share;
      }),
    );
}

export function searchSite(
  index: SearchIndex,
  query: string,
  { synonyms = [], taxYear }: { synonyms?: readonly Synonym[]; taxYear?: number } = {},
): SearchHit[] {
  const versions = expandQuery(query, synonyms);
  const phrase = searchWords(query).join(" ");
  // The same words side by side in the title are the best match of all.
  const phraseBonus = (title: string) =>
    phrase.includes(" ") && ` ${searchWords(title).join(" ")}`.includes(` ${phrase}`) ? 3 : 0;
  const best = (a: SearchHit, b: SearchHit) =>
    b.score - a.score || SEARCH_GROUPS.indexOf(a.group) - SEARCH_GROUPS.indexOf(b.group);
  const pages = index.filter(({ doc }) => taxYear === undefined || doc.taxYear === undefined || doc.taxYear === taxYear);

  const full = pages
    .map((item) => ({
      ...item.doc,
      // The words as typed count slightly more than a synonym.
      score: Math.max(0, ...versions.map((terms, i) => scoreTerms(item, terms) * (i === 0 ? 1.1 : 1))),
    }))
    .filter((hit) => hit.score > 0)
    .map((hit) => ({ ...hit, score: hit.score + phraseBonus(hit.title) }))
    .sort(best);
  if (full.length >= ENOUGH_FULL_MATCHES || versions.every((terms) => terms.length < 2)) return full;

  const seen = new Set(full.map((hit) => hit.id));
  const partialScore = partialScorer(index, versions);
  const partial = pages
    .filter(({ doc }) => !seen.has(doc.id))
    .map((item) => ({ ...item.doc, score: partialScore(item), partial: true }))
    .filter((hit) => hit.score > 0)
    .sort(best)
    .slice(0, MOST_PARTIAL_HITS);
  return [...full, ...partial];
}

/** Groups hits, with the group that holds the best match first. */
export function groupHits(hits: readonly SearchHit[]): { group: SearchGroup; hits: SearchHit[] }[] {
  const groups = new Map<SearchGroup, SearchHit[]>();
  for (const hit of hits) groups.set(hit.group, [...(groups.get(hit.group) ?? []), hit]);
  return [...groups].map(([group, items]) => ({ group, hits: items }));
}
