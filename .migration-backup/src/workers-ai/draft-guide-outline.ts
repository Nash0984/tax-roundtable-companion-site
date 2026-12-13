import { getTopicArea, type TopicAreaId } from "@/topic-areas/topic-areas";
import { askWorkersAi } from "./ask-workers-ai";

// "Guide-draft help" for moderators. It sends only the topic area, the counted sub-tags and
// the forms named most often. No message text exists to send: the topic reader never keeps it.

export async function draftGuideOutline(input: { topicArea: TopicAreaId; topSubTags: string[]; namedReferences: string[] }): Promise<string> {
  const topic = getTopicArea(input.topicArea);
  const answer = await askWorkersAi(
    [
      {
        role: "system",
        content:
          "You help volunteer moderators plan short how-to guides for VITA and TCE volunteer tax preparers. " +
          "Write a plain-language outline at about an 8th grade reading level. Use sentence case. " +
          "Start with a one-sentence short answer to check, then 3 to 6 sections. " +
          "For every rule, name the IRS publication, form instructions, revenue procedure or Internal Revenue Code section the moderator must read to confirm it. " +
          "Say clearly that every figure must be checked against the IRS source. Do not invent dollar amounts. Plain text only, no tables.",
      },
      {
        role: "user",
        content: `Topic area: ${topic.name}. Common sub-topics this month: ${input.topSubTags.join(", ") || "none counted"}. Forms and publications named most: ${input.namedReferences.join(", ") || "none counted"}. Suggest one guide title and its outline.`,
      },
    ],
    { maxTokens: 900 },
  );
  return answer.slice(0, 4000);
}
