import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BandColor,
  DEFAULT_BAND_COLOR,
  LiftingExercise,
  LiftingSessionLog,
  LiftingSet,
  LiftingWorkout,
  LoggedLiftingExercise,
  LoggedLiftingSet,
  SetResistanceType,
  calculateSessionVolumeLbs,
  generateLiftingId,
  isValidBandColor,
  isValidResistanceType,
  normalizeBandColors,
} from "../model/LiftingWorkout";
import { normalizeWorkoutColor } from "../model/Interval";
import { Timer } from "../model/Timer";
import { recordNonFatalError } from "./crashlyticsService";
import { recordRoutineSlotCompletion } from "./routineService";

export const LIFTING_WORKOUTS_STORAGE_KEY = "@interval_lifting_workouts";
export const LIFTING_SESSIONS_STORAGE_KEY = "@interval_lifting_sessions";
export const UNIFIED_WORKOUT_ORDER_STORAGE_KEY =
  "@interval_unified_workout_order";
const TIMERS_STORAGE_KEY = "@hiit_timers";

export interface UnifiedWorkoutRef {
  type: "timer" | "lifting";
  id: string;
}

export type UnifiedWorkoutItem =
  | {
      kind: "timer";
      id: string;
      key: string;
      timer: Timer;
    }
  | {
      kind: "lifting";
      id: string;
      key: string;
      workout: LiftingWorkout;
    };

export interface CompleteLiftingSessionInput {
  workoutId: string;
  workoutName: string;
  routineId?: string;
  routineSlotId?: string;
  startedAt?: number;
  completedAt?: number;
  durationSeconds: number;
  exercises: LoggedLiftingExercise[];
}

function normalizeLiftingSet(
  set: LiftingSet,
  legacyUsedBand: boolean,
  legacyBandColor?: BandColor
): LiftingSet {
  const reps =
    typeof set.reps === "number" && Number.isFinite(set.reps) && set.reps >= 0
      ? set.reps
      : 0;
  const rawWeightLbs =
    typeof set.weightLbs === "number" &&
    Number.isFinite(set.weightLbs) &&
    set.weightLbs >= 0
      ? set.weightLbs
      : 0;

  let resistanceType: SetResistanceType;
  if (isValidResistanceType(set.resistanceType)) {
    resistanceType = set.resistanceType;
  } else if (legacyUsedBand && rawWeightLbs === 0) {
    resistanceType = "band";
  } else {
    resistanceType = "weight";
  }

  if (resistanceType === "band") {
    const fallbackBandColor: BandColor = isValidBandColor(set.bandColor)
      ? set.bandColor
      : isValidBandColor(legacyBandColor)
        ? legacyBandColor
        : DEFAULT_BAND_COLOR;
    const resolvedBandColors = normalizeBandColors(
      set.bandColors,
      fallbackBandColor
    );
    return {
      id: set.id,
      reps,
      weightLbs: 0,
      resistanceType: "band",
      bandColor: resolvedBandColors[0],
      bandColors: resolvedBandColors,
    };
  }

  return {
    id: set.id,
    reps,
    weightLbs: rawWeightLbs,
    resistanceType: "weight",
  };
}

function normalizeLoggedLiftingSet(
  set: LoggedLiftingSet,
  legacyUsedBand: boolean,
  legacyBandColor?: BandColor
): LoggedLiftingSet {
  const normalizedBase = normalizeLiftingSet(
    set,
    legacyUsedBand,
    legacyBandColor
  );
  return {
    ...normalizedBase,
    completed: Boolean(set.completed),
  };
}

function normalizeExercise(exercise: LiftingExercise): LiftingExercise {
  const legacyUsedBand = Boolean(exercise.usedBand);
  const legacyBandColor = isValidBandColor(exercise.bandColor)
    ? exercise.bandColor
    : undefined;
  const sets = Array.isArray(exercise.sets)
    ? exercise.sets.map((set) =>
        normalizeLiftingSet(set, legacyUsedBand, legacyBandColor)
      )
    : [];
  const firstBandSet = sets.find((set) => set.resistanceType === "band");
  const usedBand = Boolean(firstBandSet);
  const bandColor = firstBandSet?.bandColor;

  return {
    ...exercise,
    usedBand,
    bandColor,
    sets,
  };
}

function normalizeLoggedExercise(
  exercise: LoggedLiftingExercise
): LoggedLiftingExercise {
  const legacyUsedBand = Boolean(exercise.usedBand);
  const legacyBandColor = isValidBandColor(exercise.bandColor)
    ? exercise.bandColor
    : undefined;
  const sets = Array.isArray(exercise.sets)
    ? exercise.sets.map((set) =>
        normalizeLoggedLiftingSet(set, legacyUsedBand, legacyBandColor)
      )
    : [];
  const firstBandSet = sets.find((set) => set.resistanceType === "band");
  const usedBand = Boolean(firstBandSet);
  const bandColor = firstBandSet?.bandColor;

  return {
    ...exercise,
    usedBand,
    bandColor,
    sets,
  };
}

function normalizeWorkout(workout: LiftingWorkout): LiftingWorkout {
  const normalizedColor = normalizeWorkoutColor(workout.color);
  const { color: _ignoredColor, ...rest } = workout;
  return {
    ...rest,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
    exercises: Array.isArray(workout.exercises)
      ? workout.exercises.map(normalizeExercise)
      : [],
  };
}

function normalizeSessionLog(session: LiftingSessionLog): LiftingSessionLog {
  const durationSeconds =
    typeof session.durationSeconds === "number" &&
    Number.isFinite(session.durationSeconds) &&
    session.durationSeconds >= 0
      ? Math.round(session.durationSeconds)
      : 0;
  const startedAt =
    typeof session.startedAt === "number" && Number.isFinite(session.startedAt)
      ? session.startedAt
      : session.completedAt - durationSeconds * 1000;

  return {
    ...session,
    startedAt,
    durationSeconds,
    exercises: Array.isArray(session.exercises)
      ? session.exercises.map(normalizeLoggedExercise)
      : [],
  };
}

export async function getLiftingWorkouts(): Promise<LiftingWorkout[]> {
  try {
    const raw = await AsyncStorage.getItem(LIFTING_WORKOUTS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(normalizeWorkout);
  } catch (e) {
    recordNonFatalError(e, "storage.getLiftingWorkouts");
    return [];
  }
}

export async function saveLiftingWorkouts(
  workouts: LiftingWorkout[]
): Promise<void> {
  try {
    const normalized = workouts.map(normalizeWorkout);
    await AsyncStorage.setItem(
      LIFTING_WORKOUTS_STORAGE_KEY,
      JSON.stringify(normalized)
    );
  } catch (e) {
    recordNonFatalError(e, "storage.saveLiftingWorkouts");
    throw e;
  }
}

export async function getLiftingWorkoutById(
  id: string
): Promise<LiftingWorkout | undefined> {
  const workouts = await getLiftingWorkouts();
  return workouts.find((w) => w.id === id);
}

export async function upsertLiftingWorkout(
  workout: LiftingWorkout
): Promise<LiftingWorkout[]> {
  const normalized = normalizeWorkout(workout);
  const existing = await getLiftingWorkouts();
  const idx = existing.findIndex((w) => w.id === normalized.id);
  const updated =
    idx >= 0
      ? existing.map((w, i) => (i === idx ? normalized : w))
      : [...existing, normalized];
  await saveLiftingWorkouts(updated);
  return updated;
}

export async function deleteLiftingWorkouts(
  ids: string[]
): Promise<LiftingWorkout[]> {
  const idSet = new Set(ids);
  const existing = await getLiftingWorkouts();
  const remaining = existing.filter((w) => !idSet.has(w.id));
  await saveLiftingWorkouts(remaining);
  return remaining;
}

export async function getLiftingSessions(): Promise<LiftingSessionLog[]> {
  try {
    const raw = await AsyncStorage.getItem(LIFTING_SESSIONS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map(normalizeSessionLog);
  } catch (e) {
    recordNonFatalError(e, "storage.getLiftingSessions");
    return [];
  }
}

export async function getLiftingSessionsForWorkout(
  workoutId: string
): Promise<LiftingSessionLog[]> {
  const sessions = await getLiftingSessions();
  return sessions.filter((s) => s.workoutId === workoutId);
}

export async function appendLiftingSession(
  session: LiftingSessionLog
): Promise<LiftingSessionLog[]> {
  const normalized = normalizeSessionLog(session);
  const existing = await getLiftingSessions();
  const updated = [...existing, normalized];
  try {
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(updated)
    );
  } catch (e) {
    recordNonFatalError(e, "storage.appendLiftingSession");
    throw e;
  }
  return updated;
}

export async function completeLiftingSession(
  input: CompleteLiftingSessionInput
): Promise<{
  session: LiftingSessionLog;
  updatedWorkout?: LiftingWorkout;
}> {
  const completedAt = input.completedAt ?? Date.now();
  const durationSeconds = Math.max(0, Math.round(input.durationSeconds));
  const startedAt =
    typeof input.startedAt === "number" && Number.isFinite(input.startedAt)
      ? input.startedAt
      : completedAt - durationSeconds * 1000;
  const normalizedExercises = input.exercises.map(normalizeLoggedExercise);
  const totalVolumeLbs = calculateSessionVolumeLbs(normalizedExercises);

  const session: LiftingSessionLog = {
    id: generateLiftingId("lsess"),
    workoutId: input.workoutId,
    workoutName: input.workoutName,
    routineId: input.routineId,
    routineSlotId: input.routineSlotId,
    startedAt,
    completedAt,
    durationSeconds,
    exercises: normalizedExercises,
    totalVolumeLbs,
  };

  await appendLiftingSession(session);

  const workouts = await getLiftingWorkouts();
  const existingIdx = workouts.findIndex((w) => w.id === input.workoutId);
  let updatedWorkout: LiftingWorkout | undefined;

  if (existingIdx >= 0) {
    const prev = workouts[existingIdx];
    const updatedExercises: LiftingExercise[] = normalizedExercises.map(
      (ex) => ({
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.name,
        notes: ex.notes,
        usedBand: ex.usedBand,
        bandColor: ex.usedBand ? ex.bandColor : undefined,
        sets: ex.sets.map((set) => ({
          id: set.id,
          reps: set.reps,
          weightLbs: set.weightLbs,
          resistanceType: set.resistanceType,
          bandColor: set.bandColor,
          bandColors: set.bandColors,
        })),
      })
    );

    updatedWorkout = normalizeWorkout({
      ...prev,
      updatedAt: completedAt,
      lastPerformedAt: completedAt,
      exercises: updatedExercises,
    });

    const nextWorkouts = workouts.map((w, i) =>
      i === existingIdx ? updatedWorkout! : w
    );
    await saveLiftingWorkouts(nextWorkouts);
  }

  const hasQualifyingSet = input.exercises.some((ex) =>
    ex.sets.some((set) => set.reps > 0)
  );
  if (input.routineId && input.routineSlotId && hasQualifyingSet) {
    await recordRoutineSlotCompletion(
      input.routineId,
      input.routineSlotId,
      completedAt
    );
  }

  return { session, updatedWorkout };
}

export async function getUnifiedWorkoutOrder(): Promise<UnifiedWorkoutRef[]> {
  try {
    const raw = await AsyncStorage.getItem(UNIFIED_WORKOUT_ORDER_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is UnifiedWorkoutRef =>
        item &&
        (item.type === "timer" || item.type === "lifting") &&
        typeof item.id === "string"
    );
  } catch (e) {
    recordNonFatalError(e, "storage.getUnifiedWorkoutOrder");
    return [];
  }
}

export async function saveUnifiedWorkoutOrder(
  order: UnifiedWorkoutRef[]
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      UNIFIED_WORKOUT_ORDER_STORAGE_KEY,
      JSON.stringify(order)
    );
  } catch (e) {
    recordNonFatalError(e, "storage.saveUnifiedWorkoutOrder");
  }
}

export function mergeUnifiedWorkouts(
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[],
  savedOrder: UnifiedWorkoutRef[]
): UnifiedWorkoutItem[] {
  const timerMap = new Map<string, Timer>();
  for (const timer of timers) {
    timerMap.set(timer.id, timer);
  }

  const liftingMap = new Map<string, LiftingWorkout>();
  for (const workout of liftingWorkouts) {
    liftingMap.set(workout.id, workout);
  }

  const result: UnifiedWorkoutItem[] = [];
  const seenKeys = new Set<string>();

  for (const ref of savedOrder) {
    const key = `${ref.type}:${ref.id}`;
    if (seenKeys.has(key)) continue;

    if (ref.type === "timer") {
      const timer = timerMap.get(ref.id);
      if (timer) {
        result.push({ kind: "timer", id: timer.id, key, timer });
        seenKeys.add(key);
      }
    } else if (ref.type === "lifting") {
      const workout = liftingMap.get(ref.id);
      if (workout) {
        result.push({ kind: "lifting", id: workout.id, key, workout });
        seenKeys.add(key);
      }
    }
  }

  for (const timer of timers) {
    const key = `timer:${timer.id}`;
    if (!seenKeys.has(key)) {
      result.push({ kind: "timer", id: timer.id, key, timer });
      seenKeys.add(key);
    }
  }

  for (const workout of liftingWorkouts) {
    const key = `lifting:${workout.id}`;
    if (!seenKeys.has(key)) {
      result.push({ kind: "lifting", id: workout.id, key, workout });
      seenKeys.add(key);
    }
  }

  return result;
}

async function getStoredTimersForUnifiedOrder(): Promise<Timer[]> {
  try {
    const raw = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    recordNonFatalError(e, "storage.getTimersForUnifiedOrder");
    return [];
  }
}

export async function insertDuplicatedWorkoutInUnifiedOrder(params: {
  type: UnifiedWorkoutRef["type"];
  sourceId: string;
  duplicatedId: string;
  timersBeforeDuplicate?: Timer[];
  liftingWorkoutsBeforeDuplicate?: LiftingWorkout[];
}): Promise<UnifiedWorkoutRef[]> {
  const [timers, liftingWorkouts, savedOrder] = await Promise.all([
    params.timersBeforeDuplicate
      ? Promise.resolve(params.timersBeforeDuplicate)
      : getStoredTimersForUnifiedOrder(),
    params.liftingWorkoutsBeforeDuplicate
      ? Promise.resolve(params.liftingWorkoutsBeforeDuplicate)
      : getLiftingWorkouts(),
    getUnifiedWorkoutOrder(),
  ]);

  const mergedBeforeDuplicate = mergeUnifiedWorkouts(
    timers,
    liftingWorkouts,
    savedOrder
  );
  const sourceIndex = mergedBeforeDuplicate.findIndex(
    (item) => item.kind === params.type && item.id === params.sourceId
  );
  const insertAt =
    sourceIndex >= 0 ? sourceIndex + 1 : mergedBeforeDuplicate.length;
  const updatedOrder: UnifiedWorkoutRef[] = mergedBeforeDuplicate.map(
    (item) => ({
      type: item.kind,
      id: item.id,
    })
  );
  updatedOrder.splice(insertAt, 0, {
    type: params.type,
    id: params.duplicatedId,
  });
  await saveUnifiedWorkoutOrder(updatedOrder);
  return updatedOrder;
}
