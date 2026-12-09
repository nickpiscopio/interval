import { generateIntervalId, normalizeWorkoutColor } from "../model/Interval";
import {
  LiftingExercise,
  LiftingSet,
  LiftingWorkout,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { Timer } from "../model/Timer";
import { Routine, generateRoutineId, generateSlotId } from "../model/Routine";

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
  const normalizedColor = normalizeWorkoutColor(source.color);
  const { color: _ignoredColor, ...rest } = source;
  return {
    ...rest,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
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
  return {
    ...set,
    id: generateLiftingId("set"),
    bandColors: set.bandColors ? [...set.bandColors] : undefined,
  };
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
  const normalizedColor = normalizeWorkoutColor(source.color);
  const { color: _ignoredColor, ...rest } = source;
  const cloned: LiftingWorkout = {
    ...rest,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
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

/**
 * Clones a Routine with a fresh routine ID and fresh `slotId`s while keeping references
 * to the exact same underlying Timer and Weight Lifting Workout IDs, clearing
 * `lastPerformedAt`, and resetting `headIndex` to `0`.
 */
export function cloneRoutineAsNew(
  source: Routine,
  options: CloneEntityOptions
): Routine {
  const now = options.now ?? Date.now();
  return {
    id: generateRoutineId(),
    name: options.name,
    createdAt: now,
    lastPerformedAt: undefined,
    headIndex: 0,
    slots: source.slots.map((slot) => ({
      slotId: generateSlotId(),
      workoutType: slot.workoutType,
      workoutId: slot.workoutId,
    })),
  };
}
