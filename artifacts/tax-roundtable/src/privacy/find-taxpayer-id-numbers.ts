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

export const TAXPAYER_ID_SEARCH_MESSAGE =
  "A common taxpayer-ID, email, or phone pattern was flagged. The filter does not reliably identify names, addresses, or every sensitive detail; do not search with taxpayer information.";
export const TAXPAYER_ID_FORM_MESSAGE =
  "A common taxpayer-ID, email, or phone pattern was flagged. The filter does not reliably identify names, addresses, or every sensitive detail; do not send taxpayer information.";

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}/;
const PHONE_PATTERN = /(?:\(\d{3}\)\s?|(?<!\d)\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)/;

/** Checks common taxpayer-ID, email, and phone patterns; it does not identify names or addresses. */
export function containsPersonalDetails(text: string): boolean {
  return looksLikeTaxpayerIdNumber(text) || EMAIL_PATTERN.test(text) || PHONE_PATTERN.test(text);
}
