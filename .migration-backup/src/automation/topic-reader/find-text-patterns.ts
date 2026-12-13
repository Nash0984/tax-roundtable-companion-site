// Fixed text patterns the topic reader looks for in a (scrubbed) list message.
// They find tax years, IRS publications and forms, e-file reject codes and software names.
// Only the counts of what they find are kept, never the message.

export interface TextPatternFindings {
  taxYears: string[];
  references: string[]; // forms and publications, normalized, such as "Pub 4012" or "Form 8962"
  rejectCodes: string[];
  softwareNames: string[];
  publicationPages: { publication: string; page: string }[];
  mentionsAnError: boolean;
}

const unique = (items: string[]) => [...new Set(items)];

const TAX_YEAR = /\b(?:TY\s?|tax year\s)?(20[12]\d)\b/gi;
const PUBLICATION = /\b(?:Pub(?:lication)?\.?)\s?(\d{1,4}[A-Z]?)\b/gi;
const FORM =
  /\b(?:Form\s)?(1040(?:-?(?:SR|X|NR|ES))?|W-2G?|W-4|W-7|1099-(?:NEC|MISC|INT|DIV|G|R|SA|K|B|S|Q|C|SSA)|SSA-1099|1098(?:-[ETQ])?|1095-[ABC]|8962|8812|8863|8867|8879|8888|8889|8606|4852|9465|13614-C|14039|2441|5695|8332)\b/g;
const SCHEDULE = /\bSchedule\s(1|2|3|A|B|C|D|E|F|H|SE|EIC|8812|LEP)\b/g;
const REJECT_CODE = /\b(?:[A-Z]{1,6}|R\d{4})-\d{3,4}(?:-\d{2})?\b/g;
const PAGE = /\b(?:page|pg\.?|p\.)\s?([A-Z]-\d{1,3}|\d{1,4}|[ivxl]{1,6})\b/gi;
const ERROR_WORDS = /\b(?:errors?|errata|typos?|mistakes?|incorrect|wrong|outdated|out of date|does(?:n't| not) match|discrepanc(?:y|ies)|misprint)\b/i;

const SOFTWARE_NAMES: [RegExp, string][] = [
  [/\bTaxSlayer(?:\sPro)?\b/i, "TaxSlayer"],
  [/\bPro Desktop\b/i, "TaxSlayer Pro Desktop"],
  [/\bTaxWise\b/i, "TaxWise"],
  [/\bGetYourRefund\b/i, "GetYourRefund"],
  [/\bMyFreeTaxes\b/i, "MyFreeTaxes"],
  [/\bDirect File\b/i, "IRS Direct File"],
  [/\bFreeTaxUSA\b/i, "FreeTaxUSA"],
  [/\bLink\s?(?:&|and)\s?Learn\b/i, "Link & Learn"],
  [/\bPractice Lab\b/i, "Practice Lab"],
  [/\bID\.me\b/i, "ID.me"],
  [/\b(?:IRS\s)?Online Account\b/i, "IRS Online Account"],
];

export function findTextPatterns(text: string): TextPatternFindings {
  const publications = [...text.matchAll(PUBLICATION)].map((match) => `Pub ${match[1].toUpperCase()}`);
  const forms = [...text.matchAll(FORM)].map((match) => `Form ${match[1].toUpperCase()}`);
  const schedules = [...text.matchAll(SCHEDULE)].map((match) => `Schedule ${match[1].toUpperCase()}`);
  const rejectCodes = [...text.matchAll(REJECT_CODE)]
    .map((match) => match[0])
    .filter((code) => !/^(?:W|SSA|Form)-/i.test(code) && !/^\d/.test(code));

  // A publication followed closely by a page, such as "Pub 4012 page C-3".
  const publicationPages: { publication: string; page: string }[] = [];
  for (const match of text.matchAll(PUBLICATION)) {
    const after = text.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 40);
    const page = new RegExp(PAGE.source, "i").exec(after);
    const place = page ? { publication: `Pub ${match[1].toUpperCase()}`, page: `p. ${page[1].toUpperCase()}` } : null;
    if (place && !publicationPages.some((known) => known.publication === place.publication && known.page === place.page)) publicationPages.push(place);
  }

  return {
    taxYears: unique([...text.matchAll(TAX_YEAR)].map((match) => match[1])),
    references: unique([...publications, ...forms, ...schedules]),
    rejectCodes: unique(rejectCodes),
    softwareNames: unique(SOFTWARE_NAMES.filter(([pattern]) => pattern.test(text)).map(([, name]) => name)),
    publicationPages,
    mentionsAnError: ERROR_WORDS.test(text),
  };
}
