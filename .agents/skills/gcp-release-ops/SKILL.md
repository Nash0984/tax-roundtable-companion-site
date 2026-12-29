---
name: gcp-release-ops
description: >-
  Read-only inspection, post-deploy health verification, and safe rollback or
  change guardrails for Free Tax Prep Roundtable on Google Cloud
  (tax-roundtable-prod).
---

# Google Cloud Release & Ops (`tax-roundtable-prod`)

Use this skill to inspect the live production service, verify rollouts after a merge to `main`, or prepare owner-approved changes safely.

## Environment Constants

- **Project:** `tax-roundtable-prod` (single live production environment — no staging copy)
- **Region:** `us-east1`
- **Cloud Run service:** `tax-roundtable` (`https://tax-roundtable.cloud.run`)
- **Cloud SQL instance:** `tax-roundtable-db` (PostgreSQL 16 + pgvector, `db-g1-small`, database `tax_roundtable`)
- **Cloud Build auto-deploy trigger:** `rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt` (`global`, ID `f0ee3a44-6dd3-4fc4-a11d-b9ee87ace00b`, branch `^main$`)

## 1. Post-Deploy Health Smoke Checks (Read-Only)

Run after any merge/push to `main` once Cloud Build finishes:

```bash
curl -sS --max-time 10 https://tax-roundtable.cloud.run/api/healthz
curl -sS --max-time 10 https://tax-roundtable.cloud.run/api/livez
curl -sS --max-time 10 https://tax-roundtable.cloud.run/api/assistant/status
```

Confirm HTTP `200`, `"database":"connected"`, and `"providerConfigured":true`.

## 2. Read-Only Cloud Inspection

Always pass `--quiet`, `--project=tax-roundtable-prod`, and `--limit` on lists/log reads (under injected token auth, also pass `--billing-project=tax-roundtable-prod` on `gcloud iam` calls):

```bash
# Active Cloud Run revision, scaling, memory, probes, and env/secret bindings
gcloud run services describe tax-roundtable \
  --project=tax-roundtable-prod --region=us-east1 --format=json --quiet

# Recent revisions
gcloud run revisions list --service=tax-roundtable \
  --project=tax-roundtable-prod --region=us-east1 \
  --sort-by="~metadata.creationTimestamp" --limit=10 \
  --format="table(metadata.name,status.conditions[0].status,metadata.creationTimestamp)" --quiet

# Recent Cloud Run error logs (replace SINCE with ISO timestamp)
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="tax-roundtable" AND severity>=WARNING' \
  --project=tax-roundtable-prod --limit=20 --quiet

# Cloud SQL configuration and state
gcloud sql instances describe tax-roundtable-db \
  --project=tax-roundtable-prod \
  --format="json(state,databaseVersion,settings.tier,settings.deletionProtectionEnabled,settings.backupConfiguration,settings.ipConfiguration)" --quiet

# Monitoring policies and uptime checks
gcloud monitoring policies list --project=tax-roundtable-prod --limit=20 \
  --format="json(displayName,enabled,severity)" --quiet
gcloud monitoring uptime list-configs --project=tax-roundtable-prod --limit=20 \
  --format="json(displayName,httpCheck.path)" --quiet

# IAM service accounts (include --billing-project under token auth)
gcloud iam service-accounts list \
  --project=tax-roundtable-prod --billing-project=tax-roundtable-prod \
  --limit=20 --format="json(email,displayName,disabled)" --quiet
```

## 3. Rollback & Mutating Operations (Owner Approval Required)

**Never** execute IAM changes, deletions, API enablement, Cloud SQL patches, or Cloud Run mutations without explicit owner confirmation in chat.

To roll back live traffic to a previous healthy revision (only after owner confirms the target revision name from `gcloud run revisions list`):

```bash
gcloud run services update-traffic tax-roundtable \
  --project=tax-roundtable-prod --region=us-east1 \
  --to-revisions=<PREVIOUS_REVISION>=100 --quiet
```

Note: Database updates (`APPLY_DB_UPDATES=true`) stay backward-compatible with the prior revision, so traffic rollback does not require reversing schema changes.

To restore traffic to the latest ready revision after a fix deploys:

```bash
gcloud run services update-traffic tax-roundtable \
  --project=tax-roundtable-prod --region=us-east1 \
  --to-latest --quiet
```

## 4. Prohibited Autonomous Operations

Always stop, present the exact command with blast-radius explanation, and wait for explicit owner approval before running:

- `gcloud * delete` / `destroy` (e.g., deleting Artifact Registry repos or Cloud SQL instances)
- `gcloud * add-iam-policy-binding`, `remove-iam-policy-binding`, `set-iam-policy`
- `gcloud services enable` / `disable`
- `gcloud sql instances patch`
- `gcloud run deploy`, `gcloud run services update`, `gcloud run services update-traffic`
- `gcloud builds triggers update` / `delete`
- `gcloud billing *`, `gcloud organizations *`, `gcloud kms *`
