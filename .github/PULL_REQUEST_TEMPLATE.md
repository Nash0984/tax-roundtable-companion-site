## Summary

<!-- Briefly describe what changed and why. -->

> **Production deploy notice:** Merging to `main` immediately triggers Cloud Build (`rmgpgab-tax-roundtable-us-east1-Nash0984-tax-roundtable-compoqt`) and deploys to live Cloud Run at `https://tax-roundtable.cloud.run`. Confirm GitHub Actions CI is green and production rollout is intended before merging.

## Verification Checklist

- [ ] `./scripts/verify.sh` passes locally under Node.js 26 and `pnpm@10.26.1` (`audit:deps`, `validate:gitbook`, `typecheck`, `test`, and production builds).
- [ ] Database changes (if any): new `.sql` file appended to `lib/db/src/update-list.ts`, backward-compatible with the currently serving revision, no already-applied file edited, and no non-transactional SQL (such as `CREATE INDEX CONCURRENTLY`).
- [ ] Privacy & links: taxpayer ID/PII filters (`find-taxpayer-id-numbers.ts` and `privacy.ts`) are intact, no secrets/PII added, and all external reference links use `https://`.
- [ ] Scope: `.migration-backup/` untouched and `minimumReleaseAge: 1440` in `pnpm-workspace.yaml` preserved.
