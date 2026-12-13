# Free Tax Prep Roundtable (Replit Preview)

A read-only Replit preview of the Free Tax Prep Roundtable reference site for VITA and TCE volunteers, built from bundled, primary-source-checked sample content while keeping the original imported Next.js/Vercel source untouched in `.migration-backup/`.

## Run & Operate

- `pnpm --filter @workspace/tax-roundtable run dev` — run the Replit web preview (port 20756 via workflow `artifacts/tax-roundtable: web`)
- `pnpm run typecheck` — full typecheck across all packages
- `PORT=20756 BASE_PATH=/ pnpm --filter @workspace/tax-roundtable run build` — production build for the web preview

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Web preview (`artifacts/tax-roundtable`): React 19, Vite 7, Wouter, Tailwind CSS v4, Lucide icons
- Local guide search (`artifacts/tax-roundtable/src/assistant/`): in-memory BM25 passage search over published bundled guides and verified corrections (no manuals corpus, vector index, or external LLM calls)

## Where things live

- `artifacts/tax-roundtable/content/sample-site-content.json` — bundled read-only sample guides, source-checked Pub. 4012 examples, external IRS publication links, and starter links
- `artifacts/tax-roundtable/src/pages/` — public pages (`public-pages.tsx`), local guide search (`assistant-page.tsx`), read-only moderator desk (`admin-pages.tsx`), and 404 (`not-found.tsx`)
- `artifacts/tax-roundtable/src/assistant/` — passage builder, BM25 search, extractive composer, and answer checker
- `artifacts/tax-roundtable/src/privacy/find-taxpayer-id-numbers.ts` — client-side personal-details filter (blocks SSN/ITIN/EIN, email, and phone numbers in search and guide-search inputs)
- `.migration-backup/` — original imported GitHub/Vercel Next.js repository backup (read-only reference)

## Architecture decisions

- **Read-only sample mode on Replit**: All forms, helpful buttons, and moderator actions clearly explain that nothing is saved, sent, or reviewed in this preview. No database, authentication, or Railway configuration is used.
- **Verified links only**: Unresolved custom documents and unverified third-party tools are omitted rather than rendered as broken placeholders.
- **Honest search scope**: "Ask the guides" runs in-memory BM25 strictly over published bundled guides and Verified corrections; linked IRS PDFs are not indexed.

## Gotchas

- Always pass `PORT` and `BASE_PATH` when running `vite build` from the shell (managed workflows inject them automatically).
- Do not edit `.migration-backup/` or push Replit monorepo commits onto the Vercel production `main` branch.
