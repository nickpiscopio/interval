# 70. Universal Link Sharing and Static Web Companion

**Status:** Accepted  
*Supersedes `.interval` file sharing in [ADR-0069](0069-offline-interval-file-sharing-and-autosave-import.md); retains its unified auto-save import pipeline and Done-mode presentation.*

## Context

Offline `.interval` file sharing depended on `react-native-blob-util`, whose TurboModule registration failed at runtime on native builds and added fragile native surface area (custom UTIs, document types, and Android `FileProvider` / `content://` intent filters). We still want zero-backend, zero-account sharing of HIIT Timers, Weight Lifting Workouts, and Routines that works seamlessly across any messaging or email client.

## Decision

1. **Canonical Query-Parameter HTTPS Share Links (`?d=v2.<payload>`)**:
   - Share outbound items as canonical trailing-slash HTTPS Universal Links / App Links with the compressed payload in the `d` query parameter and zero `#` fragments:
     - `https://<domain>/timer/?d=v2.<payload>`
     - `https://<domain>/workout/?d=v2.<payload>`
     - `https://<domain>/routine/?d=v2.<payload>`
   - Using a trailing slash avoids Cloudflare Pages `308` directory redirects (`/timer` → `/timer/`), and placing the payload in `?d=` prevents messaging apps, link wrappers, and mobile OS handoffs from stripping or mangling `#` fragments.
   - Payloads are compact JSON (omitting default/empty fields), raw-deflated with pure-JS `fflate`, and base64url-encoded with a version prefix (`v2.`).
   - Incoming share link parsing accepts `?d=v2.<payload>` uniformly across both `https://<domain>/<type>` (with or without trailing slash, ignoring unrelated tracking query parameters such as `fbclid` and `utm_*`) and `interval://<type>` (normalizing extra leading or trailing slashes such as `interval:///timer?d=...`).
   - Outbound share messages shrink to a concise localized line plus the Share Link (no inline App Store / Play Store links, since the Share Page handles downloads).
2. **Static Web Companion (`web/`)**:
   - Host a zero-build static HTML/CSS/JS site in `web/` (Cloudflare Pages-compatible, with `_headers` serving `/.well-known/apple-app-site-association` as `application/json` without redirects).
   - Include `/.well-known/apple-app-site-association` (Team ID `N2GZ9B2SHK`, bundle `com.plyonest.interval`) and `/.well-known/assetlinks.json` (Play App Signing SHA-256).
   - Provide a Landing Page (`index.html`), three type-specific Share Pages (`/timer/`, `/workout/`, `/routine/`) with per-type Open Graph metadata and rebuilt 1200×630 PNG preview banners, and a custom `404.html`.
   - Decode `?d=v2.<payload>` from `window.location.search` client-side on Share Pages (with no `hashchange` handling and ignoring `#` fragments) to render an interactive workout preview (including `lbs`/`kg` toggling for Weight Lifting Workouts), localized official App Store / Google Play badges (ordered for the visitor's platform), and an **"Already have Interval? Open it"** button targeting `interval://<type>?d=<payload>` (no automatic JS redirect). Hide the **"Already have Interval? Open it"** wrapper whenever no valid `?d=` payload is decoded (missing, truncated, corrupted, or hash-only URL), while leaving the empty/error state and store download badges visible.
   - Display accurate EN/ES/FR Share Page footer privacy copy stating that workouts are decoded in the browser with no account required and no workouts stored on any server.
   - Auto-localize the site to EN, ES, and FR from browser language and respect `prefers-reduced-motion`.
3. **Remove `.interval` File Sharing, Fragment Parsing, and Legacy `interval://import?...` Links**:
   - Remove `.interval` file writing/reading, direct `.interval` file-sharing usage of `react-native-blob-util`, file-only `expo-sharing` usage, iOS UTI/document types, and Android file intent filters.
   - Keep `react-native-blob-util` installed as a project dependency solely to satisfy `react-native-executorch`'s required non-optional peer dependency (`>=0.24.11`) so Metro bundles cleanly and on-device SmolLM2-135M whimsical workout naming continues to work without any direct application imports of `react-native-blob-util`.
   - Use `interval://<type>?d=<payload>` for the Share Page's **"Already have Interval? Open it"** button so both HTTPS Share Links and custom-scheme handoffs share the single `?d=v2.<payload>` contract.
   - Remove all `#v2.`, `%23v2.`, and legacy v1 `interval://import?timer=|lifting=|routine=|data=|t=` encoding, decoding, query extraction, and import-URI matching code paths completely (superseding the previously scheduled `2027-01-23` transition window). Intercept all `https://<domain>/<type>` and `interval://<type>` URLs (`timer`, `workout`, `routine`) in the import guard so empty or malformed share links display **"Unable to Import"** on Root.
4. **Replace `NotFoundScreen` with Localized "Page Not Found" Alert on Root**:
   - Remove the dead-end `NotFoundScreen`, its stack route, its route param and analytics screen-name entries, and the `NotFound: "*"` catch-all from React Navigation's linking configuration.
   - Centralize deep-link classification and handling in the root navigation container: valid Share Links auto-save and reset into Done mode, empty or malformed Share Links stay on Root with the localized **"Unable to Import"** alert, bare root URLs (`interval://`, `interval:///`, `https://<domain>`, `https://<domain>/`) open Root silently without an alert, known in-app routes forward to React Navigation, and unrecognized deep-link paths (including removed legacy `interval://import?...` URLs) stay on Root and present a localized **"Page Not Found"** cross-platform alert with an OK button across EN, ES, and FR (ADR-0029 / ADR-0068).

## Consequences

- Sharing works in every messaging, SMS, email, and social app with rich link previews and zero direct native file-system sharing code or file-type handlers.
- `react-native-blob-util` remains in `package.json` exclusively as a peer dependency for `react-native-executorch`; do not uninstall it while `react-native-executorch` is in use or Metro bundling will fail.
- Because the domain is baked into every Share Link and into native `associatedDomains` / `autoVerify` manifests, the permanent custom domain must be configured before shipping the app update.
- Unusually large Routines may still produce long URLs; aggressive compression minimizes length, and truncated links are handled gracefully with a friendly error state on both the Share Page and the app.
