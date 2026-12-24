# 72. Cloudflare Pages Direct Upload Web Deployment

**Status:** Accepted

## Context

Interval's Static Web Companion (`web/`, introduced in [ADR-0070](0070-universal-link-sharing-and-static-web-companion.md)) lives inside the React Native monorepo and hosts the Landing Page (`/`), themed Share Pages (`/timer/`, `/workout/`, `/routine/`), custom `404.html`, Cloudflare Pages `_headers`, and the iOS Universal Links (`apple-app-site-association`) and Android App Links (`assetlinks.json`) verification manifests.

Deploying `web/` manually or wiring the monorepo directly to Cloudflare Pages' native Git integration creates operational gaps:

- Mobile-only commits merged to `master` would trigger unnecessary static site deployments unless filtered in an external dashboard.
- Uploading `web/` verbatim exposes internal documentation (`web/README.md`) and stray local dotfiles (such as `.DS_Store`) on the production domain.
- Malformed manifest JSON, an accidentally reintroduced all-zeros placeholder SHA-256 fingerprint, or missing `Content-Type: application/json` rules in `_headers` could silently break Universal Links or App Links in production.
- There is no automated post-deploy verification confirming that the live custom domain (`interval.plyonest.com`) serves both well-known manifests with HTTP `200`, JSON content type, and zero redirects.

## Decision

1. **GitHub Actions Direct Upload to Cloudflare Pages**:
   - Automate production web deployments in `.github/workflows/deploy-web.yml` using the official `cloudflare/wrangler-action@v3` action (`pages deploy --branch=master`).
   - Authenticate via repository-level GitHub secrets (`CLOUDFLARE_API_TOKEN` scoped to `Cloudflare Pages: Edit`, and `CLOUDFLARE_ACCOUNT_ID`) with an optional repository variable `CLOUDFLARE_PAGES_PROJECT_NAME` defaulting to `interval`.
   - Keep zero Cloudflare configuration files (`wrangler.toml` / `wrangler.jsonc`) in the repository.
2. **Scoped Triggers, Serialized Concurrency, and Minimal Permissions**:
   - Trigger only on pushes to `master` touching `web/**` or `.github/workflows/deploy-web.yml`, plus manual `workflow_dispatch` for on-demand redeploys or post-DNS re-verification. Do not configure pull request triggers or automatic PR preview deployments.
   - Serialize runs under a dedicated concurrency group (`cancel-in-progress: false`) so back-to-back merges deploy in order without racing or cancelling in-flight uploads.
   - Restrict GitHub token permissions to `contents: read` and `deployments: write`.
3. **Dependency-Free Staging and Pre-Deploy Validation (`scripts/stage-and-validate-web.js`)**:
   - Run a pure-Node staging and validation utility directly in CI without installing React Native / Expo npm dependencies so deployments finish in seconds.
   - Copy `web/` into a clean staging directory while stripping `web/README.md` and non-allowlisted dotfiles (preserving `web/.well-known/`).
   - Fail the deployment before upload if any required entry point is missing, if `README.md` leaks into the staged directory, if either well-known manifest contains invalid JSON, if `assetlinks.json` contains an all-zeros placeholder or malformed SHA-256 fingerprint, or if `_headers` omits `Content-Type: application/json` for either manifest.
4. **Non-Redirecting Post-Deploy Live Smoke Check**:
   - Immediately after Wrangler uploads the staged artifact, probe `https://interval.plyonest.com/.well-known/apple-app-site-association` and `https://interval.plyonest.com/.well-known/assetlinks.json` up to 5 times (5 seconds apart) without following redirects, failing the workflow unless both return HTTP `200` and `Content-Type: application/json`.

## Alternatives Considered

- **Cloudflare Pages Native Git Integration**:
  - *Pros*: Built-in PR preview URLs and no GitHub Actions workflow or API token to maintain.
  - *Cons*: Tightly couples the entire React Native monorepo to an external dashboard configuration, deploys `web/` verbatim (exposing internal `web/README.md` and any stray dotfiles unless a custom build script is configured in Cloudflare), lacks version-controlled pre-deploy validation and non-redirecting post-deploy smoke checks, and generates unnecessary public preview URLs for unrelated or unfinished PRs.
- **Cloudflare Workers Static Assets**:
  - *Pros*: Unifies static hosting with edge compute if server-side logic (such as dynamic Open Graph image generation) is ever needed.
  - *Cons*: Introduces a Worker deployment model and `wrangler.toml` / `wrangler.jsonc` configuration for a site that is intentionally zero-build static HTML/CSS/JS with `_headers` (ADR-0070) and requires zero server-side or edge compute logic.

## Consequences

- **Irreversibility Constraint**: Cloudflare Pages treats Direct Upload projects and Git-connected projects as distinct, mutually exclusive project types. A Cloudflare Pages project cannot switch between Git-connected and Direct Upload modes in place—migrating between modes requires deleting and recreating the Pages project (or creating a separate Direct Upload project and overriding `CLOUDFLARE_PAGES_PROJECT_NAME`).
- Deployments run in seconds with zero npm installs, never expose `web/README.md` publicly, and enforce Universal Links and App Links integrity both before upload and live on `interval.plyonest.com` after upload.
- On the very first workflow run before `interval.plyonest.com` is bound to the Cloudflare Pages project, the post-deploy smoke check will fail until the custom domain is attached in Cloudflare and the workflow is re-run via manual `workflow_dispatch`.
- Pull requests do not produce automatic preview deployments; web changes are validated locally (`npx serve web` and `src/__tests__/webCompanion.test.ts`) and published upon merge to `master`.
