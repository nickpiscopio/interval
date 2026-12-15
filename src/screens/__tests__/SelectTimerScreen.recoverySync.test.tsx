import React from "react";
import { render, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import SelectTimerScreen from "../SelectTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { Timer } from "../../model/Timer";
import { Routine } from "../../model/Routine";
import { DeloadState, LiftingWorkout } from "../../model/LiftingWorkout";
import { upsertRoutine } from "../../services/routineService";
import { saveLiftingWorkouts } from "../../services/liftingService";
import { DEFAULT_USER_STATS, saveUserStats } from "../../services/badgeService";
import {
  recoverKilledWorkoutSession,
  saveActiveWorkoutCheckpoint,
} from "../../services/workoutCheckpointService";
import { workoutToDraftExercises } from "../../utils/liftingSetHelpers";
import { resetAchievementAlertState } from "../../services/achievementAlertBus";

const DAY_MS = 24 * 60 * 60 * 1000;

function renderRootScreen() {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  return render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <AlertProvider>
          <SelectTimerScreen
            navigation={mockNavigation}
            route={{ key: "Root", name: "Root" } as any}
          />
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );
}

describe("SelectTimerScreen cold-start Killed-Session Recovery sync", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));
    jest.clearAllMocks();
    resetAchievementAlertState();
  });

  afterEach(() => {
    resetAchievementAlertState();
  });

  it("awaits an in-flight >10m Routine recovery on mount so the Routine card immediately shows the advanced next workout and updated streak", async () => {
    const timerA: Timer = {
      id: "timer-sync-a",
      name: "Morning HIIT",
      rounds: 3,
      intervals: [
        { id: "i1", name: "Work", duration: 240, color: "#10B981" },
        { id: "i2", name: "Rest", duration: 60, color: "#6B7280" },
      ],
    };
    const timerB: Timer = {
      id: "timer-sync-b",
      name: "Evening Sprint",
      rounds: 2,
      intervals: [
        { id: "i3", name: "Sprint", duration: 180, color: "#EF4444" },
      ],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([timerA, timerB]));

    const routine: Routine = {
      id: "rt-sync-inflight",
      name: "Daily Cardio",
      headIndex: 0,
      createdAt: Date.now() - 2 * DAY_MS,
      slots: [
        { slotId: "slot-a", workoutId: timerA.id, workoutType: "timer" },
        { slotId: "slot-b", workoutId: timerB.id, workoutType: "timer" },
      ],
    };
    await upsertRoutine(routine);

    const now = Date.now();
    const startedAt = now - 15 * 60 * 1000;
    const lastActiveAt = startedAt + 12 * 60 * 1000;
    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: timerA,
      routineId: routine.id,
      routineSlotId: "slot-a",
      startedAt,
      lastActiveAt,
      wasBackgrounded: true,
      creditedSeconds: 720,
    });

    // Start recovery without awaiting, simulating concurrent cold launch
    const recoveryPromise = recoverKilledWorkoutSession(now);
    const { getByTestId } = renderRootScreen();

    await waitFor(
      () => {
        expect(getByTestId("routine-next-up-rt-sync-inflight").props.children).toBe(
          "Next: Evening Sprint"
        );
        const achievementsBtn = getByTestId("btn-achievements");
        expect(within(achievementsBtn).getByText("1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    await recoveryPromise;
  });

  it("refreshes Routine card, stats, and inactivity deload check when recovery starts and completes right after mount", async () => {
    const deloadState: DeloadState = {
      deloadPercent: 10,
      currentStepPercent: 100,
      appliedAt: Date.now() - 12 * DAY_MS,
      reason: "manual",
      baselineWeightsLbs: {
        ex_bench: [135],
      },
    };
    const workoutPush: LiftingWorkout = {
      id: "lift-sync-push",
      name: "Upper Push",
      createdAt: Date.now() - 20 * DAY_MS,
      updatedAt: Date.now() - 20 * DAY_MS,
      deloadState,
      exercises: [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" }],
        },
      ],
    };
    const workoutPull: LiftingWorkout = {
      id: "lift-sync-pull",
      name: "Upper Pull",
      createdAt: Date.now() - 20 * DAY_MS,
      updatedAt: Date.now() - 20 * DAY_MS,
      exercises: [
        {
          id: "ex_row",
          name: "Barbell Row",
          sets: [{ id: "s2", reps: 8, weightLbs: 135, resistanceType: "weight" }],
        },
      ],
    };
    await saveLiftingWorkouts([workoutPush, workoutPull]);

    // Pre-recovery stats look 10 days inactive -> would trigger deload prompt if stale
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      currentStreak: 0,
      lastWorkoutCompletionTimestamp: Date.now() - 10 * DAY_MS,
    });

    const routine: Routine = {
      id: "rt-sync-postmount",
      name: "Upper Split",
      headIndex: 0,
      createdAt: Date.now() - 20 * DAY_MS,
      slots: [
        { slotId: "slot-push", workoutId: workoutPush.id, workoutType: "lifting" },
        { slotId: "slot-pull", workoutId: workoutPull.id, workoutType: "lifting" },
      ],
    };
    await upsertRoutine(routine);

    const now = Date.now();
    const startedAt = now - 20 * 60 * 1000;
    const lastActiveAt = startedAt + 15 * 60 * 1000;
    await saveActiveWorkoutCheckpoint({
      type: "lifting",
      workout: workoutPush,
      exercises: workoutToDraftExercises(workoutPush, "lbs"),
      weightUnit: "lbs",
      activeDeloadState: deloadState,
      hasSteppedUpThisSession: false,
      routineId: routine.id,
      routineSlotId: "slot-push",
      startedAt,
      lastActiveAt,
      wasBackgrounded: true,
    });

    // Mount home screen BEFORE recovery starts (matching React child-before-parent useEffect order)
    const { getByTestId, queryByTestId } = renderRootScreen();
    const recoveryPromise = recoverKilledWorkoutSession(now);

    await waitFor(
      () => {
        expect(getByTestId("routine-next-up-rt-sync-postmount").props.children).toBe(
          "Next: Upper Pull"
        );
        const achievementsBtn = getByTestId("btn-achievements");
        expect(within(achievementsBtn).getByText("1")).toBeTruthy();
        expect(queryByTestId("deload-prompt-modal")).toBeNull();
      },
      { timeout: 3500 }
    );

    await recoveryPromise;
  });

  it("keeps Routine card on the current slot with no regressions when checkpoint is <=10 minutes", async () => {
    const timerA: Timer = {
      id: "timer-short-a",
      name: "Warmup Flow",
      rounds: 1,
      intervals: [{ id: "i1", name: "Flow", duration: 300, color: "#10B981" }],
    };
    const timerB: Timer = {
      id: "timer-short-b",
      name: "Cooldown Stretch",
      rounds: 1,
      intervals: [{ id: "i2", name: "Stretch", duration: 300, color: "#3B82F6" }],
    };
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([timerA, timerB]));

    const routine: Routine = {
      id: "rt-short-discard",
      name: "Mobility Routine",
      headIndex: 0,
      createdAt: Date.now() - DAY_MS,
      slots: [
        { slotId: "slot-a", workoutId: timerA.id, workoutType: "timer" },
        { slotId: "slot-b", workoutId: timerB.id, workoutType: "timer" },
      ],
    };
    await upsertRoutine(routine);

    const now = Date.now();
    const startedAt = now - 15 * 60 * 1000;
    const lastActiveAt = startedAt + 5 * 60 * 1000; // 5 min <= 10 min threshold
    await saveActiveWorkoutCheckpoint({
      type: "timer",
      timer: timerA,
      routineId: routine.id,
      routineSlotId: "slot-a",
      startedAt,
      lastActiveAt,
      wasBackgrounded: true,
      creditedSeconds: 300,
    });

    const recoveryPromise = recoverKilledWorkoutSession(now);
    const { getByTestId } = renderRootScreen();

    await waitFor(
      () => {
        expect(getByTestId("routine-next-up-rt-short-discard").props.children).toBe(
          "Next: Warmup Flow"
        );
      },
      { timeout: 3500 }
    );

    const result = await recoveryPromise;
    expect(result.status).toBe("discarded");
  });
});
