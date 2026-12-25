import { plainText } from "@/page-parts/inline-text";
import type { Correction, Guide, GuideBlock, PublicSiteContent } from "@/site-content/site-content-types";

// The chat answers only from approved passages. Today those are the published guides and the
// Pub corrections a moderator has checked. Each passage keeps the exact words, where they came
// from, and the tax year, so a citation can always be proved against the stored text.

export type PassageKind = "guide" | "correction";

export interface Passage {
  /** Stable address used in citations, such as guide:qualifying-relative-gross-income-test:2 */
  id: string;
  kind: PassageKind;
  /** Where the passage sits, for example ["Qualifying relative: the gross income test", "The rule"]. */
  path: string[];
  text: string;
  /** Page on this site that shows the passage. */
  url: string;
  taxYear: number | null;
  /** IRS or other primary sources the guide or correction cites. */
  primarySources: { label: string; url: string }[];
  /** Date the content was last reviewed or verified, YYYY-MM-DD. */
  asOf: string;
}

const blockText = (block: GuideBlock): string => {
  if (block.kind === "paragraph") return plainText(block.text);
  if (block.kind === "steps") return block.items.map((item, index) => `${index + 1}. ${plainText(item)}`).join(" ");
  return [block.caption, ...block.rows.map((row) => row.map(plainText).join(": "))].filter(Boolean).join(". ");
};

const guidePassages = (guide: Guide): Passage[] => {
  const base = { kind: "guide" as const, taxYear: guide.taxYear, asOf: guide.lastReviewedOn, primarySources: guide.sources.map(({ label, url }) => ({ label, url })) };
  const summary: Passage = {
    ...base,
    id: `guide:${guide.slug}:answer`,
    path: [guide.title, "Short answer"],
    text: [plainText(guide.shortAnswer), plainText(guide.scope), plainText(guide.atYourSite)].filter(Boolean).join(" "),
    url: `/guides/${guide.slug}/`,
  };
  const sections = guide.sections.map(
    (section, index): Passage => ({
      ...base,
      id: `guide:${guide.slug}:${index}`,
      path: [guide.title, section.heading],
      text: section.blocks.map(blockText).filter(Boolean).join(" "),
      url: `/guides/${guide.slug}/#guide-section-${index}`,
    }),
  );
  const options = (guide.options ?? []).map(
    (option, index): Passage => ({
      ...base,
      id: `guide:${guide.slug}:option-${index}`,
      path: [guide.title, option.title],
      text: [option.bestFor && `Best for: ${option.bestFor}`, option.whatToDo && `What to do: ${option.whatToDo}`, option.downside && `Downside: ${option.downside}`]
        .filter(Boolean)
        .map((part) => plainText(String(part)))
        .join(" "),
      url: `/guides/${guide.slug}/`,
    }),
  );
  return [summary, ...sections, ...options].filter((passage) => passage.text.trim() !== "");
};

const correctionPassage = (correction: Correction): Passage => ({
  id: `correction:${correction.id}`,
  kind: "correction",
  path: ["Publication corrections", `${correction.publication} ${correction.page}`.trim()],
  text: [`${correction.publication} ${correction.page}: ${plainText(correction.whatIsWrong)}`, correction.whatToDoInstead && `Do this instead: ${plainText(correction.whatToDoInstead)}`]
    .filter(Boolean)
    .join(" "),
  url: "/errata/",
  taxYear: null,
  primarySources: correction.primarySources.map(({ label, url }) => ({ label, url })),
  asOf: correction.verifiedOn,
});

/** Everything the chat may quote: published guides, and corrections a moderator marked Verified. */
export function buildPassages(content: Pick<PublicSiteContent, "guides" | "corrections">): Passage[] {
  const guides = content.guides.filter((guide) => guide.status === "published").flatMap(guidePassages);
  const corrections = content.corrections.filter((correction) => correction.status === "Verified").map(correctionPassage);
  return [...guides, ...corrections];
}
