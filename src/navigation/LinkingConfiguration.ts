/**
 * Learn more about deep linking with React Navigation
 * https://reactnavigation.org/docs/deep-linking
 * https://reactnavigation.org/docs/configuring-links
 */

import {
  getStateFromPath as defaultGetStateFromPath,
  LinkingOptions,
} from "@react-navigation/native";
import * as Linking from "expo-linking";

import { Timer } from "../model/Timer";
import { RootStackParamList } from "../types";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import {
  calculateTimerTotalSeconds,
  decodeSharedTimer,
  extractSharedTimerParam,
} from "../utils/timerSharing";

function parseSharedTimerParam(rawData: string): Timer | undefined {
  const parsed =
    decodeSharedTimer(rawData) ??
    (typeof rawData === "string" && rawData.includes(" ")
      ? decodeSharedTimer(rawData.replace(/ /g, "+"))
      : undefined);

  if (parsed) {
    void logEvent("timer_imported", {
      interval_count: parsed.intervals.length,
      rounds: parsed.rounds,
      total_seconds: calculateTimerTotalSeconds(parsed),
    });
    return parsed;
  }

  const error = new Error("Failed to parse shared timer payload");
  recordNonFatalError(error, "deepLink.parseSharedTimer");
  console.warn("Failed to parse shared timer:", error);
  return undefined;
}

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    Linking.createURL("/"),
    "interval://", // support native custom scheme
  ],
  config: {
    screens: {
      Root: "selecttimer",
      CreateTimer: {
        path: "import",
        parse: {
          timer: parseSharedTimerParam,
          data: parseSharedTimerParam,
          t: parseSharedTimerParam,
        },
      },
      Timer: "timer",
      GenerateTimer: "generatetimer",
      Completion: "completion",
      Modal: "modal",
      NotFound: "*",
    },
  },
  getStateFromPath: (path, options) => {
    const [rawPathname, ...queryParts] = path.split("?");
    const normalizedPathname = rawPathname.replace(/^\/+|\/+$/g, "");
    if (normalizedPathname === "import" && queryParts.length > 0) {
      const rawQuery = queryParts.join("?");
      const rawParam = extractSharedTimerParam(rawQuery);
      if (rawParam !== undefined) {
        const timer = parseSharedTimerParam(rawParam);
        return {
          routes: [
            {
              name: "CreateTimer",
              params: { timer },
            },
          ],
        };
      }
    }
    return defaultGetStateFromPath(path, options);
  },
};

export default linking;
