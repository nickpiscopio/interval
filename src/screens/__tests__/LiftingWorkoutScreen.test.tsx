import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import LiftingWorkoutScreen from "../LiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { AchievementAlertProvider } from "../../context/AchievementAlertContext";
import {
  isWorkoutSessionActive,
  resetAchievementAlertState,
} from "../../services/achievementAlertBus";
import {
  getLiftingSessions,
  getLiftingWorkoutById,
  saveLiftingWorkouts,
} from "../../services/liftingService";
import { getUserStats } from "../../services/badgeService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";

function makeSampleWorkout(): LiftingWorkout {
  return {
    id: "lift_upper_1",
    name: "Upper Strength",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    exercises: [
      {
        id: "ex_bench",
        exerciseId: "barbell_bench_press",
        name: "Barbell Bench Press",
        notes: "Control the eccentric",
        usedBand: true,
        bandColor: "blue",
        sets: [
          { id: "s1", reps: 8, weightLbs: 135 },
          { id: "s2", reps: 8, weightLbs: 145 },
        ],
      },
    ],
  };
}

function renderScreen(
  workout: LiftingWorkout,
  extraParams?: {
    routineId?: string;
    routineSlotId?: string;
    onComplete?: jest.Mock;
  }
) {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <AlertProvider>
          <AchievementAlertProvider>
            <LiftingWorkoutScreen
              navigation={mockNavigation}
              route={
                {
                  key: "LiftingWorkout",
                  name: "LiftingWorkout",
                  params: {
                    workout,
                    ...extraParams,
                  },
                } as any
              }
            />
          </AchievementAlertProvider>
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation };
}

describe("LiftingWorkoutScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetAchievementAlertState();
    jest.clearAllMocks();
  });

  afterEach(() => {
    resetAchievementAlertState();
  });

  it("pre-fills exercises, sets, notes, and band color from template and activates workout session guard", () => {
    const workout = makeSampleWorkout();
    const { getByTestId, getByText } = renderScreen(workout);

    expect(getByText("Upper Strength")).toBeTruthy();
    expect(getByText("Barbell Bench Press")).toBeTruthy();
    expect(getByTestId("session-weight-input-0-0").props.value).toBe("135");
    expect(getByTestId("session-reps-input-0-0").props.value).toBe("8");
    expect(getByTestId("session-weight-input-0-1").props.value).toBe("145");
    expect(getByTestId("session-notes-input-0").props.value).toBe(
      "Control the eccentric"
    );
    expect(
      getByTestId("session-band-color-0-blue").props.accessibilityState.selected
    ).toBe(true);

    // Session guard is active while logging
    expect(isWorkoutSessionActive()).toBe(true);
  });

  it("allows live edits, saves timestamped session log, updates template, credits badgeService, calls onComplete, and displays unlocked badges on completion", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);
    const onComplete = jest.fn();
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");

    const { getByTestId, getByText, queryByTestId, mockNavigation } =
      renderScreen(workout, {
        routineId: "routine_ppl",
        routineSlotId: "slot_1",
        onComplete,
      });

    // Edit set 1 weight & reps and mark both sets completed
    fireEvent.changeText(getByTestId("session-weight-input-0-0"), "140");
    fireEvent.changeText(getByTestId("session-reps-input-0-0"), "10");
    fireEvent.press(getByTestId("toggle-set-complete-0-0"));
    fireEvent.press(getByTestId("toggle-set-complete-0-1"));

    // Add a 3rd set and complete it
    fireEvent.press(getByTestId("session-add-set-0"));
    fireEvent.changeText(getByTestId("session-weight-input-0-2"), "150");
    fireEvent.changeText(getByTestId("session-reps-input-0-2"), "6");
    fireEvent.press(getByTestId("toggle-set-complete-0-2"));

    // Update note and band color
    fireEvent.changeText(getByTestId("session-notes-input-0"), "New PR!");
    fireEvent.press(getByTestId("session-band-color-0-black"));

    // No instant achievement modal popup while active
    expect(queryByTestId("instant-achievement-overlay")).toBeNull();

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    // Completion summary should appear with newly unlocked badges
    await waitFor(() => {
      expect(getByText("Workout Logged!")).toBeTruthy();
      expect(getByText("New Achievements Unlocked")).toBeTruthy();
    });

    // Session guard released
    expect(isWorkoutSessionActive()).toBe(false);

    // Verify persisted session log
    // Total volume = 140*10 + 145*8 + 150*6 = 1400 + 1160 + 900 = 3460 lbs
    const sessions = await getLiftingSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].totalVolumeLbs).toBe(3460);
    expect(sessions[0].routineId).toBe("routine_ppl");
    expect(sessions[0].routineSlotId).toBe("slot_1");

    // Verify template updated with last-performed values & lastPerformedAt
    const updatedTemplate = await getLiftingWorkoutById("lift_upper_1");
    expect(updatedTemplate?.lastPerformedAt).toBeDefined();
    expect(updatedTemplate?.exercises[0].notes).toBe("New PR!");
    expect(updatedTemplate?.exercises[0].bandColor).toBe("black");
    expect(updatedTemplate?.exercises[0].sets).toHaveLength(3);
    expect(updatedTemplate?.exercises[0].sets[0]).toMatchObject({
      weightLbs: 140,
      reps: 10,
    });

    // Verify badgeService stats credited
    const stats = await getUserStats();
    expect(stats.totalLiftingWorkouts).toBe(1);
    expect(stats.totalWorkouts).toBe(1);
    expect(stats.unlockedBadgeIds).toContain("lifting_1");

    // Verify onComplete hook called with saved session
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].totalVolumeLbs).toBe(3460);

    // Verify analytics event
    expect(logEventSpy).toHaveBeenCalledWith(
      "lifting_session_completed",
      expect.objectContaining({
        workout_id: "lift_upper_1",
        exercise_count: 1,
        completed_sets: 3,
        total_volume_lbs: 3460,
        from_routine: true,
      })
    );

    // Tap Done navigates back
    fireEvent.press(getByTestId("lifting-completion-done-btn"));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("prompts for confirmation when pressing back after logging a set", async () => {
    const workout = makeSampleWorkout();
    const { getByTestId, getByText, mockNavigation } = renderScreen(workout);

    fireEvent.press(getByTestId("toggle-set-complete-0-0"));
    fireEvent.press(getByTestId("header-back-button"));

    await waitFor(() => {
      expect(getByText("Leave Workout?")).toBeTruthy();
    });

    fireEvent.press(getByText("Leave"));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("applies manual deload, shows comeback banner & baseline indicators, supports +5% step-up, and unlocks Comeback badge on baseline recovery", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");

    const { getByTestId, getByText } = renderScreen(workout);

    // Tap manual Deload button in header
    fireEvent.press(getByTestId("lifting-manual-deload-btn"));
    expect(getByTestId("deload-prompt-modal")).toBeTruthy();

    // Apply default 10% deload: 135 -> 120, 145 -> 130
    fireEvent.press(getByTestId("deload-apply-btn"));

    await waitFor(() => {
      expect(getByTestId("deload-comeback-banner")).toBeTruthy();
      expect(getByTestId("session-weight-input-0-0").props.value).toBe("120");
      expect(getByTestId("session-weight-input-0-1").props.value).toBe("130");
    });

    // Baseline indicator shown alongside current target
    expect(getByTestId("session-baseline-hint-0-0")).toBeTruthy();
    expect(getByText(/Baseline: 135 lbs/)).toBeTruthy();

    expect(logEventSpy).toHaveBeenCalledWith(
      "deload_applied",
      expect.objectContaining({
        source: "manual",
        deload_percent: 10,
        workout_count: 1,
        unit: "lbs",
      })
    );

    // Step up +5%: 90% -> 95% (135 * 0.95 = 128.25 -> 125; 145 * 0.95 = 137.75 -> 135)
    fireEvent.press(getByTestId("deload-step-up-btn"));
    await waitFor(() => {
      expect(getByTestId("session-weight-input-0-0").props.value).toBe("125");
      expect(getByTestId("session-weight-input-0-1").props.value).toBe("135");
    });

    // One-tap Restore Original Weights: restores 135 and 145
    fireEvent.press(getByTestId("deload-restore-btn"));
    await waitFor(() => {
      expect(getByTestId("session-weight-input-0-0").props.value).toBe("135");
      expect(getByTestId("session-weight-input-0-1").props.value).toBe("145");
    });

    // Complete sets and finish session -> credits Comeback Deload Recovery
    fireEvent.press(getByTestId("toggle-set-complete-0-0"));
    fireEvent.press(getByTestId("toggle-set-complete-0-1"));
    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Workout Logged!")).toBeTruthy();
      expect(getByTestId("lifting-unlocked-badge-comeback_1")).toBeTruthy();
    });

    const stats = await getUserStats();
    expect(stats.totalDeloadRecoveries).toBe(1);
    expect(stats.unlockedBadgeIds).toContain("comeback_1");

    const persisted = await getLiftingWorkoutById(workout.id);
    expect(persisted?.deloadState).toBeUndefined();

    expect(logEventSpy).toHaveBeenCalledWith(
      "deload_recovered",
      expect.objectContaining({
        workout_id: workout.id,
        deload_percent: 10,
      })
    );
  });

  it("allows keeping current weights to dismiss active deload without crediting recovery", async () => {
    const deloadedWorkout: LiftingWorkout = {
      ...makeSampleWorkout(),
      exercises: [
        {
          ...makeSampleWorkout().exercises[0],
          sets: [
            { id: "s1", reps: 8, weightLbs: 120 },
            { id: "s2", reps: 8, weightLbs: 130 },
          ],
        },
      ],
      deloadState: {
        deloadPercent: 10,
        currentStepPercent: 90,
        startedAt: 1700000000000,
        baselineWeightsLbs: {
          ex_bench: [135, 145],
        },
      },
    };
    await saveLiftingWorkouts([deloadedWorkout]);

    const { getByTestId, queryByTestId } = renderScreen(deloadedWorkout);
    expect(getByTestId("deload-comeback-banner")).toBeTruthy();

    fireEvent.press(getByTestId("deload-keep-current-btn"));

    await waitFor(() => {
      expect(queryByTestId("deload-comeback-banner")).toBeNull();
    });

    const persisted = await getLiftingWorkoutById(deloadedWorkout.id);
    expect(persisted?.deloadState).toBeUndefined();
    expect(persisted?.exercises[0].sets[0].weightLbs).toBe(120);

    const stats = await getUserStats();
    expect(stats.totalDeloadRecoveries).toBe(0);
  });

  it("does not credit lifting workouts or Comeback recovery when finishing with 0 completed sets", async () => {
    const deloadedWorkout: LiftingWorkout = {
      ...makeSampleWorkout(),
      deloadState: {
        deloadPercent: 10,
        currentStepPercent: 100,
        startedAt: 1700000000000,
        baselineWeightsLbs: {
          ex_bench: [135, 145],
        },
      },
    };
    await saveLiftingWorkouts([deloadedWorkout]);

    const { getByTestId, getByText } = renderScreen(deloadedWorkout);

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Finish Anyway")).toBeTruthy();
    });

    fireEvent.press(getByText("Finish Anyway"));

    await waitFor(() => {
      expect(getByText("Workout Logged!")).toBeTruthy();
    });

    const sessions = await getLiftingSessions();
    expect(sessions).toHaveLength(1);

    const stats = await getUserStats();
    expect(stats.totalLiftingWorkouts).toBe(0);
    expect(stats.totalWorkouts).toBe(0);
    expect(stats.totalDeloadRecoveries).toBe(0);
    expect(stats.unlockedBadgeIds).not.toContain("comeback_1");

    const persisted = await getLiftingWorkoutById(deloadedWorkout.id);
    expect(persisted?.deloadState).toBeDefined();
  });

  it("does not double-step +5% when user manually steps up and finishes below baseline", async () => {
    const deloadedWorkout: LiftingWorkout = {
      ...makeSampleWorkout(),
      exercises: [
        {
          ...makeSampleWorkout().exercises[0],
          sets: [
            { id: "s1", reps: 8, weightLbs: 120 },
            { id: "s2", reps: 8, weightLbs: 130 },
          ],
        },
      ],
      deloadState: {
        deloadPercent: 10,
        currentStepPercent: 90,
        startedAt: 1700000000000,
        baselineWeightsLbs: {
          ex_bench: [135, 145],
        },
      },
    };
    await saveLiftingWorkouts([deloadedWorkout]);

    const { getByTestId, getByText } = renderScreen(deloadedWorkout);

    // Manual step-up: 90% -> 95%
    fireEvent.press(getByTestId("deload-step-up-btn"));
    await waitFor(() => {
      expect(getByTestId("session-weight-input-0-0").props.value).toBe("125");
    });

    // Complete sets at 95% and finish
    fireEvent.press(getByTestId("toggle-set-complete-0-0"));
    fireEvent.press(getByTestId("toggle-set-complete-0-1"));
    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Workout Logged!")).toBeTruthy();
    });

    // Should remain at 95%, NOT bumped a second time to 100%
    const persisted = await getLiftingWorkoutById(deloadedWorkout.id);
    expect(persisted?.deloadState?.currentStepPercent).toBe(95);
    expect(persisted?.exercises[0].sets[0].weightLbs).toBe(125);
  });

  it("allows inspecting newly unlocked badges in the interactive modal overlay", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);

    const { getByTestId, queryByTestId } = renderScreen(workout);

    fireEvent.press(getByTestId("toggle-set-complete-0-0"));
    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    // Modal auto-opens for the first unlocked badge
    await waitFor(() => {
      expect(getByTestId("lifting-badge-modal-content")).toBeTruthy();
      expect(getByTestId("lifting-badge-modal-share-btn")).toBeTruthy();
    });

    // Close modal
    fireEvent.press(getByTestId("lifting-badge-modal-close-btn"));
    await waitFor(() => {
      expect(queryByTestId("lifting-badge-modal-content")).toBeNull();
    });

    // Tap badge item to re-open modal
    fireEvent.press(getByTestId("lifting-unlocked-badge-lifting_1"));
    await waitFor(() => {
      expect(getByTestId("lifting-badge-modal-content")).toBeTruthy();
    });
  });

  it("renders unified left-aligned ScreenHeader with subtitle and PrimaryButton Finish CTA", () => {
    const workout = makeSampleWorkout();
    const { getByRole, getByTestId } = renderScreen(workout);

    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Upper Strength");
    expect(getByTestId("icon-arrow-back")).toBeTruthy();
    expect(getByTestId("finish-lifting-workout-btn")).toBeTruthy();
    expect(getByTestId("primary-button-surface")).toBeTruthy();
  });
});
