// Finds text that looks like an SSN, ITIN or EIN.
// Used to block searches and form entries, in the browser and on the server.
// SSNs and ITINs share one shape: 3 digits, 2 digits, 4 digits. EINs are 2 digits, then 7.

const TAXPAYER_ID_PATTERNS: readonly RegExp[] = [
  /(^|[^\d])\d{3}-\d{2}-\d{4}(?!\d)/, // 123-45-6789
  /(^|[^\d])\d{3} \d{2} \d{4}(?!\d)/, // 123 45 6789
  /(^|[^\d])\d{3}\.\d{2}\.\d{4}(?!\d)/, // 123.45.6789
  /(^|[^\d])\d{2}-\d{7}(?!\d)/, // 12-3456789
  /(^|[^\d])\d{9}(?!\d)/, // 123456789
];

export function looksLikeTaxpayerIdNumber(text: string): boolean {
  return TAXPAYER_ID_PATTERNS.some((pattern) => pattern.test(text));
}

export const TAXPAYER_ID_SEARCH_MESSAGE = "This looks like an SSN, ITIN or EIN. Remove it before you search.";
export const TAXPAYER_ID_FORM_MESSAGE = "This looks like an SSN, ITIN or EIN. Remove it before you send this form.";

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}/;
const PHONE_PATTERN = /(?:\(\d{3}\)\s?|(?<!\d)\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)/;

/** For text members type into a form: SSN, ITIN, EIN, email address or phone number. */
export function containsPersonalDetails(text: string): boolean {
  return looksLikeTaxpayerIdNumber(text) || EMAIL_PATTERN.test(text) || PHONE_PATTERN.test(text);
}
