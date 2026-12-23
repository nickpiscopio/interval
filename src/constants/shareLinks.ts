/**
 * Permanent HTTPS domain used for Universal Links (iOS) and App Links (Android).
 *
 * Pre-release checklist: replace this Cloudflare Pages placeholder with the
 * permanent custom domain here AND in:
 * - app.json (ios.associatedDomains, android.intentFilters)
 * - ios/Interval/Interval.entitlements
 * - android/app/src/main/AndroidManifest.xml
 * - web/ (Open Graph URLs / canonical links)
 */
export const SHARE_DOMAIN = "interval-app.pages.dev";

export const SHARE_BASE_URL = `https://${SHARE_DOMAIN}`;

export const SHARE_LINK_TYPES = ["timer", "workout", "routine"] as const;
export type ShareLinkType = (typeof SHARE_LINK_TYPES)[number];

export const SHARE_PAYLOAD_VERSION_PREFIX = "v2.";
