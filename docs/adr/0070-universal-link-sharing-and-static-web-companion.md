# 70. Universal Link Sharing and Static Web Companion

**Status:** Accepted  
*Supersedes `.interval` file sharing in [ADR-0069](0069-offline-interval-file-sharing-and-autosave-import.md); retains its unified auto-save import pipeline and Done-mode presentation.*

## Context

Offline `.interval` file sharing depended on `react-native-blob-util`, whose TurboModule registration failed at runtime on native builds and added fragile native surface area (custom UTIs, document types, and Android `FileProvider` / `content://` intent filters). We still want zero-backend, zero-account sharing of HIIT Timers, Weight Lifting Workouts, and Routines that works seamlessly across any messaging or email client.

## Decision

1. **HTTPS Share Links with Compressed Fragment Payloads**:
   - Share outbound items as standard HTTPS Universal Links / App Links:
     - `https://<domain>/timer#<payload>`
     - `https://<domain>/workout#<payload>`
     - `https://<domain>/routine#<payload>`
   - Payloads are compact JSON (omitting default/empty fields), raw-deflated with pure-JS `fflate`, and base64url-encoded with a version prefix (`v2.`). Placing data after `#` keeps workouts out of server logs and avoids server request-size limits while iOS and Android pass the full URL including the fragment to the app.
   - Outbound share messages shrink to a concise localized line plus the Share Link (no inline App Store / Play Store links, since the Share Page handles downloads).
2. **Static Web Companion (`web/`)**:
   - Host a zero-build static HTML/CSS/JS site in `web/` (Cloudflare Pages-compatible, with `_headers` serving `/.well-known/apple-app-site-association` as `application/json` without redirects).
   - Include `/.well-known/apple-app-site-association` (Team ID `N2GZ9B2SHK`, bundle `com.plyonest.interval`) and `/.well-known/assetlinks.json` (Play App Signing SHA-256).
   - Provide a Landing Page (`index.html`), three type-specific Share Pages (`/timer/`, `/workout/`, `/routine/`) with per-type Open Graph metadata and rebuilt 1200×630 PNG preview banners, and a custom `404.html`.
   - Decode `#<payload>` client-side on Share Pages to render an interactive workout preview, localized official App Store / Google Play badges (ordered for the visitor's platform), and an **"Already have Interval? Open it"** button targeting `interval://<type>#<payload>` (no automatic JS redirect).
   - Auto-localize the site to EN, ES, and FR from browser language and respect `prefers-reduced-motion`.
3. **Remove `.interval` File Sharing & Sunset Legacy Query Links**:
   - Remove `.interval` file writing/reading, direct `.interval` file-sharing usage of `react-native-blob-util`, file-only `expo-sharing` usage, iOS UTI/document types, and Android file intent filters.
   - Keep `react-native-blob-util` installed as a project dependency solely to satisfy `react-native-executorch`'s required non-optional peer dependency (`>=0.24.11`) so Metro bundles cleanly and on-device SmolLM2-135M whimsical workout naming continues to work without any direct application imports of `react-native-blob-util`.
   - Keep `interval://<type>#<payload>` permanently for the Share Page's "Open in Interval" button.
   - Retain legacy `interval://import?timer=|lifting=|routine=|data=|t=` parsing temporarily and schedule its removal for **2027-01-23**.

## Consequences

- Sharing works in every messaging, SMS, email, and social app with rich link previews and zero direct native file-system sharing code or file-type handlers.
- `react-native-blob-util` remains in `package.json` exclusively as a peer dependency for `react-native-executorch`; do not uninstall it while `react-native-executorch` is in use or Metro bundling will fail.
- Because the domain is baked into every Share Link and into native `associatedDomains` / `autoVerify` manifests, the permanent custom domain must be configured before shipping the app update.
- Unusually large Routines may still produce long URLs; aggressive compression minimizes length, and truncated links are handled gracefully with a friendly error state on both the Share Page and the app.
