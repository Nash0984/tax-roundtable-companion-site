---
name: Vite route metadata rendering
description: Vite HTML transform and build-hook behavior for crawler metadata on SPA routes.
---

For route-specific HTML in this Vite SPA, use `originalUrl` from the HTML transform context when it is present. During history fallback, `path` may be `/index.html` even when the request targeted another route.

**Why:** Using only `path` made every development request look like the home page. The static page asset is emitted late in Vite's build, so the page-metadata `generateBundle` hook must run with `order: "post"` to see it and emit route copies.

**How to apply:** Keep the URL source normalization and late asset emission together in the Vite metadata plugin whenever crawler-facing HTML is changed.
