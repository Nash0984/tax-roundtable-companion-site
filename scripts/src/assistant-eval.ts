// Asks the live assistant a fixed set of volunteer questions and scores the replies.
// Run: node scripts/src/assistant-eval.ts [site address] [question file]
import fs from "node:fs";

export interface EvalCase {
  question: string;
  /** A pattern that at least one retrieved source must match. */
  source: string;
  /** A pattern the shown answer must match, so an answer to some other question does not count. */
  answer: string;
}

export interface Reply {
  status: string;
  answer?: string | null;
  evidence?: { title: string; section: string; text: string }[];
  verification?: { rejectionReasons?: string[] };
}

/** The goal is every question. This leaves room for one or two to vary between runs. */
const LOWEST_ANSWER_SHARE = 0.9;

export function score(cases: EvalCase[], replies: Reply[]) {
  const sources = replies.map((reply) =>
    (reply.evidence ?? []).map((item) => `${item.title} ${item.section} ${item.text}`),
  );
  const missed = cases
    .filter(({ source }, i) => !sources[i]!.some((text) => new RegExp(source, "i").test(text)))
    .map(({ question }) => question);
  const leaked = cases.filter((_, i) => sources[i]!.some((text) => text.includes("{{"))).map(({ question }) => question);
  const shown = replies.map((reply) => reply.status === "verified_answer");
  const right = cases.map(({ answer }, i) => shown[i]! && new RegExp(answer, "i").test(replies[i]!.answer ?? ""));
  const answered = right.filter(Boolean).length;
  const offTopic = cases.filter((_, i) => shown[i] && !right[i]).map(({ question }) => question);
  const failed = missed.length > 0 || leaked.length > 0 || answered < cases.length * LOWEST_ANSWER_SHARE;
  const reasons: Record<string, number> = {};
  for (const reason of replies.flatMap((reply) => reply.verification?.rejectionReasons ?? []).sort()) {
    reasons[reason] = (reasons[reason] ?? 0) + 1;
  }
  return { answered, missed, leaked, offTopic, failed, reasons };
}

async function main(site: string, file: string) {
  const cases = JSON.parse(fs.readFileSync(new URL(file, import.meta.url), "utf8")) as EvalCase[];
  const replies: Reply[] = [];
  for (const { question } of cases) {
    const response = await fetch(new URL("/api/assistant/ask", site), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      const body = (await response.text()).slice(0, 300);
      throw new Error(`The live assistant refused "${question}" with HTTP ${response.status}: ${body}`);
    }
    replies.push((await response.json()) as Reply);
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  const result = score(cases, replies);
  const report = [
    `## Assistant evaluation: ${result.answered} of ${cases.length} answered`,
    "",
    "| Question | Result |",
    "| --- | --- |",
    ...cases.map(({ question }, i) => `| ${question} | ${replies[i]!.status} |`),
    "",
    `Shown, but without the expected fact: ${result.offTopic.join("; ") || "none"}`,
    `Expected source not retrieved: ${result.missed.join("; ") || "none"}`,
    `Raw placeholders shown: ${result.leaked.join("; ") || "none"}`,
    `Why drafts were rejected: ${Object.entries(result.reasons).map(([name, n]) => `${name} ${n}`).join(", ") || "none"}`,
  ].join("\n");
  console.log(report);
  cases.forEach(({ question }, i) => console.log(`\n${question}\n${replies[i]!.answer ?? replies[i]!.status}`));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  if (result.failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  await main(process.argv[2] ?? "https://free-tax-prep-navigator.cloud.run", `./${process.argv[3] || "assistant-eval.json"}`);
}
