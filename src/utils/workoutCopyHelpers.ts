import { generateIntervalId } from "../model/Interval";
import {
  LiftingExercise,
  LiftingSet,
  LiftingWorkout,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { Timer } from "../model/Timer";

let timerIdCounter = 0;

function generateTimerId(): string {
  timerIdCounter += 1;
  return `timer_${Date.now()}_${timerIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Resolves the name for a "Save as New" copy:
 * - If the user edited the name relative to the original, returns the trimmed edited name.
 * - If unchanged, appends the localized copy suffix (e.g. " (Copy)") and increments
 *   (" (Copy 2)", " (Copy 3)", ...) if a matching name already exists (case-insensitive).
 */
export function resolveSaveAsNewName(
  currentName: string,
  originalName: string,
  existingNames: readonly string[],
  copySuffix: string
): string {
  const trimmedCurrent = currentName.trim();
  const trimmedOriginal = originalName.trim();

  if (trimmedCurrent !== trimmedOriginal) {
    return trimmedCurrent;
  }

  const normalizedExisting = new Set(
    existingNames.map((name) => name.trim().toLowerCase())
  );

  const normalizedSuffix = copySuffix.trim() || "(Copy)";
  const baseCandidate = `${trimmedCurrent} ${normalizedSuffix}`;
  if (!normalizedExisting.has(baseCandidate.toLowerCase())) {
    return baseCandidate;
  }

  let counter = 2;
  while (true) {
    const numberedSuffix = normalizedSuffix.endsWith(")")
      ? `${normalizedSuffix.slice(0, -1)} ${counter})`
      : `${normalizedSuffix} ${counter}`;
    const candidate = `${trimmedCurrent} ${numberedSuffix}`;
    if (!normalizedExisting.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
}

export interface CloneEntityOptions {
  name: string;
  now?: number;
}

/**
 * Clones a Timer with a fresh top-level ID, fresh `createdAt`, and freshly generated
 * interval IDs while preserving all interval fields.
 */
export function cloneTimerAsNew(
  source: Timer,
  options: CloneEntityOptions
): Timer {
  const now = options.now ?? Date.now();
  return {
    ...source,
    id: generateTimerId(),
    name: options.name,
    createdAt: now,
    intervals: source.intervals.map((interval) => ({
      ...interval,
      id: generateIntervalId(),
    })),
  };
}

function cloneLiftingSetAsNew(set: LiftingSet): LiftingSet {
  const cloned: Record<string, unknown> = {
    ...set,
    id: generateLiftingId("set"),
  };

  for (const [key, value] of Object.entries(set)) {
    if (Array.isArray(value)) {
      cloned[key] = [...value];
    }
  }

  return cloned as unknown as LiftingSet;
}

function cloneLiftingExerciseAsNew(exercise: LiftingExercise): LiftingExercise {
  return {
    ...exercise,
    id: generateLiftingId("lex"),
    sets: exercise.sets.map(cloneLiftingSetAsNew),
  };
}

/**
 * Clones a Weight Lifting Workout with fresh workout, exercise, and set IDs,
 * clearing `lastPerformedAt` and `deloadState` while preserving all set resistance
 * fields (including shallow-copying any array fields such as `bandColors`).
 */
export function cloneLiftingWorkoutAsNew(
  source: LiftingWorkout,
  options: CloneEntityOptions
): LiftingWorkout {
  const now = options.now ?? Date.now();
  const cloned: LiftingWorkout = {
    ...source,
    id: generateLiftingId("lift"),
    name: options.name,
    createdAt: now,
    updatedAt: now,
    lastPerformedAt: undefined,
    deloadState: undefined,
    exercises: source.exercises.map(cloneLiftingExerciseAsNew),
  };
  return cloned;
}
