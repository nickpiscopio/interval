import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import SelectTimerScreen from "../SelectTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import {
  appendLiftingSession,
  saveLiftingWorkouts,
} from "../../services/liftingService";
import { DEFAULT_USER_STATS, saveUserStats } from "../../services/badgeService";
import { LiftingWorkout } from "../../model/LiftingWorkout";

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
        exerciseId: "barbell_back_squat",
        name: "Barbell Back Squat",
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

describe("SelectTimerScreen global deload prompt removal", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));
    jest.clearAllMocks();
  });

  it("does not show a global deload prompt on the home screen even after 7+ days of lifting or HIIT inactivity", async () => {
    const lastActivity = Date.now() - 10 * DAY_MS;

    await saveLiftingWorkouts([makeWorkout("lift_1")]);
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      lastWorkoutCompletionTimestamp: lastActivity,
    });
    await appendLiftingSession({
      id: "lsess_old",
      workoutId: "lift_1",
      workoutName: "Full Body Strength",
      completedAt: lastActivity,
      durationSeconds: 1800,
      exercises: [
        {
          id: "ex_squat",
          exerciseId: "barbell_back_squat",
          name: "Barbell Back Squat",
          sets: [{ id: "s1", reps: 5, weightLbs: 200, completed: true }],
        },
      ],
      totalVolumeLbs: 1000,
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
