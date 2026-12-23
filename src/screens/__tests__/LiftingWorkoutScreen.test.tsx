import React from "react";
import { AppState, StyleSheet } from "react-native";
import { act, render, fireEvent, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import LiftingWorkoutScreen from "../LiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { AchievementAlertProvider } from "../../context/AchievementAlertContext";
import {
  isWorkoutSessionActive,
  resetAchievementAlertState,
} from "../../services/achievementAlertBus";
import {
  appendLiftingSession,
  getLiftingSessions,
  getLiftingWorkoutById,
  saveLiftingWorkouts,
} from "../../services/liftingService";
import { USER_PREFERENCES_KEY } from "../../services/preferencesService";
import * as badgeService from "../../services/badgeService";
import { getUserStats } from "../../services/badgeService";
import {
  clearActiveWorkoutCheckpoint,
  getActiveWorkoutCheckpoint,
} from "../../services/workoutCheckpointService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";
import Colors from "../../constants/Colors";
import Spacing from "../../constants/Spacing";
import {
  SET_ROW_COL_ACTION_WIDTH,
  SET_ROW_COL_MODE_WIDTH,
} from "../../components/SetResistanceRow";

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
        sets: [
          { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" },
          { id: "s2", reps: 8, weightLbs: 145, resistanceType: "weight" },
        ],
      },
    ],
  };
}

function makeMultiSummaryWorkout(): LiftingWorkout {
  return {
    id: "lift_multi_1",
    name: "Full Body Mix",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    exercises: [
      {
        id: "ex_uniform_weight",
        name: "Back Squat",
        sets: [
          { id: "uw1", reps: 10, weightLbs: 185, resistanceType: "weight" },
          { id: "uw2", reps: 10, weightLbs: 185, resistanceType: "weight" },
          { id: "uw3", reps: 10, weightLbs: 185, resistanceType: "weight" },
        ],
      },
      {
        id: "ex_uniform_band",
        name: "Band Pull-Apart",
        sets: [
          {
            id: "ub1",
            reps: 15,
            weightLbs: 0,
            resistanceType: "band",
            bandColor: "red",
          },
          {
            id: "ub2",
            reps: 15,
            weightLbs: 0,
            resistanceType: "band",
            bandColor: "red",
          },
        ],
      },
      {
        id: "ex_mixed",
        name: "Assisted Pull-Up",
        sets: [
          { id: "m1", reps: 8, weightLbs: 25, resistanceType: "weight" },
          {
            id: "m2",
            reps: 10,
            weightLbs: 0,
            resistanceType: "band",
            bandColor: "blue",
          },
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
    replace: jest.fn(),
    popToTop: jest.fn(),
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

  it("renders closed summary cards with no chevrons or drag handles, and opens the shared ExerciseDetailsBottomSheet in Perform mode on tap", () => {
    const workout = makeMultiSummaryWorkout();
    const { getByTestId, getByText, queryByTestId } = renderScreen(workout);

    expect(getByText("Full Body Mix")).toBeTruthy();
    expect(getByText("Back Squat")).toBeTruthy();
    expect(getByText("Band Pull-Apart")).toBeTruthy();
    expect(getByText("Assisted Pull-Up")).toBeTruthy();

    // Concise compact summaries
    expect(getByTestId("session-exercise-summary-0").props.children).toBe(
      "3 × 10 • 185 lbs"
    );
    expect(getByTestId("session-exercise-summary-1").props.children).toBe(
      "2 × 15 • Red Band"
    );
    expect(getByTestId("session-exercise-summary-2").props.children).toBe(
      "2 sets • 25 lbs + Blue Band"
    );

    // Closed summary cards: no chevrons, no drag handles, no inline inputs, no checkboxes
    expect(queryByTestId("session-exercise-chevron-0")).toBeNull();
    expect(queryByTestId("exercise-drag-handle-0")).toBeNull();
    expect(queryByTestId("reorderable-item-0")).toBeNull();
    expect(queryByTestId("exercise-details-sheet")).toBeNull();
    expect(queryByTestId("toggle-set-complete-0-0")).toBeNull();
    expect(queryByTestId("session-band-toggle-0")).toBeNull();

    // Session guard is active while logging
    expect(isWorkoutSessionActive()).toBe(true);

    // Tap first card to open ExerciseDetailsBottomSheet in Perform mode
    fireEvent.press(getByTestId("session-exercise-row-0"));

    expect(getByTestId("exercise-details-sheet")).toBeTruthy();
    expect(getByTestId("exercise-details-title").props.children).toBe(
      "Back Squat"
    );
    expect(getByTestId("exercise-details-done-btn")).toBeTruthy();

    // Perform mode hides Name input, Library, Delete, and Duplicate
    expect(queryByTestId("exercise-details-name-input")).toBeNull();
    expect(queryByTestId("exercise-details-library-btn")).toBeNull();
    expect(queryByTestId("exercise-details-delete-btn")).toBeNull();
    expect(queryByTestId("exercise-details-duplicate-btn")).toBeNull();

    // Perform mode keeps sets table, + Add Set, and Notes
    expect(getByTestId("exercise-details-set-weight-input-0").props.value).toBe(
      "185"
    );
    expect(getByTestId("exercise-details-set-reps-input-0").props.value).toBe(
      "10"
    );
    expect(getByTestId("exercise-details-add-set-btn")).toBeTruthy();
    expect(getByTestId("exercise-details-notes-input")).toBeTruthy();

    // Tap upper-right checkmark to close the sheet
    fireEvent.press(getByTestId("exercise-details-done-btn"));
    expect(queryByTestId("exercise-details-sheet")).toBeNull();
  });

  it("keeps the active session non-reorderable, clips scroll container with Spacing.md bottom padding, and renders docked Finish Workout CTA", () => {
    const { getByTestId, queryByTestId } = renderScreen(makeSampleWorkout());

    expect(queryByTestId("reorderable-item-0")).toBeNull();
    expect(queryByTestId("session-exercise-chevron-0")).toBeNull();

    const scrollContainerStyle = StyleSheet.flatten(
      getByTestId("lifting-session-scroll-container").props.style
    );
    expect(scrollContainerStyle.overflow).toBe("hidden");

    const scrollView = getByTestId("lifting-session-scroll-view");
    expect(StyleSheet.flatten(scrollView.props.contentContainerStyle).paddingBottom).toBe(
      Spacing.md
    );

    expect(getByTestId("finish-lifting-workout-btn")).toBeTruthy();
  });

  it("always renders closed summary cards even when legacy workoutLayout='expanded' exists in persisted preferences", async () => {
    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({ weightUnit: "lbs", workoutLayout: "expanded" })
    );
    const workout = makeSampleWorkout();
    const { getByTestId, queryByTestId } = renderScreen(workout);

    await waitFor(() => {
      expect(getByTestId("session-exercise-summary-0").props.children).toBe(
        "2 sets • 135–145 lbs"
      );
    });
    expect(queryByTestId("exercise-details-sheet")).toBeNull();
    expect(queryByTestId("session-weight-input-0-0")).toBeNull();
    expect(queryByTestId("session-exercise-chevron-0")).toBeNull();
  });

  it("allows frictionless one-tap Finish in Compact mode without checkboxes, persists startedAt/completedAt, and displays start -> end time range + duration", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);
    const onComplete = jest.fn();
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");

    const startMs = new Date(2026, 11, 3, 9, 0, 0).getTime();
    const endMs = new Date(2026, 11, 3, 9, 42, 0).getTime();
    const dateNowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValueOnce(startMs)
      .mockReturnValue(endMs);

    try {
      const { getByTestId, getByText, queryByText, mockNavigation } =
        renderScreen(workout, {
          routineId: "routine_ppl",
          routineSlotId: "slot_1",
          onComplete,
        });

      // Immediately tap Finish Workout without expanding or checking any boxes
      fireEvent.press(getByTestId("finish-lifting-workout-btn"));

      // Must NOT show "No Completed Sets" warning
      expect(queryByText("No Completed Sets")).toBeNull();

      await waitFor(() => {
        expect(mockNavigation.replace).toHaveBeenCalledWith(
          "Completion",
          expect.objectContaining({
            mode: "lifting",
            liftingWorkout: workout,
            routineId: "routine_ppl",
            routineSlotId: "slot_1",
            liftingSession: expect.objectContaining({
              startedAt: startMs,
              completedAt: endMs,
              durationSeconds: 42 * 60,
              totalVolumeLbs: 2240,
            }),
            unlockedBadges: expect.arrayContaining([
              expect.objectContaining({ id: "lifting_1" }),
            ]),
            userStats: expect.objectContaining({
              totalLiftingWorkouts: 1,
              totalWorkouts: 1,
            }),
          })
        );
      });

      // Legacy separate inline completion layout is no longer rendered
      expect(queryByText("Workout Logged!")).toBeNull();

      // Session guard released
      expect(isWorkoutSessionActive()).toBe(false);

      // Verify persisted session log: both sets with reps > 0 logged as completed: true
      // Total volume = 135*8 + 145*8 = 1080 + 1160 = 2240 lbs
      const sessions = await getLiftingSessions();
      expect(sessions).toHaveLength(1);
      expect(sessions[0].startedAt).toBe(startMs);
      expect(sessions[0].completedAt).toBe(endMs);
      expect(sessions[0].durationSeconds).toBe(42 * 60);
      expect(sessions[0].totalVolumeLbs).toBe(2240);
      expect(sessions[0].exercises[0].sets.every((s) => s.completed)).toBe(true);
      expect(sessions[0].routineId).toBe("routine_ppl");
      expect(sessions[0].routineSlotId).toBe("slot_1");

      // Verify badgeService stats credited
      const stats = await getUserStats();
      expect(stats.totalLiftingWorkouts).toBe(1);
      expect(stats.totalWorkouts).toBe(1);
      expect(stats.unlockedBadgeIds).toContain("lifting_1");

      // Verify onComplete hook & analytics
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(onComplete.mock.calls[0][0].startedAt).toBe(startMs);
      expect(logEventSpy).toHaveBeenCalledWith(
        "lifting_session_completed",
        expect.objectContaining({
          workout_id: "lift_upper_1",
          exercise_count: 1,
          completed_sets: 2,
          total_volume_lbs: 2240,
          from_routine: true,
        })
      );
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("supports multi-band stacking, flipped set headers, mode-toggle state preservation, live summary and header set count updates, and saves updates to template and session log", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);

    const { getByTestId, getByText, toJSON, mockNavigation } =
      renderScreen(workout);

    expect(getByText("2 sets")).toBeTruthy();

    // Tap exercise card to open ExerciseDetailsBottomSheet
    fireEvent.press(getByTestId("session-exercise-row-0"));

    // Verify set header order aligns with Set | Reps | Weight / Band | Mode Toggle | Remove
    const serialized = JSON.stringify(toJSON());
    const idxSetHeader = serialized.indexOf('"Set"');
    const idxRepsHeader = serialized.indexOf('"Reps"');
    const idxWeightHeader = serialized.indexOf('"Weight (lbs)"');
    expect(idxSetHeader).toBeGreaterThan(-1);
    expect(idxRepsHeader).toBeGreaterThan(idxSetHeader);
    expect(idxWeightHeader).toBeGreaterThan(idxRepsHeader);

    let headerRow = getByText("Set").parent;
    while (headerRow && headerRow.type !== "View") {
      headerRow = headerRow.parent;
    }
    expect(headerRow).toBeTruthy();
    const headerColumns = headerRow!.children.filter(
      (child) => typeof child !== "string"
    );
    expect(headerColumns).toHaveLength(5);
    expect(headerColumns[0].props.children).toBe("Set");
    expect(headerColumns[1].props.children).toBe("Reps");
    expect(headerColumns[2].props.children).toBe("Weight (lbs)");
    expect(StyleSheet.flatten(headerColumns[3].props.style).width).toBe(
      SET_ROW_COL_MODE_WIDTH
    );
    expect(StyleSheet.flatten(headerColumns[4].props.style).width).toBe(
      SET_ROW_COL_ACTION_WIDTH
    );

    // Edit set 1 weight & reps
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "140");
    fireEvent.changeText(getByTestId("exercise-details-set-reps-input-0"), "10");

    // Switch set 2 to resistance band and stack orange + purple (deselecting default red)
    fireEvent.press(getByTestId("exercise-details-set-mode-toggle-1"));
    expect(
      within(getByTestId("exercise-details-set-mode-toggle-1")).getByTestId(
        "resistance-band-icon"
      )
    ).toBeTruthy();
    fireEvent.press(getByTestId("exercise-details-set-band-pill-1"));
    fireEvent.press(getByTestId("exercise-details-set-band-color-1-orange"));
    fireEvent.press(getByTestId("exercise-details-set-band-color-1-purple"));
    fireEvent.press(getByTestId("exercise-details-set-band-color-1-red"));

    // Toggling back to weight restores previously entered "145", and back to band restores ["orange", "purple"]
    fireEvent.press(getByTestId("exercise-details-set-mode-toggle-1"));
    expect(getByTestId("exercise-details-set-weight-input-1").props.value).toBe("145");
    fireEvent.press(getByTestId("exercise-details-set-mode-toggle-1"));

    // Add a 3rd set -> inherits band mode, ["orange", "purple"], and 8 reps from set 2
    fireEvent.press(getByTestId("exercise-details-add-set-btn"));
    expect(getByTestId("exercise-details-set-band-pill-2")).toBeTruthy();

    // Live updates: closed card summary and header set count reflect edits immediately
    expect(getByTestId("session-exercise-summary-0").props.children).toBe(
      "3 sets • 140 lbs + Orange + Purple"
    );
    expect(getByText("3 sets")).toBeTruthy();

    // Update note
    fireEvent.changeText(getByTestId("exercise-details-notes-input"), "New PR!");

    // Close sheet via checkmark
    fireEvent.press(getByTestId("exercise-details-done-btn"));

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.objectContaining({ mode: "lifting" })
      );
    });

    // Total volume = only weighted set 1: 140 * 10 = 1400 lbs (band sets store weightLbs: 0)
    const sessions = await getLiftingSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].totalVolumeLbs).toBe(1400);
    expect(sessions[0].exercises[0].sets).toEqual([
      expect.objectContaining({
        reps: 10,
        weightLbs: 140,
        resistanceType: "weight",
        completed: true,
      }),
      expect.objectContaining({
        reps: 8,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "orange",
        bandColors: ["orange", "purple"],
        completed: true,
      }),
      expect.objectContaining({
        reps: 8,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "orange",
        bandColors: ["orange", "purple"],
        completed: true,
      }),
    ]);

    const updatedTemplate = await getLiftingWorkoutById("lift_upper_1");
    expect(updatedTemplate?.lastPerformedAt).toBeDefined();
    expect(updatedTemplate?.exercises[0].notes).toBe("New PR!");
    expect(updatedTemplate?.exercises[0].sets).toHaveLength(3);
    expect(updatedTemplate?.exercises[0].sets[1]).toMatchObject({
      resistanceType: "band",
      bandColor: "orange",
      bandColors: ["orange", "purple"],
      weightLbs: 0,
    });
  });

  it("displays concise multi-band summaries in Compact Workout View for 2 bands and 3+ bands", () => {
    const workout: LiftingWorkout = {
      id: "lift_multi_band",
      name: "Multi-Band Mobility",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_2bands",
          name: "Band Row",
          sets: [
            {
              id: "s1",
              reps: 12,
              weightLbs: 0,
              resistanceType: "band",
              bandColors: ["yellow", "red"],
            },
            {
              id: "s2",
              reps: 12,
              weightLbs: 0,
              resistanceType: "band",
              bandColors: ["yellow", "red"],
            },
          ],
        },
        {
          id: "ex_3bands",
          name: "Heavy Band Squat",
          sets: [
            {
              id: "s3",
              reps: 10,
              weightLbs: 0,
              resistanceType: "band",
              bandColors: ["orange", "blue", "black"],
            },
            {
              id: "s4",
              reps: 10,
              weightLbs: 0,
              resistanceType: "band",
              bandColors: ["orange", "blue", "black"],
            },
          ],
        },
      ],
    };

    const { getByTestId } = renderScreen(workout);
    expect(getByTestId("session-exercise-summary-0").props.children).toBe(
      "2 × 12 • Yellow + Red"
    );
    expect(getByTestId("session-exercise-summary-1").props.children).toBe(
      "2 × 10 • 3 Bands"
    );
  });

  it("prompts for confirmation when pressing back after editing a set, and exits immediately if untouched", async () => {
    const workout = makeSampleWorkout();
    const { getByTestId, getByText, mockNavigation } = renderScreen(workout);

    // Untouched: goes back immediately
    fireEvent.press(getByTestId("header-back-button"));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);

    // Edit a set in the sheet then press back: prompts confirmation
    fireEvent.press(getByTestId("session-exercise-row-0"));
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "155");
    fireEvent.press(getByTestId("exercise-details-done-btn"));
    fireEvent.press(getByTestId("header-back-button"));

    await waitFor(() => {
      expect(getByText("Leave Workout?")).toBeTruthy();
    });

    fireEvent.press(getByText("Leave"));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(2);
  });

  it("applies manual deload, shows comeback banner & baseline indicators, supports +5% step-up, and unlocks Comeback badge on baseline recovery", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");

    const { getByTestId, getByText, mockNavigation } = renderScreen(workout);

    // Tap manual Deload button in header
    fireEvent.press(getByTestId("lifting-manual-deload-btn"));
    expect(getByTestId("deload-prompt-modal")).toBeTruthy();

    // Apply default 10% deload: 135 -> 120, 145 -> 130
    fireEvent.press(getByTestId("deload-apply-btn"));

    await waitFor(() => {
      expect(getByTestId("deload-comeback-banner")).toBeTruthy();
      expect(getByTestId("session-exercise-summary-0").props.children).toBe(
        "2 sets • 120–130 lbs"
      );
    });

    // Open exercise sheet to inspect live deloaded weights & baseline hints
    fireEvent.press(getByTestId("session-exercise-row-0"));
    expect(getByTestId("exercise-details-set-weight-input-0").props.value).toBe("120");
    expect(getByTestId("exercise-details-set-weight-input-1").props.value).toBe("130");
    expect(getByTestId("exercise-details-baseline-hint-0")).toBeTruthy();
    expect(getByText(/Baseline: 135 lbs/)).toBeTruthy();
    fireEvent.press(getByTestId("exercise-details-done-btn"));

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
      expect(getByTestId("session-exercise-summary-0").props.children).toBe(
        "2 sets • 125–135 lbs"
      );
    });

    // One-tap Restore Original Weights: restores 135 and 145
    fireEvent.press(getByTestId("deload-restore-btn"));
    await waitFor(() => {
      expect(getByTestId("session-exercise-summary-0").props.children).toBe(
        "2 sets • 135–145 lbs"
      );
    });

    // Frictionless finish -> credits Comeback Deload Recovery and navigates to unified Completion screen
    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.objectContaining({
          mode: "lifting",
          unlockedBadges: expect.arrayContaining([
            expect.objectContaining({ id: "comeback_1" }),
          ]),
        })
      );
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
            { id: "s1", reps: 8, weightLbs: 120, resistanceType: "weight" },
            { id: "s2", reps: 8, weightLbs: 130, resistanceType: "weight" },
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

  it("does not credit lifting workouts or Comeback recovery when all sets have 0 reps", async () => {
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

    const { getByTestId, mockNavigation } = renderScreen(deloadedWorkout);

    fireEvent.press(getByTestId("session-exercise-row-0"));
    fireEvent.changeText(getByTestId("exercise-details-set-reps-input-0"), "0");
    fireEvent.changeText(getByTestId("exercise-details-set-reps-input-1"), "0");
    fireEvent.press(getByTestId("exercise-details-done-btn"));
    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.objectContaining({
          mode: "lifting",
          unlockedBadges: [],
        })
      );
    });

    const sessions = await getLiftingSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].exercises[0].sets.every((s) => !s.completed)).toBe(true);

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
            { id: "s1", reps: 8, weightLbs: 120, resistanceType: "weight" },
            { id: "s2", reps: 8, weightLbs: 130, resistanceType: "weight" },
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

    const { getByTestId, mockNavigation } = renderScreen(deloadedWorkout);

    // Manual step-up: 90% -> 95%
    fireEvent.press(getByTestId("deload-step-up-btn"));
    await waitFor(() => {
      expect(getByTestId("session-exercise-summary-0").props.children).toBe(
        "2 sets • 125–135 lbs"
      );
    });

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.objectContaining({ mode: "lifting" })
      );
    });

    // Should remain at 95%, NOT bumped a second time to 100%
    const persisted = await getLiftingWorkoutById(deloadedWorkout.id);
    expect(persisted?.deloadState?.currentStepPercent).toBe(95);
    expect(persisted?.exercises[0].sets[0].weightLbs).toBe(125);
  });

  it("passes newly unlocked badges to unified Completion screen on finish", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);

    const { getByTestId, mockNavigation } = renderScreen(workout);

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.objectContaining({
          mode: "lifting",
          unlockedBadges: expect.arrayContaining([
            expect.objectContaining({ id: "lifting_1" }),
          ]),
        })
      );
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

  it("emits lifting_session_started, deload_step_up, deload_restored, and deload_kept_current GA4 events at the Firebase SDK seam", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const deloadedWorkout: LiftingWorkout = {
        ...makeSampleWorkout(),
        deloadState: {
          deloadPercent: 15,
          currentStepPercent: 85,
          startedAt: 1700000000000,
          baselineWeightsLbs: {
            ex_bench: [135, 145],
          },
        },
      };
      await saveLiftingWorkouts([deloadedWorkout]);

      const { getByTestId } = renderScreen(deloadedWorkout);

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "lifting_session_started",
          {
            is_ai_generated: false,
            exercise_count: 1,
            total_sets: 2,
            from_routine: false,
          }
        );
      });

      // Step up: 85% -> 90%
      fireEvent.press(getByTestId("deload-step-up-btn"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_step_up",
          {
            from_percent: 85,
            to_percent: 90,
            unit: "lbs",
          }
        );
      });

      // Restore original weights: from 90%
      fireEvent.press(getByTestId("deload-restore-btn"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_restored",
          {
            from_percent: 90,
            deload_percent: 15,
          }
        );
      });

      // Keep current weights & clear deload: at 100%
      fireEvent.press(getByTestId("deload-keep-current-btn"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_kept_current",
          {
            at_percent: 100,
            deload_percent: 15,
          }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("evaluates Routine achievements and unlocks Full Circle when completing a Weight Lifting session belonging to a Routine", async () => {
    const { saveRoutines } = require("../../services/routineService");
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);
    await saveRoutines([
      {
        id: "rt_lift_1",
        name: "Strength Routine",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_lift_1", workoutType: "lifting", workoutId: workout.id },
        ],
      },
    ]);

    const { getByTestId, mockNavigation } = renderScreen(workout, {
      routineId: "rt_lift_1",
      routineSlotId: "slot_lift_1",
    });

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.objectContaining({
          mode: "lifting",
          routineId: "rt_lift_1",
          routineSlotId: "slot_lift_1",
          unlockedBadges: expect.arrayContaining([
            expect.objectContaining({ id: "routine_full_circle" }),
          ]),
        })
      );
    });

    const stats = await getUserStats();
    expect(stats.totalRoutineCyclesCompleted).toBe(1);
    expect(stats.routineCyclesCompletedById?.rt_lift_1).toBe(1);
    expect(stats.unlockedBadgeIds).toContain("routine_full_circle");
  });

  it("renders dynamic top and bottom ScrollShadows on the active lifting session ScrollView", () => {
    const workout = makeMultiSummaryWorkout();
    const { getByTestId, queryByTestId } = renderScreen(workout);

    expect(queryByTestId("lifting-session-header-shadow")).toBeNull();
    expect(queryByTestId("lifting-session-footer-shadow")).toBeNull();

    const scrollView = getByTestId("lifting-session-scroll-view");

    // Layout viewport 400px with 900px content -> bottom shadow visible, top hidden
    fireEvent(scrollView, "layout", {
      nativeEvent: { layout: { width: 390, height: 400 } },
    });
    fireEvent(scrollView, "contentSizeChange", 390, 900);
    expect(queryByTestId("lifting-session-header-shadow")).toBeNull();
    expect(getByTestId("lifting-session-footer-shadow")).toBeTruthy();

    // Scrolled mid-way -> both shadows visible
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 390, height: 900 },
        layoutMeasurement: { width: 390, height: 400 },
      },
    });
    expect(getByTestId("lifting-session-header-shadow")).toBeTruthy();
    expect(getByTestId("lifting-session-footer-shadow")).toBeTruthy();

    // Scrolled to bottom -> top shadow visible, bottom hidden
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 500 },
        contentSize: { width: 390, height: 900 },
        layoutMeasurement: { width: 390, height: 400 },
      },
    });
    expect(getByTestId("lifting-session-header-shadow")).toBeTruthy();
    expect(queryByTestId("lifting-session-footer-shadow")).toBeNull();
  });

  it("passes accurate startedAt and completedAt timestamps to recordLiftingWorkoutCompletion on finish", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);
    const recordSpy = jest.spyOn(badgeService, "recordLiftingWorkoutCompletion");

    const startMs = new Date(2026, 10, 10, 9, 0, 0).getTime();
    const endMs = new Date(2026, 10, 10, 10, 5, 0).getTime();
    const dateNowSpy = jest
      .spyOn(Date, "now")
      .mockReturnValueOnce(startMs)
      .mockReturnValue(endMs);

    try {
      const { getByTestId } = renderScreen(workout, {
        routineId: "routine_ppl",
        routineSlotId: "slot_1",
      });

      fireEvent.press(getByTestId("finish-lifting-workout-btn"));

      await waitFor(() => {
        expect(recordSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            startedAt: startMs,
            completedAt: endMs,
            durationSeconds: 65 * 60,
            routineId: "routine_ppl",
            routineSlotId: "slot_1",
          })
        );
      });
    } finally {
      dateNowSpy.mockRestore();
      recordSpy.mockRestore();
    }
  });

  it("persists a Weight Lifting checkpoint on mount, updates it on edits and AppState background transitions", async () => {
    await clearActiveWorkoutCheckpoint();
    const workout = makeSampleWorkout();
    const appStateListeners: Array<(state: string) => void> = [];
    const addEventListenerSpy = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((type: any, listener: any) => {
        if (type === "change") {
          appStateListeners.push(listener);
        }
        return { remove: jest.fn() };
      });

    try {
      const { getByTestId } = renderScreen(workout, {
        routineId: "rt_lift",
        routineSlotId: "slot_lift",
      });

      await waitFor(async () => {
        const checkpoint = await getActiveWorkoutCheckpoint();
        expect(checkpoint).toEqual(
          expect.objectContaining({
            type: "lifting",
            workout,
            routineId: "rt_lift",
            routineSlotId: "slot_lift",
            weightUnit: "lbs",
            hasSteppedUpThisSession: false,
            wasBackgrounded: false,
          })
        );
      });

      // Edit first exercise reps in the bottom sheet
      fireEvent.press(getByTestId("session-exercise-row-0"));
      const repsInput = getByTestId("exercise-details-set-reps-input-0");
      fireEvent.changeText(repsInput, "12");

      await waitFor(async () => {
        const checkpoint = await getActiveWorkoutCheckpoint();
        expect(checkpoint?.type).toBe("lifting");
        if (checkpoint?.type === "lifting") {
          expect(checkpoint.exercises[0].sets[0].repsText).toBe("12");
        }
      });

      // Transition to background
      await act(async () => {
        appStateListeners.forEach((listener) => listener("background"));
      });

      await waitFor(async () => {
        const checkpoint = await getActiveWorkoutCheckpoint();
        expect(checkpoint?.wasBackgrounded).toBe(true);
      });
    } finally {
      addEventListenerSpy.mockRestore();
      await clearActiveWorkoutCheckpoint();
    }
  });

  it("clears the Weight Lifting checkpoint on Finish Workout", async () => {
    await clearActiveWorkoutCheckpoint();
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);

    const { getByTestId, mockNavigation } = renderScreen(workout);

    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).not.toBeNull();
    });

    fireEvent.press(getByTestId("finish-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.replace).toHaveBeenCalledWith(
        "Completion",
        expect.anything()
      );
    });
    expect(await getActiveWorkoutCheckpoint()).toBeNull();
  });

  it("clears the Weight Lifting checkpoint on intentional exit (without edits and after confirming leave alert)", async () => {
    await clearActiveWorkoutCheckpoint();
    const workout = makeSampleWorkout();

    // Case 1: exit immediately with no edits
    const first = renderScreen(workout);
    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).not.toBeNull();
    });
    fireEvent.press(first.getByTestId("header-back-button"));
    expect(first.mockNavigation.goBack).toHaveBeenCalled();
    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).toBeNull();
    });
    first.unmount();

    // Case 2: edit exercise, press back, confirm Leave
    const second = renderScreen(workout);
    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).not.toBeNull();
    });
    fireEvent.press(second.getByTestId("session-exercise-row-0"));
    fireEvent.changeText(second.getByTestId("exercise-details-set-reps-input-0"), "10");
    fireEvent.press(second.getByTestId("exercise-details-done-btn"));

    fireEvent.press(second.getByTestId("header-back-button"));
    fireEvent.press(second.getByText("Leave"));
    expect(second.mockNavigation.goBack).toHaveBeenCalled();
    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).toBeNull();
    });
  });

  it("clears the Weight Lifting checkpoint on navigation beforeRemove (swipe-back / hardware back)", async () => {
    await clearActiveWorkoutCheckpoint();
    const workout = makeSampleWorkout();
    const beforeRemoveListeners: Array<(e: any) => void> = [];
    const mockNavigation: any = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      replace: jest.fn(),
      popToTop: jest.fn(),
      addListener: jest.fn((event: string, listener: (e: any) => void) => {
        if (event === "beforeRemove") {
          beforeRemoveListeners.push(listener);
        }
        return jest.fn();
      }),
    };

    render(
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
                    params: { workout },
                  } as any
                }
              />
            </AchievementAlertProvider>
          </AlertProvider>
        </PreferencesProvider>
      </GestureHandlerRootView>
    );

    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).not.toBeNull();
    });
    expect(beforeRemoveListeners).toHaveLength(1);

    await act(async () => {
      beforeRemoveListeners[0]({ data: { action: { type: "GO_BACK" } } });
      await Promise.resolve();
    });

    await waitFor(async () => {
      expect(await getActiveWorkoutCheckpoint()).toBeNull();
    });
  });

  it("opens Exercise Details Bottom Sheet in perform mode with dynamic sizing, direct BottomSheetScrollView, and header inside scroll content", () => {
    const workout = makeSampleWorkout();
    const { getByTestId, queryByTestId } = renderScreen(workout);

    fireEvent.press(getByTestId("session-exercise-row-0"));

    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
    expect(modal.props.sheetProps.snapPoints).toBeUndefined();
    expect(queryByTestId("bottom-sheet-content")).toBeNull();

    const scrollView = getByTestId("exercise-details-scroll");
    expect(scrollView.type).toBe("RCTScrollView");
    expect(within(scrollView).getByTestId("exercise-details-header")).toBeTruthy();
  });

  it("uses compact Timer Interval-matched card padding and tightens title-to-summary spacing on Exercise summary cards", () => {
    const workout = makeSampleWorkout();
    const { getByTestId, getByText } = renderScreen(workout);

    const cardStyle = StyleSheet.flatten(
      getByTestId("session-exercise-card-0").props.style
    );
    expect(cardStyle.paddingVertical).toBe(8);
    expect(cardStyle.paddingHorizontal).toBe(16);
    expect(cardStyle.minHeight).toBe(48);

    const rowStyle = StyleSheet.flatten(
      getByTestId("session-exercise-row-0").props.style
    );
    expect(rowStyle.minHeight).toBeUndefined();

    const textGroupStyle = StyleSheet.flatten(
      getByTestId("session-exercise-text-0").props.style
    );
    expect(textGroupStyle.gap).toBeLessThan(4);
    expect(textGroupStyle.gap).toBe(2);

    const titleStyle = StyleSheet.flatten(
      getByText("Barbell Bench Press").props.style
    );
    const summaryStyle = StyleSheet.flatten(
      getByTestId("session-exercise-summary-0").props.style
    );
    expect(titleStyle.includeFontPadding).toBe(false);
    expect(summaryStyle.includeFontPadding).toBe(false);
  });

  it("renders the active-session Deload header button with a 1.5px primary-blue outline", () => {
    const workout = makeSampleWorkout();
    const { getByTestId } = renderScreen(workout);

    const deloadBtnStyle = StyleSheet.flatten(
      getByTestId("lifting-manual-deload-btn").props.style
    );
    expect(deloadBtnStyle.backgroundColor).toBe(Colors.surface.tintActive);
    expect(deloadBtnStyle.borderWidth).toBe(1.5);
    expect(deloadBtnStyle.borderColor).toBe(Colors.primary);
  });

  it("automatically prompts for stale exercises on workout start, applies partial deload strictly to selected stale exercises, and skips recently trained ones", async () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const now = Date.now();

    // User trained Dumbbell Bench Press 2 days ago (similar to Barbell Bench Press),
    // but has NOT trained squats in 10 days.
    await appendLiftingSession({
      id: "lsess_recent_push",
      workoutId: "lift_other",
      workoutName: "Push Day",
      completedAt: now - 2 * DAY_MS,
      durationSeconds: 1800,
      exercises: [
        {
          id: "ex_db_bench",
          exerciseId: "dumbbell_bench_press",
          name: "Dumbbell Bench Press",
          sets: [{ id: "s1", reps: 10, weightLbs: 70, completed: true }],
        },
      ],
      totalVolumeLbs: 700,
    });

    const fullBodyWorkout: LiftingWorkout = {
      id: "lift_full_body",
      name: "Full Body",
      createdAt: now - 30 * DAY_MS,
      updatedAt: now - 30 * DAY_MS,
      exercises: [
        {
          id: "ex_bench",
          exerciseId: "barbell_bench_press",
          name: "Barbell Bench Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 200 }],
        },
        {
          id: "ex_squat",
          exerciseId: "barbell_back_squat",
          name: "Barbell Back Squat",
          sets: [{ id: "s2", reps: 5, weightLbs: 300 }],
        },
      ],
    };
    await saveLiftingWorkouts([fullBodyWorkout]);

    const { getByTestId, queryByTestId } = renderScreen(fullBodyWorkout);

    await waitFor(() => {
      expect(getByTestId("deload-prompt-modal")).toBeTruthy();
    });

    // Squat is stale (checked), Bench is recently trained (unchecked)
    expect(
      getByTestId("deload-exercise-option-ex_squat").props.accessibilityState
        .checked
    ).toBe(true);
    expect(
      getByTestId("deload-exercise-option-ex_bench").props.accessibilityState
        .checked
    ).toBe(false);

    // Apply default 10% deload -> only Squat reduces (300 -> 270); Bench stays 200
    fireEvent.press(getByTestId("deload-apply-btn"));

    await waitFor(() => {
      expect(queryByTestId("deload-prompt-modal") === null).toBe(true);
    });

    expect(getByTestId("deload-comeback-banner")).toBeTruthy();
    expect(getByTestId("session-exercise-summary-0").props.children).toContain(
      "200"
    );
    expect(getByTestId("session-exercise-summary-1").props.children).toContain(
      "270"
    );

    const persisted = await getLiftingWorkoutById("lift_full_body");
    expect(persisted?.deloadState?.baselineWeightsLbs).toEqual({
      ex_squat: [300],
    });
  });

  it("snoozes the automatic Deload prompt for the rest of the local calendar day when dismissed via the close button", async () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const now = Date.now();

    await appendLiftingSession({
      id: "lsess_old",
      workoutId: "lift_upper_1",
      workoutName: "Upper Strength",
      completedAt: now - 10 * DAY_MS,
      durationSeconds: 1800,
      exercises: [
        {
          id: "ex_bench",
          exerciseId: "barbell_bench_press",
          name: "Barbell Bench Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 135, completed: true }],
        },
      ],
      totalVolumeLbs: 1080,
    });

    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);

    const firstRender = renderScreen(workout);

    await waitFor(() => {
      expect(firstRender.getByTestId("deload-prompt-modal")).toBeTruthy();
    });

    fireEvent.press(firstRender.getByTestId("deload-close-btn"));

    await waitFor(() => {
      expect(firstRender.queryByTestId("deload-prompt-modal") === null).toBe(
        true
      );
    });
    firstRender.unmount();

    // Re-entering the same workout on the same day should NOT re-prompt
    const secondRender = renderScreen(workout);
    await act(async () => {
      await Promise.resolve();
    });
    expect(secondRender.queryByTestId("deload-prompt-modal")).toBeNull();
  });
});
