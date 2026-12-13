// Turns a title into a short id made of lowercase letters, digits and single hyphens.
// Used for correction ids and shared file names.

/** Removes hyphens from both ends, without a regular expression that can backtrack. */
function trimHyphens(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text[start] === "-") start += 1;
  while (end > start && text[end - 1] === "-") end -= 1;
  return text.slice(start, end);
}

/** A slug of at most maxLength characters, or "" when the text has no letters or digits. */
export function makeSlug(text: string, maxLength: number): string {
  return trimHyphens(trimHyphens(text.toLowerCase().replace(/[^a-z0-9]+/g, "-")).slice(0, maxLength));
}
