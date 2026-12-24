# Interval — Static Web Companion

Zero-build static website for **Interval** hosting Universal Links (iOS), App Links (Android), themed Share Pages (`/timer/`, `/workout/`, `/routine/`), the Landing Page (`/`), and a custom `404.html`.

All shared workout payloads live in the `?d=v2.<payload>` query parameter and are decoded client-side in the browser using vendored `fflate`—zero backend, no accounts, and no server-side workout storage.

## Deploying to Cloudflare Pages (GitHub Actions Direct Upload)

Production deployments are automated by `.github/workflows/deploy-web.yml` using **Cloudflare Pages Direct Upload** (`cloudflare/wrangler-action@v3`). The workflow runs automatically on pushes to `master` that touch `web/**` or `.github/workflows/deploy-web.yml`, and can also be triggered on demand via **Actions → Deploy Static Web Companion → Run workflow** (`workflow_dispatch`).

Before uploading, the workflow runs `node scripts/stage-and-validate-web.js` to stage a clean deployable artifact (excluding `web/README.md` and stray OS dotfiles while preserving `web/.well-known/`) and validate all required entry points, well-known manifest JSON, Android SHA-256 certificate fingerprint format, and `_headers` rules. After uploading to the `master` production branch, a post-deploy smoke check verifies that both well-known manifests on `https://interval.plyonest.com` return HTTP `200` with `Content-Type: application/json` and zero redirects.

### One-Time Setup

1. **Create a Direct Upload Cloudflare Pages project:**
   - Open Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Use direct upload**.
   - Name the project `interval` (or choose another name and set the optional `CLOUDFLARE_PAGES_PROJECT_NAME` GitHub variable below).
   - *Important:* Cloudflare Pages cannot convert an existing Git-connected project to Direct Upload in place—the project must be created as a Direct Upload project.
2. **Create a Cloudflare API token and copy your Account ID:**
   - Open Cloudflare Dashboard → **My Profile** → **API Tokens** → **Create Token** → **Create Custom Token**.
   - Grant **Account → Cloudflare Pages: Edit** permission scoped to your account, then copy the generated token.
   - Copy your **Account ID** from the Cloudflare Dashboard (**Workers & Pages** overview sidebar).
3. **Configure GitHub repository secrets and optional variable:**
   - Open GitHub → **Settings** → **Secrets and variables** → **Actions**.
   - Add repository **Secrets**:
     - `CLOUDFLARE_API_TOKEN` — Cloudflare API token with `Cloudflare Pages: Edit` scope.
     - `CLOUDFLARE_ACCOUNT_ID` — Cloudflare Account ID.
   - *(Optional)* Add repository **Variable**:
     - `CLOUDFLARE_PAGES_PROJECT_NAME` — overrides the default Cloudflare Pages project name (`interval`).
4. **Attach the custom domain:**
   - In Cloudflare Pages → your project → **Custom domains** → **Set up a custom domain**, bind `interval.plyonest.com`.
   - If you trigger the very first deployment before attaching the custom domain, the post-deploy smoke check against `https://interval.plyonest.com` will fail until the domain is attached and the workflow is re-run via manual `workflow_dispatch`.

Cloudflare Pages automatically applies `web/_headers` so `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` are served directly with `Content-Type: application/json` and HTTP `200` (no redirects). You can also verify both live manifests manually at any time:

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

### 2. Android Play App Signing SHA-256 fingerprint — Complete

`web/.well-known/assetlinks.json` is configured with the production Google Play App Signing SHA-256 certificate fingerprint, and pre-deploy validation rejects placeholder or malformed fingerprints.

To rotate or verify the fingerprint:

1. Open **Google Play Console** → **Interval** → **Test and release** → **Setup** → **App signing**.
2. Confirm the **App signing key certificate** **SHA-256 certificate fingerprint** (`AA:BB:CC:...`, 32 colon-separated uppercase hex bytes) matches `sha256_cert_fingerprints` in `web/.well-known/assetlinks.json` (you may also append a debug keystore SHA-256 during local testing).
3. Verify live App Links resolution with Google's Statement List Tester or `adb shell pm verify-app-links --re-verify com.plyonest.interval`.

### 3. Verify Apple Associated Domains

`web/.well-known/apple-app-site-association` is pre-configured with Apple Team ID `N2GZ9B2SHK` and bundle ID `com.plyonest.interval` for `/timer`, `/workout`, and `/routine`. Confirm the live endpoint returns `200 OK` and `Content-Type: application/json` with no redirects so Apple's CDN caches it cleanly.

## Local Preview

Serve `web/` with any static HTTP server:

```bash
npx serve web
```
