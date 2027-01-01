const TAXPAYER_ID_DASHED = /\b\d{3}-\d{2}-\d{4}\b/;
const TAXPAYER_ID_SPACED = /\b\d{3}\s\d{2}\s\d{4}\b/;
const TAXPAYER_ID_DOTTED = /\b\d{3}\.\d{2}\.\d{4}\b/;
const NINE_DIGIT_SEQUENCE = /\b\d{9}\b/;
const EIN_PATTERN = /\b\d{2}-\d{7}\b/;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_PATTERN = /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/;

const STREET_TYPES =
  "(?:street|st\\.?|avenue|ave\\.?|road|rd\\.?|boulevard|blvd\\.?|drive|dr\\.?|lane|ln\\.?|court|ct\\.?|circle|cir\\.?|highway|hwy\\.?|parkway|pkwy\\.?|terrace|ter\\.?|place|pl\\.?|trail|trl\\.?|square|sq\\.?|turnpike|pike|broadway|way)";
const STREET_ADDRESS_PATTERN = new RegExp(
  String.raw`\b\d{1,6}\s+(?:(?:north|south|east|west|n|s|e|w|ne|nw|se|sw)\.?\s+)?(?:[\p{L}\p{N}.'#-]+\s+){0,5}${STREET_TYPES}(?=\b|[,;\s]|$)`,
  "iu",
);
const PO_BOX_PATTERN = /\b(?:p\.?\s*o\.?|post office)\s+box\s+\d+\b/i;
const RURAL_ROUTE_PATTERN = /\b(?:rural route|rr)\s+\d+(?:\s+(?:box|#)\s*\d+)?\b/i;
const CONTEXTUAL_ADDRESS_PATTERN = new RegExp(
  String.raw`\b(?:address\s*(?:is|:|=)(?:\s+(?:at|on))?|(?:live|lives|reside|resides)\s+at|(?:mail|send)(?:\s+it)?\s+to)\s+#?\d{1,6}\s+(?:(?:north|south|east|west|n|s|e|w|ne|nw|se|sw)\.?\s+)?[\p{L}][\p{L}\p{M}'’.-]*\b`,
  "iu",
);
const NAME_TOKEN = String.raw`[\p{L}][\p{L}\p{M}'’.-]*`;
const NAME_CONTEXT_PATTERN = new RegExp(
  String.raw`\b(?:my\s+name\s+is|name\s*(?:is|:|=)|(?:my\s+)?(?:client|taxpayer|filer|spouse|dependent|preparer|claimant)(?:\s+(?:is|named))?)\s*[:,=]?\s+(?<candidate>[^,.;!?\n]{1,120})`,
  "giu",
);
const NAME_SUBJECT_TOKEN = String.raw`[\p{Lu}\p{Lt}][\p{Ll}\p{M}'’.-]+`;
const NAME_SUBJECT_PATTERN = new RegExp(
  String.raw`\b(?:[Cc]an|[Cc]ould|[Ww]ould|[Ss]hould|[Dd]oes|[Dd]id|[Ww]ill|[Mm]ay|[Mm]ight|[Ii]s|[Ww]as|[Hh]as|[Hh]ave|[Hh]ad)\s+(?<candidate>${NAME_SUBJECT_TOKEN}(?:\s+${NAME_SUBJECT_TOKEN})?)\s+(?=(?:qualif\w*|eligib\w*|claim\w*|fil\w*|receiv\w*|take\w*|deduct\w*|use|apply|count|include|exclude|report|owe|pay|earn|support|work|need\w*|want\w*|married|single|a\s+dependent|an\s+eligible)\b)`,
  "gu",
);
const NAME_WORD_PATTERN = /\p{L}[\p{L}\p{M}'’.-]*/gu;
const COMMON_TAX_STATUS_WORDS = new Set([
  "child",
  "dependent",
  "divorced",
  "eligible",
  "exempt",
  "filing",
  "head",
  "household",
  "ineligible",
  "jointly",
  "married",
  "nonresident",
  "qualifying",
  "resident",
  "separately",
  "single",
  "spouse",
  "surviving",
  "widowed",
]);

export const PERSONAL_DETAILS_BLOCKED_MESSAGE =
  "Remove personal details and try again. This entry may include a name, address, taxpayer ID, email or phone number. Automatic checks may miss some details.";

export const ASSISTANT_PRIVACY_BLOCKED_MESSAGE =
  "Your question or earlier conversation may include a taxpayer or client name, street address, taxpayer ID, email, or phone number. Remove those details or clear the conversation and try again. Automatic checks may miss some details.";

export const PERSONAL_DETAILS_GUIDANCE =
  "Do not enter taxpayer or client names, street addresses, taxpayer IDs, email addresses, or phone numbers. Automatic checks may miss some details.";

export function looksLikeTaxpayerIdNumber(text: string): boolean {
  return (
    TAXPAYER_ID_DASHED.test(text) ||
    TAXPAYER_ID_SPACED.test(text) ||
    TAXPAYER_ID_DOTTED.test(text) ||
    NINE_DIGIT_SEQUENCE.test(text) ||
    EIN_PATTERN.test(text)
  );
}

function hasContextualPersonName(text: string): boolean {
  for (const match of text.matchAll(NAME_CONTEXT_PATTERN)) {
    const candidate = match.groups?.candidate?.trim() ?? "";
    const nameWords = candidate.match(NAME_WORD_PATTERN) ?? [];
    const firstWordIndex = ["a", "an", "the"].includes(nameWords[0]?.toLowerCase() ?? "") ? 1 : 0;
    const firstWord = nameWords[firstWordIndex];
    const secondWord = nameWords[firstWordIndex + 1];
    const isCommonTaxStatusWord = COMMON_TAX_STATUS_WORDS.has(firstWord?.toLowerCase() ?? "");
    const isSingleContextualName =
      firstWord &&
      /^\p{Lu}/u.test(firstWord) &&
      !isCommonTaxStatusWord &&
      (!secondWord || !/^\p{Lu}/u.test(secondWord));
    const isMultiWordName =
      firstWord &&
      /^\p{Lu}/u.test(firstWord) &&
      !isCommonTaxStatusWord &&
      secondWord &&
      /^\p{Lu}/u.test(secondWord) &&
      !/^\p{Lu}/u.test(nameWords[firstWordIndex + 2] ?? "");

    if (isSingleContextualName || isMultiWordName) {
      return true;
    }
  }

  return false;
}

function hasUncuedPersonName(text: string): boolean {
  for (const match of text.matchAll(NAME_SUBJECT_PATTERN)) {
    const firstWord = match.groups?.candidate?.match(NAME_WORD_PATTERN)?.[0];
    if (firstWord && !COMMON_TAX_STATUS_WORDS.has(firstWord.toLowerCase())) {
      return true;
    }
  }

  return false;
}

// shortcut: uncued names outside common subject/action patterns can be missed; broaden after measuring false positives.
export function containsPersonalDetails(text: string): boolean {
  return (
    looksLikeTaxpayerIdNumber(text) ||
    EMAIL_PATTERN.test(text) ||
    PHONE_PATTERN.test(text) ||
    STREET_ADDRESS_PATTERN.test(text) ||
    PO_BOX_PATTERN.test(text) ||
    RURAL_ROUTE_PATTERN.test(text) ||
    CONTEXTUAL_ADDRESS_PATTERN.test(text) ||
    hasContextualPersonName(text) ||
    hasUncuedPersonName(text)
  );
}
