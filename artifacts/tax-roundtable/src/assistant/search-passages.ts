import type { Passage } from "./passages";

// BM25 ranks only the passages passed in from published guides and verified corrections.
// This module has no manual corpus, embeddings, network access, or vector index.

// Words and numbers, keeping the marks that belong inside tax terms.
// Matches "$5,300" and "c-3" and "form 8962". Rejects "(" and "?" and spaces.
const WORD = /[a-z0-9$%.,'-]+/g;
// Marks left on the edges of a word after splitting.
// Matches the leading "." in ".5" and the trailing "," in "limit,". Rejects "limit".
const EDGE_MARK_CHARS = new Set([".", ",", "'", "-"]);
function trimEdgeMarks(word: string): string {
  let start = 0;
  let end = word.length;
  while (start < end && EDGE_MARK_CHARS.has(word[start])) start += 1;
  while (end > start && EDGE_MARK_CHARS.has(word[end - 1])) end -= 1;
  return word.slice(start, end);
}
// A possessive ending. Matches "'s" in "taxpayer's". Rejects "taxpayers".
const POSSESSIVE = /'s$/;
// A common word ending. Matches "ing" in "filing" and "s" in "credits". Rejects "credit".
const SUFFIX = /(ing|ed|es|s)$/;

const STOP_WORDS = new Set(["a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for", "from", "how", "i", "if", "in", "is", "it", "my", "of", "on", "or", "should", "the", "to", "what", "when", "which", "with", "you", "your"]);

const BM25_K1 = 1.5;
const BM25_B = 0.75;
const HALF = 0.5;
const MIN_STEM_LENGTH = 3;
const MIN_WORD_LENGTH = 2;

export interface ScoredPassage {
  passage: Passage;
  score: number;
}

function stem(word: string): string {
  const base = word.replace(POSSESSIVE, "");
  const ending = SUFFIX.exec(base)?.[0] ?? "";
  return ending !== "" && base.length - ending.length >= MIN_STEM_LENGTH ? base.slice(0, base.length - ending.length) : base;
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(WORD) ?? [])
    .map(trimEdgeMarks)
    .filter((word) => word.length >= MIN_WORD_LENGTH && !STOP_WORDS.has(word))
    .map(stem);
}

const countTerms = (tokens: string[]): Map<string, number> => tokens.reduce((counts, token) => counts.set(token, (counts.get(token) ?? 0) + 1), new Map<string, number>());

/** Passages ranked for the question, best first. Passages with no matching word are left out. */
export function searchPassages(passages: Passage[], question: string, limit: number): ScoredPassage[] {
  const queryTerms = [...new Set(tokenize(question))];
  if (queryTerms.length === 0 || passages.length === 0) return [];

  const documents = passages.map((passage) => {
    const tokens = tokenize(`${passage.path.join(" ")} ${passage.text}`);
    return { passage, counts: countTerms(tokens), length: tokens.length };
  });
  const averageLength = documents.reduce((total, document) => total + document.length, 0) / documents.length || 1;
  const documentFrequency = new Map(queryTerms.map((term) => [term, documents.filter((document) => document.counts.has(term)).length]));

  return documents
    .map(({ passage, counts, length }) => {
      const score = queryTerms.reduce((total, term) => {
        const frequency = counts.get(term) ?? 0;
        if (frequency === 0) return total;
        const matching = documentFrequency.get(term) ?? 0;
        const rarity = Math.log(1 + (documents.length - matching + HALF) / (matching + HALF));
        const lengthEffect = BM25_K1 * (1 - BM25_B + (BM25_B * length) / averageLength);
        return total + (rarity * frequency * (BM25_K1 + 1)) / (frequency + lengthEffect);
      }, 0);
      return { passage, score };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
