# Operations

How Free Tax Prep Navigator is deployed and run.

- [Deployment & Runbook](deployment-and-runbook.md): database updates on deploy, continuous deployment, sizing and alerts.
- [Mobile & Android App](mobile-and-android.md): local development, builds and App Links.

One scheduled job, the [nightly source check](deployment-and-runbook.md), runs once an owner has created it in Google Cloud. Reports submitted by members wait on the moderator desk (`/admin/`) until a moderator reviews them.
