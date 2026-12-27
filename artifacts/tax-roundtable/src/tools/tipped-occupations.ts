import type { TippedOccupationRecord } from "../lib/site-data";

/**
 * Derives distinct occupation categories in database sort order.
 */
export function tippedOccupationCategories(
  occupations: readonly TippedOccupationRecord[],
): string[] {
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const item of occupations) {
    if (item.category && !seen.has(item.category)) {
      seen.add(item.category);
      categories.push(item.category);
    }
  }
  return categories;
}

function normalizeQuery(query: string): string {
  return query
    .trim()
    .toLowerCase()
    .replace(/^ttoc[\s#:-]*/i, "")
    .replace(/\s+/g, " ");
}

/**
 * Filters and ranks Treasury Tipped Occupation Codes (TTOC) by code, title,
 * illustrative examples, description, category, or related SOC code.
 */
export function filterTippedOccupations(
  occupations: readonly TippedOccupationRecord[],
  query: string,
  category: string | null,
): TippedOccupationRecord[] {
  const normalized = normalizeQuery(query);
  const tokens = normalized ? normalized.split(" ").filter(Boolean) : [];

  const filtered = occupations.filter((item) => {
    if (category && item.category !== category) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }
    const haystack = [
      item.code,
      `ttoc ${item.code}`,
      item.title,
      item.examples,
      item.description,
      item.category,
      item.socCodes,
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });

  if (tokens.length === 0) {
    return filtered;
  }

  const rank = (item: TippedOccupationRecord): number => {
    const code = item.code.toLowerCase();
    const title = item.title.toLowerCase();
    if (code === normalized) return 0;
    if (code.startsWith(normalized)) return 1;
    if (title.includes(normalized)) return 2;
    if (tokens.every((token) => title.includes(token))) return 3;
    return 4;
  };

  return filtered
    .map((item, index) => ({ item, index, score: rank(item) }))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(({ item }) => item);
}
