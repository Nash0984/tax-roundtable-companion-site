const SITE_TITLE_CACHE_TTL_MS = 60_000;

let cachedSiteTitle: { value: string; expiresAt: number } | null = null;

export function readCachedSiteTitle(): string | null {
  if (!cachedSiteTitle) return null;
  if (Date.now() >= cachedSiteTitle.expiresAt) {
    cachedSiteTitle = null;
    return null;
  }
  return cachedSiteTitle.value;
}

export function writeCachedSiteTitle(value: string): void {
  cachedSiteTitle = {
    value,
    expiresAt: Date.now() + SITE_TITLE_CACHE_TTL_MS,
  };
}

export function invalidateSiteTitleCache(): void {
  cachedSiteTitle = null;
}
