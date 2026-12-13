# Frontend & Guide Search

The public site and moderator desk live in `artifacts/tax-roundtable/` and are built with React 19, Vite 7, Wouter, and TanStack Query.

## Route Map

Routes are registered in `artifacts/tax-roundtable/src/components/route-table.tsx` under Vite's configured `import.meta.env.BASE_URL`:

| Route | Component | Audience | Description |
| --- | --- | --- | --- |
| `/` | `HomePage` | Public | Quick search, starter tasks, newest guides, and recent publication corrections |
| `/guides/` | `GuideIndexPage` | Public | Filterable catalog of published how-to guides by topic area and starter set |
| `/guides/:slug/` | `GuideDetailPage` | Public | Full guide with short answer, step-by-step sections, IRS citations, review dates, and helpfulness tally |
| `/guides/:slug/print/` | `PrintGuidePage` | Public | US Letter print-formatted view of a single guide |
| `/search/` | `SiteSearchPage` | Public | Full-site search across guides, publication corrections, and files |
| `/errata/` | `ErrataPage` | Public | Verified IRS publication corrections and member correction report form |
| `/files/` | `FilesPage` | Public | IRS publications, forms, desk aids, and starter links |
| `/assistant/` | `AssistantPage` | Public | "Ask the guides" local BM25 passage search and extractive answer view |
| `/admin/` | `AdminPage` | Moderators | Moderator desk for drafts, review-due guides, errata queue, topic signals, and sync status |
| `/admin/sign-in/` | `SignInPage` | Moderators | Moderator sign-in view |

## Data Loading

`SiteDataProvider` (`artifacts/tax-roundtable/src/lib/site-data.tsx`) wraps the application in a TanStack Query client and loads live data from the API server (`GET /api/site/bootstrap` and `GET /api/site/moderator`). Bundled sample content in `artifacts/tax-roundtable/content/sample-site-content.json` provides the fallback reference structure for offline/sample previews.

## Local Guide Search ("Ask the guides")

The `/assistant/` page uses a deterministic, in-memory search pipeline in `artifacts/tax-roundtable/src/assistant/` with no external LLM calls or vector database:

1. **Passage builder (`passages.ts`)** — Splits published guides and verified publication corrections into searchable passages with source citations. Linked external IRS PDFs are intentionally not indexed.
2. **BM25 ranking (`search-passages.ts`)** — Scores passages against the volunteer's query using in-memory BM25 term weighting.
3. **Extractive composer (`compose-answer.ts`)** — Assembles an answer strictly from matched passages and their cited IRS sources.
4. **Answer checker (`check-answer.ts`)** — Verifies that composed output stays grounded in the matched passages before rendering.
