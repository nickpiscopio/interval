import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ACTIVE_WORKOUT_CHECKPOINT_KEY,
  KILLED_SESSION_RECOVERY_THRESHOLD_MS,
  clearActiveWorkoutCheckpoint,
  getActiveWorkoutCheckpoint,
  getInFlightKilledSessionRecovery,
  recoverKilledWorkoutSession,
  saveActiveWorkoutCheckpoint,
  subscribeKilledSessionRecovery,
} from "../workoutCheckpointService";
import { getUserStats, getUnpresentedBadgeUnlocks } from "../badgeService";
import {
  getLiftingSessions,
  getLiftingWorkoutById,
  saveLiftingWorkouts,
} from "../liftingService";
import { getRoutineById, upsertRoutine } from "../routineService";
import {
  resetAchievementAlertState,
  subscribeBadgeUnlocks,
} from "../achievementAlertBus";
import { Timer } from "../../model/Timer";
import { Routine } from "../../model/Routine";
import { DeloadState, LiftingWorkout } from "../../model/LiftingWorkout";
import { workoutToDraftExercises } from "../../utils/liftingSetHelpers";

const sampleTimer: Timer = {
  id: "timer-recovery-1",
  name: "Morning HIIT",
  rounds: 4,
  intervals: [
    { id: "i1", name: "Work", duration: 180, color: "#10B981" },
    { id: "i2", name: "Rest", duration: 60, color: "#6B7280" },
  ],
};

describe("workoutCheckpointService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    resetAchievementAlertState();
  });

  afterEach(() => {
    resetAchievementAlertState();
  });

  it("persists, reads, and clears an active workout checkpoint", async () => {
    const startedAt = 1_700_000_000_000;
    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: sampleTimer,
      startedAt,
      lastActiveAt: startedAt + 60_000,
      wasBackgrounded: false,
      creditedSeconds: 60,
    });

    const stored = await getActiveWorkoutCheckpoint();
    expect(stored).toEqual({
      type: "timer",
      timer: sampleTimer,
      startedAt,
      lastActiveAt: startedAt + 60_000,
      wasBackgrounded: false,
      creditedSeconds: 60,
    });
    expect(await AsyncStorage.getItem(ACTIVE_WORKOUT_CHECKPOINT_KEY)).not.toBeNull();

    await clearActiveWorkoutCheckpoint();
    expect(await getActiveWorkoutCheckpoint()).toBeNull();
  });

  it("silently discards a checkpoint at or under the 10-minute threshold without crediting stats", async () => {
    const startedAt = 1_700_000_000_000;
    const exactlyTenMinutesLater = startedAt + KILLED_SESSION_RECOVERY_THRESHOLD_MS;

    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: sampleTimer,
      startedAt,
      lastActiveAt: exactlyTenMinutesLater,
      wasBackgrounded: true,
      creditedSeconds: 600,
    });

    const result = await recoverKilledWorkoutSession(exactlyTenMinutesLater + 60_000);
    expect(result.status).toBe("discarded");
    expect(await getActiveWorkoutCheckpoint()).toBeNull();

    const stats = await getUserStats();
    expect(stats.totalWorkouts).toBe(0);
    expect(stats.currentStreak).toBe(0);
    expect(await getUnpresentedBadgeUnlocks()).toEqual([]);
    expect(await getLiftingSessions()).toEqual([]);
  });

  it("recovers a Timer session killed after >10 minutes, advancing Routine slot, crediting stats/streaks with suppressed instant alerts, and enqueuing unpresented badges", async () => {
    const routine: Routine = {
      id: "routine-1",
      name: "Hybrid Plan",
      headIndex: 0,
      createdAt: 1_700_000_000_000,
      slots: [
        { slotId: "slot-1", workoutId: sampleTimer.id, workoutType: "timer" },
        { slotId: "slot-2", workoutId: "timer-other", workoutType: "timer" },
      ],
    };
    await upsertRoutine(routine);

    const instantAlertListener = jest.fn();
    const unsubscribe = subscribeBadgeUnlocks(instantAlertListener);

    try {
      const startedAt = new Date(2026, 11, 14, 9, 0, 0).getTime();
      const lastActiveAt = startedAt + 12 * 60 * 1000; // 12 minutes

      await saveActiveWorkoutCheckpoint({
        type: "timer",
        timer: sampleTimer,
        routineId: routine.id,
        routineSlotId: "slot-1",
        startedAt,
        lastActiveAt,
        wasBackgrounded: true,
        creditedSeconds: 720,
      });

      const result = await recoverKilledWorkoutSession(lastActiveAt + 5 * 60 * 1000);
      expect(result.status).toBe("recovered");
      expect(result.type).toBe("timer");
      expect(result.elapsedMs).toBe(12 * 60 * 1000);
      expect(await getActiveWorkoutCheckpoint()).toBeNull();

      // Routine slot advanced
      const updatedRoutine = await getRoutineById(routine.id);
      expect(updatedRoutine?.headIndex).toBe(1);

      // Daily completion & streak credited
      const stats = await getUserStats();
      expect(stats.totalWorkouts).toBe(1);
      expect(stats.currentStreak).toBe(1);
      expect(stats.lastWorkoutDate).toBe("2026-12-14");

      // Instant achievement alerts suppressed
      expect(instantAlertListener).not.toHaveBeenCalled();

      // Newly unlocked badges queued as unpresented with completedAt timestamp
      const unpresented = await getUnpresentedBadgeUnlocks();
      expect(unpresented.length).toBeGreaterThan(0);
      expect(unpresented.map((e) => e.badgeId)).toContain("first_step_hero");
      expect(unpresented.every((e) => e.unlockedAt === lastActiveAt)).toBe(true);

      // Re-running recovery does not double-credit
      const secondRun = await recoverKilledWorkoutSession(lastActiveAt + 10 * 60 * 1000);
      expect(secondRun.status).toBe("none");
      const statsAfter = await getUserStats();
      expect(statsAfter.totalWorkouts).toBe(1);
    } finally {
      unsubscribe();
    }
  });

  it("uses now - startedAt when a Timer session was killed while active in foreground (not backgrounded)", async () => {
    const startedAt = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const now = startedAt + 11 * 60 * 1000;

    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: sampleTimer,
      startedAt,
      lastActiveAt: startedAt,
      wasBackgrounded: false,
      creditedSeconds: 0,
    });

    const result = await recoverKilledWorkoutSession(now);
    expect(result.status).toBe("recovered");
    expect(result.elapsedMs).toBe(11 * 60 * 1000);

    const stats = await getUserStats();
    expect(stats.totalWorkouts).toBe(1);
    expect(stats.totalSeconds).toBe(660);
  });

  it("recovers a Weight Lifting session killed after >10 minutes, logging the session, advancing Routine slot once, resolving deload recovery, and enqueuing unpresented badges", async () => {
    const deloadState: DeloadState = {
      deloadPercent: 10,
      currentStepPercent: 100,
      appliedAt: 1_700_000_000_000,
      reason: "manual",
      baselineWeightsLbs: {
        ex_bench: [135, 145],
      },
    };
    const workout: LiftingWorkout = {
      id: "lift_recovery_1",
      name: "Upper Push",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      deloadState,
      exercises: [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" },
            { id: "s2", reps: 8, weightLbs: 145, resistanceType: "weight" },
          ],
        },
      ],
    };
    await saveLiftingWorkouts([workout]);

    const routine: Routine = {
      id: "routine-lift-1",
      name: "Push Pull Legs",
      headIndex: 0,
      createdAt: 1_700_000_000_000,
      slots: [
        { slotId: "slot-push", workoutId: workout.id, workoutType: "lifting" },
        { slotId: "slot-pull", workoutId: "lift_pull", workoutType: "lifting" },
        { slotId: "slot-legs", workoutId: "lift_legs", workoutType: "lifting" },
      ],
    };
    await upsertRoutine(routine);

    const instantAlertListener = jest.fn();
    const unsubscribe = subscribeBadgeUnlocks(instantAlertListener);

    try {
      const startedAt = new Date(2026, 11, 14, 14, 0, 0).getTime();
      const lastActiveAt = startedAt + 15 * 60 * 1000; // 15 minutes

      await saveActiveWorkoutCheckpoint({
        type: "lifting",
        workout,
        exercises: workoutToDraftExercises(workout, "lbs"),
        weightUnit: "lbs",
        activeDeloadState: deloadState,
        hasSteppedUpThisSession: false,
        routineId: routine.id,
        routineSlotId: "slot-push",
        startedAt,
        lastActiveAt,
        wasBackgrounded: true,
      });

      const result = await recoverKilledWorkoutSession(lastActiveAt + 30_000);
      expect(result.status).toBe("recovered");
      expect(result.type).toBe("lifting");
      expect(result.elapsedMs).toBe(15 * 60 * 1000);
      expect(await getActiveWorkoutCheckpoint()).toBeNull();

      // Session logged like pressing Finish Workout
      const sessions = await getLiftingSessions();
      expect(sessions).toHaveLength(1);
      expect(sessions[0].workoutId).toBe(workout.id);
      expect(sessions[0].durationSeconds).toBe(900);
      expect(sessions[0].totalVolumeLbs).toBe(8 * 135 + 8 * 145);
      expect(sessions[0].startedAt).toBe(startedAt);
      expect(sessions[0].completedAt).toBe(lastActiveAt);

      // Routine slot advanced ONCE (0 -> 1, not 2)
      const updatedRoutine = await getRoutineById(routine.id);
      expect(updatedRoutine?.headIndex).toBe(1);

      // Stats & deload recovery credited
      const stats = await getUserStats();
      expect(stats.totalWorkouts).toBe(1);
      expect(stats.totalLiftingWorkouts).toBe(1);
      expect(stats.totalDeloadRecoveries).toBe(1);
      expect(stats.currentStreak).toBe(1);

      // Deload state cleared on workout template after recovery
      const updatedWorkout = await getLiftingWorkoutById(workout.id);
      expect(updatedWorkout?.deloadState).toBeUndefined();

      // Instant alerts suppressed
      expect(instantAlertListener).not.toHaveBeenCalled();

      // Newly unlocked badges (lifting + comeback) enqueued as unpresented
      const unpresented = await getUnpresentedBadgeUnlocks();
      const unpresentedIds = unpresented.map((e) => e.badgeId);
      expect(unpresentedIds).toContain("first_step_hero");
      expect(unpresentedIds).toContain("lifting_1");
      expect(unpresentedIds).toContain("comeback_1");
      expect(unpresented.every((e) => e.unlockedAt === lastActiveAt)).toBe(true);
    } finally {
      unsubscribe();
    }
  });

  it("logs a recovered Weight Lifting session with zero qualifying reps without crediting workout stats or advancing Routine slot", async () => {
    const workout: LiftingWorkout = {
      id: "lift_zero_reps",
      name: "Empty Session",
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      exercises: [
        {
          id: "ex_1",
          name: "Squat",
          sets: [{ id: "s1", reps: 0, weightLbs: 135, resistanceType: "weight" }],
        },
      ],
    };
    await saveLiftingWorkouts([workout]);

    const routine: Routine = {
      id: "routine-zero",
      name: "Strength",
      headIndex: 0,
      createdAt: 1_700_000_000_000,
      slots: [
        { slotId: "slot-1", workoutId: workout.id, workoutType: "lifting" },
        { slotId: "slot-2", workoutId: "other", workoutType: "lifting" },
      ],
    };
    await upsertRoutine(routine);

    const startedAt = new Date(2026, 11, 14, 16, 0, 0).getTime();
    const lastActiveAt = startedAt + 12 * 60 * 1000;

    await saveActiveWorkoutCheckpoint({
      type: "lifting",
      workout,
      exercises: workoutToDraftExercises(workout, "lbs"),
      weightUnit: "lbs",
      hasSteppedUpThisSession: false,
      routineId: routine.id,
      routineSlotId: "slot-1",
      startedAt,
      lastActiveAt,
      wasBackgrounded: true,
    });

    const result = await recoverKilledWorkoutSession(lastActiveAt + 10_000);
    expect(result.status).toBe("recovered");

    expect(await getLiftingSessions()).toHaveLength(1);
    const updatedRoutine = await getRoutineById(routine.id);
    expect(updatedRoutine?.headIndex).toBe(0);
    const stats = await getUserStats();
    expect(stats.totalWorkouts).toBe(0);
    expect(stats.totalLiftingWorkouts).toBe(0);
    expect(await getUnpresentedBadgeUnlocks()).toEqual([]);
  });

  it("exposes getInFlightKilledSessionRecovery to await an in-flight recovery and return null when idle", async () => {
    // Idle: returns null synchronously
    expect(getInFlightKilledSessionRecovery()).toBeNull();

    const routine: Routine = {
      id: "routine-sync-1",
      name: "Sync Plan",
      headIndex: 0,
      createdAt: 1_700_000_000_000,
      slots: [
        { slotId: "slot-1", workoutId: sampleTimer.id, workoutType: "timer" },
        { slotId: "slot-2", workoutId: "timer-other", workoutType: "timer" },
      ],
    };
    await upsertRoutine(routine);

    const startedAt = new Date(2026, 11, 14, 9, 0, 0).getTime();
    const lastActiveAt = startedAt + 12 * 60 * 1000;
    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: sampleTimer,
      routineId: routine.id,
      routineSlotId: "slot-1",
      startedAt,
      lastActiveAt,
      wasBackgrounded: true,
      creditedSeconds: 720,
    });

    const recoveryPromise = recoverKilledWorkoutSession(lastActiveAt + 60_000);
    const inFlight = getInFlightKilledSessionRecovery();
    expect(inFlight).not.toBeNull();
    const waitedResult = await inFlight;
    const recoveryResult = await recoveryPromise;

    expect(waitedResult).toEqual(recoveryResult);
    expect(waitedResult?.status).toBe("recovered");

    const updatedRoutine = await getRoutineById(routine.id);
    expect(updatedRoutine?.headIndex).toBe(1);

    // After completion, getInFlightKilledSessionRecovery returns null immediately again
    expect(getInFlightKilledSessionRecovery()).toBeNull();
  });

  it("notifies subscribeKilledSessionRecovery listeners on completion and stops after unsubscribe", async () => {
    const listener = jest.fn();
    const unsubscribe = subscribeKilledSessionRecovery(listener);

    try {
      const startedAt = new Date(2026, 11, 14, 11, 0, 0).getTime();
      const lastActiveAt = startedAt + 12 * 60 * 1000;
      await saveActiveWorkoutCheckpoint({
        type: "timer",
        timer: sampleTimer,
        startedAt,
        lastActiveAt,
        wasBackgrounded: true,
        creditedSeconds: 720,
      });

      const result = await recoverKilledWorkoutSession(lastActiveAt + 60_000);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(result);

      unsubscribe();

      await recoverKilledWorkoutSession(lastActiveAt + 120_000);
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });

  it("deduplicates concurrent recoverKilledWorkoutSession calls and isolates failing recovery listeners", async () => {
    const startedAt = new Date(2026, 11, 14, 12, 0, 0).getTime();
    const lastActiveAt = startedAt + 12 * 60 * 1000;
    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: sampleTimer,
      startedAt,
      lastActiveAt,
      wasBackgrounded: true,
      creditedSeconds: 720,
    });

    const failingListener = jest.fn(() => {
      throw new Error("listener boom");
    });
    const healthyListener = jest.fn();
    const unsubFailing = subscribeKilledSessionRecovery(failingListener);
    const unsubHealthy = subscribeKilledSessionRecovery(healthyListener);

    try {
      const p1 = recoverKilledWorkoutSession(lastActiveAt + 60_000);
      const p2 = recoverKilledWorkoutSession(lastActiveAt + 60_000);
      expect(p1).toBe(p2);

      const result = await p1;
      expect(result.status).toBe("recovered");
      expect(failingListener).toHaveBeenCalledTimes(1);
      expect(healthyListener).toHaveBeenCalledTimes(1);
      expect(healthyListener).toHaveBeenCalledWith(result);
    } finally {
      unsubFailing();
      unsubHealthy();
    }
  });
});
