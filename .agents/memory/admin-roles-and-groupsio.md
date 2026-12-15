---
name: Admin roles and Groups.io boundary
description: Product decisions for role names, the dormant member gate, and Groups.io email ownership.
---

Use `admin` rather than `owner` for the highest application role. Keep `moderator`; do not include a `reviewer` role. Include a `member` role, but keep member-only content access dormant until explicitly enabled. Groups.io remains responsible for group email and discussion. The product owner is the Groups.io group owner (`taxroundtable.groups.io`) and holds the owner account, so read-only owner-level Groups.io API endpoints (topics across main and subgroups, plus member/moderator/owner lookup) are available without needing external buy-in.

**Why:** The product owner specified these role names, confirmed they hold the Groups.io owner account, and wants the site to complement, not replace, the existing Groups.io listserv.

**How to apply:** Use these names and boundaries when implementing authentication, authorization, member access, and community email behavior. Do not treat the role table by itself as working access control.
