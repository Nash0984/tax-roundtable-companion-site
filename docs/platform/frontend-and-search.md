# Frontend & Guide Search

The public site and moderator desk live in `artifacts/tax-roundtable/` and are built with React 19, Vite 8, Wouter, and TanStack Query.

## Route Map

Routes are registered in `artifacts/tax-roundtable/src/components/route-table.tsx` under Vite's configured `import.meta.env.BASE_URL`:

| Route | Component | Audience | Description |
| --- | --- | --- | --- |
| `/` | `HomePage` | Public | Quick search, starter tasks, newest guides, and recent publication corrections |
| `/guides/` | `GuideIndexPage` | Public | Filterable catalog of published how-to guides by topic area and starter set |
| `/guides/:slug/print/` | `PrintGuidePage` | Public | US Letter print-formatted view of a single guide |
| `/guides/:slug/` | `GuideDetailPage` | Public | Full guide with short answer, step-by-step sections, IRS citations, review dates, and helpfulness tally |
| `/site-ops/` | `SiteOpsPage` | Coordinators | Site operations guidance and IRS Publication 4299 privacy steps |
| `/search/` | `SearchPage` | Public | Full-site search across guides, publication corrections, forms, letters, reject codes, and tools |
| `/errata/` | `ErrataPage` | Public | Verified IRS publication corrections and member correction report form |
| `/files/` | `FilesPage` | Public | IRS publications, forms, desk aids, and starter links |
| `/handouts/` | `HandoutsPage` | Public | Audience-filtered printable client handouts and checklists |
| `/handouts/:id/` | `HandoutPage` | Public | Single printable client handout view |
| `/figures/` | `FiguresPage` | Public | Effective-dated tax year parameters and side-by-side comparisons |
| `/letters-and-rejects/` | `LettersAndRejectsPage` | Public | IRS letters and e-file reject code lookup with `?q` and `?kind=letter\|reject` filters |
| `/reject-codes/` | Redirect | Public | Replaces with `/letters-and-rejects/` for printed sheets and legacy bookmarks |
| `/prwora/` | `PrworaPage` | Public | Refundable credits and immigration status eligibility reference |
| `/tools/` | `ToolsPage` | Public | 18 browser-based desk calculators and checks |
| `/mobile/` | `MobileAppPage` | Public | Install guide for the web app and companion mobile app |
| `/taxpayer-resources/` | `TaxpayerResourcesPage` | Public | Taxpayer assistance, relief, and referral resources |
| `/training/` | `TrainingPage` | Public | Role-based volunteer training steps and IRS Link & Learn links |
| `/privacy/` | `AboutTheSitePage` | Public | Public privacy disclosure sourced from `site_pages` |
| `/accessibility/` | `AboutTheSitePage` | Public | Public accessibility statement sourced from `site_pages` |
| `/assistant/` | `AssistantPage` | Public | Tax law assistant: answers from IRS sources and guides, with citations |
| `/calendar/` | `CalendarPage` | Public | National IRS tax dates and partner events |
| `/calendar/submit/` | `CalendarSubmitPage` | Public | Submit a partner event for moderator review |
| `/admin/` | `AdminPage` | Moderators | Moderator desk for drafts, review-due guides, errata queue, topic signals, and sync status |
| `/admin/events/` | `AdminEventsPage` | Moderators | Moderator review queue for submitted partner events |
| `/admin/sign-in/` | `SignInPage` | Moderators | Moderator sign-in view |
| `/sign-in/*?` | `NeonSignInPage` | Partners | Partner sign-in route |
| `/sign-up/*?` | `NeonSignUpPage` | Partners | Partner sign-up route |

## Data Loading

`SiteDataProvider` (`artifacts/tax-roundtable/src/lib/site-data.tsx`) wraps the application in a TanStack Query client and loads live data from split endpoints so routes download only what they need:

- `GET /api/site/shell` (shared navigation, seasons, prompts, settings, and lightweight metadata)
- `GET /api/site/figures` (tax parameters and parameter topics)
- `GET /api/site/letters-and-rejects` (IRS letters and e-file reject codes)
- `GET /api/site/training` (training tracks, roles, steps, and resources)
- Legacy aggregate `GET /api/site/bootstrap` (retained for compatibility and verification)
- Moderator desk `GET /api/site/moderator` (authenticated moderator view)

There is no bundled fallback: when the database is unavailable, the API returns HTTP `503` and the page displays an explicit error banner.

## Tax Law Assistant

The `/assistant/` page sends the question to `POST /api/assistant/ask/stream`. The API server performs hybrid PostgreSQL full-text search + pgvector retrieval (`artifacts/api-server/src/lib/assistant-retrieval.ts`), asks the configured model for an answer that cites those passages, and checks every citation, figure, and quote before the answer counts as verified (`assistant-verification.ts`). Without a model key, the page shows the matching sources and no written answer.
