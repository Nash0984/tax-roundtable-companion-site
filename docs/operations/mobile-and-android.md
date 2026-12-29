# Mobile & Android App

The Expo / React Native companion app lives in `artifacts/tax-roundtable-mobile` (`@workspace/tax-roundtable-mobile`, package ID `com.taxroundtable.mobile`, EAS owner `aps-llc`).

## Local development

```bash
pnpm --filter @workspace/tax-roundtable-mobile run dev
pnpm --filter @workspace/tax-roundtable-mobile run android
```

By default, `dev` sets `EXPO_PUBLIC_API_URL=https://tax-roundtable.cloud.run` and listens on `PORT` (default `24498`). Override `EXPO_PUBLIC_API_URL` or `EXPO_PUBLIC_DOMAIN` when testing against a local API server.

## Checks

```bash
pnpm --filter @workspace/tax-roundtable-mobile run typecheck
pnpm --filter @workspace/tax-roundtable-mobile run test
pnpm --filter @workspace/tax-roundtable-mobile run config:check
```

The `.github/workflows/android-mobile.yml` workflow runs these checks manually (`workflow_dispatch`) and on pull requests or pushes to `main` touching `artifacts/tax-roundtable-mobile/**`.

## Android builds with EAS

Build profiles are configured in `artifacts/tax-roundtable-mobile/eas.json`:

- `preview`: internal distribution APK (`"buildType": "apk"`) for direct testing on Android devices.
- `production`: Android App Bundle (`"buildType": "app-bundle"`) for Google Play submission with remote auto-incremented versions.

```bash
eas build --platform android --profile preview
eas build --platform android --profile production
```

## Android App Links and Digital Asset Links

`artifacts/tax-roundtable-mobile/app.json` configures verified HTTPS `intentFilters` for `https://tax-roundtable.cloud.run` paths `/figures`, `/letters-and-rejects`, and `/assistant`, backed by Expo Router redirects in `app/figures.tsx`, `app/letters-and-rejects.tsx`, and `app/assistant.tsx` that land on the matching tab.

The app also supports **System / Light / Dark** appearance modes (`lib/theme-context.tsx`), synced to `StatusBar` and the dark splash screen in `app.json`.

The API server serves `GET /.well-known/assetlinks.json` using the `ANDROID_APP_SHA256_CERT_FINGERPRINTS` environment variable (comma-separated SHA-256 signing certificate fingerprints). When unset or invalid, the endpoint returns `[]`.

1. Copy the SHA-256 certificate fingerprint(s) from EAS Credentials or Google Play App Signing.
2. Set `ANDROID_APP_SHA256_CERT_FINGERPRINTS` on Cloud Run (comma-separated if listing both internal APK and Play Store signing keys).
3. Verify `https://tax-roundtable.cloud.run/.well-known/assetlinks.json` returns `delegate_permission/common.handle_all_urls` for `com.taxroundtable.mobile`.

## Companion web page and PWA install

Users can visit `/mobile/` for Android Chrome PWA install instructions ("Install app" / "Add to Home screen") and an overview of the native companion app. `artifacts/tax-roundtable/public/manifest.webmanifest` declares `com.taxroundtable.mobile` under `related_applications` with `prefer_related_applications: false`.

## Zero-PII policy

The mobile app caches public tax figures, IRS letters, e-file reject codes, and the local appearance preference in AsyncStorage for offline use. Do not enter client names, SSNs, ITINs, or bank account numbers in searches, assistant prompts, or outdated-fix reports.
