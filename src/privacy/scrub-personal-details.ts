// Replaces personal details in list message text with plain placeholders.
// Runs before any text leaves this app (for example, before the topic reader asks Workers AI
// for a topic). The text itself is never stored; this only lowers what is sent.

interface Replacement {
  pattern: RegExp;
  placeholder: string;
}

const REPLACEMENTS: readonly Replacement[] = [
  // Email addresses.
  { pattern: /[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}/g, placeholder: "[email]" },
  // SSN, ITIN (3-2-4 digits, with dashes, spaces or dots).
  { pattern: /(?<!\d)\d{3}[-. ]\d{2}[-. ]\d{4}(?!\d)/g, placeholder: "[taxpayer id]" },
  // EIN (2-7 digits).
  { pattern: /(?<!\d)\d{2}-\d{7}(?!\d)/g, placeholder: "[taxpayer id]" },
  // Dates written with numbers, such as a date of birth: 1/2/1980, 01-02-80, 1980-01-02.
  { pattern: /(?<!\d)\d{1,2}[/-]\d{1,2}[/-](?:\d{4}|\d{2})(?!\d)/g, placeholder: "[date]" },
  { pattern: /(?<!\d)(?:19|20)\d{2}-\d{1,2}-\d{1,2}(?!\d)/g, placeholder: "[date]" },
  // Dates written with a month name next to a birth word, such as "born March 3, 1961".
  {
    pattern: /\b(?:dob|d\.o\.b\.|date of birth|born(?: on)?)\b[:\s]{0,5}(?:[a-z]{3,9}\.?\s{1,3}\d{1,2},?\s{1,3}\d{4}|\d{1,2}\s{1,3}[a-z]{3,9}\.?\s{1,3}\d{4})/gi,
    placeholder: "[date of birth]",
  },
  // U.S. phone numbers: (215) 555-0100, 215-555-0100, 215.555.0100, +1 215 555 0100.
  { pattern: /(?:\+?1[-. ]?)?(?:\(\d{3}\)\s?|(?<!\d)\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)/g, placeholder: "[phone]" },
  // Bank routing and account numbers: any run of 8 to 17 digits.
  { pattern: /(?<!\d)\d{8,17}(?!\d)/g, placeholder: "[number]" },
  // Account or routing numbers written after a label, even when short.
  { pattern: /\b(?:account|acct|routing|aba)\b(?:[ \t]{0,3}(?:number|no\.?|#|:))*[ \t]{0,3}\d(?:[ -]?\d){4,40}/gi, placeholder: "[bank number]" },
];

export function scrubPersonalDetails(text: string): string {
  return REPLACEMENTS.reduce((current, { pattern, placeholder }) => current.replace(pattern, placeholder), text);
}
