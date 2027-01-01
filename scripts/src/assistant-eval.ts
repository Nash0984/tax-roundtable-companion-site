// Asks the live assistant a fixed set of volunteer questions and scores the replies.
// Run: node scripts/src/assistant-eval.ts [site address]
import fs from "node:fs";

export interface EvalCase {
  question: string;
  /** A pattern that at least one retrieved source must match. */
  source: string;
}

export interface Reply {
  status: string;
  evidence?: { title: string; section: string; text: string }[];
  verification?: { rejectionReasons?: string[] };
}

/** Below the first measured share (14 of 28), with room for the model to vary. */
const LOWEST_ANSWER_SHARE = 0.4;

export function score(cases: EvalCase[], replies: Reply[]) {
  const sources = replies.map((reply) =>
    (reply.evidence ?? []).map((item) => `${item.title} ${item.section} ${item.text}`),
  );
  const missed = cases
    .filter(({ source }, i) => !sources[i]!.some((text) => new RegExp(source, "i").test(text)))
    .map(({ question }) => question);
  const leaked = cases.filter((_, i) => sources[i]!.some((text) => text.includes("{{"))).map(({ question }) => question);
  const answered = replies.filter((reply) => reply.status === "verified_answer").length;
  const failed = missed.length > 0 || leaked.length > 0 || answered < cases.length * LOWEST_ANSWER_SHARE;
  const reasons: Record<string, number> = {};
  for (const reason of replies.flatMap((reply) => reply.verification?.rejectionReasons ?? []).sort()) {
    reasons[reason] = (reasons[reason] ?? 0) + 1;
  }
  return { answered, missed, leaked, failed, reasons };
}

async function main(site: string) {
  const cases = JSON.parse(fs.readFileSync(new URL("./assistant-eval.json", import.meta.url), "utf8")) as EvalCase[];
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
    const raw = await response.json(); replies.push(raw as Reply); console.log('RAW ' + Buffer.from(JSON.stringify({ question, raw })).toString('base64'));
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
    `Expected source not retrieved: ${result.missed.join("; ") || "none"}`,
    `Raw placeholders shown: ${result.leaked.join("; ") || "none"}`,
    `Why drafts were rejected: ${Object.entries(result.reasons).map(([name, n]) => `${name} ${n}`).join(", ") || "none"}`,
  ].join("\n");
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  if (result.failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  await main(process.argv[2] ?? "https://tax-roundtable.cloud.run");
}
