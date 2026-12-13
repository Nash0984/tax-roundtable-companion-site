// Removes whole HTML elements, such as <script>...</script>, contents included.
// Used by the topic reader (list messages) and the IRS source watcher (IRS pages).

/** Lowercases A to Z only, so every position still matches the original text. */
function lowercaseAsciiLetters(text: string): string {
  return text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

/**
 * Removes each element named in tagNames, from its opening tag through its closing tag.
 * An element with no closing tag is removed to the end of the text. Uses plain text search,
 * and looks for each tag name again only after the text has moved past its last find,
 * so many small elements or a long page cannot make it slow.
 */
export function removeHtmlElements(html: string, tagNames: readonly string[]): string {
  const lower = lowercaseAsciiLetters(html);
  const nextFind = new Map<string, number>();
  let kept = "";
  let position = 0;
  while (position < html.length) {
    let nextStart = -1;
    let nextTag = "";
    for (const tag of tagNames) {
      let found = nextFind.get(tag);
      if (found === undefined || (found !== -1 && found < position)) {
        found = lower.indexOf(`<${tag}`, position);
        nextFind.set(tag, found);
      }
      if (found !== -1 && (nextStart === -1 || found < nextStart)) {
        nextStart = found;
        nextTag = tag;
      }
    }
    if (nextStart === -1) break;
    const closing = lower.indexOf(`</${nextTag}>`, nextStart);
    kept += html.slice(position, nextStart) + " ";
    position = closing === -1 ? html.length : closing + nextTag.length + 3;
  }
  return kept + html.slice(position);
}
