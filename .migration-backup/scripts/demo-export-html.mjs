// HTML changes for the demo copy. Kept apart from export-demo-site.mjs so they can be tested.

/** Removes Next.js's client scripts and their preload links. The site's own scripts stay. */
export function removeNextRuntime(html) {
  return html
    .replace(/<script\b[^>]*\bsrc="\/_next\/[^"]*"[^>]*><\/script>/g, "")
    .replace(/<link\b[^>]*\brel="(?:preload|modulepreload)"[^>]*\bas="script"[^>]*\/?>/g, "")
    .replace(/<link\b[^>]*\bas="script"[^>]*\brel="(?:preload|modulepreload)"[^>]*\/?>/g, "")
    .replace(/<script>\(self\.__next_f[\s\S]*?<\/script>/g, "")
    .replace(/<script>self\.__next_f[\s\S]*?<\/script>/g, "")
    .replace(/<script\b[^>]*\bid="_R_"[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/<script\b[^>]*\bnomodule=""[^>]*><\/script>/g, "");
}

/** "/guides/?topic=x" seen from a page 2 folders deep becomes "../../guides/index.html?topic=x". */
export function relativeLink(link, depth) {
  const prefix = depth === 0 ? "./" : "../".repeat(depth);
  const match = /^\/([^?#]*)([?#].*)?$/.exec(link);
  if (!match) return link;
  let [, pathPart, rest = ""] = match;
  if (pathPart === "" || pathPart.endsWith("/")) pathPart += "index.html";
  return `${prefix}${pathPart}${rest}`;
}

export function makeLinksRelative(html, depth) {
  return html.replace(/\b(href|src|action)="(\/(?!\/)[^"]*)"/g, (_whole, attribute, link) => `${attribute}="${relativeLink(link, depth)}"`);
}

/** Lists every address outside the demo copy that a page loads (not links people click). */
export function findOutsideLoads(html) {
  const loads = [];
  for (const match of html.matchAll(/<(?:script|img|iframe|source|video|audio)\b[^>]*\bsrc="(https?:)?\/\/([^"]+)"/g)) loads.push(match[2]);
  for (const match of html.matchAll(/<link\b[^>]*>/g)) {
    const href = /\bhref="(?:https?:)?\/\/([^"]+)"/.exec(match[0]);
    if (!href) continue;
    if (/^fonts\.(googleapis|gstatic)\.com(\/|$)/.test(href[1])) continue;
    loads.push(href[1]);
  }
  for (const match of html.matchAll(/url\((["']?)(?:https?:)?\/\/([^)"']+)\1\)/g)) loads.push(match[2]);
  return loads;
}
