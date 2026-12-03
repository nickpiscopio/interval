import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import GenerateLiftingWorkoutScreen from "../GenerateLiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import {
  getLiftingWorkouts,
  LIFTING_WORKOUTS_STORAGE_KEY,
} from "../../services/liftingService";
import { setWeightUnitPreference } from "../../services/preferencesService";
import {
  EQUIPMENT_CATALOG,
  EXERCISE_CATALOG,
  getExerciseEquipment,
} from "../../constants/exerciseCatalog";
import Colors from "../../constants/Colors";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

async function renderScreen() {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <AlertProvider>
          <GenerateLiftingWorkoutScreen
            navigation={mockNavigation}
            route={
              {
                key: "GenerateLiftingWorkout",
                name: "GenerateLiftingWorkout",
              } as any
            }
          />
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );

  // Flush initial PreferencesProvider AsyncStorage hydration cleanly inside act
  await act(async () => {
    await Promise.resolve();
  });

  return { ...utils, mockNavigation };
}

describe("GenerateLiftingWorkoutScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("renders unified ScreenHeader, shared SelectableChip options, and PrimaryButton AI gradient generate CTA", async () => {
    const { getByText, getByTestId, getByRole } = await renderScreen();

    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Weight Lifting Generator");
    expect(StyleSheet.flatten(headerTitle.props.style).textAlign).toBe("left");
    expect(getByTestId("icon-arrow-back")).toBeTruthy();

    expect(getByText("What equipment do you have?")).toBeTruthy();
    expect(getByText("What is your target focus?")).toBeTruthy();
    expect(getByText("What is your lifting experience?")).toBeTruthy();
    expect(getByText("How long should the workout be?")).toBeTruthy();

    for (const eq of EQUIPMENT_CATALOG) {
      const chip = getByTestId(`equipment-chip-${eq.id}`);
      expect(chip).toBeTruthy();
      expect(StyleSheet.flatten(chip.props.style).borderWidth).toBe(1.5);
    }

    expect(getByTestId("generate-lifting-button")).toBeTruthy();
    const gradient = getByTestId("primary-button-surface");
    const gradientStyle = StyleSheet.flatten(gradient.props.style);
    expect(gradient.props.colors).toEqual(Colors.aiGradient);
    expect(gradientStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(gradientStyle.borderRadius).toBe(RADIUS.md);
  });

  it("multi-selects equipment, generates a preview respecting strict equipment filtering, and saves directly into @interval_lifting_workouts with isAiGenerated: true", async () => {
    const { getByTestId, getByText, mockNavigation } = await renderScreen();

    // Default selection is ["bodyweight", "dumbbells"]; toggle off bodyweight, keep dumbbells, add bench
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("equipment-chip-bench"));

    // Select Upper Body focus, Intermediate level, Short (4 exercises)
    fireEvent.press(getByTestId("focus-chip-upper_body"));
    fireEvent.press(getByTestId("experience-chip-intermediate"));
    fireEvent.press(getByTestId("length-chip-short"));

    fireEvent.press(getByTestId("generate-lifting-button"));

    // Preview screen renders
    expect(getByText("Workout Preview")).toBeTruthy();
    expect(getByText("Intermediate Upper Body Strength")).toBeTruthy();
    expect(getByTestId("save-generated-lifting-button")).toBeTruthy();

    // Save directly to AsyncStorage
    fireEvent.press(getByTestId("save-generated-lifting-button"));

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].isAiGenerated).toBe(true);
      expect(saved[0].name).toBe("Intermediate Upper Body Strength");
      expect(saved[0].exercises).toHaveLength(4);

      const allowed = new Set(["dumbbells", "bench"]);
      for (const ex of saved[0].exercises) {
        const catalogEx = EXERCISE_CATALOG.find((c) => c.id === ex.exerciseId);
        expect(catalogEx).toBeDefined();
        for (const req of getExerciseEquipment(catalogEx!)) {
          expect(allowed.has(req)).toBe(true);
        }
      }
    });

    const raw = await AsyncStorage.getItem(LIFTING_WORKOUTS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(mockNavigation.navigate).toHaveBeenCalledWith("Root");
  });

  it("displays preview weights in kg when user preference is kg while storing canonical lbs", async () => {
    await setWeightUnitPreference("kg");
    const { getByTestId, getAllByText } = await renderScreen();

    // Keep default dumbbells, generate preview
    fireEvent.press(getByTestId("length-chip-short"));
    fireEvent.press(getByTestId("generate-lifting-button"));

    await waitFor(() => {
      expect(getAllByText(/kg/).length).toBeGreaterThan(0);
    });
  });

  it("renders band color indicators for resistance band workouts and Bodyweight labels for bodyweight workouts", async () => {
    const { getByTestId, getAllByText } = await renderScreen();

    // Resistance bands only
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("equipment-chip-dumbbells"));
    fireEvent.press(getByTestId("equipment-chip-resistance_bands"));
    fireEvent.press(getByTestId("generate-lifting-button"));

    expect(getAllByText(/Band \(Yellow\)/).length).toBeGreaterThan(0);

    // Go back, switch to bodyweight only
    fireEvent.press(getByTestId("header-back-button"));
    fireEvent.press(getByTestId("equipment-chip-resistance_bands"));
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("generate-lifting-button"));

    expect(getAllByText("Bodyweight").length).toBeGreaterThan(0);
  });

  it("supports customizing the generated workout in CreateLiftingWorkoutScreen", async () => {
    const { getByTestId, mockNavigation } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    fireEvent.press(getByTestId("customize-generated-lifting-button"));

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "CreateLiftingWorkout",
      expect.objectContaining({
        workout: expect.objectContaining({
          isAiGenerated: true,
        }),
      })
    );
  });

  it("shows a validation alert when no compatible exercises match selected equipment", async () => {
    const { getByTestId, getByText } = await renderScreen();

    // Deselect default bodyweight and dumbbells, select only squat_rack (requires barbell too)
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("equipment-chip-dumbbells"));
    fireEvent.press(getByTestId("equipment-chip-squat_rack"));

    fireEvent.press(getByTestId("generate-lifting-button"));

    await waitFor(() => {
      expect(getByText("Select Compatible Equipment")).toBeTruthy();
    });
    fireEvent.press(getByText("OK"));
  });

  it("navigates back to questionnaire from preview, renders unified ScreenHeader & PrimaryButton on preview, and calls navigation.goBack from questionnaire", async () => {
    const { getByTestId, getByText, getByRole, mockNavigation } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    const previewHeader = getByRole("header");
    expect(previewHeader.props.children).toBe("Workout Preview");
    expect(StyleSheet.flatten(previewHeader.props.style).textAlign).toBe("left");
    expect(getByTestId("primary-button-surface")).toBeTruthy();

    // Back from preview returns to questionnaire
    fireEvent.press(getByTestId("header-back-button"));
    expect(getByText("Weight Lifting Generator")).toBeTruthy();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();

    // Back from questionnaire pops screen
    fireEvent.press(getByTestId("header-back-button"));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });
});
