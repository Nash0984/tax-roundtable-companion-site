import { TOPIC_AREAS, getTopicArea, isTopicAreaId, type TopicAreaId } from "@/topic-areas/topic-areas";
import { askWorkersAi, readJsonObject } from "@/workers-ai/ask-workers-ai";
import type { TextPatternFindings } from "./find-text-patterns";

// Asks Workers AI which of the 8 topic areas a scrubbed message belongs to.
// The answer is checked: the topic must be one of the 8 ids, and sub-tags must come from that
// topic's fixed list. Anything else is dropped, so no message text can be stored as a tag.
// If Workers AI is unavailable, a keyword guess is used instead.

export interface TopicChoice {
  topicArea: TopicAreaId;
  subTags: string[];
  reportsPublicationError: boolean;
  chosenBy: "workers-ai" | "keywords";
}

const SYSTEM_PROMPT = [
  "You sort messages from an email list for VITA and TCE volunteer tax preparers into one topic area.",
  "Answer with JSON only, in this shape:",
  '{"topicArea": "<one id>", "subTags": ["<up to 3 sub-tags from that topic\'s list>"], "reportsPublicationError": true or false}',
  "reportsPublicationError is true only when the message says an IRS training publication, such as Pub 4012 or Pub 4491, has an error.",
  "Never copy words from the message into your answer. Use only the ids and sub-tags listed here.",
  "Topic areas and their sub-tags:",
  ...TOPIC_AREAS.map((topic) => `- ${topic.id} (${topic.name}): ${topic.subTags.join(", ")}`),
].join("\n");

export function readTopicChoice(answer: Record<string, unknown> | null): Omit<TopicChoice, "chosenBy"> | null {
  if (!answer || !isTopicAreaId(answer.topicArea)) return null;
  const allowed = new Set(getTopicArea(answer.topicArea).subTags);
  const subTags = Array.isArray(answer.subTags) ? answer.subTags.filter((tag): tag is string => typeof tag === "string" && allowed.has(tag)).slice(0, 3) : [];
  return { topicArea: answer.topicArea, subTags: [...new Set(subTags)], reportsPublicationError: answer.reportsPublicationError === true };
}

const KEYWORD_GUESSES: [RegExp, TopicAreaId][] = [
  [/\b(?:W-7|ITIN|CAA|acceptance agent|immigra\w*)\b/i, "itin-caa-and-immigrant-support"],
  [/\b(?:reject\w*|e-?file|acknowledg\w*|TaxSlayer|software)\b/i, "software-and-efile"],
  [/\b(?:notice|letter|CP\d+|LTR\s?\d+|transcript|LITC|IP PIN|ID\.me)\b/i, "notices-transcripts-and-litc"],
  [/\b(?:certif\w*|Link\s?(?:&|and)\s?Learn|training|errata|Pub(?:lication)? 4012|Pub(?:lication)? 4491)\b/i, "training-cert-and-errata"],
  [/\b(?:virtual|drop-?off|self-?prep|scope|portal)\b/i, "virtual-diy-and-scope"],
  [/\b(?:grant|SPEC|quality review|site review|compliance)\b/i, "grants-compliance-and-spec"],
  [/\b(?:intake|schedul\w*|staff\w*|event|volunteer recruit\w*|supplies)\b/i, "site-ops-events-and-admin"],
  [/\b(?:dependent|filing status|credit|deduction|Schedule|Form|income)\b/i, "tax-law-and-forms"],
];

export function guessTopicFromKeywords(text: string): TopicAreaId | null {
  return KEYWORD_GUESSES.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

export async function chooseTopicArea(scrubbedText: string, findings: TextPatternFindings, ask = askWorkersAi): Promise<TopicChoice | null> {
  try {
    const answer = await ask(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: scrubbedText.slice(0, 6000) },
      ],
      { maxTokens: 300 },
    );
    const choice = readTopicChoice(readJsonObject(answer));
    if (choice) return { ...choice, chosenBy: "workers-ai" };
  } catch {
    // Fall through to the keyword guess.
  }
  const topicArea = guessTopicFromKeywords(scrubbedText);
  return topicArea ? { topicArea, subTags: [], reportsPublicationError: findings.mentionsAnError, chosenBy: "keywords" } : null;
}
