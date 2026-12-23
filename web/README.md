# Interval — Static Web Companion

Zero-build static website for **Interval** hosting Universal Links (iOS), App Links (Android), themed Share Pages (`/timer/`, `/workout/`, `/routine/`), the Landing Page (`/`), and a custom `404.html`.

All shared workout payloads live in the URL fragment (`#v2.<payload>`) and are decoded 100% client-side in the browser using vendored `fflate`—zero backend, zero accounts, and zero workout data sent to any server.

## Deploying to Cloudflare Pages

1. Push this repository to GitHub (or connect it in Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages**).
2. Configure the build settings:
   - **Build command:** *(leave blank — zero build step)*
   - **Build output directory:** `web`
3. Cloudflare Pages automatically applies `web/_headers` so `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` are served directly with `Content-Type: application/json` and HTTP `200` (no redirects).
4. Verify both manifests after deploying:
   ```bash
   curl -i https://interval.plyonest.com/.well-known/apple-app-site-association
   curl -i https://interval.plyonest.com/.well-known/assetlinks.json
   ```

## Pre-Release Checklist (Before Shipping Production App)

### 1. Custom share domain (`interval.plyonest.com`) — Complete

The permanent custom domain `interval.plyonest.com` is configured in every location below (rebuild iOS and Android binaries before release so native Associated Domains and App Links intent filters take effect):

- `src/constants/shareLinks.ts` (`SHARE_DOMAIN`)
- `app.json` (`ios.associatedDomains`, `android.intentFilters`)
- `ios/Interval/Interval.entitlements` (`com.apple.developer.associated-domains`)
- `android/app/src/main/AndroidManifest.xml` (`android:host`)
- `web/` HTML files (`og:url`, `og:image`, and canonical URLs in `web/index.html`, `web/timer/index.html`, `web/workout/index.html`, `web/routine/index.html`)

### 2. Replace the Android Play App Signing SHA-256 placeholder

`web/.well-known/assetlinks.json` currently ships with a placeholder all-zeros SHA-256 fingerprint because the production Play App Signing key is not stored in this repository.

1. Open **Google Play Console** → **Interval** → **Test and release** → **Setup** → **App signing**.
2. Copy the **App signing key certificate** **SHA-256 certificate fingerprint** (`AA:BB:CC:...`, 32 colon-separated uppercase hex bytes).
3. Paste it into `sha256_cert_fingerprints` in `web/.well-known/assetlinks.json` (you may also append a debug keystore SHA-256 during local testing).
4. Verify with Google's Statement List Tester or `adb shell pm verify-app-links --re-verify com.plyonest.interval`.

### 3. Verify Apple Associated Domains

`web/.well-known/apple-app-site-association` is pre-configured with Apple Team ID `N2GZ9B2SHK` and bundle ID `com.plyonest.interval` for `/timer`, `/workout`, and `/routine`. Confirm the live endpoint returns `200 OK` and `Content-Type: application/json` with no redirects so Apple's CDN caches it cleanly.

## Local Preview

Serve `web/` with any static HTTP server:

```bash
npx serve web
```
