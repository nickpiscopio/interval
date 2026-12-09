import React from "react";
import { Keyboard, Platform, StyleSheet } from "react-native";
import { act, render, fireEvent, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import * as Reanimated from "react-native-reanimated";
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
import { setWorkoutLayoutPreference } from "../../services/preferencesService";
import * as badgeService from "../../services/badgeService";
import { getUserStats } from "../../services/badgeService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";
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

  it("defaults to Compact mode with concise summary rows, no checkboxes, and tap-to-expand inline accordion editing", () => {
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

    // Collapsed by default: inputs not rendered, no checkboxes, no legacy band toggle
    expect(queryByTestId("session-weight-input-0-0")).toBeNull();
    expect(queryByTestId("toggle-set-complete-0-0")).toBeNull();
    expect(queryByTestId("session-band-toggle-0")).toBeNull();

    // Session guard is active while logging
    expect(isWorkoutSessionActive()).toBe(true);

    // Tap first row to expand inline
    const firstRow = getByTestId("session-exercise-row-0");
    expect(firstRow.props.accessibilityState).toEqual({ expanded: false });
    fireEvent.press(firstRow);

    expect(getByTestId("session-exercise-row-0").props.accessibilityState).toEqual({
      expanded: true,
    });
    expect(getByTestId("session-weight-input-0-0").props.value).toBe("185");
    expect(getByTestId("session-reps-input-0-0").props.value).toBe("10");

    // Tap again to collapse
    fireEvent.press(getByTestId("session-exercise-row-0"));
    expect(queryByTestId("session-weight-input-0-0")).toBeNull();
  });

  it("keeps the active session non-reorderable, clips scroll container with Spacing.md bottom padding, keeps keyboard open on scroll, and docks Finish Workout outside KeyboardViewport", async () => {
    await setWorkoutLayoutPreference("expanded");
    const { getByTestId, queryByTestId } = renderScreen(
      makeSampleWorkout()
    );

    await waitFor(() => {
      expect(getByTestId("session-notes-input-0").props.scrollEnabled).toBe(false);
    });
    expect(queryByTestId("reorderable-item-0")).toBeNull();

    const scrollContainerStyle = StyleSheet.flatten(
      getByTestId("lifting-session-scroll-container").props.style
    );
    expect(scrollContainerStyle.overflow).toBe("hidden");

    const scrollView = getByTestId("lifting-session-scroll-view");
    expect(scrollView.props.keyboardShouldPersistTaps).toBe("handled");
    expect(scrollView.props.keyboardDismissMode).toBe("none");
    expect(StyleSheet.flatten(scrollView.props.contentContainerStyle).paddingBottom).toBe(
      Spacing.md
    );

    const keyboardViewport = getByTestId("active-lifting-keyboard-viewport");
    expect(within(keyboardViewport).queryByTestId("finish-lifting-workout-btn")).toBeNull();
    expect(getByTestId("finish-lifting-workout-btn")).toBeTruthy();
  });

  it("opens all exercises expanded by default when workoutLayout preference is 'expanded'", async () => {
    await setWorkoutLayoutPreference("expanded");
    const workout = makeSampleWorkout();
    const { getByTestId } = renderScreen(workout);

    await waitFor(() => {
      expect(getByTestId("session-weight-input-0-0").props.value).toBe("135");
      expect(getByTestId("session-weight-input-0-1").props.value).toBe("145");
      expect(getByTestId("session-notes-input-0").props.value).toBe(
        "Control the eccentric"
      );
    });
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

  it("supports inline multi-band stacking, flipped set headers, mode-toggle state preservation, compact multi-band summaries, and saves updates to template", async () => {
    const workout = makeSampleWorkout();
    await saveLiftingWorkouts([workout]);

    const { getByTestId, getByText, toJSON, mockNavigation } =
      renderScreen(workout);

    // Expand exercise inline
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
    fireEvent.changeText(getByTestId("session-weight-input-0-0"), "140");
    fireEvent.changeText(getByTestId("session-reps-input-0-0"), "10");

    // Switch set 2 to resistance band and stack orange + purple (deselecting default red)
    fireEvent.press(getByTestId("session-resistance-toggle-0-1"));
    fireEvent.press(getByTestId("session-band-pill-0-1"));
    fireEvent.press(getByTestId("session-band-color-0-1-orange"));
    fireEvent.press(getByTestId("session-band-color-0-1-purple"));
    fireEvent.press(getByTestId("session-band-color-0-1-red"));

    // Toggling back to weight restores previously entered "145", and back to band restores ["orange", "purple"]
    fireEvent.press(getByTestId("session-resistance-toggle-0-1"));
    expect(getByTestId("session-weight-input-0-1").props.value).toBe("145");
    fireEvent.press(getByTestId("session-resistance-toggle-0-1"));

    // Add a 3rd set -> inherits band mode, ["orange", "purple"], and 8 reps from set 2
    fireEvent.press(getByTestId("session-add-set-0"));
    expect(getByTestId("session-band-pill-0-2")).toBeTruthy();

    // Compact summary reflects weighted + multi-band summary ("Orange + Purple")
    expect(getByTestId("session-exercise-summary-0").props.children).toBe(
      "3 sets • 140 lbs + Orange + Purple"
    );

    // Update note
    fireEvent.changeText(getByTestId("session-notes-input-0"), "New PR!");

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

    // Edit a set then press back: prompts confirmation
    fireEvent.press(getByTestId("session-exercise-row-0"));
    fireEvent.changeText(getByTestId("session-weight-input-0-0"), "155");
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

    // Expand exercise to inspect live weights & baseline hints
    fireEvent.press(getByTestId("session-exercise-row-0"));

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

    // Baseline indicator shown alongside current target and aligned under Weight column
    const baselineHint = getByTestId("session-baseline-hint-0-0");
    expect(baselineHint).toBeTruthy();
    expect(StyleSheet.flatten(baselineHint.props.style).marginRight).toBe(
      SET_ROW_COL_MODE_WIDTH + Spacing.xs + SET_ROW_COL_ACTION_WIDTH + Spacing.xs
    );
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
    fireEvent.changeText(getByTestId("session-reps-input-0-0"), "0");
    fireEvent.changeText(getByTestId("session-reps-input-0-1"), "0");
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
    fireEvent.press(getByTestId("session-exercise-row-0"));

    // Manual step-up: 90% -> 95%
    fireEvent.press(getByTestId("deload-step-up-btn"));
    await waitFor(() => {
      expect(getByTestId("session-weight-input-0-0").props.value).toBe("125");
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
            layout: "compact",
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

  it("adjusts keyboard viewport on iOS and Android show/hide while subtracting docked footer height", () => {
    const originalOS = Platform.OS;
    const listeners: Record<string, ((e: any) => void)[]> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: (e: any) => void) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      const iosView = renderScreen(makeSampleWorkout());
      fireEvent(iosView.getByTestId("lifting-session-footer"), "layout", {
        nativeEvent: { layout: { x: 0, y: 760, width: 390, height: 80 } },
      });
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("active-lifting-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 220 });
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("active-lifting-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      iosView.unmount();

      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidView = renderScreen(makeSampleWorkout());
      fireEvent(androidView.getByTestId("lifting-session-footer"), "layout", {
        nativeEvent: { layout: { x: 0, y: 760, width: 390, height: 80 } },
      });
      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 280, screenY: 564 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("active-lifting-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 200 });
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("active-lifting-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      androidView.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  it("animates exercise accordion body and chevron rotation in Compact mode while preserving multi-open behavior and 16px Add Set styling", () => {
    const workout = makeMultiSummaryWorkout();
    const { getByTestId, queryByTestId } = renderScreen(workout);

    // Initially collapsed: chevrons at 0deg, bodies not mounted
    const chevron0Collapsed = StyleSheet.flatten(
      getByTestId("session-exercise-chevron-0").props.style
    );
    expect(chevron0Collapsed.transform).toEqual([{ rotate: "0deg" }]);
    expect(queryByTestId("session-exercise-body-0")).toBeNull();
    expect(queryByTestId("session-exercise-body-1")).toBeNull();

    // Expand exercise 0
    fireEvent.press(getByTestId("session-exercise-row-0"));
    const chevron0Expanded = StyleSheet.flatten(
      getByTestId("session-exercise-chevron-0").props.style
    );
    expect(chevron0Expanded.transform).toEqual([{ rotate: "180deg" }]);
    const body0 = getByTestId("session-exercise-body-0");
    const body0Style = StyleSheet.flatten(body0.props.style);
    expect(body0Style.opacity).toBe(1);
    expect(body0Style.maxHeight).toBeUndefined();
    expect(body0.props.onLayout).toBeUndefined();

    // Verify Add Set button uses 16px corners, consistent touch-target height, and balanced alignment
    const addSetStyle = StyleSheet.flatten(
      getByTestId("session-add-set-0").props.style
    );
    expect(addSetStyle.borderRadius).toBe(16);
    expect(addSetStyle.minHeight).toBeGreaterThanOrEqual(44);
    expect(addSetStyle.alignSelf).toBe("stretch");

    // Expand exercise 1 while exercise 0 stays open (multi-open preserved)
    fireEvent.press(getByTestId("session-exercise-row-1"));
    expect(getByTestId("session-exercise-body-0")).toBeTruthy();
    expect(getByTestId("session-exercise-body-1")).toBeTruthy();
    expect(
      StyleSheet.flatten(getByTestId("session-exercise-chevron-1").props.style)
        .transform
    ).toEqual([{ rotate: "180deg" }]);

    // Collapse exercise 0: chevron returns to 0deg, body 0 unmounts, exercise 1 stays open
    fireEvent.press(getByTestId("session-exercise-row-0"));
    expect(
      StyleSheet.flatten(getByTestId("session-exercise-chevron-0").props.style)
        .transform
    ).toEqual([{ rotate: "0deg" }]);
    expect(queryByTestId("session-exercise-body-0")).toBeNull();
    expect(getByTestId("session-exercise-body-1")).toBeTruthy();
  });

  it("drives accordion collapse with a single withTiming animation and unmounts body cleanly once finished", () => {
    const workout = makeSampleWorkout();
    const pendingCallbacks: Array<(finished?: boolean) => void> = [];
    const withTimingSpy = jest
      .spyOn(Reanimated, "withTiming")
      .mockImplementation((toValue, _config, callback) => {
        if (callback) {
          pendingCallbacks.push(callback);
        }
        return toValue;
      });

    try {
      const { getByTestId, queryByTestId } = renderScreen(workout);

      // Expand exercise 0
      fireEvent.press(getByTestId("session-exercise-row-0"));
      expect(getByTestId("session-exercise-body-0")).toBeTruthy();
      withTimingSpy.mockClear();
      pendingCallbacks.length = 0;

      // Collapse exercise 0: only one withTiming(0) call should fire with a completion callback
      fireEvent.press(getByTestId("session-exercise-row-0"));
      expect(withTimingSpy).toHaveBeenCalledTimes(1);
      expect(withTimingSpy.mock.calls[0][0]).toBe(0);
      expect(pendingCallbacks).toHaveLength(1);
      // Body remains mounted while collapse animation is in flight
      expect(getByTestId("session-exercise-body-0")).toBeTruthy();

      // Complete the animation -> body unmounts cleanly
      act(() => {
        pendingCallbacks[0](true);
      });
      expect(queryByTestId("session-exercise-body-0")).toBeNull();
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("allows typing into Reps and Weight inputs, adding sets, and opening the band picker inside an expanded accordion without height clamping", () => {
    const workout = makeSampleWorkout();
    const { getByTestId } = renderScreen(workout);

    // Expand exercise 0 in Compact mode
    fireEvent.press(getByTestId("session-exercise-row-0"));
    const body = getByTestId("session-exercise-body-0");
    expect(StyleSheet.flatten(body.props.style).maxHeight).toBeUndefined();
    expect(body.props.onLayout).toBeUndefined();

    // Type into Reps and Weight inputs cleanly
    fireEvent.changeText(getByTestId("session-reps-input-0-0"), "12");
    fireEvent.changeText(getByTestId("session-weight-input-0-0"), "205");
    expect(getByTestId("session-reps-input-0-0").props.value).toBe("12");
    expect(getByTestId("session-weight-input-0-0").props.value).toBe("205");

    // Add a set and confirm body remains unconstrained
    fireEvent.press(getByTestId("session-add-set-0"));
    expect(getByTestId("session-reps-input-0-2")).toBeTruthy();
    expect(
      StyleSheet.flatten(getByTestId("session-exercise-body-0").props.style).maxHeight
    ).toBeUndefined();

    // Switch set 0 to band mode and open the band picker without height clamping
    fireEvent.press(getByTestId("session-resistance-toggle-0-0"));
    fireEvent.press(getByTestId("session-band-pill-0-0"));
    expect(getByTestId("session-band-picker-0-0")).toBeTruthy();
    expect(
      StyleSheet.flatten(getByTestId("session-exercise-body-0").props.style).maxHeight
    ).toBeUndefined();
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
});
