/**
 * Learn more about deep linking with React Navigation
 * https://reactnavigation.org/docs/deep-linking
 * https://reactnavigation.org/docs/configuring-links
 */

import { LinkingOptions } from "@react-navigation/native";
import * as Linking from "expo-linking";

import { RootStackParamList } from "../types";
import { SHARE_BASE_URL } from "../constants/shareLinks";
import { isImportUri } from "../services/importService";

export type DeepLinkKind =
  | "none"
  | "import"
  | "known_route"
  | "root"
  | "unrecognized";

const LINKED_SCREENS = {
  Root: "selecttimer",
  GenerateTimer: "generatetimer",
  Completion: "completion",
} as const;

const KNOWN_ROUTE_PATHS = new Set<string>(
  Object.values(LINKED_SCREENS).map((p) => p.toLowerCase())
);

const CUSTOM_SCHEME_PREFIX = "interval://";
const EXPO_PREFIX = Linking.createURL("/");

function matchPrefixWithBoundary(
  url: string,
  prefix: string
): string | undefined {
  const normalizedPrefix = prefix.replace(/\/+$/, "");
  if (!normalizedPrefix) {
    return undefined;
  }
  const lowerUrl = url.toLowerCase();
  const lowerPrefix = normalizedPrefix.toLowerCase();
  if (!lowerUrl.startsWith(lowerPrefix)) {
    return undefined;
  }
  const rest = url.slice(normalizedPrefix.length);
  if (
    rest.length > 0 &&
    rest[0] !== "/" &&
    rest[0] !== "?" &&
    rest[0] !== "#"
  ) {
    return undefined;
  }
  return rest;
}

function stripRecognizedPrefix(trimmedUrl: string): string | undefined {
  const lower = trimmedUrl.toLowerCase();
  if (lower.startsWith(CUSTOM_SCHEME_PREFIX)) {
    return trimmedUrl.slice(CUSTOM_SCHEME_PREFIX.length);
  }

  const httpsRest = matchPrefixWithBoundary(trimmedUrl, SHARE_BASE_URL);
  if (httpsRest !== undefined) {
    return httpsRest;
  }

  if (
    EXPO_PREFIX &&
    !EXPO_PREFIX.toLowerCase().startsWith(CUSTOM_SCHEME_PREFIX)
  ) {
    const expoRest = matchPrefixWithBoundary(trimmedUrl, EXPO_PREFIX);
    if (expoRest !== undefined) {
      return expoRest;
    }
  }

  return undefined;
}

export function classifyDeepLinkUrl(
  url: string | null | undefined
): DeepLinkKind {
  if (!url || typeof url !== "string") {
    return "none";
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return "none";
  }
  if (isImportUri(trimmed)) {
    return "import";
  }

  const remainder = stripRecognizedPrefix(trimmed);
  if (remainder === undefined) {
    return "unrecognized";
  }

  const pathOnly = remainder.split("#")[0].split("?")[0];
  const normalizedPath = pathOnly.replace(/^\/+|\/+$/g, "").toLowerCase();

  if (!normalizedPath) {
    return "root";
  }

  if (KNOWN_ROUTE_PATHS.has(normalizedPath)) {
    return "known_route";
  }

  return "unrecognized";
}

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    EXPO_PREFIX,
    CUSTOM_SCHEME_PREFIX, // support native custom scheme
    SHARE_BASE_URL, // support HTTPS Universal Links / App Links
  ],
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (!url || classifyDeepLinkUrl(url) !== "known_route") {
      return null;
    }
    return url;
  },
  subscribe(listener) {
    const subscription = Linking.addEventListener("url", ({ url }) => {
      if (url && classifyDeepLinkUrl(url) === "known_route") {
        listener(url);
      }
    });
    return () => {
      subscription?.remove();
    };
  },
  config: {
    screens: LINKED_SCREENS,
  },
};

export default linking;
