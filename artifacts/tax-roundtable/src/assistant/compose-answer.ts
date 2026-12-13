import type { Passage } from "./passages";
import type { ScoredPassage } from "./search-passages";

// The answer built with no model: sentences taken straight from the best approved passages,
// each with its citation. It is the safe fallback, and it is what the chat shows while AI
// writing is switched off or when a written answer fails its check.

// Splits after ". " or "? " when the next word starts with a capital letter or a digit.
// Matches the gap in "limit is $5,300. For 2025" and rejects the dot in "$5.300" or "Pub 4012."
// Test it: https://regex101.com/?regex=%28%3F%3C%3D%5B.%3F%5D%29%5Cs%2B%28%3F%3D%5BA-Z0-9%5D%29&flags=g&testString=The%20limit%20is%20%245%2C300.%20For%202025%20it%20is%20%245%2C200.
const SENTENCE_BREAK = /(?<=[.?])\s+(?=[A-Z0-9])/;

const MIN_SCORE = 1.2;
const MAX_PASSAGES_QUOTED = 2;
const MAX_SENTENCES_PER_PASSAGE = 3;
const MAX_CHARACTERS_PER_PASSAGE = 520;

export interface ComposedAnswer {
  text: string;
  /** The passages used, in the order labeled S1, S2 and so on. */
  used: Passage[];
}

const excerpt = (text: string): string => {
  const sentences = text.split(SENTENCE_BREAK).reduce<string[]>((kept, sentence) => {
    const length = kept.join(" ").length + sentence.length;
    return kept.length < MAX_SENTENCES_PER_PASSAGE && length <= MAX_CHARACTERS_PER_PASSAGE ? [...kept, sentence] : kept;
  }, []);
  return (sentences.length > 0 ? sentences : [text.slice(0, MAX_CHARACTERS_PER_PASSAGE)]).join(" ");
};

/** Returns null when nothing in the approved sources is close enough to answer. */
export function composeFromPassages(results: ScoredPassage[]): ComposedAnswer | null {
  const best = results.filter((result) => result.score >= MIN_SCORE).slice(0, MAX_PASSAGES_QUOTED);
  if (best.length === 0) return null;
  const used = best.map((result) => result.passage);
  const paragraphs = used.map((passage, index) => `${excerpt(passage.text)} [S${index + 1}]`);
  return { text: paragraphs.join("\n\n"), used };
}
