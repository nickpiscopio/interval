import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizeWorkoutColor } from "../model/Interval";
import { LiftingWorkout, generateLiftingId } from "../model/LiftingWorkout";
import {
  Routine,
  RoutineSlot,
  generateRoutineId,
  generateSlotId,
} from "../model/Routine";
import { Timer } from "../model/Timer";
import { SHARE_DOMAIN } from "../constants/shareLinks";
import { logEvent } from "./analyticsService";
import { recordRoutineCreated } from "./badgeService";
import { recordNonFatalError } from "./crashlyticsService";
import {
  getLiftingWorkouts,
  saveLiftingWorkouts,
  upsertLiftingWorkout,
} from "./liftingService";
import { upsertRoutine } from "./routineService";
import {
  DecodedIntervalImport,
  DecodedSharedRoutine,
  calculateTimerTotalSeconds,
  decodeShareLink,
  decodeSharedLiftingWorkout,
  decodeSharedRoutine,
  decodeSharedTimer,
  extractSharedLiftingParam,
  extractSharedRoutineParam,
  extractSharedTimerParam,
  parseShareLinkParts,
} from "../utils/timerSharing";

const TIMERS_STORAGE_KEY = "@hiit_timers";

export type ImportedEntityResult =
  | { ok: true; type: "timer"; timer: Timer; displayName: string }
  | { ok: true; type: "lifting"; workout: LiftingWorkout; displayName: string }
  | { ok: true; type: "routine"; routine: Routine; displayName: string }
  | { ok: false; error: Error };

function isHttpsSharePath(trimmed: string): boolean {
  const withoutHash = trimmed.split("#")[0].split("?")[0].replace(/\/+$/, "");
  const lower = withoutHash.toLowerCase();
  const prefix = `https://${SHARE_DOMAIN.toLowerCase()}/`;
  if (!lower.startsWith(prefix)) {
    return false;
  }
  const slug = lower.slice(prefix.length);
  return slug === "timer" || slug === "workout" || slug === "routine";
}

export function isImportUri(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") {
    return false;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }
  if (parseShareLinkParts(trimmed) || isHttpsSharePath(trimmed)) {
    return true;
  }
  // TODO(2027-01-23): Remove legacy interval://import?... query-link matching after transition window.
  const [beforeQuery] = trimmed.split("?");
  const lowerPath = beforeQuery.toLowerCase();
  if (
    lowerPath === "interval://import" ||
    lowerPath.endsWith("/import") ||
    lowerPath.endsWith("/import/")
  ) {
    return true;
  }
  return false;
}

// TODO(2027-01-23): Remove legacy interval://import?... query-link decoder after transition window.
function decodeImportDeepLink(url: string): DecodedIntervalImport | null {
  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) {
    return null;
  }
  const rawQuery = url.slice(queryIndex + 1);

  const rawLifting = extractSharedLiftingParam(rawQuery);
  if (rawLifting !== undefined) {
    const workout = decodeSharedLiftingWorkout(rawLifting);
    if (workout) {
      return { type: "lifting", workout };
    }
    recordNonFatalError(
      new Error("Failed to parse shared lifting workout payload"),
      "deepLink.parseSharedLiftingWorkout"
    );
    return null;
  }

  const rawRoutine = extractSharedRoutineParam(rawQuery);
  if (rawRoutine !== undefined) {
    const routine = decodeSharedRoutine(rawRoutine);
    if (routine) {
      return { type: "routine", routine };
    }
    recordNonFatalError(
      new Error("Failed to parse shared routine payload"),
      "deepLink.parseSharedRoutine"
    );
    return null;
  }

  const rawTimer = extractSharedTimerParam(rawQuery);
  if (rawTimer !== undefined) {
    const timer =
      decodeSharedTimer(rawTimer) ??
      (rawTimer.includes(" ")
        ? decodeSharedTimer(rawTimer.replace(/ /g, "+"))
        : undefined);
    if (timer) {
      return { type: "timer", timer };
    }
    recordNonFatalError(
      new Error("Failed to parse shared timer payload"),
      "deepLink.parseSharedTimer"
    );
    return null;
  }

  return null;
}

export async function decodeImportFromUri(
  url: string
): Promise<DecodedIntervalImport | null> {
  if (!isImportUri(url)) {
    return null;
  }

  const trimmed = url.trim();
  if (parseShareLinkParts(trimmed) || isHttpsSharePath(trimmed)) {
    const decoded = decodeShareLink(trimmed);
    if (!decoded) {
      recordNonFatalError(
        new Error("Malformed or truncated share link payload"),
        "import.decodeShareLink"
      );
      return null;
    }
    return decoded;
  }

  // TODO(2027-01-23): Remove legacy interval://import?... fallback after transition window.
  return decodeImportDeepLink(trimmed);
}

async function readStoredTimers(): Promise<Timer[]> {
  try {
    const raw = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Timer[]) : [];
  } catch {
    return [];
  }
}

async function persistImportedTimer(timer: Timer): Promise<Timer> {
  const now = Date.now();
  const normalizedColor = normalizeWorkoutColor(timer.color);
  const persistedTimer: Timer = {
    ...timer,
    id: `timer_${now}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
  };

  const existing = await readStoredTimers();
  await AsyncStorage.setItem(
    TIMERS_STORAGE_KEY,
    JSON.stringify([...existing, persistedTimer])
  );

  void logEvent("timer_imported", {
    interval_count: persistedTimer.intervals.length,
    rounds: persistedTimer.rounds,
    total_seconds: calculateTimerTotalSeconds(persistedTimer),
  });

  return persistedTimer;
}

async function persistImportedLiftingWorkout(
  workout: LiftingWorkout
): Promise<LiftingWorkout> {
  const now = Date.now();
  const normalizedColor = normalizeWorkoutColor(workout.color);
  const persistedWorkout: LiftingWorkout = {
    ...workout,
    id: generateLiftingId("lift"),
    createdAt: now,
    updatedAt: now,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
  };

  await upsertLiftingWorkout(persistedWorkout);

  const totalSets = persistedWorkout.exercises.reduce(
    (sum, ex) => sum + ex.sets.length,
    0
  );
  void logEvent("lifting_workout_imported", {
    exercise_count: persistedWorkout.exercises.length,
    total_sets: totalSets,
  });

  return persistedWorkout;
}

async function persistImportedRoutine(
  decoded: DecodedSharedRoutine
): Promise<Routine> {
  const now = Date.now();
  const timerIdByRef = new Map<number, string>();
  const liftingIdByRef = new Map<number, string>();

  const existingTimers = await readStoredTimers();
  const newTimers: Timer[] = [];
  decoded.bundledTimers.forEach((bundled, idx) => {
    const normalizedColor = normalizeWorkoutColor(bundled.color);
    const saved: Timer = {
      ...bundled,
      id: `timer_${now}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now + idx,
      ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
    };
    timerIdByRef.set(idx, saved.id);
    newTimers.push(saved);
  });

  if (newTimers.length > 0) {
    await AsyncStorage.setItem(
      TIMERS_STORAGE_KEY,
      JSON.stringify([...existingTimers, ...newTimers])
    );
  }

  const existingLifting = await getLiftingWorkouts();
  const newLifting: LiftingWorkout[] = [];
  decoded.bundledLiftingWorkouts.forEach((bundled, idx) => {
    const normalizedColor = normalizeWorkoutColor(bundled.color);
    const saved: LiftingWorkout = {
      ...bundled,
      id: generateLiftingId("lift"),
      createdAt: now + idx,
      updatedAt: now + idx,
      ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
    };
    liftingIdByRef.set(idx, saved.id);
    newLifting.push(saved);
  });

  if (newLifting.length > 0) {
    await saveLiftingWorkouts([...existingLifting, ...newLifting]);
  }

  const slots: RoutineSlot[] = [];
  for (const slot of decoded.slots) {
    if (slot.workoutType === "timer") {
      const mappedId = timerIdByRef.get(slot.refIndex);
      if (mappedId) {
        slots.push({
          slotId: generateSlotId(),
          workoutType: "timer",
          workoutId: mappedId,
        });
      }
    } else {
      const mappedId = liftingIdByRef.get(slot.refIndex);
      if (mappedId) {
        slots.push({
          slotId: generateSlotId(),
          workoutType: "lifting",
          workoutId: mappedId,
        });
      }
    }
  }

  const savedRoutine: Routine = {
    id: generateRoutineId(),
    name: decoded.name,
    createdAt: now,
    headIndex: 0,
    slots,
  };

  await upsertRoutine(savedRoutine);
  void recordRoutineCreated();
  void logEvent("routine_imported", {
    slot_count: slots.length,
    timer_count: newTimers.length,
    lifting_count: newLifting.length,
  });

  return savedRoutine;
}

export async function importFromUri(url: string): Promise<ImportedEntityResult> {
  const decoded = await decodeImportFromUri(url);
  if (!decoded) {
    return {
      ok: false,
      error: new Error("Invalid or unsupported workout import"),
    };
  }

  try {
    if (decoded.type === "timer") {
      const timer = await persistImportedTimer(decoded.timer);
      return { ok: true, type: "timer", timer, displayName: timer.name };
    }

    if (decoded.type === "lifting") {
      const workout = await persistImportedLiftingWorkout(decoded.workout);
      return { ok: true, type: "lifting", workout, displayName: workout.name };
    }

    const routine = await persistImportedRoutine(decoded.routine);
    return { ok: true, type: "routine", routine, displayName: routine.name };
  } catch (error) {
    recordNonFatalError(error, "import.persistImportedEntity");
    return {
      ok: false,
      error:
        error instanceof Error
          ? error
          : new Error("Failed to save imported workout"),
    };
  }
}
