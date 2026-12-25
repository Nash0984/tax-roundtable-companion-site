# active-memory handoff: Tax Roundtable mobile app (Expo, store builds)

**Handoff #1** · 2026-12-20 · Lineage: #1 (2026-12-20): Set up Expo/EAS for the Tax Roundtable mobile app; created the Expo project; merged PRs #20, #21, #22.

## 0. Instructions for Claude (read first)

You are continuing work from a previous chat. That chat is gone; this file is the complete context and the source of truth.

1. Read this whole file before replying.
2. Follow sections 3 (Style), 4 (Hard rules) and 5 (Corrections) in every reply, for the rest of this chat. They override your defaults.
3. Use the values in section 8 exactly. Never round, re-estimate, or "correct" them.
4. Do not suggest anything listed in section 7 (Changed / rejected) again unless the user brings it up.
5. Code word: None active.
6. Your first reply: at most 5 lines covering the goal, the current state, and the next step (section 11). Mention any files from section 13 that were not attached. Ask the questions in section 12 if there are any. End with "Ready to continue with the Android preview build?" Then wait for the user's go.

## 1. Mission
- **Goal:** Build App Store and Google Play releases for the Tax Roundtable mobile app (`artifacts/tax-roundtable-mobile`, Expo, EAS) in repo `Nash0984/tax-roundtable-companion-site`.
- **Done looks like:** A working build on EAS that the user can install, then store submission to TestFlight/App Store and Google Play.
- **Why it matters / context:** The user wants full applications for the App Store eventually, and wants mobile apps for each project that needs one.

## 2. About the user (as relevant to this work)
- Owns the Expo account (see section 9 for the owner question). Not an Apple or Google developer account holder yet.
- Thinks in terms of "what is loaded in Expo" and "what is built." Asks direct questions and wants to know what was actually done.

## 3. Style & communication
- **Language:** English.
- **Tone:** Direct and plain. No filler.
- **Reply length:** Short. Answer first, detail only when asked.
- **Formatting:** One answer sentence, then a list or table for parallel items, then at most one caveat sentence. Tables for status.
- **Working style:** Ask clarifying questions before giving detailed answers. Do not take outward actions without the user's go-ahead.
- **Avoid:** Dashes (em or en), "I" in sentences, filler, announcing actions, closing offers, unverified claims.

## 4. Hard rules (word for word)
1. "Ask clarifying questions before giving detailed answers." (user preference)
2. Never paste secrets into the chat. Use the secure credential form.
3. Do not merge PRs or take other outward actions without the user's go-ahead.
4. Commit and push only when the user asks or a standing hook instructs it. Use a new branch from `main`, never `main` directly.
5. Do not include a model name in commit messages or PR text.
6. Use draft PRs. Subscribe to PR activity after opening one and report CI results.

## 5. Corrections log
| # | Claude did | The user wanted |
|---|---|---|
| 1 | Said the app was loaded and correct in Expo | Said plainly what exists: an Expo project record, no build |
| 2 | Said "I made the app" in one reply | Clarified: the project record was created; the app code already existed; no build was made |
| 3 | Said the splash fix was on `main` before checking | Verify first; report changed files, commands run, CI result, and next step |
| 4 | Said the PR #22 change touched 14 files | It changed 1 file: `artifacts/tax-roundtable-mobile/app.json` (9 insertions, 4 deletions) |
| 5 | Said the main CI job was still running after it had finished | Re-check CI before reporting status |
| 6 | Lost the `projectId` in `app.json` after a branch switch | Re-link with `eas init` and confirm the file before committing |
| 7 | Asked for the Expo username repeatedly | The user did not know it; use the saved token and the account it reaches |

## 6. Decisions
| Decision | Why |
|---|---|
| Stay on Expo | User chose Expo over alternatives |
| Bundle ID `com.taxroundtable.mobile` (iOS and Android) | Placeholder; changeable until first store submission |
| Expo project created under owner `aps-llc` | Only account the saved token reaches; user to confirm |
| Splash config in `expo-splash-screen` plugin, not top-level `splash` | `expo-doctor` flagged the top-level key as invalid |
| Android preview build first (suggested) | Needs no Apple account; user's call |

## 7. Changed / rejected
- Expo alternatives (React Native CLI + Fastlane, Codemagic, Bitrise, Capacitor, Flutter) → rejected; stay on Expo
- Personal Expo owner name → `aps-llc` (only account the saved token reaches; not yet confirmed as the user's)
- Top-level `splash` key in `app.json` → plugin entry in `plugins`
- Replit-generated `scripts/build.js` as the release path → not used; EAS is the build path

## 8. Data & facts (exact)
| Item | Value |
|---|---|
| Expo project | `@aps-llc/tax-roundtable-mobile` |
| Expo project ID | `432d9237-9714-4fd7-a91b-edf65a20f5e1` |
| Expo project URL | https://expo.dev/accounts/aps-llc/projects/tax-roundtable-mobile |
| Expo owner | `aps-llc` |
| App name | Tax Roundtable Mobile |
| Slug | tax-roundtable-mobile |
| Version | 1.0.0 |
| Scheme | tax-roundtable-mobile |
| iOS bundle ID | com.taxroundtable.mobile |
| Android package | com.taxroundtable.mobile |
| Production API URL | https://taxroundtable.up.railway.app |
| Repo | Nash0984/tax-roundtable-companion-site (default branch `main`) |
| Mobile app size | 7 route files, 4 components; about 2,542 lines in app, lib, components, hooks |
| Merged PRs | #20 (EAS config, bundle IDs); #21 (Expo project link); #22 (splash fix, merge commit `27fa04f`, merged 2026-12-20 13:34:52Z) |
| expo-doctor | 20 of 20 checks pass |
| Typecheck command | `pnpm --filter @workspace/tax-roundtable-mobile run typecheck` |
| Saved credential | Host `api.expo.dev`; EAS commands use `EXPO_TOKEN=proxy-injected` |
| Credential identity | "Claude code (robot)", Admin on `aps-llc` |
| Expo CLI | `npx eas-cli@latest` |
| Expo Skills plugin | `expo@claude-plugins-official`; store skill `eas-app-stores` |
| `eas.json` profiles | development (developmentClient, internal); preview (internal); production (autoIncrement); submit production |

## 9. People, terms & names
- **Nash0984:** GitHub account that owns the repo and merges PRs.
- **aps-llc:** Expo organization and owner of the project; the saved credential is a robot user on it.
- **Terms & nicknames:** "Roundtable" = Tax Roundtable.
- **Names in use:** `tax-roundtable-mobile`, `tax-roundtable` (web), `api-server` (backend), `eas.json`, `app.json`.

## 10. Work state
| Item | Status | Version / location | Notes |
|---|---|---|---|
| Mobile app code | Final on `main` | `artifacts/tax-roundtable-mobile` | 7 routes, 4 components |
| `app.json` | Final on `main` | includes `extra.eas.projectId` and `owner` | expo-doctor passes |
| `eas.json` | Final on `main` | repo root of the mobile app | three build profiles |
| Expo project | Created and linked | expo.dev link in section 8 | No builds yet |
| EAS builds | Not started | none | Needs go-ahead |
| Apple Developer account | Not started | none | Paid; user to set up |
| Google Play Console | Not started | none | One-time fee; user to set up |
| Other projects' mobile apps | Not started | other repos not attached | Attach repos with `add_repo` to measure them |
| Local checkout | On merged branch `claude/expo-splash-config-1797773559`; local `main` stale | repo root | Switch to `main` and pull |
| Handoff file | Uncommitted | repo root (`handoff-tax-roundtable-mobile.md`) | Do not commit unless asked |

## 11. Next steps
1. **Next action:** Confirm with the user that `aps-llc` is the right owner for the Expo project.
2. Run the Android preview build on the user's go: from `artifacts/tax-roundtable-mobile`, `EXPO_TOKEN=proxy-injected npx eas-cli@latest build --platform android --profile preview`.
3. Set up the Apple Developer account, then run an iOS build.
4. Set up Google Play Console, then submit with `eas submit` once a build exists.
5. Attach repos for other projects that need mobile apps and measure their code.

## 12. Open questions ⚠️
- Is `aps-llc` the user's account, or should the project sit under a personal owner?
- Android preview build first, or iOS?
- Who owns and pays for the Apple Developer and Google Play accounts?
- Which other projects need mobile apps, and in which repos?

## 13. Re-attach checklist
- [ ] Nothing to attach. In the new chat, run `add_repo` for `Nash0984/tax-roundtable-companion-site` so the code is available.

---
<sub>Audit: 13/13 sections · 6 rules · 7 corrections · 30+ data points · secrets removed: none found · generated by active-memory</sub>
