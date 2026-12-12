// Matching rules for search and for the guide filters.
// The server and the browser both use this file, so results are the same either way.
// It has no imports, so it can be bundled into the small browser script.

export type TaxYearChoice = string; // "2026", "2025" or "all"

export interface GuideFilters {
  year: TaxYearChoice;
  topic: string; // a topic area id, or "" for all
  reference: string; // a form or publication, or "" for all
  starterSet: string; // a starter set name, or "" for none
}

export interface GuideFacts {
  taxYear: number;
  topicArea: string;
  references: readonly string[];
  starterSets: readonly string[];
}

export function searchWords(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/["'‘’“”]/g, "")
    .split(/[\s,]+/)
    .filter(Boolean);
}

/** Every word in the query must appear somewhere in the text. */
export function textMatchesQuery(text: string, query: string): boolean {
  const words = searchWords(query);
  if (words.length === 0) return false;
  const haystack = text.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export function guideMatchesFilters(facts: GuideFacts, filters: GuideFilters): boolean {
  if (filters.year !== "all" && String(facts.taxYear) !== filters.year) return false;
  if (filters.topic && facts.topicArea !== filters.topic) return false;
  if (filters.reference && !facts.references.includes(filters.reference)) return false;
  if (filters.starterSet && !facts.starterSets.includes(filters.starterSet)) return false;
  return true;
}

/** Reads filters from a URL's query string. Unknown values fall back to the defaults. */
export function readGuideFilters(
  params: { get(name: string): string | null },
  allowed: { years: readonly string[]; topics: readonly string[]; references: readonly string[]; starterSets: readonly string[] },
  defaultYear: string,
): GuideFilters {
  const pick = (name: string, choices: readonly string[], fallback: string) => {
    const value = params.get(name) ?? "";
    return choices.includes(value) ? value : fallback;
  };
  return {
    year: pick("year", [...allowed.years, "all"], defaultYear),
    topic: pick("topic", allowed.topics, ""),
    reference: pick("reference", allowed.references, ""),
    starterSet: pick("starter", allowed.starterSets, ""),
  };
}

export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
