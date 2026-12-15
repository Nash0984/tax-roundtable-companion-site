---
name: UI naming and search conventions
description: Standing product naming and search rules for Free Tax Prep Roundtable.
---

- Call the administration area **Admin** (never "Moderator desk").
  - **Why:** The user explicitly repeated this preference so labels stay plain and direct.
  - **How to apply:** Use "Admin" in page titles, headings, links, and UI copy for `/admin/`.

- Unify search across every search box on the site, with user-facing URLs at `/search/` and `/ask/` (never behind `/api/`).
  - **Why:** Having different search engines behind different inputs breaks user trust and hides official IRS publications from plain-English queries.
  - **How to apply:** Route all search boxes through the single PostgreSQL hybrid retrieval engine; keep `/api/*` strictly as behind-the-scenes JSON endpoints.

- Default the main lookup/Q&A tab label to **Search** (editable via Neon `site_settings.search_tab_label`) with an Admin toggle for **Dear Brad** mode (`site_settings.dear_brad_mode`).
  - **Why:** "Search" is welcoming for simple tax questions; "Dear Brad" is an inside reference to a roundtable member who writes a "Dear Iris" column.
  - **How to apply:** Keep all site labels, banners, URLs, and toggles stored in Neon `site_settings` and editable in `/admin/`.
