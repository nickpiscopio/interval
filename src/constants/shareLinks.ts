/**
 * Permanent HTTPS domain used for Universal Links (iOS) and App Links (Android).
 *
 * Kept in sync across:
 * - app.json (ios.associatedDomains, android.intentFilters)
 * - ios/Interval/Interval.entitlements
 * - android/app/src/main/AndroidManifest.xml
 * - web/ (Open Graph URLs / canonical links)
 */
export const SHARE_DOMAIN = "interval.plyonest.com";

export const SHARE_BASE_URL = `https://${SHARE_DOMAIN}`;

export const CUSTOM_SCHEME_PREFIX = "interval://";

export const SHARE_LINK_TYPES = ["timer", "workout", "routine"] as const;
export type ShareLinkType = (typeof SHARE_LINK_TYPES)[number];

export const SHARE_PAYLOAD_VERSION_PREFIX = "v2.";
