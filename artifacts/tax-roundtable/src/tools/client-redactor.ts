/**
 * Strictly client-side zero-PII notice/document redactor and non-PII signal
 * extractor. Runs 100% in browser memory BEFORE any text can ever be sent to
 * an API route. Never uploads raw documents to the server.
 */

export interface RedactionReport {
  redactedText: string;
  redactions: {
    taxpayerIds: number;
    emails: number;
    phones: number;
    addresses: number;
    bankNumbers: number;
    labeledNames: number;
  };
  totalRedactions: number;
  detectedNoticeCodes: string[];
  detectedRejectCodes: string[];
  detectedTaxYear: number | null;
  extractedFacts: Record<string, string | number | boolean>;
}

const TAXPAYER_ID_RE = /\b(?:\d{3}-\d{2}-\d{4}|\d{2}-\d{7}|9\d{2}-\d{2}-\d{4})\b/g;
const EMAIL_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const PHONE_RE = /(?:\+1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/g;
const BANK_RE = /\b(?:routing|account|acct|rtg)(?:\s*(?:number|no\.?))?\s*[:#-]?\s*\d{6,17}\b/gi;
const STREET_RE =
  /\b\d{1,5}\s+[A-Z][a-zA-Z0-9.\s]{2,28}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place)\b\.?/g;
const LABELED_NAME_RE =
  /\b(?:Taxpayer Name|Client Name|Name|Primary Filer|Spouse|Dear)\s*[:,-]?\s+[A-Z][a-z]+(?:\s+[A-Z]\.?)?\s+[A-Z][a-z]+/g;

const NOTICE_CODE_RE = /\b(?:CP\d{2,4}[A-Z]?|LT\d{2,3}|Letter\s*\d{3,4}[A-Z]?|LTR\s*\d{3,4}[A-Z]?)\b/gi;
const REJECT_CODE_RE = /\b(?:F\d{4}-\d{3}(?:-\d{2})?|IND-\d{3}-\d{2}|R\d{4}-\d{3}-\d{2}|SH-F1040-\d{3}-\d{2})\b/gi;
const YEAR_RE = /\b(?:tax\s+year|TY|period\s+ending)\s*[:=-]?\s*(?:12\/31\/)?(202[3-8])\b/i;

export function redactAndExtractNotice(rawText: string): RedactionReport {
  const counts = {
    taxpayerIds: 0,
    emails: 0,
    phones: 0,
    addresses: 0,
    bankNumbers: 0,
    labeledNames: 0,
  };

  let text = rawText;

  text = text.replace(TAXPAYER_ID_RE, () => {
    counts.taxpayerIds += 1;
    return "[REDACTED_ID]";
  });
  text = text.replace(EMAIL_RE, () => {
    counts.emails += 1;
    return "[REDACTED_EMAIL]";
  });
  text = text.replace(PHONE_RE, () => {
    counts.phones += 1;
    return "[REDACTED_PHONE]";
  });
  text = text.replace(BANK_RE, () => {
    counts.bankNumbers += 1;
    return "[REDACTED_BANK]";
  });
  text = text.replace(STREET_RE, () => {
    counts.addresses += 1;
    return "[REDACTED_ADDRESS]";
  });
  text = text.replace(LABELED_NAME_RE, (full) => {
    counts.labeledNames += 1;
    const prefix = full.split(/\s+/)[0] ?? "Name";
    return `${prefix}: [REDACTED_NAME]`;
  });

  const totalRedactions =
    counts.taxpayerIds +
    counts.emails +
    counts.phones +
    counts.addresses +
    counts.bankNumbers +
    counts.labeledNames;

  const detectedNoticeCodes = [
    ...new Set(
      (text.match(NOTICE_CODE_RE) ?? []).map((code) =>
        code.replace(/\s+/g, " ").toUpperCase(),
      ),
    ),
  ];
  const detectedRejectCodes = [
    ...new Set((text.match(REJECT_CODE_RE) ?? []).map((code) => code.toUpperCase())),
  ];

  const yearMatch = text.match(YEAR_RE);
  const detectedTaxYear = yearMatch?.[1] ? Number(yearMatch[1]) : null;

  const extractedFacts: Record<string, string | number | boolean> = {};
  const parseDollar = (re: RegExp): number | null => {
    const m = text.match(re);
    if (!m?.[1]) return null;
    const num = Number(m[1].replace(/,/g, ""));
    return Number.isFinite(num) ? num : null;
  };

  const agi = parseDollar(/(?:AGI|adjusted gross income)[:\s=]*\$?(\d{1,3}(?:,\d{3})+|\d{4,6})/i);
  if (agi !== null) extractedFacts.agi = agi;

  const wages = parseDollar(/(?:wages|earned income|W-2 box 1)[:\s=]*\$?(\d{1,3}(?:,\d{3})+|\d{4,6})/i);
  if (wages !== null) extractedFacts.earnedIncome = wages;

  const ss = parseDollar(/(?:SSA-1099|social security benefits?)[:\s=]*\$?(\d{1,3}(?:,\d{3})+|\d{3,6})/i);
  if (ss !== null) extractedFacts.socialSecurityBenefits = ss;

  const def = parseDollar(/(?:amount due|deficiency|proposed balance|balance due)[:\s=]*\$?(\d{1,3}(?:,\d{3})+|\d{2,6})/i);
  if (def !== null) extractedFacts.deficiencyAmount = def;

  if (/\bmarried filing jointly|mfj\b/i.test(text)) extractedFacts.filingStatus = "mfj";
  else if (/\bmarried filing separately|mfs\b/i.test(text)) extractedFacts.filingStatus = "mfs";
  else if (/\bhead of household|hoh\b/i.test(text)) extractedFacts.filingStatus = "hoh";
  else if (/\bsingle\b/i.test(text)) extractedFacts.filingStatus = "single";

  return {
    redactedText: text,
    redactions: counts,
    totalRedactions,
    detectedNoticeCodes,
    detectedRejectCodes,
    detectedTaxYear,
    extractedFacts,
  };
}
