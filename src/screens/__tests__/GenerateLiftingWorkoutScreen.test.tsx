import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { download, createLLMChatSession } from "react-native-executorch";
import GenerateLiftingWorkoutScreen from "../GenerateLiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import {
  getLiftingWorkouts,
  LIFTING_WORKOUTS_STORAGE_KEY,
} from "../../services/liftingService";
import {
  getUserPreferences,
  setSelectedEquipmentPreference,
  setWeightUnitPreference,
} from "../../services/preferencesService";
import { resetTimerNameServiceForTests } from "../../services/timerNameService";
import {
  EQUIPMENT_CATALOG,
  EXERCISE_CATALOG,
  getExerciseEquipment,
} from "../../constants/exerciseCatalog";
import Colors from "../../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

const mockDownload = download as jest.Mock;
const mockCreateLLMChatSession = createLLMChatSession as jest.Mock;

async function renderScreen() {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
    popToTop: jest.fn(),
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
    await Promise.resolve();
  });

  return { ...utils, mockNavigation };
}

async function finishGenerationTimer() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(2000);
  });
}

describe("GenerateLiftingWorkoutScreen", () => {
  beforeEach(async () => {
    resetTimerNameServiceForTests();
    await AsyncStorage.clear();
    jest.clearAllMocks();
    mockDownload.mockResolvedValue({
      modelPath: "/mock/cache/smollm2_135m.pte",
      tokenizerPath: "/mock/cache/tokenizer.json",
      tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
    });
    mockCreateLLMChatSession.mockResolvedValue({
      sendMessage: jest.fn(async () => ({
        messages: [{ role: "assistant", content: "Bicep Bandit Banquet" }],
        stats: [],
        finishReason: "stop",
      })),
      stop: jest.fn(),
      dispose: jest.fn(),
    });
  });

  afterEach(() => {
    resetTimerNameServiceForTests();
    jest.useRealTimers();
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

  it("initializes equipment from persisted UserPreferences and saves immediately on every toggle", async () => {
    await setSelectedEquipmentPreference(["barbell", "bench"]);

    const { getByTestId, unmount } = await renderScreen();

    expect(
      getByTestId("equipment-chip-barbell").props.accessibilityState.checked
    ).toBe(true);
    expect(
      getByTestId("equipment-chip-bench").props.accessibilityState.checked
    ).toBe(true);
    expect(
      getByTestId("equipment-chip-bodyweight").props.accessibilityState.checked
    ).toBe(false);
    expect(
      getByTestId("equipment-chip-dumbbells").props.accessibilityState.checked
    ).toBe(false);

    // Toggle on squat_rack and toggle off bench
    fireEvent.press(getByTestId("equipment-chip-squat_rack"));
    fireEvent.press(getByTestId("equipment-chip-bench"));

    await waitFor(async () => {
      const prefs = await getUserPreferences();
      expect(prefs.selectedEquipment).toEqual(["barbell", "squat_rack"]);
    });

    unmount();

    // Remounting restores the persisted selection
    const remounted = await renderScreen();
    expect(
      remounted.getByTestId("equipment-chip-barbell").props.accessibilityState
        .checked
    ).toBe(true);
    expect(
      remounted.getByTestId("equipment-chip-squat_rack").props.accessibilityState
        .checked
    ).toBe(true);
    expect(
      remounted.getByTestId("equipment-chip-bench").props.accessibilityState
        .checked
    ).toBe(false);
  });

  it("multi-selects equipment, displays async loading state, generates a whimsical preview respecting strict equipment filtering, and saves directly into @interval_lifting_workouts with isAiGenerated: true", async () => {
    jest.useFakeTimers();
    const { getByTestId, getByText, mockNavigation } = await renderScreen();

    // Default selection is ["bodyweight", "dumbbells"]; toggle off bodyweight, keep dumbbells, add bench
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("equipment-chip-bench"));

    // Select Upper Body focus, Intermediate level, Short (4 exercises)
    fireEvent.press(getByTestId("focus-chip-upper_body"));
    fireEvent.press(getByTestId("experience-chip-intermediate"));
    fireEvent.press(getByTestId("length-chip-short"));

    fireEvent.press(getByTestId("generate-lifting-button"));

    // Async generating loading state renders
    expect(getByTestId("generate-lifting-loading")).toBeTruthy();
    expect(getByText("Coaching Engine Active...")).toBeTruthy();

    await finishGenerationTimer();

    // Preview screen renders with whimsical LLM name
    expect(getByText("Workout Preview")).toBeTruthy();
    expect(getByText("Bicep Bandit Banquet")).toBeTruthy();
    expect(getByTestId("save-generated-lifting-button")).toBeTruthy();

    // Save directly to AsyncStorage
    fireEvent.press(getByTestId("save-generated-lifting-button"));

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].isAiGenerated).toBe(true);
      expect(saved[0].name).toBe("Bicep Bandit Banquet");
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
    expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    expect(mockNavigation.navigate).not.toHaveBeenCalledWith("Root");
  });

  it("falls back cleanly at 2000ms when on-device LLM download stalls during generation", async () => {
    jest.useFakeTimers();
    mockDownload.mockImplementationOnce(
      () =>
        new Promise(() => {
          // Simulate slow download past 2000ms
        })
    );

    const { getByTestId, getByText } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    expect(getByText("Coaching Engine Active...")).toBeTruthy();

    await finishGenerationTimer();

    expect(getByText("Workout Preview")).toBeTruthy();
    expect(getByTestId("save-generated-lifting-button")).toBeTruthy();
  });

  it("cancels pending generation cleanly if unmounted during the loading floor", async () => {
    jest.useFakeTimers();
    const { getByTestId, unmount } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });

    unmount();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
  });

  it("displays preview weights in kg when user preference is kg while storing canonical lbs", async () => {
    await setWeightUnitPreference("kg");
    jest.useFakeTimers();
    const { getByTestId, getAllByText } = await renderScreen();

    // Keep default dumbbells, generate preview
    fireEvent.press(getByTestId("length-chip-short"));
    fireEvent.press(getByTestId("generate-lifting-button"));

    await finishGenerationTimer();

    expect(getAllByText(/kg/).length).toBeGreaterThan(0);
  });

  it("renders band color indicators for resistance band workouts and Bodyweight labels for bodyweight workouts", async () => {
    jest.useFakeTimers();
    const { getByTestId, getAllByText } = await renderScreen();

    // Resistance bands only
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("equipment-chip-dumbbells"));
    fireEvent.press(getByTestId("equipment-chip-resistance_bands"));
    fireEvent.press(getByTestId("generate-lifting-button"));

    await finishGenerationTimer();
    expect(getAllByText(/Band \(Yellow\)/).length).toBeGreaterThan(0);

    // Go back, switch to bodyweight only
    fireEvent.press(getByTestId("header-back-button"));
    fireEvent.press(getByTestId("equipment-chip-resistance_bands"));
    fireEvent.press(getByTestId("equipment-chip-bodyweight"));
    fireEvent.press(getByTestId("generate-lifting-button"));

    await finishGenerationTimer();
    expect(getAllByText("Bodyweight").length).toBeGreaterThan(0);
  });

  it("supports customizing the generated workout in CreateLiftingWorkoutScreen", async () => {
    jest.useFakeTimers();
    const { getByTestId, queryByTestId, mockNavigation } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    await finishGenerationTimer();

    const customizeButton = getByTestId("customize-generated-lifting-button");
    const editIcon = within(customizeButton).getByTestId("icon-pencil-outline");
    expect(editIcon.props.iconLibrary).toBe("MaterialCommunityIcons");
    expect(editIcon.props.children).toBe("pencil-outline");
    expect(editIcon.props.size).toBe(18);
    expect(editIcon.props.color).toBe(Colors.neutralAction.text);
    expect(queryByTestId("icon-mode-edit-outline")).toBeNull();
    expect(queryByTestId("icon-mode-edit")).toBeNull();
    expect(queryByTestId("icon-create-outline")).toBeNull();

    fireEvent.press(customizeButton);

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "CreateLiftingWorkout",
      expect.objectContaining({
        workout: expect.objectContaining({
          name: "Bicep Bandit Banquet",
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
    jest.useFakeTimers();
    const { getByTestId, getByText, getByRole, mockNavigation } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    await finishGenerationTimer();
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

  it("anchors the questionnaire Generate CTA to a bottom footer with safe-area padding and dynamic top/bottom scroll shadows", async () => {
    const { getByTestId, queryByTestId } = await renderScreen();

    const footer = getByTestId("generate-lifting-footer");
    const footerStyle = StyleSheet.flatten(footer.props.style);
    expect(footerStyle.paddingBottom).toBeGreaterThanOrEqual(34);

    // Generate button lives inside the docked footer, not inside the ScrollView
    const button = getByTestId("generate-lifting-button");
    let current = button.parent;
    let foundFooter = false;
    let foundScroll = false;
    while (current) {
      if (current.props?.testID === "generate-lifting-footer") foundFooter = true;
      if (current.props?.testID === "generate-lifting-scroll") foundScroll = true;
      current = current.parent;
    }
    expect(foundFooter).toBe(true);
    expect(foundScroll).toBe(false);

    const scroll = getByTestId("generate-lifting-scroll");
    const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(Spacing.xl);

    expect(queryByTestId("generate-lifting-header-shadow")).toBeNull();
    expect(queryByTestId("generate-lifting-footer-shadow")).toBeNull();

    // Overflow below at top -> bottom shadow only
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("generate-lifting-header-shadow")).toBeNull();
    expect(
      StyleSheet.flatten(getByTestId("generate-lifting-footer-shadow").props.style)
        .height
    ).toBe(1);

    // Mid-scroll -> both top and bottom shadows
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(
      StyleSheet.flatten(getByTestId("generate-lifting-header-shadow").props.style)
        .height
    ).toBe(12);
    expect(getByTestId("generate-lifting-footer-shadow")).toBeTruthy();

    // Scrolled to bottom -> top shadow only
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 700 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(getByTestId("generate-lifting-header-shadow")).toBeTruthy();
    expect(queryByTestId("generate-lifting-footer-shadow")).toBeNull();
  });

  it("anchors the preview Save and Customize CTAs to a bottom footer with safe-area padding and dynamic top/bottom scroll shadows", async () => {
    jest.useFakeTimers();
    const { getByTestId, queryByTestId } = await renderScreen();

    fireEvent.press(getByTestId("generate-lifting-button"));
    await finishGenerationTimer();

    const footer = getByTestId("generate-lifting-preview-footer");
    const footerStyle = StyleSheet.flatten(footer.props.style);
    expect(footerStyle.paddingBottom).toBeGreaterThanOrEqual(34);

    // Both Save and Customize buttons live inside the docked preview footer, not inside the ScrollView
    for (const btnId of [
      "save-generated-lifting-button",
      "customize-generated-lifting-button",
    ]) {
      const btn = getByTestId(btnId);
      let current = btn.parent;
      let foundFooter = false;
      let foundScroll = false;
      while (current) {
        if (current.props?.testID === "generate-lifting-preview-footer")
          foundFooter = true;
        if (current.props?.testID === "generate-lifting-preview-scroll")
          foundScroll = true;
        current = current.parent;
      }
      expect(foundFooter).toBe(true);
      expect(foundScroll).toBe(false);
    }

    const scroll = getByTestId("generate-lifting-preview-scroll");
    const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(Spacing.xl);

    expect(queryByTestId("generate-lifting-preview-header-shadow")).toBeNull();
    expect(queryByTestId("generate-lifting-preview-footer-shadow")).toBeNull();

    // Overflow below at top -> bottom shadow only
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("generate-lifting-preview-header-shadow")).toBeNull();
    expect(
      StyleSheet.flatten(
        getByTestId("generate-lifting-preview-footer-shadow").props.style
      ).height
    ).toBe(1);

    // Mid-scroll -> both top and bottom shadows
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(
      StyleSheet.flatten(
        getByTestId("generate-lifting-preview-header-shadow").props.style
      ).height
    ).toBe(12);
    expect(getByTestId("generate-lifting-preview-footer-shadow")).toBeTruthy();

    // Scrolled to bottom -> top shadow only
    fireEvent.scroll(scroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 700 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(getByTestId("generate-lifting-preview-header-shadow")).toBeTruthy();
    expect(queryByTestId("generate-lifting-preview-footer-shadow")).toBeNull();
  });
});
