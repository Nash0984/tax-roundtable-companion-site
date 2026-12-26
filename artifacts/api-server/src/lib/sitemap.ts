export interface SitemapEntry {
  path: string;
  lastModified?: string | null;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Normalizes a site path to the trailing-slash form the router serves. */
export function toSitemapPath(pathname: string): string {
  const trimmed = pathname.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}/` : "/";
}

/**
 * Only allow a plain host name (with optional port) so a forged Host header
 * cannot inject markup or a foreign scheme into the sitemap.
 */
export function sitemapOrigin(host: string | undefined): string | null {
  const value = host?.trim().toLowerCase() ?? "";
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/.test(value)) return null;
  return `https://${value}`;
}

export function buildSitemapXml(origin: string, entries: SitemapEntry[]): string {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const entry of entries) {
    const path = toSitemapPath(entry.path);
    if (seen.has(path)) continue;
    seen.add(path);
    const lastModified = entry.lastModified && /^\d{4}-\d{2}-\d{2}$/.test(entry.lastModified)
      ? `<lastmod>${entry.lastModified}</lastmod>`
      : "";
    urls.push(`  <url><loc>${escapeXml(`${origin}${path}`)}</loc>${lastModified}</url>`);
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
