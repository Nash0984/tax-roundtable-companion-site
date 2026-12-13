// Runs one automation job, by name. Cloud Run jobs call this with the job name, for example:
//   node dist/jobs/run-job.mjs topic-reader
// Each job prints a one-line summary of counts. Summaries never include message text.

import { syncCorrectionsToSite } from "@/corrections/sync-corrections-to-site";
import { watchIrsSources } from "./irs-source-watcher/watch-irs-sources";
import { markGuidesDueForReview } from "./review-check/mark-guides-due-for-review";
import { countTopicsInNewMessages, liveTopicReaderSteps } from "./topic-reader/count-topics-in-new-messages";

export const JOBS: Record<string, () => Promise<object>> = {
  "topic-reader": () => countTopicsInNewMessages(liveTopicReaderSteps()),
  "irs-source-watcher": () => watchIrsSources(),
  "review-check": () => markGuidesDueForReview(),
  "corrections-sync": () => syncCorrectionsToSite(),
  // The two daily checks in one run, so the site needs only 3 Cloud Scheduler jobs
  // (Cloud Scheduler's free tier covers 3 jobs per billing account).
  "daily-checks": async () => ({ irsSources: await watchIrsSources(), reviewCheck: await markGuidesDueForReview() }),
};

async function main() {
  const name = process.argv[2] ?? "";
  const job = JOBS[name];
  if (!job) {
    console.error(`Name a job to run: ${Object.keys(JOBS).join(", ")}`);
    process.exit(2);
  }
  const summary = await job();
  console.log(JSON.stringify({ job: name, ...summary }));
  if ("succeeded" in summary && summary.succeeded === false) process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The job stopped with an unknown error.");
  process.exit(1);
});
