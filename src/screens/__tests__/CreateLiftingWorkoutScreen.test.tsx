import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import CreateLiftingWorkoutScreen from "../CreateLiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { getLiftingWorkouts, saveLiftingWorkouts } from "../../services/liftingService";
import { setWeightUnitPreference } from "../../services/preferencesService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";

function renderScreen(workout?: LiftingWorkout) {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <AlertProvider>
          <CreateLiftingWorkoutScreen
            navigation={mockNavigation}
            route={
              {
                key: "CreateLiftingWorkout",
                name: "CreateLiftingWorkout",
                params: workout ? { workout } : undefined,
              } as any
            }
          />
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation };
}

describe("CreateLiftingWorkoutScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("shows validation alert if workout name is empty on save", async () => {
    const { getByTestId, getByText } = renderScreen();

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Missing Information")).toBeTruthy();
      expect(
        getByText("Please enter a name for your lifting workout.")
      ).toBeTruthy();
    });
  });

  it("creates a manual lifting workout with custom exercise, per-set weight/reps, notes, and fitness band color", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const { getByTestId, mockNavigation } = renderScreen();

    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Upper Push A"
    );
    fireEvent.press(getByTestId("btn-add-custom-exercise"));

    fireEvent.changeText(
      getByTestId("exercise-name-input-0"),
      "Incline Dumbbell Press"
    );
    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "60");
    fireEvent.changeText(getByTestId("set-reps-input-0-0"), "10");

    // Add a second set
    fireEvent.press(getByTestId("btn-add-set-0"));
    fireEvent.changeText(getByTestId("set-weight-input-0-1"), "65");
    fireEvent.changeText(getByTestId("set-reps-input-0-1"), "8");

    // Add exercise notes
    fireEvent.changeText(
      getByTestId("exercise-notes-input-0"),
      "30-degree bench incline"
    );

    // Enable fitness band and pick purple
    fireEvent.press(getByTestId("band-toggle-0"));
    fireEvent.press(getByTestId("band-color-0-purple"));

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Upper Push A");
      expect(saved[0].exercises).toHaveLength(1);
      expect(saved[0].exercises[0].name).toBe("Incline Dumbbell Press");
      expect(saved[0].exercises[0].notes).toBe("30-degree bench incline");
      expect(saved[0].exercises[0].usedBand).toBe(true);
      expect(saved[0].exercises[0].bandColor).toBe("purple");
      expect(saved[0].exercises[0].sets).toHaveLength(2);
      expect(saved[0].exercises[0].sets[0]).toMatchObject({
        weightLbs: 60,
        reps: 10,
      });
      expect(saved[0].exercises[0].sets[1]).toMatchObject({
        weightLbs: 65,
        reps: 8,
      });
    });

    expect(logEventSpy).toHaveBeenCalledWith("lifting_workout_created", {
      mode: "create",
      is_ai_generated: false,
      exercise_count: 1,
      total_sets: 2,
    });
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("converts kg inputs to canonical lbs when user preference is kg", async () => {
    await setWeightUnitPreference("kg");
    const { getByTestId, getByText } = renderScreen();

    await waitFor(() => {
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();
    });

    fireEvent.changeText(getByTestId("lifting-workout-name-input"), "Metric Leg Day");
    fireEvent.press(getByTestId("btn-add-custom-exercise"));

    await waitFor(() => {
      expect(getByText("Weight (kg)")).toBeTruthy();
    });

    fireEvent.changeText(getByTestId("exercise-name-input-0"), "Back Squat");
    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "100");
    fireEvent.changeText(getByTestId("set-reps-input-0-0"), "5");

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      // 100 kg = ~220.462 lbs
      expect(saved[0].exercises[0].sets[0].weightLbs).toBeCloseTo(220.462, 2);
    });
  });

  it("adds an exercise from the Exercise Library picker bottom sheet", async () => {
    const { getByTestId, getByText } = renderScreen();

    fireEvent.changeText(getByTestId("lifting-workout-name-input"), "Library Workout");
    fireEvent.press(getByTestId("btn-add-from-library"));

    await waitFor(() => {
      expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
    });

    // Quick-add an exercise from the rendered library picker
    fireEvent.press(getByTestId("btn-quick-add-glute_bridge_pelvic_tilt"));

    await waitFor(() => {
      expect(getByTestId("exercise-name-input-0").props.value).toBe(
        "Glute Bridge with Pelvic Tilt"
      );
    });
  });

  it("edits an existing lifting workout and saves updates in place", async () => {
    const existing: LiftingWorkout = {
      id: "lift_existing",
      name: "Pull Day",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_1",
          name: "Barbell Row",
          notes: "Strict form",
          usedBand: false,
          sets: [{ id: "s1", reps: 10, weightLbs: 135 }],
        },
      ],
    };
    await saveLiftingWorkouts([existing]);

    const { getByTestId, mockNavigation } = renderScreen(existing);

    expect(getByTestId("lifting-workout-name-input").props.value).toBe("Pull Day");
    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Pull Day Heavy"
    );
    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "155");

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("lift_existing");
      expect(saved[0].name).toBe("Pull Day Heavy");
      expect(saved[0].exercises[0].sets[0].weightLbs).toBe(155);
    });
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("renders unified left-aligned ScreenHeader and PrimaryButton Save CTA", () => {
    const { getByRole, getByTestId } = renderScreen();
    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Create Lifting Workout");
    expect(getByTestId("header-back-button")).toBeTruthy();
    expect(getByTestId("save-lifting-workout-btn")).toBeTruthy();
    expect(getByTestId("primary-button-surface")).toBeTruthy();
  });
});
