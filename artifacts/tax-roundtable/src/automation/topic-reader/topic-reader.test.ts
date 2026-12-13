import { describe, expect, it } from "vitest";
import { readTopicChoice, guessTopicFromKeywords } from "./choose-topic-area";
import { countTopicsInNewMessages, type TopicReaderSteps } from "./count-topics-in-new-messages";
import { findTextPatterns } from "./find-text-patterns";
import { CorrectionFlagger } from "./flag-possible-correction";
import { htmlToText, keepNewWordsOnly, messageToText } from "./read-list-messages";
import type { TopicSignal } from "./record-topic-signal";

const MESSAGE =
  "[TaxRoundtable] Pub 4012 page C-3 is wrong\n\nHi all, my client Jo Smith (SSN 123-45-6789, DOB 03/04/1961, jo@example.org) " +
  "is a qualifying relative. Pub 4012 page C-3 still shows $5,200 for TY2026. TaxSlayer rejected with IND-181-01. Form 8962 too.";

describe("text patterns", () => {
  it("finds tax years, forms, reject codes, software and publication pages", () => {
    const findings = findTextPatterns(MESSAGE);
    expect(findings.taxYears).toEqual(["2026"]);
    expect(findings.references).toEqual(expect.arrayContaining(["Pub 4012", "Form 8962"]));
    expect(findings.rejectCodes).toEqual(["IND-181-01"]);
    expect(findings.softwareNames).toEqual(["TaxSlayer"]);
    expect(findings.publicationPages[0]).toEqual({ publication: "Pub 4012", page: "p. C-3" });
    expect(findings.mentionsAnError).toBe(true);
  });
});

describe("Workers AI answers", () => {
  it("keeps only known topic ids and that topic's fixed sub-tags", () => {
    expect(readTopicChoice({ topicArea: "tax-law-and-forms", subTags: ["dependents", "Jo Smith", "rejects"], reportsPublicationError: true })).toEqual({
      topicArea: "tax-law-and-forms",
      subTags: ["dependents"],
      reportsPublicationError: true,
    });
    expect(readTopicChoice({ topicArea: "Jo Smith's taxes" })).toBeNull();
  });

  it("falls back to keywords", () => {
    expect(guessTopicFromKeywords("Got a reject on e-file today")).toBe("software-and-efile");
    expect(guessTopicFromKeywords("hello")).toBeNull();
  });
});

describe("reading Gmail messages", () => {
  it("drops quoted replies, signatures and the list footer", () => {
    const body = "New point here.\n> old quoted line\nOn Mon, Dec 7, 2026 at 9:00 AM Someone wrote:\n> more";
    expect(keepNewWordsOnly(body)).toBe("New point here.");
    expect(keepNewWordsOnly("Question?\n-- \nJo Smith, Site Coordinator")).toBe("Question?");
    expect(keepNewWordsOnly("Question?\n_._,_._,_\nGroups.io Links:\nYou receive all messages")).toBe("Question?");
  });

  it("joins the subject and the new words", () => {
    const text = messageToText({
      payload: {
        headers: [{ name: "Subject", value: "[TaxRoundtable] W-7 question" }],
        mimeType: "multipart/alternative",
        parts: [{ mimeType: "text/plain", body: { data: Buffer.from("Does a CAA need to see the original?").toString("base64url") } }],
      },
    });
    expect(text).toBe("W-7 question\n\nDoes a CAA need to see the original?");
  });
});

describe("the topic reader job", () => {
  it("counts topics, flags a correction and stores no message text", async () => {
    const stored: unknown[] = [];
    let savedAt = 0;
    let textSentToTopicChooser = "";
    const steps: TopicReaderSteps = {
      async *readMessagesSince() {
        yield { receivedAtMs: Date.UTC(2026, 11, 10, 15), text: MESSAGE };
      },
      chooseTopic: async (text) => {
        textSentToTopicChooser = text;
        return { topicArea: "training-cert-and-errata", subTags: ["publication-errors"], reportsPublicationError: true, chosenBy: "workers-ai" };
      },
      recordSignal: async (signal: TopicSignal) => {
        stored.push(signal);
        return 12;
      },
      suggestGuide: async (month, topicArea, count) => {
        stored.push({ month, topicArea, count });
        return count >= 10;
      },
      flagCorrection: async (publication, page) => {
        stored.push({ publication, page });
        return true;
      },
      readLastCountedAt: async () => 0,
      saveLastCountedAt: async (ms, summary) => {
        savedAt = ms;
        stored.push(summary);
      },
    };

    const summary = await countTopicsInNewMessages(steps, () => new Date("2026-12-12T15:00:00Z"));
    expect(summary).toEqual({ messagesRead: 1, messagesCounted: 1, messagesWithoutTopic: 0, correctionsFlagged: 1, guideIdeasAdded: 1 });
    expect(savedAt).toBe(Date.UTC(2026, 11, 10, 15));
    expect(stored).toContainEqual({ month: "2026-12", topicArea: "training-cert-and-errata", subTags: ["publication-errors"], references: expect.arrayContaining(["Pub 4012"]), possibleGuideError: true });

    // Personal details never reach Workers AI.
    for (const detail of ["123-45-6789", "03/04/1961", "jo@example.org"]) expect(textSentToTopicChooser).not.toContain(detail);
    // Nothing stored holds message words or names.
    const everythingStored = JSON.stringify(stored);
    for (const words of ["Jo Smith", "Hi all", "qualifying relative", "rejected", "$5,200"]) expect(everythingStored).not.toContain(words);
  });
});

describe("the topic reader under volume", () => {
  it("saves its place after each message, so a stop partway never counts one twice", async () => {
    const counted: number[] = [];
    let savedAt = 0;
    let failedOnce = false;
    const times = Array.from({ length: 300 }, (_, index) => Date.UTC(2026, 11, 1) + index * 60_000);
    const steps: TopicReaderSteps = {
      async *readMessagesSince(afterMs) {
        for (const time of times) if (time > afterMs) yield { receivedAtMs: time, text: "Form 8962 question" };
      },
      chooseTopic: async () => ({ topicArea: "tax-law-and-forms", subTags: [], reportsPublicationError: false, chosenBy: "keywords" }),
      recordSignal: async () => {
        if (counted.length === 150 && !failedOnce) {
          failedOnce = true;
          throw new Error("Firestore is down");
        }
        counted.push(1);
        return counted.length;
      },
      suggestGuide: async () => false,
      flagCorrection: async () => false,
      readLastCountedAt: async () => savedAt,
      saveLastCountedAt: async (ms) => {
        savedAt = ms;
      },
    };
    await expect(countTopicsInNewMessages(steps)).rejects.toThrow("Firestore is down");
    expect(savedAt).toBe(times[149]);
    await countTopicsInNewMessages(steps);
    expect(counted.length).toBe(300);
  });
});

describe("flagging corrections", () => {
  it("adds one row per publication and page, with no message words", async () => {
    const appended: unknown[] = [];
    const flagger = new CorrectionFlagger(
      async () => [{ id: "x", publication: "Pub 4012", page: "p. B-25", status: "Reported" } as never],
      async (row) => void appended.push(row),
    );
    expect(await flagger.flag("Pub 4012", "p. B-25", "2026-12-12", "a")).toBe(false);
    expect(await flagger.flag("Pub 4012", "p. C-3", "2026-12-12", "b")).toBe(true);
    expect(await flagger.flag("Pub 4012", "p. C-3", "2026-12-12", "c")).toBe(false);
    expect(appended).toEqual([
      expect.objectContaining({ publication: "Pub 4012", page: "p. C-3", whatIsWrong: "", status: "Reported", showOnSite: false, reportedBy: "Topic reader" }),
    ]);
  });
});

describe("turning list message HTML into text", () => {
  it("drops script and style blocks, even an unclosed one", () => {
    expect(htmlToText("<p>Keep</p><SCRIPT>drop()</SCRIPT><style>p{}</style><p>this</p>").replace(/\s+/g, " ").trim()).toBe("Keep this");
    expect(htmlToText("<p>Keep</p><script>never closed").trim()).toBe("Keep");
  });
});

