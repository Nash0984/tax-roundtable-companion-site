import type { Passage } from "./passages";

// The check that runs after an answer is written and before anyone sees it:
// - every [S1] style citation must point at a passage the search really returned,
// - every dollar figure and percent in the answer must appear in a cited passage, in the
//   person's own question, or in a rule result,
// - every quoted phrase must appear word for word in a cited passage.
// An answer that fails any of these is not shown.

// A citation label. Matches "[S1]" and "[S12]". Rejects "[1]" and "[S]".
// Test it: https://regex101.com/?regex=%5C%5BS%28%5Cd%7B1%2C2%7D%29%5C%5D&flags=g&testString=%5BS1%5D%20and%20%5BS12%5D%20but%20not%20%5B1%5D%20or%20%5BS%5D
const CITATION = /\[S(\d{1,2})\]/g;
// A dollar amount. Matches "$5,300" and "$350.50". Rejects "5300".
// Test it: https://regex101.com/?regex=%5C%24%5Cd%5B%5Cd%2C%5D%2A%28%3F%3A%5C.%5Cd%2B%29%3F&flags=g&testString=%245%2C300%20and%20%24350.50%20but%20not%205300
const DOLLARS = /\$\d[\d,]*(?:\.\d+)?/g;
// A percent. Matches "7.65%" and "10%". Rejects "10 percent".
// Test it: https://regex101.com/?regex=%5Cd%2B%28%3F%3A%5C.%5Cd%2B%29%3F%25&flags=g&testString=7.65%25%20and%2010%25%20but%20not%2010%20percent
const PERCENT = /\b\d{1,6}(?:\.\d{1,4})?%/g;
// A quoted phrase of 12 to 300 characters. Matches "gross income must be under $5,300". Rejects "ok".
// Test it: https://regex101.com/?regex=%5B%5C%22%E2%80%9C%5D%28%5B%5E%5C%22%E2%80%9D%5D%7B12%2C300%7D%29%5B%5C%22%E2%80%9D%5D&flags=g&testString=%22gross%20income%20must%20be%20under%20%245%2C300%22%20and%20%22ok%22
const QUOTED = /["“]([^"”]{12,300})["”]/g;

export interface AnswerCheck {
  passed: boolean;
  checkedFigures: string[];
  unverifiedFigures: string[];
  unknownCitations: string[];
  failedQuotes: string[];
  /** Passages the answer cites, in the order cited. */
  citedPassages: Passage[];
}

// A comma. Matches the "," in "$5,300". Rejects "$5300".
// Test it: https://regex101.com/?regex=%2C&flags=g&testString=%245%2C300%20%245300
const COMMA = /,/g;
// Trailing zero decimals. Matches ".00" in "$350.00". Rejects ".50" in "$350.50".
// Test it: https://regex101.com/?regex=%5C.0%2B%24&flags=&testString=%24350.00%20%24350.50
const ZERO_DECIMALS = /\.0+$/;
// A run of spaces or line breaks. Matches "  " and "\n" in "a  b\nc". Rejects "ab".
// Test it: https://regex101.com/?regex=%5Cs%2B&flags=g&testString=a%20%20b%0Ac%20ab
const WHITESPACE = /\s+/g;

const normalizeFigure = (figure: string): string => figure.replace(COMMA, "").replace(ZERO_DECIMALS, "").toLowerCase();
const normalizeText = (text: string): string => text.replace(WHITESPACE, " ").trim().toLowerCase();
const unique = <T,>(items: T[]): T[] => [...new Set(items)];

/**
 * @param answer the written answer, with [S1] citations
 * @param passages the passages shown to the writer, in the order labeled S1, S2, and so on
 * @param otherText text a figure may also come from: the person's question and rule results
 */
export function checkAnswer(answer: string, passages: Passage[], otherText: string[] = []): AnswerCheck {
  const citedNumbers = unique([...answer.matchAll(CITATION)].map((match) => Number(match[1])));
  const unknownCitations = citedNumbers.filter((number) => number < 1 || number > passages.length).map((number) => `S${number}`);
  const citedPassages = citedNumbers.flatMap((number) => passages[number - 1] ?? []);

  const sourceText = normalizeText([...citedPassages.map((passage) => passage.text), ...otherText].join(" "));
  const sourceFigures = new Set([...sourceText.matchAll(DOLLARS), ...sourceText.matchAll(PERCENT)].map((match) => normalizeFigure(match[0])));
  const answerFigures = unique([...answer.matchAll(DOLLARS), ...answer.matchAll(PERCENT)].map((match) => normalizeFigure(match[0])));
  const unverifiedFigures = answerFigures.filter((figure) => !sourceFigures.has(figure));

  const failedQuotes = [...answer.matchAll(QUOTED)].map((match) => match[1]).filter((quote) => !sourceText.includes(normalizeText(quote)));

  return {
    passed: unknownCitations.length === 0 && unverifiedFigures.length === 0 && failedQuotes.length === 0,
    checkedFigures: answerFigures.filter((figure) => sourceFigures.has(figure)),
    unverifiedFigures,
    unknownCitations,
    failedQuotes,
    citedPassages,
  };
}
