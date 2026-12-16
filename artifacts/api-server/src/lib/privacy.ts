const TAXPAYER_ID_DASHED = /\b\d{3}-\d{2}-\d{4}\b/;
const TAXPAYER_ID_SPACED = /\b\d{3}\s\d{2}\s\d{4}\b/;
const TAXPAYER_ID_DOTTED = /\b\d{3}\.\d{2}\.\d{4}\b/;
const NINE_DIGIT_SEQUENCE = /\b\d{9}\b/;
const EIN_PATTERN = /\b\d{2}-\d{7}\b/;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_PATTERN = /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/;

export function containsPersonalDetails(text: string): boolean {
  return (
    TAXPAYER_ID_DASHED.test(text) ||
    TAXPAYER_ID_SPACED.test(text) ||
    TAXPAYER_ID_DOTTED.test(text) ||
    NINE_DIGIT_SEQUENCE.test(text) ||
    EIN_PATTERN.test(text) ||
    EMAIL_PATTERN.test(text) ||
    PHONE_PATTERN.test(text)
  );
}
