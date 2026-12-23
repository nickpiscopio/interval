import AsyncStorage from "@react-native-async-storage/async-storage";
import { EXERCISE_CATALOG } from "../constants/exerciseCatalog";
import { Exercise } from "../model/Exercise";
import {
  DeloadState,
  LiftingExercise,
  LiftingWorkout,
  LoggedLiftingExercise,
} from "../model/LiftingWorkout";
import {
  applyPercentageAndRoundDownLbs,
  WeightUnit,
} from "../utils/weightUnits";
import {
  getLiftingSessions,
  getLiftingWorkouts,
  saveLiftingWorkouts,
  upsertLiftingWorkout,
} from "./liftingService";
import { logEvent } from "./analyticsService";
import { recordNonFatalError } from "./crashlyticsService";

export const DELOAD_WORKOUT_SNOOZE_KEY =
  "@interval_deload_workout_snooze_dates";
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const BASELINE_TOLERANCE_LBS = 0.05;

export const DELOAD_PERCENT_OPTIONS = [5, 10, 15] as const;
export type DeloadPercent = (typeof DELOAD_PERCENT_OPTIONS)[number];
export const DEFAULT_DELOAD_PERCENT: DeloadPercent = 10;
export const STEP_UP_PERCENT = 5;

export interface WorkoutDeloadStalenessResult {
  shouldPrompt: boolean;
  staleExerciseIds: string[];
  weightedExerciseIds: string[];
  snoozedToday: boolean;
}

export interface DeloadSessionResolution {
  recovered: boolean;
  nextStepPercent?: number;
  updatedWorkout?: LiftingWorkout;
}

function normalizeExerciseName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

const CATALOG_BY_ID = new Map<string, Exercise>();
const CATALOG_BY_NORMALIZED_NAME = new Map<string, Exercise>();

for (const item of EXERCISE_CATALOG) {
  CATALOG_BY_ID.set(item.id, item);
  CATALOG_BY_NORMALIZED_NAME.set(normalizeExerciseName(item.name), item);
}

function resolveCatalogExercise(exercise: {
  exerciseId?: string;
  name: string;
}): Exercise | undefined {
  if (exercise.exerciseId) {
    const byId = CATALOG_BY_ID.get(exercise.exerciseId);
    if (byId) return byId;
  }
  const norm = normalizeExerciseName(exercise.name);
  return norm ? CATALOG_BY_NORMALIZED_NAME.get(norm) : undefined;
}

export function isWeightedExercise(
  exercise: {
    sets: Array<{
      weightLbs: number;
      resistanceType?: string;
      completed?: boolean;
    }>;
  },
  requireCompleted = false
): boolean {
  return exercise.sets.some(
    (set) =>
      set.resistanceType !== "band" &&
      Number.isFinite(set.weightLbs) &&
      set.weightLbs > 0 &&
      (!requireCompleted || set.completed !== false)
  );
}

function exercisesMatchForRecency(
  candidate: LiftingExercise,
  recent: LoggedLiftingExercise
): boolean {
  if (
    candidate.exerciseId &&
    recent.exerciseId &&
    candidate.exerciseId === recent.exerciseId
  ) {
    return true;
  }
  if (candidate.id === recent.id) {
    return true;
  }

  const normCandidate = normalizeExerciseName(candidate.name);
  const normRecent = normalizeExerciseName(recent.name);
  if (normCandidate !== "" && normCandidate === normRecent) {
    return true;
  }

  const catCandidate = resolveCatalogExercise(candidate);
  const catRecent = resolveCatalogExercise(recent);
  if (!catCandidate || !catRecent) {
    return false;
  }

  if (catCandidate.bodyParts?.length && catRecent.bodyParts?.length) {
    const recentBodyParts = new Set(catRecent.bodyParts);
    if (catCandidate.bodyParts.some((bp) => recentBodyParts.has(bp))) {
      return true;
    }
  }

  if (catCandidate.targetMuscles?.length && catRecent.targetMuscles?.length) {
    const recentMuscles = new Set(
      catRecent.targetMuscles.map((m) => m.trim().toLowerCase())
    );
    if (
      catCandidate.targetMuscles.some((m) =>
        recentMuscles.has(m.trim().toLowerCase())
      )
    ) {
      return true;
    }
  }

  return false;
}

export function getLocalDateKey(timestampMs: number): string {
  const date = new Date(timestampMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function getWorkoutSnoozeMap(): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(DELOAD_WORKOUT_SNOOZE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
    return {};
  } catch (e) {
    recordNonFatalError(e, "storage.getWorkoutSnoozeMap");
    return {};
  }
}

export async function isWorkoutDeloadSnoozedToday(
  workoutId: string,
  now = Date.now()
): Promise<boolean> {
  const map = await getWorkoutSnoozeMap();
  return map[workoutId] === getLocalDateKey(now);
}

export async function dismissWorkoutDeloadPromptForToday(
  workoutId: string,
  now = Date.now()
): Promise<void> {
  try {
    const map = await getWorkoutSnoozeMap();
    map[workoutId] = getLocalDateKey(now);
    await AsyncStorage.setItem(DELOAD_WORKOUT_SNOOZE_KEY, JSON.stringify(map));
  } catch (e) {
    recordNonFatalError(e, "storage.dismissWorkoutDeloadPromptForToday");
  }
}

export async function evaluateWorkoutDeloadStaleness(
  workout: LiftingWorkout,
  now = Date.now()
): Promise<WorkoutDeloadStalenessResult> {
  const weightedExercises = workout.exercises.filter((ex) =>
    isWeightedExercise(ex, false)
  );
  const weightedExerciseIds = weightedExercises.map((ex) => ex.id);

  const [sessions, snoozedToday] = await Promise.all([
    getLiftingSessions(),
    isWorkoutDeloadSnoozedToday(workout.id, now),
  ]);

  if (weightedExercises.length === 0 || sessions.length === 0) {
    return {
      shouldPrompt: false,
      staleExerciseIds: [],
      weightedExerciseIds,
      snoozedToday,
    };
  }

  const recentLoggedWeightedExercises: LoggedLiftingExercise[] = [];
  for (const session of sessions) {
    if (
      typeof session.completedAt !== "number" ||
      !Number.isFinite(session.completedAt) ||
      session.completedAt <= 0
    ) {
      continue;
    }
    if (now - session.completedAt < SEVEN_DAYS_MS) {
      for (const loggedEx of session.exercises) {
        if (isWeightedExercise(loggedEx, true)) {
          recentLoggedWeightedExercises.push(loggedEx);
        }
      }
    }
  }

  const activeBaselines = workout.deloadState?.baselineWeightsLbs;
  const staleExerciseIds: string[] = [];

  for (const ex of weightedExercises) {
    const existingBaseline = activeBaselines?.[ex.id];
    const isAlreadyDeloaded =
      Array.isArray(existingBaseline) &&
      existingBaseline.some((w) => Number.isFinite(w) && w > 0);
    if (isAlreadyDeloaded) {
      continue;
    }

    const trainedRecently = recentLoggedWeightedExercises.some((recent) =>
      exercisesMatchForRecency(ex, recent)
    );
    if (!trainedRecently) {
      staleExerciseIds.push(ex.id);
    }
  }

  return {
    shouldPrompt: !snoozedToday && staleExerciseIds.length > 0,
    staleExerciseIds,
    weightedExerciseIds,
    snoozedToday,
  };
}

export function applyDeloadToWorkout(
  workout: LiftingWorkout,
  deloadPercent: DeloadPercent,
  unit: WeightUnit,
  now = Date.now(),
  selectedExerciseIds?: string[]
): LiftingWorkout {
  const selectedSet =
    selectedExerciseIds !== undefined ? new Set(selectedExerciseIds) : null;
  if (selectedSet !== null && selectedSet.size === 0) {
    return workout;
  }

  const multiplier = (100 - deloadPercent) / 100;
  const existingState = workout.deloadState;
  const existingBaselines = existingState?.baselineWeightsLbs;

  const baselineWeightsLbs: Record<string, number[]> = existingBaselines
    ? { ...existingBaselines }
    : {};

  const exercises = workout.exercises.map((ex) => {
    if (selectedSet !== null && !selectedSet.has(ex.id)) {
      return ex;
    }

    const prevBaseline = existingBaselines?.[ex.id];
    const exBaseline = ex.sets.map((set, idx) => {
      if (set.resistanceType === "band") {
        return 0;
      }
      return prevBaseline &&
        typeof prevBaseline[idx] === "number" &&
        Number.isFinite(prevBaseline[idx])
        ? prevBaseline[idx]
        : set.weightLbs;
    });
    baselineWeightsLbs[ex.id] = exBaseline;

    return {
      ...ex,
      sets: ex.sets.map((set) => {
        if (set.resistanceType === "band" || set.weightLbs <= 0) {
          return set;
        }
        return {
          ...set,
          weightLbs: applyPercentageAndRoundDownLbs(
            set.weightLbs,
            multiplier,
            unit
          ),
        };
      }),
    };
  });

  const prevStep = existingState?.currentStepPercent ?? 100;
  const nextStepPercent = Math.max(
    5,
    Math.min(95, Math.round(prevStep * multiplier))
  );

  const deloadState: DeloadState = {
    deloadPercent,
    currentStepPercent: nextStepPercent,
    startedAt: existingState?.startedAt ?? now,
    baselineWeightsLbs,
  };

  return {
    ...workout,
    updatedAt: now,
    deloadState,
    exercises,
  };
}

export async function applyManualDeloadToWorkout(
  workout: LiftingWorkout,
  deloadPercent: DeloadPercent,
  unit: WeightUnit,
  now = Date.now(),
  selectedExerciseIds?: string[],
  source: "manual" | "staleness_prompt" = "manual"
): Promise<LiftingWorkout> {
  const deloaded = applyDeloadToWorkout(
    workout,
    deloadPercent,
    unit,
    now,
    selectedExerciseIds
  );
  await upsertLiftingWorkout(deloaded);

  if (source === "staleness_prompt") {
    await dismissWorkoutDeloadPromptForToday(workout.id, now);
  }

  void logEvent("deload_applied", {
    source,
    deload_percent: deloadPercent,
    workout_count: 1,
    unit,
  });

  return deloaded;
}

export function getNextStepPercent(deloadState: DeloadState): number {
  return Math.min(100, deloadState.currentStepPercent + STEP_UP_PERCENT);
}

export function computeStepUpWorkout(
  workout: LiftingWorkout,
  unit: WeightUnit,
  now = Date.now()
): LiftingWorkout {
  const deloadState = workout.deloadState;
  if (!deloadState) {
    return workout;
  }

  const nextPercent = getNextStepPercent(deloadState);
  const exercises = workout.exercises.map((ex) => {
    const baselines = deloadState.baselineWeightsLbs[ex.id];
    if (!baselines) {
      return ex;
    }

    return {
      ...ex,
      sets: ex.sets.map((set, idx) => {
        if (set.resistanceType === "band") {
          return set;
        }
        const baselineWeight = baselines[idx];
        if (
          typeof baselineWeight !== "number" ||
          !Number.isFinite(baselineWeight) ||
          baselineWeight <= 0
        ) {
          return set;
        }
        const targetWeight =
          nextPercent >= 100
            ? baselineWeight
            : applyPercentageAndRoundDownLbs(
                baselineWeight,
                nextPercent / 100,
                unit
              );
        return {
          ...set,
          weightLbs: Math.max(set.weightLbs, targetWeight),
        };
      }),
    };
  });

  return {
    ...workout,
    updatedAt: now,
    deloadState: {
      ...deloadState,
      currentStepPercent: nextPercent,
    },
    exercises,
  };
}

export function restoreBaselineWeights(
  workout: LiftingWorkout,
  now = Date.now()
): LiftingWorkout {
  const deloadState = workout.deloadState;
  if (!deloadState) {
    return workout;
  }

  const exercises = workout.exercises.map((ex) => {
    const baselines = deloadState.baselineWeightsLbs[ex.id];
    if (!baselines) {
      return ex;
    }
    return {
      ...ex,
      sets: ex.sets.map((set, idx) => {
        if (set.resistanceType === "band") {
          return set;
        }
        const baselineWeight = baselines[idx];
        if (
          typeof baselineWeight === "number" &&
          Number.isFinite(baselineWeight)
        ) {
          return { ...set, weightLbs: baselineWeight };
        }
        return set;
      }),
    };
  });

  return {
    ...workout,
    updatedAt: now,
    deloadState: {
      ...deloadState,
      currentStepPercent: 100,
    },
    exercises,
  };
}

export function keepCurrentWeightsAndClearDeload(
  workout: LiftingWorkout,
  now = Date.now()
): LiftingWorkout {
  const { deloadState: _removed, ...rest } = workout;
  return {
    ...rest,
    updatedAt: now,
  };
}

export function hasReachedBaseline(
  loggedExercises: LoggedLiftingExercise[],
  deloadState: DeloadState
): boolean {
  let evaluatedPositiveBaselines = 0;

  for (const [exerciseId, baselines] of Object.entries(
    deloadState.baselineWeightsLbs
  )) {
    const positiveEntries = baselines
      .map((weight, idx) => ({ idx, weight }))
      .filter((entry) => Number.isFinite(entry.weight) && entry.weight > 0);

    if (positiveEntries.length === 0) {
      continue;
    }

    const loggedEx = loggedExercises.find((ex) => ex.id === exerciseId);
    if (!loggedEx) {
      return false;
    }

    for (const entry of positiveEntries) {
      evaluatedPositiveBaselines += 1;
      const loggedSet = loggedEx.sets[entry.idx];
      if (
        !loggedSet ||
        !loggedSet.completed ||
        loggedSet.resistanceType === "band" ||
        loggedSet.weightLbs < entry.weight - BASELINE_TOLERANCE_LBS
      ) {
        return false;
      }
    }
  }

  return evaluatedPositiveBaselines > 0;
}

export async function resolveDeloadAfterSession(
  workoutId: string,
  loggedExercises: LoggedLiftingExercise[],
  deloadState: DeloadState,
  unit: WeightUnit,
  completedAt = Date.now(),
  alreadySteppedUp = false
): Promise<DeloadSessionResolution> {
  const workouts = await getLiftingWorkouts();
  const idx = workouts.findIndex((w) => w.id === workoutId);
  if (idx < 0) {
    return { recovered: false };
  }

  const currentWorkout: LiftingWorkout = {
    ...workouts[idx],
    deloadState,
  };

  const hasCompletedSet = loggedExercises.some((ex) =>
    ex.sets.some((s) => s.completed)
  );
  if (!hasCompletedSet) {
    return {
      recovered: false,
      nextStepPercent: deloadState.currentStepPercent,
      updatedWorkout: currentWorkout,
    };
  }

  if (hasReachedBaseline(loggedExercises, deloadState)) {
    const cleared = keepCurrentWeightsAndClearDeload(
      currentWorkout,
      completedAt
    );
    const nextWorkouts = workouts.map((w, i) => (i === idx ? cleared : w));
    await saveLiftingWorkouts(nextWorkouts);

    const daysToRecover = Math.max(
      0,
      Math.round((completedAt - deloadState.startedAt) / ONE_DAY_MS)
    );
    void logEvent("deload_recovered", {
      workout_id: workoutId,
      deload_percent: deloadState.deloadPercent,
      days_to_recover: daysToRecover,
    });

    return {
      recovered: true,
      updatedWorkout: cleared,
    };
  }

  if (alreadySteppedUp) {
    return {
      recovered: false,
      nextStepPercent: deloadState.currentStepPercent,
      updatedWorkout: currentWorkout,
    };
  }

  const stepped = computeStepUpWorkout(currentWorkout, unit, completedAt);
  const nextWorkouts = workouts.map((w, i) => (i === idx ? stepped : w));
  await saveLiftingWorkouts(nextWorkouts);

  return {
    recovered: false,
    nextStepPercent: stepped.deloadState?.currentStepPercent,
    updatedWorkout: stepped,
  };
}
