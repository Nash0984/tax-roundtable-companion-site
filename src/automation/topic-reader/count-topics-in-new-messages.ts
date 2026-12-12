import { randomUUID } from "node:crypto";
import { monthInSiteTimeZone, todayInSiteTimeZone } from "@/dates/format-dates";
import { COLLECTIONS, getDatabase } from "@/google-cloud/firestore-database";
import { scrubPersonalDetails } from "@/privacy/scrub-personal-details";
import type { TopicAreaId } from "@/topic-areas/topic-areas";
import { chooseTopicArea, type TopicChoice } from "./choose-topic-area";
import { findTextPatterns, type TextPatternFindings } from "./find-text-patterns";
import { CorrectionFlagger } from "./flag-possible-correction";
import { readListMessagesSince, type ListMessage } from "./read-list-messages";
import { recordTopicSignal, suggestGuideIfBusy, type TopicSignal } from "./record-topic-signal";

// The topic reader job. For each new list message, in memory only:
// 1. scrub personal details, 2. run the fixed text patterns, 3. ask Workers AI for a topic,
// 4. add one to that topic's monthly count, 5. flag a possible publication error,
// 6. suggest a guide when a topic gets busy, then 7. let the message go.
// The only thing kept between runs is the time of the newest message counted.

export interface TopicReaderSteps {
  readMessagesSince(afterMs: number): AsyncIterable<ListMessage>;
  chooseTopic(scrubbedText: string, findings: TextPatternFindings): Promise<TopicChoice | null>;
  recordSignal(signal: TopicSignal): Promise<number>;
  suggestGuide(month: string, topicArea: TopicAreaId, messageCount: number): Promise<boolean>;
  flagCorrection(publication: string, page: string, today: string): Promise<boolean>;
  readLastCountedAt(): Promise<number>;
  saveLastCountedAt(ms: number, summary: TopicReaderSummary): Promise<void>;
}

export interface TopicReaderSummary {
  messagesRead: number;
  messagesCounted: number;
  messagesWithoutTopic: number;
  correctionsFlagged: number;
  guideIdeasAdded: number;
}

export async function countTopicsInNewMessages(steps: TopicReaderSteps, now: () => Date = () => new Date()): Promise<TopicReaderSummary> {
  const summary: TopicReaderSummary = { messagesRead: 0, messagesCounted: 0, messagesWithoutTopic: 0, correctionsFlagged: 0, guideIdeasAdded: 0 };
  let newestMs = await steps.readLastCountedAt();

  for await (const message of steps.readMessagesSince(newestMs)) {
    summary.messagesRead += 1;
    const scrubbed = scrubPersonalDetails(message.text);
    const findings = findTextPatterns(scrubbed);
    const choice = await steps.chooseTopic(scrubbed, findings);
    const received = new Date(message.receivedAtMs);
    const month = monthInSiteTimeZone(received);

    if (choice) {
      const possibleGuideError = (choice.reportsPublicationError || findings.mentionsAnError) && findings.publicationPages.length > 0;
      const messageCount = await steps.recordSignal({ month, topicArea: choice.topicArea, subTags: choice.subTags, references: findings.references, possibleGuideError });
      summary.messagesCounted += 1;
      if (possibleGuideError) {
        for (const place of findings.publicationPages) {
          if (await steps.flagCorrection(place.publication, place.page, todayInSiteTimeZone(now()))) summary.correctionsFlagged += 1;
        }
      }
      if (await steps.suggestGuide(month, choice.topicArea, messageCount)) summary.guideIdeasAdded += 1;
    } else {
      summary.messagesWithoutTopic += 1;
    }
    newestMs = Math.max(newestMs, message.receivedAtMs);
    // Saved after every message, so a run that stops partway never counts a message twice.
    await steps.saveLastCountedAt(newestMs, summary);
    // The message text goes out of scope here. Nothing above stored it.
  }

  await steps.saveLastCountedAt(newestMs, summary);
  return summary;
}

/** The steps for the real job: Gmail, Workers AI, Firestore and the Errata_Master sheet. */
export function liveTopicReaderSteps(): TopicReaderSteps {
  const threshold = Number(process.env.GUIDE_SUGGESTION_THRESHOLD ?? 10);
  const flagger = new CorrectionFlagger();
  const state = () => getDatabase().collection(COLLECTIONS.automationState).doc("topicReader");
  return {
    readMessagesSince: (afterMs) => readListMessagesSince(afterMs),
    chooseTopic: (text, findings) => chooseTopicArea(text, findings),
    recordSignal: recordTopicSignal,
    suggestGuide: (month, topicArea, count) => suggestGuideIfBusy(month, topicArea, count, threshold),
    flagCorrection: (publication, page, today) => flagger.flag(publication, page, today, randomUUID().slice(0, 8)),
    readLastCountedAt: async () => {
      const saved = Number((await state().get()).get("lastCountedAtMs") ?? 0);
      // On the first run, start 7 days back rather than reading the whole archive.
      return saved > 0 ? saved : Date.now() - 7 * 24 * 60 * 60 * 1000;
    },
    saveLastCountedAt: async (ms, summary) => {
      await state().set({ lastCountedAtMs: ms, lastRunAt: new Date().toISOString(), lastRun: summary }, { merge: true });
    },
  };
}
