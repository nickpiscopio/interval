import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DeloadState,
  LiftingWorkout,
  LoggedLiftingExercise,
} from "../model/LiftingWorkout";
import {
  applyPercentageAndRoundDownLbs,
  WeightUnit,
} from "../utils/weightUnits";
import { getUserStats } from "./badgeService";
import {
  getLiftingSessions,
  getLiftingWorkouts,
  saveLiftingWorkouts,
  upsertLiftingWorkout,
} from "./liftingService";
import { logEvent } from "./analyticsService";
import { recordNonFatalError } from "./crashlyticsService";

export const DELOAD_PROMPT_DISMISSED_KEY =
  "@interval_deload_prompt_dismissed_ts";
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const BASELINE_TOLERANCE_LBS = 0.05;

export const DELOAD_PERCENT_OPTIONS = [5, 10, 15] as const;
export type DeloadPercent = (typeof DELOAD_PERCENT_OPTIONS)[number];
export const DEFAULT_DELOAD_PERCENT: DeloadPercent = 10;
export const STEP_UP_PERCENT = 5;

export interface InactivityDeloadCheck {
  shouldPrompt: boolean;
  daysInactive: number;
  lastActivityTimestamp?: number;
}

export interface DeloadSessionResolution {
  recovered: boolean;
  nextStepPercent?: number;
  updatedWorkout?: LiftingWorkout;
}

export async function getDismissedDeloadTimestamp(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(DELOAD_PROMPT_DISMISSED_KEY);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch (e) {
    recordNonFatalError(e, "storage.getDismissedDeloadTimestamp");
    return null;
  }
}

export async function dismissDeloadPromptForGap(
  lastActivityTimestamp: number
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      DELOAD_PROMPT_DISMISSED_KEY,
      String(lastActivityTimestamp)
    );
  } catch (e) {
    recordNonFatalError(e, "storage.dismissDeloadPromptForGap");
  }
}

export async function getLastActivityTimestamp(): Promise<number | undefined> {
  const [stats, sessions] = await Promise.all([
    getUserStats(),
    getLiftingSessions(),
  ]);

  let latest: number | undefined =
    typeof stats.lastWorkoutCompletionTimestamp === "number" &&
    Number.isFinite(stats.lastWorkoutCompletionTimestamp) &&
    stats.lastWorkoutCompletionTimestamp > 0
      ? stats.lastWorkoutCompletionTimestamp
      : undefined;

  for (const session of sessions) {
    if (
      typeof session.completedAt === "number" &&
      Number.isFinite(session.completedAt) &&
      session.completedAt > 0
    ) {
      if (latest === undefined || session.completedAt > latest) {
        latest = session.completedAt;
      }
    }
  }

  return latest;
}

export async function shouldPromptInactivityDeload(
  now = Date.now()
): Promise<InactivityDeloadCheck> {
  const [workouts, lastActivityTimestamp, dismissedTs] = await Promise.all([
    getLiftingWorkouts(),
    getLastActivityTimestamp(),
    getDismissedDeloadTimestamp(),
  ]);

  if (workouts.length === 0 || lastActivityTimestamp === undefined) {
    return { shouldPrompt: false, daysInactive: 0, lastActivityTimestamp };
  }

  const elapsedMs = now - lastActivityTimestamp;
  const daysInactive = Math.max(0, Math.floor(elapsedMs / ONE_DAY_MS));

  if (elapsedMs < SEVEN_DAYS_MS) {
    return { shouldPrompt: false, daysInactive, lastActivityTimestamp };
  }

  if (dismissedTs === lastActivityTimestamp) {
    return { shouldPrompt: false, daysInactive, lastActivityTimestamp };
  }

  return {
    shouldPrompt: true,
    daysInactive,
    lastActivityTimestamp,
  };
}

export function applyDeloadToWorkout(
  workout: LiftingWorkout,
  deloadPercent: DeloadPercent,
  unit: WeightUnit,
  now = Date.now()
): LiftingWorkout {
  const multiplier = (100 - deloadPercent) / 100;
  const existingState = workout.deloadState;
  const existingBaselines = existingState?.baselineWeightsLbs;

  const baselineWeightsLbs: Record<string, number[]> = {};
  const exercises = workout.exercises.map((ex) => {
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

export async function applyDeloadToAllWorkouts(
  deloadPercent: DeloadPercent,
  unit: WeightUnit,
  lastActivityTimestamp?: number,
  now = Date.now()
): Promise<LiftingWorkout[]> {
  const workouts = await getLiftingWorkouts();
  const updated = workouts.map((w) =>
    applyDeloadToWorkout(w, deloadPercent, unit, now)
  );
  await saveLiftingWorkouts(updated);

  if (lastActivityTimestamp !== undefined) {
    await dismissDeloadPromptForGap(lastActivityTimestamp);
  }

  void logEvent("deload_applied", {
    source: "inactivity_prompt",
    deload_percent: deloadPercent,
    workout_count: updated.length,
    unit,
  });

  return updated;
}

export async function applyManualDeloadToWorkout(
  workout: LiftingWorkout,
  deloadPercent: DeloadPercent,
  unit: WeightUnit,
  now = Date.now()
): Promise<LiftingWorkout> {
  const deloaded = applyDeloadToWorkout(workout, deloadPercent, unit, now);
  await upsertLiftingWorkout(deloaded);

  void logEvent("deload_applied", {
    source: "manual",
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
