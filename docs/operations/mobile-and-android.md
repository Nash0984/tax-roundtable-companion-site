# Mobile & Android App

The Expo / React Native companion app lives in `artifacts/tax-roundtable-mobile` (`@workspace/tax-roundtable-mobile`, package ID `com.taxroundtable.mobile`, EAS owner `aps-llc`).

## Local development

```bash
pnpm --filter @workspace/tax-roundtable-mobile run dev
pnpm --filter @workspace/tax-roundtable-mobile run android
```

By default, `dev` sets `EXPO_PUBLIC_API_URL=https://free-tax-prep-navigator.cloud.run` and listens on `PORT` (default `24498`). Override `EXPO_PUBLIC_API_URL` or `EXPO_PUBLIC_DOMAIN` when testing against a local API server.

## Checks

```bash
pnpm --filter @workspace/tax-roundtable-mobile run typecheck
pnpm --filter @workspace/tax-roundtable-mobile run test
pnpm --filter @workspace/tax-roundtable-mobile run config:check
pnpm --filter @workspace/tax-roundtable-mobile run deps:check
```

The `.github/workflows/android-mobile.yml` workflow runs these checks manually (`workflow_dispatch`) and on pull requests or pushes to `main` touching `artifacts/tax-roundtable-mobile/**`. CI also runs `deps:check` on every push.

`deps:check` (`expo install --check`) fails when `react-native`, `react`, or native modules such as `react-native-reanimated` and `react-native-worklets` drift from the versions the installed Expo SDK supports. Drift compiles in JavaScript but breaks the native C++ build. Dependabot ignores these packages; upgrade them together with the Expo SDK using `pnpm exec expo install --fix` from `artifacts/tax-roundtable-mobile`.

## Android builds with EAS

Build profiles are configured in `artifacts/tax-roundtable-mobile/eas.json`:

- `preview`: internal distribution APK (`"buildType": "apk"`) for direct testing on Android devices.
- `production`: Android App Bundle (`"buildType": "app-bundle"`) for Google Play submission with remote auto-incremented versions.

### Option A: Zero-Expo native Gradle build (no Expo account required)

You can build the full React Native app directly with `expo prebuild --platform android` and **Gradle** using **Actions > Android Native Build (Gradle)** (`.github/workflows/android-native-build.yml`), triggered manually (`apk` or `aab`) or on `mobile-v*` tags:

1. Without keystore secrets, the workflow outputs a **debug-signed `.apk`** artifact for direct device testing.
2. For Google Play or verified App Links, generate an upload keystore locally once and back it up securely:
   ```bash
   keytool -genkeypair -v -storetype PKCS12 \
     -keystore tax-roundtable-upload.jks \
     -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
3. Base64-encode it (`base64 -w0 tax-roundtable-upload.jks`) and save these four GitHub Actions secrets:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`upload`)
   - `ANDROID_KEY_PASSWORD`
4. Re-run the workflow. It signs the `.apk` / `.aab`, prints the public SHA-256 certificate fingerprint in the job summary, and uploads the artifact for 30 days. Never commit `.jks` files (already in `.gitignore`).

### Option B: EAS cloud build workflow (optional, requires an Expo account)

1. On your Expo account (update `"owner"` and `extra.eas.projectId` in `app.json` if not using `aps-llc`), create a **robot user** with the **Runner** role and generate an access token.
2. Add the token to GitHub repository secrets as **`EXPO_TOKEN`**.
3. Run **Actions > Android Release (EAS)** manually (`workflow_dispatch`, choosing `preview` or `production`) or push a `mobile-v*` tag (runs `production`).
   - Leave `auto_submit` set to `false` until after your first manual `.aab` upload in Google Play Console (Google Play requires the initial upload manually to register the app and signing key).
   - Keep `android-mobile.yml` fast and secret-free for pull request checks.

### Running locally

```bash
cd artifacts/tax-roundtable-mobile
CI=1 EXPO_PUBLIC_API_URL=https://free-tax-prep-navigator.cloud.run pnpm exec expo prebuild --platform android --no-install
cd android && ./gradlew assembleRelease
```

## Android App Links and Digital Asset Links

`artifacts/tax-roundtable-mobile/app.json` configures verified HTTPS `intentFilters` for `https://free-tax-prep-navigator.cloud.run` paths `/figures`, `/letters-and-rejects`, and `/assistant`, backed by Expo Router redirects in `app/figures.tsx`, `app/letters-and-rejects.tsx`, and `app/assistant.tsx` that land on the matching tab.

The app also supports **System / Light / Dark** appearance modes (`lib/theme-context.tsx`), synced to `StatusBar` and the dark splash screen in `app.json`.

The API server serves `GET /.well-known/assetlinks.json` using the `ANDROID_APP_SHA256_CERT_FINGERPRINTS` environment variable (comma-separated SHA-256 signing certificate fingerprints). When unset or invalid, the endpoint returns `[]`. Because these fingerprints are publicly served in `assetlinks.json`, store them as a normal Cloud Run env var (not Secret Manager).

1. Use **App Signing by Google Play** (default for new apps): Google holds the permanent app signing key, and EAS holds the resettable upload key.
2. Copy **both** SHA-256 fingerprints if you test internal APKs alongside Play Store installs:
   - EAS upload/preview keystore: `pnpm dlx eas-cli credentials -p android` (select the build profile and copy `SHA256 Fingerprint`).
   - Google Play App Signing key: **Play Console > Release > Setup > App Signing** (copy from the Digital Asset Links JSON snippet).
3. Set `ANDROID_APP_SHA256_CERT_FINGERPRINTS` on Cloud Run (use `^@^` so `gcloud` preserves the comma between multiple fingerprints):
   ```bash
   gcloud run services update tax-roundtable \
     --project=tax-roundtable-prod \
     --region=us-east1 \
     --update-env-vars="^@^ANDROID_APP_SHA256_CERT_FINGERPRINTS=<PREVIEW_SHA256>,<PLAY_APP_SIGNING_SHA256>" \
     --quiet
   ```
4. Verify `https://free-tax-prep-navigator.cloud.run/.well-known/assetlinks.json` returns `delegate_permission/common.handle_all_urls` for `com.taxroundtable.mobile`.

## Companion web page and PWA install

Users can visit `/mobile/` for Android Chrome PWA install instructions ("Install app" / "Add to Home screen") and an overview of the native companion app. `artifacts/tax-roundtable/public/manifest.webmanifest` declares `com.taxroundtable.mobile` under `related_applications` with `prefer_related_applications: false`.

## Zero-PII policy

The mobile app caches public tax figures, IRS letters, e-file reject codes, and the local appearance preference in AsyncStorage for offline use. Do not enter client names, SSNs, ITINs, or bank account numbers in searches, assistant prompts, or outdated-fix reports.
