# Database Schema

The relational reference schema is defined in `lib/db/migrations/0002-relational-reference-schema.sql` and seeded by `lib/db/seeds/0002-seed-verified-reference-data.sql`. It records its migration entry in `schema_migrations` (`0002-relational-reference-schema.sql`) and leaves any legacy `documents` table untouched until explicitly retired.

## Core Reference Tables

### `tax_seasons`
Tracks tax years and filing season calendars.
- **Primary key**: `tax_year` (`integer`)
- **Key columns**: `filing_season_year`, `is_active`, `season_opens_on`, `filing_deadline_on`, `annual_review_on`, `notes`, `updated_at`
- **Constraints**: Partial unique index `tax_seasons_single_active_idx` enforces at most one row with `is_active = true`.

### `topic_areas`
Controlled vocabulary for the site's topic areas.
- **Primary key**: `id` (`text`)
- **Key columns**: `name`, `description`, `sort_order`, `is_active`, `updated_at`

### `starter_sets`
Curated starter groupings shown on the guide index.
- **Primary key**: `id` (`text`)
- **Key columns**: `label`, `sort_order`, `is_active`, `updated_at`

### `tax_parameters`
Effective-dated federal or jurisdictional tax thresholds, amounts, and rules with primary-source citations.
- **Primary key**: `id` (`uuid`, default `gen_random_uuid()`)
- **Key columns**: `parameter_key`, `label`, `jurisdiction` (default `'US-FED'`), `tax_year` (FK -> `tax_seasons`), `effective_from`, `effective_to`, `value_type`, `value_numeric`, `value_text`, `unit`, `authority_citation`, `authority_url`, `status`, `supersedes_id` (self-FK), `verified_on`, `notes`
- **Constraints**:
  - `value_type` in `('currency', 'integer', 'decimal', 'percent', 'text', 'boolean')`
  - `status` in `('draft', 'active', 'superseded')`
  - `authority_url` must be empty or start with `https://`
  - `effective_to IS NULL OR effective_to >= effective_from`
  - Partial unique index `tax_parameters_active_unique_idx` on `(parameter_key, jurisdiction, tax_year)` where `status = 'active'`

### `publications`
Official IRS publications and reference PDFs.
- **Primary key**: `id` (`text`)
- **Key columns**: `pub_code`, `title`, `tax_year` (FK -> `tax_seasons`), `revision_label`, `published_on`, `tag`, `is_current`, `official_url`, `note`, `sort_order`
- **Constraints**: `tag` in `('Current tax year', 'Evergreen', 'Prior tax year', 'Coordinator example')`; `official_url` must start with `https://`.

## Content & Corrections Tables

### `guides`
Volunteer how-to guides with structured sections, IRS source lists, review schedules, and helpfulness tallies.
- **Primary key**: `slug` (`text`)
- **Key columns**: `title`, `topic_area` (FK -> `topic_areas`), `tax_year` (FK -> `tax_seasons`), `status`, `summary`, `short_answer`, `scope`, `source_line`, `at_your_site`, `options_heading`, `options` (`jsonb`), `sections` (`jsonb`), `sources` (`jsonb`), `references_list` (`text[]`), `starter_sets` (`text[]`), `keywords` (`text[]`), `last_reviewed_on`, `next_review_on`, `review_trigger`, `source_changed_urls` (`text[]`), `helpful_yes`, `helpful_no`
- **Constraints**: `status` in `('draft', 'published', 'archived')`; `helpful_yes >= 0`; `helpful_no >= 0`; indexed on `(status, tax_year)`.

### `pub_corrections`
Errata and corrections to IRS training publications (such as Pub. 4012).
- **Primary key**: `id` (`text`)
- **Key columns**: `publication_id` (FK -> `publications`), `publication_label`, `tax_year` (FK -> `tax_seasons`), `page`, `also_affects`, `what_is_wrong`, `what_to_do_instead`, `related_guide_slug` (FK -> `guides`), `status`, `show_on_site`, `verified_on`, `primary_sources` (`jsonb`), `reported_by`, `reported_on`, `external_source_type`, `external_source_id`
- **Constraints**: `status` in `('Reported', 'Source checked', 'Verified', 'Resolved in new edition')`; partial unique index `pub_corrections_external_source_idx` on `(external_source_type, external_source_id)` when non-empty.

## Site Configuration & Navigation Tables

| Table | Primary Key | Purpose |
| --- | --- | --- |
| `site_links` | `id` (`text`) | Starter links, verified external tools, and official IRS training resources (`kind` in `('starter-link', 'tool', 'training')`, `url` must start with `https://`) |
| `site_prompts` | `id` (`text`) | Home quick tasks and assistant starter prompts (`placement` in `('home_task', 'assistant_starter')`) |
| `site_settings` | `setting_key` (`text`) | Key-value site configuration strings |

## Automation & Moderator Tables

| Table | Primary Key | Purpose |
| --- | --- | --- |
| `sync_state` | `source_key` (`text`) | Cursor, SHA-256 fingerprint, and last run status for `groupsio_api`, `gmail_list`, `irs_url`, and `sheet_sync` |
| `topic_signals` | `id` (`serial`) | Privacy-preserving monthly message counts per `(month, topic_area, subgroup_name)` (`month` matches `^[0-9]{4}-[0-9]{2}$`) |
| `guide_suggestions` | `id` (`uuid`) | Moderator queue of suggested guide topics and draft outlines (`status` in `('open', 'closed')`) |
| `moderators` | `email` (`text`) | Moderator allowlist (`role` in `('owner', 'moderator', 'reviewer')`, `is_active` flag) |

## Additional Tables (Migrations `0003`–`0020`)

Beyond the 14 core tables from `0002` (and `schema_migrations` from `0001`), additive migrations add 22 tables for a total of 36 application tables:

| Migration | Tables | Purpose |
| --- | --- | --- |
| `0003` | `rag_chunks`, `rag_embedding_checkpoints` | Hybrid FTS + pgvector guide/source chunks and embedding progress checkpoints |
| `0004` | `partner_events` | National partner events and moderator review submissions |
| `0006` | `training_steps`, `training_step_resources`, `training_tracks` | Volunteer certification tracks, steps, and linked IRS training resources |
| `0007` | `training_roles`, `training_role_steps`, `training_role_resources`, `partner_event_roles` | Role-based training mappings and event audience roles |
| `0008` | `training_source_types`, `training_stages` | Controlled metadata for training sources and stages |
| `0009` | `irs_calendar_milestones` | National IRS filing season calendar milestones |
| `0012` | `efile_reject_codes` | TaxSlayer and IRS MeF e-file reject code reference entries |
| `0013` | `handouts` | Bilingual and audience-filtered printable client handouts |
| `0014` | `immigration_statuses` | Immigration status definitions and work-permit code lookups for `/prwora/` |
| `0015` | `irs_letters` | IRS notice and letter reference guides |
| `0016` | `search_synonyms` | Search synonym expansions for client-side and server-side lookup |
| `0017` | `tax_number_topics` | Grouping metadata for `/figures/` tax parameters |
| `0018` | `site_pages` | Database-backed public pages (`/privacy/`, `/accessibility/`) |
| `0019` | `tipped_occupations` | IRS qualified tipped occupation codes for Schedule 1-A |
| `0020` | `rag_chunk_embeddings_v2` | 1536-dimension embeddings stored beside `rag_chunks` |
