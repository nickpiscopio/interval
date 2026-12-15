import AsyncStorage from "@react-native-async-storage/async-storage";
import { Timer } from "../model/Timer";
import {
  DeloadState,
  LiftingWorkout,
  LoggedLiftingExercise,
} from "../model/LiftingWorkout";
import { Badge } from "../model/Badge";
import { Routine } from "../model/Routine";
import { EditableExerciseDraft } from "../components/ExerciseDetailsBottomSheet";
import { serializeDraftExercise } from "../utils/liftingSetHelpers";
import { WeightUnit } from "../utils/weightUnits";
import {
  enqueueUnpresentedBadgeUnlocks,
  recordDeloadRecovery,
  recordLiftingWorkoutCompletion,
  recordWorkoutCompletion,
} from "./badgeService";
import { resolveDeloadAfterSession } from "./deloadService";
import { completeLiftingSession } from "./liftingService";
import { recordRoutineSlotCompletion } from "./routineService";
import { recordNonFatalError } from "./crashlyticsService";

export const ACTIVE_WORKOUT_CHECKPOINT_KEY =
  "@interval_active_workout_checkpoint";
export const KILLED_SESSION_RECOVERY_THRESHOLD_MS = 10 * 60 * 1000; // 10 minutes (600 seconds)

export interface TimerWorkoutCheckpoint {
  type: "timer";
  timer: Timer;
  routineId?: string;
  routineSlotId?: string;
  startedAt: number;
  lastActiveAt: number;
  wasBackgrounded?: boolean;
  creditedSeconds?: number;
}

export interface LiftingWorkoutCheckpoint {
  type: "lifting";
  workout: LiftingWorkout;
  exercises: EditableExerciseDraft[];
  weightUnit: WeightUnit;
  activeDeloadState?: DeloadState;
  hasSteppedUpThisSession: boolean;
  routineId?: string;
  routineSlotId?: string;
  startedAt: number;
  lastActiveAt: number;
  wasBackgrounded?: boolean;
}

export type ActiveWorkoutCheckpoint =
  | TimerWorkoutCheckpoint
  | LiftingWorkoutCheckpoint;

export interface KilledSessionRecoveryResult {
  status: "none" | "discarded" | "recovered";
  type?: "timer" | "lifting";
  elapsedMs?: number;
  unlockedBadgeIds?: string[];
}

export type KilledSessionRecoveryListener = (
  result: KilledSessionRecoveryResult
) => void;

let inFlightRecoveryPromise: Promise<KilledSessionRecoveryResult> | null = null;
const recoveryListeners = new Set<KilledSessionRecoveryListener>();

export function subscribeKilledSessionRecovery(
  listener: KilledSessionRecoveryListener
): () => void {
  recoveryListeners.add(listener);
  return () => {
    recoveryListeners.delete(listener);
  };
}

export function getInFlightKilledSessionRecovery(): Promise<KilledSessionRecoveryResult | null> | null {
  if (!inFlightRecoveryPromise) {
    return null;
  }
  return waitForKilledSessionRecovery();
}

export async function waitForKilledSessionRecovery(): Promise<KilledSessionRecoveryResult | null> {
  if (!inFlightRecoveryPromise) {
    return null;
  }
  try {
    return await inFlightRecoveryPromise;
  } catch {
    return null;
  }
}

function notifyRecoveryListeners(result: KilledSessionRecoveryResult): void {
  for (const listener of Array.from(recoveryListeners)) {
    try {
      listener(result);
    } catch (error) {
      recordNonFatalError(error, "recovery.notifyListener");
    }
  }
}

function isValidCheckpoint(value: unknown): value is ActiveWorkoutCheckpoint {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.startedAt !== "number" ||
    !Number.isFinite(candidate.startedAt) ||
    typeof candidate.lastActiveAt !== "number" ||
    !Number.isFinite(candidate.lastActiveAt)
  ) {
    return false;
  }
  if (candidate.type === "timer") {
    return Boolean(candidate.timer && typeof candidate.timer === "object");
  }
  if (candidate.type === "lifting") {
    return Boolean(
      candidate.workout &&
        typeof candidate.workout === "object" &&
        Array.isArray(candidate.exercises)
    );
  }
  return false;
}

export async function saveActiveWorkoutCheckpoint(
  checkpoint: ActiveWorkoutCheckpoint
): Promise<void> {
  try {
    await AsyncStorage.setItem(
      ACTIVE_WORKOUT_CHECKPOINT_KEY,
      JSON.stringify(checkpoint)
    );
  } catch (error) {
    recordNonFatalError(error, "storage.saveActiveWorkoutCheckpoint");
  }
}

export async function getActiveWorkoutCheckpoint(): Promise<ActiveWorkoutCheckpoint | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_WORKOUT_CHECKPOINT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!isValidCheckpoint(parsed)) {
      return null;
    }
    return parsed;
  } catch (error) {
    recordNonFatalError(error, "storage.getActiveWorkoutCheckpoint");
    return null;
  }
}

export async function clearActiveWorkoutCheckpoint(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ACTIVE_WORKOUT_CHECKPOINT_KEY);
  } catch (error) {
    recordNonFatalError(error, "storage.clearActiveWorkoutCheckpoint");
  }
}

function resolveElapsedAndCompletedAt(
  checkpoint: ActiveWorkoutCheckpoint,
  now: number
): { elapsedMs: number; completedAt: number } {
  const useLastActiveAt =
    checkpoint.wasBackgrounded === true ||
    (checkpoint.wasBackgrounded === undefined &&
      checkpoint.lastActiveAt > checkpoint.startedAt);

  const completedAt = useLastActiveAt
    ? Math.max(checkpoint.startedAt, checkpoint.lastActiveAt)
    : Math.max(checkpoint.startedAt, checkpoint.lastActiveAt, now);

  return {
    completedAt,
    elapsedMs: Math.max(0, completedAt - checkpoint.startedAt),
  };
}

async function recoverTimerCheckpoint(
  checkpoint: TimerWorkoutCheckpoint,
  elapsedMs: number,
  completedAt: number
): Promise<string[]> {
  const totalTimerSeconds =
    checkpoint.timer.intervals.reduce(
      (sum, interval) => sum + (interval.duration || 0),
      0
    ) * Math.max(1, checkpoint.timer.rounds || 1);
  const elapsedSeconds = Math.max(1, Math.round(elapsedMs / 1000));
  const rawSeconds = Math.max(checkpoint.creditedSeconds ?? 0, elapsedSeconds);
  const workoutSeconds =
    totalTimerSeconds > 0
      ? Math.min(totalTimerSeconds, rawSeconds)
      : rawSeconds;

  let updatedRoutine: Routine | undefined;
  if (checkpoint.routineId && checkpoint.routineSlotId) {
    updatedRoutine = await recordRoutineSlotCompletion(
      checkpoint.routineId,
      checkpoint.routineSlotId,
      completedAt
    );
  }

  const { newlyUnlocked } = await recordWorkoutCompletion(
    checkpoint.timer,
    workoutSeconds,
    {
      suppressImmediateAlert: true,
      startedAt: checkpoint.startedAt,
      completedAt,
      ...(checkpoint.routineId && checkpoint.routineSlotId
        ? {
            routineContext: {
              routineId: checkpoint.routineId,
              routineSlotId: checkpoint.routineSlotId,
              routine: updatedRoutine,
            },
          }
        : {}),
    }
  );

  if (newlyUnlocked.length > 0) {
    await enqueueUnpresentedBadgeUnlocks(
      newlyUnlocked.map((badge) => ({
        badgeId: badge.id,
        unlockedAt: completedAt,
      }))
    );
  }

  return newlyUnlocked.map((badge) => badge.id);
}

async function recoverLiftingCheckpoint(
  checkpoint: LiftingWorkoutCheckpoint,
  elapsedMs: number,
  completedAt: number
): Promise<string[]> {
  const durationSeconds = Math.max(1, Math.round(elapsedMs / 1000));
  const weightUnit: WeightUnit = checkpoint.weightUnit ?? "lbs";

  let loggedSetCount = 0;
  const loggedExercises: LoggedLiftingExercise[] = checkpoint.exercises.map(
    (ex) => {
      const serializedExercise = serializeDraftExercise(ex, weightUnit);
      const sets = serializedExercise.sets.map((serialized) => {
        const completed = serialized.reps > 0;
        if (completed) {
          loggedSetCount += 1;
        }
        return {
          ...serialized,
          completed,
        };
      });
      return {
        ...serializedExercise,
        sets,
      };
    }
  );

  // completeLiftingSession already advances the Routine slot when at least one set has reps > 0
  await completeLiftingSession({
    workoutId: checkpoint.workout.id,
    workoutName: checkpoint.workout.name,
    routineId: checkpoint.routineId,
    routineSlotId: checkpoint.routineSlotId,
    startedAt: checkpoint.startedAt,
    completedAt,
    durationSeconds,
    exercises: loggedExercises,
  });

  if (loggedSetCount === 0) {
    return [];
  }

  const completionResult = await recordLiftingWorkoutCompletion(
    {
      durationSeconds,
      startedAt: checkpoint.startedAt,
      completedAt,
      routineId: checkpoint.routineId,
      routineSlotId: checkpoint.routineSlotId,
    },
    { suppressImmediateAlert: true }
  );

  let comebackUnlocked: Badge[] = [];
  if (checkpoint.activeDeloadState) {
    const resolution = await resolveDeloadAfterSession(
      checkpoint.workout.id,
      loggedExercises,
      checkpoint.activeDeloadState,
      weightUnit,
      completedAt,
      Boolean(checkpoint.hasSteppedUpThisSession)
    );
    if (resolution.recovered) {
      const recoveryResult = await recordDeloadRecovery({
        suppressImmediateAlert: true,
      });
      comebackUnlocked = recoveryResult.newlyUnlocked;
    }
  }

  const seen = new Set<string>();
  const unlockedBadges: Badge[] = [];
  for (const badge of [...completionResult.newlyUnlocked, ...comebackUnlocked]) {
    if (!seen.has(badge.id)) {
      seen.add(badge.id);
      unlockedBadges.push(badge);
    }
  }

  if (unlockedBadges.length > 0) {
    await enqueueUnpresentedBadgeUnlocks(
      unlockedBadges.map((badge) => ({
        badgeId: badge.id,
        unlockedAt: completedAt,
      }))
    );
  }

  return unlockedBadges.map((badge) => badge.id);
}

async function runRecoverKilledWorkoutSession(
  now: number
): Promise<KilledSessionRecoveryResult> {
  const checkpoint = await getActiveWorkoutCheckpoint();
  if (!checkpoint) {
    return { status: "none" };
  }

  // Clear atomically before processing to prevent double-crediting on crash or concurrent launch
  await clearActiveWorkoutCheckpoint();

  const { elapsedMs, completedAt } = resolveElapsedAndCompletedAt(
    checkpoint,
    now
  );
  if (elapsedMs <= KILLED_SESSION_RECOVERY_THRESHOLD_MS) {
    return {
      status: "discarded",
      type: checkpoint.type,
      elapsedMs,
    };
  }

  let unlockedBadgeIds: string[] = [];
  if (checkpoint.type === "timer") {
    unlockedBadgeIds = await recoverTimerCheckpoint(
      checkpoint,
      elapsedMs,
      completedAt
    );
  } else if (checkpoint.type === "lifting") {
    unlockedBadgeIds = await recoverLiftingCheckpoint(
      checkpoint,
      elapsedMs,
      completedAt
    );
  }

  return {
    status: "recovered",
    type: checkpoint.type,
    elapsedMs,
    unlockedBadgeIds,
  };
}

export function recoverKilledWorkoutSession(
  now = Date.now()
): Promise<KilledSessionRecoveryResult> {
  if (inFlightRecoveryPromise) {
    return inFlightRecoveryPromise;
  }

  const recoveryPromise = runRecoverKilledWorkoutSession(now)
    .then((result) => {
      inFlightRecoveryPromise = null;
      notifyRecoveryListeners(result);
      return result;
    })
    .catch((error) => {
      inFlightRecoveryPromise = null;
      throw error;
    });

  inFlightRecoveryPromise = recoveryPromise;
  return recoveryPromise;
}
