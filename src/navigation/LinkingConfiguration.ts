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

import { LiftingWorkout } from "../model/LiftingWorkout";
import { Timer } from "../model/Timer";
import { RootStackParamList } from "../types";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import {
  DecodedSharedRoutine,
  calculateTimerTotalSeconds,
  decodeSharedLiftingWorkout,
  decodeSharedRoutine,
  decodeSharedTimer,
  extractSharedLiftingParam,
  extractSharedRoutineParam,
  extractSharedTimerParam,
} from "../utils/timerSharing";
import { isImportUri } from "../services/importService";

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

function parseSharedLiftingParam(rawData: string): LiftingWorkout | undefined {
  const parsed = decodeSharedLiftingWorkout(rawData);
  if (parsed) {
    const totalSets = parsed.exercises.reduce(
      (sum, ex) => sum + ex.sets.length,
      0
    );
    void logEvent("lifting_workout_imported", {
      exercise_count: parsed.exercises.length,
      total_sets: totalSets,
    });
    return parsed;
  }

  const error = new Error("Failed to parse shared lifting workout payload");
  recordNonFatalError(error, "deepLink.parseSharedLiftingWorkout");
  console.warn("Failed to parse shared lifting workout:", error);
  return undefined;
}

function parseSharedRoutineParam(
  rawData: string
): DecodedSharedRoutine | undefined {
  const parsed = decodeSharedRoutine(rawData);
  if (parsed) {
    void logEvent("routine_imported", {
      slot_count: parsed.slots.length,
      timer_count: parsed.bundledTimers.length,
      lifting_count: parsed.bundledLiftingWorkouts.length,
    });
    return parsed;
  }

  const error = new Error("Failed to parse shared routine payload");
  recordNonFatalError(error, "deepLink.parseSharedRoutine");
  console.warn("Failed to parse shared routine:", error);
  return undefined;
}

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    Linking.createURL("/"),
    "interval://", // support native custom scheme
  ],
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (!url || isImportUri(url)) {
      return null;
    }
    return url;
  },
  subscribe(listener) {
    const subscription = Linking.addEventListener("url", ({ url }) => {
      if (url && !isImportUri(url)) {
        listener(url);
      }
    });
    return () => {
      subscription?.remove();
    };
  },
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

      const rawLiftingParam = extractSharedLiftingParam(rawQuery);
      if (rawLiftingParam !== undefined) {
        const workout = parseSharedLiftingParam(rawLiftingParam);
        return {
          routes: [
            {
              name: "CreateLiftingWorkout",
              params: { workout, isImportPreview: Boolean(workout) },
            },
          ],
        };
      }

      const rawRoutineParam = extractSharedRoutineParam(rawQuery);
      if (rawRoutineParam !== undefined) {
        const importedRoutine = parseSharedRoutineParam(rawRoutineParam);
        return {
          routes: [
            {
              name: "CreateRoutine",
              params: { importedRoutine },
            },
          ],
        };
      }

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
