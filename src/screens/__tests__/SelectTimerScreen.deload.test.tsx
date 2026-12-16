import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import SelectTimerScreen from "../SelectTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import {
  getLiftingWorkoutById,
  saveLiftingWorkouts,
} from "../../services/liftingService";
import { DEFAULT_USER_STATS, saveUserStats } from "../../services/badgeService";
import { shouldPromptInactivityDeload } from "../../services/deloadService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";

const DAY_MS = 24 * 60 * 60 * 1000;

function makeWorkout(id = "lift_1"): LiftingWorkout {
  return {
    id,
    name: "Full Body Strength",
    createdAt: Date.now() - 30 * DAY_MS,
    updatedAt: Date.now() - 30 * DAY_MS,
    exercises: [
      {
        id: "ex_squat",
        name: "Barbell Back Squat",
        usedBand: false,
        sets: [
          { id: "s1", reps: 5, weightLbs: 200 },
          { id: "s2", reps: 5, weightLbs: 200 },
        ],
      },
    ],
  };
}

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

describe("SelectTimerScreen 7-day inactivity deload prompt", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));
    jest.clearAllMocks();
  });

  it("shows the 7-day deload prompt and applies deload to all lifting workouts when confirmed", async () => {
    const logSpy = jest.spyOn(analyticsService, "logEvent");
    const lastActivity = Date.now() - 10 * DAY_MS;

    await saveLiftingWorkouts([makeWorkout("lift_1"), makeWorkout("lift_2")]);
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      lastWorkoutCompletionTimestamp: lastActivity,
    });

    const { getByTestId, queryByTestId } = renderRootScreen();

    await waitFor(
      () => {
        expect(getByTestId("deload-prompt-modal")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Apply default 10% deload: 200 -> 180 lbs
    fireEvent.press(getByTestId("deload-apply-btn"));

    await waitFor(() => {
      expect(queryByTestId("deload-prompt-modal") === null).toBe(true);
    });

    const w1 = await getLiftingWorkoutById("lift_1");
    const w2 = await getLiftingWorkoutById("lift_2");
    expect(w1?.exercises[0].sets[0].weightLbs).toBe(180);
    expect(w1?.deloadState?.baselineWeightsLbs.ex_squat).toEqual([200, 200]);
    expect(w2?.exercises[0].sets[0].weightLbs).toBe(180);

    expect(logSpy).toHaveBeenCalledWith("deload_applied", {
      source: "inactivity_prompt",
      deload_percent: 10,
      workout_count: 2,
      unit: "lbs",
    });
  });

  it("snoozes the prompt for the current inactivity gap when user taps the close button", async () => {
    const lastActivity = Date.now() - 8 * DAY_MS;

    await saveLiftingWorkouts([makeWorkout("lift_1")]);
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      lastWorkoutCompletionTimestamp: lastActivity,
    });

    const { getByTestId, queryByTestId } = renderRootScreen();

    await waitFor(
      () => {
        expect(getByTestId("deload-prompt-modal")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    fireEvent.press(getByTestId("deload-close-btn"));

    await waitFor(() => {
      expect(queryByTestId("deload-prompt-modal") === null).toBe(true);
    });

    const w1 = await getLiftingWorkoutById("lift_1");
    expect(w1?.exercises[0].sets[0].weightLbs).toBe(200);
    expect(w1?.deloadState).toBeUndefined();

    const check = await shouldPromptInactivityDeload();
    expect(check.shouldPrompt).toBe(false);
  });

  it("does not show the deload prompt when user worked out within the last 7 days", async () => {
    const lastActivity = Date.now() - 3 * DAY_MS;

    await saveLiftingWorkouts([makeWorkout("lift_1")]);
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      lastWorkoutCompletionTimestamp: lastActivity,
    });

    const { queryByTestId, getByTestId } = renderRootScreen();

    await waitFor(
      () => {
        expect(getByTestId("floating-tab-bar")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    expect(queryByTestId("deload-prompt-modal")).toBeNull();
  });
});
