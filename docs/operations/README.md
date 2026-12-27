# Operations & Automation

This space covers how Free Tax Prep Roundtable runs behind the scenes: scheduled automation jobs, the Google Sheets publication-corrections sync, IRS source monitoring, and production deployment setup.

## Operating Model

- **No auto-publishing**: Background jobs count topics, flag potential publication errors, detect changed IRS pages, and mark guides due for annual October review. Every result waits on the moderator desk (`/admin/`) until a moderator reviews and approves it.
- **Privacy first**: Scheduled jobs emit a single JSON summary line of counts when they finish and never log or store Roundtable message text, member names, or email addresses.
- **Resilient sync**: If the `Errata_Master` Google Sheet is temporarily unreachable, the site keeps serving the last synced copy and displays a freshness notice with the last successful sync timestamp.

## Contents

- [Automation Jobs](automation-jobs.md) — Schedules, workflows, and data boundaries for `topic-reader`, `corrections-sync`, `daily-checks`, `irs-source-watcher`, and `review-check`.
- [Deployment & Runbook](deployment-and-runbook.md) — Going-live checklist, Cloud SQL and legacy storage options, Cloud Run sizing, and Cloud Logging exclusions.
