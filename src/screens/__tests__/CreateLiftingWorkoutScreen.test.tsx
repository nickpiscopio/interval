import React from "react";
import { AppState, BackHandler, Keyboard, Platform, Share, StyleSheet, TextInput } from "react-native";

const ReactNative = require("react-native");
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import * as Haptics from "expo-haptics";
import * as Reanimated from "react-native-reanimated";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../../constants/Spacing";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { INTERVAL_COLOR_PALETTE } from "../../model/Interval";
import CreateLiftingWorkoutScreen from "../CreateLiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import {
  getLiftingWorkouts,
  saveLiftingWorkouts,
  UNIFIED_WORKOUT_ORDER_STORAGE_KEY,
} from "../../services/liftingService";
import { setWeightUnitPreference } from "../../services/preferencesService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";
import * as SetResistanceRowModule from "../../components/SetResistanceRow";
import {
  HEADER_TRANSITION_LOCKOUT_MS,
  UNCLAMPED_HEADER_MAX_HEIGHT,
} from "../../hooks/useCollapsibleEditorHeader";

function renderScreen(
  workout?: LiftingWorkout,
  isImportPreview?: boolean,
  options?: { canGoBack?: boolean; doneMode?: boolean }
) {
  const beforeRemoveListeners = new Set<(e: any) => void>();
  const canGoBackValue = options?.canGoBack ?? true;
  const executedActions: any[] = [];
  const removingActionTypes = new Set([
    "GO_BACK",
    "POP",
    "POP_TO_TOP",
    "RESET",
    "REPLACE",
  ]);
  let bypassNextDispatchGuard = false;

  function triggerBeforeRemove(action: any = { type: "GO_BACK" }) {
    const preventDefault = jest.fn();
    beforeRemoveListeners.forEach((cb) => {
      cb({
        preventDefault,
        data: { action },
      });
    });
    return { preventDefault, action };
  }

  const mockNavigation: any = {
    navigate: jest.fn(),
    canGoBack: jest.fn(() => canGoBackValue),
    goBack: jest.fn(() => {
      const action = { type: "GO_BACK" };
      const { preventDefault } = triggerBeforeRemove(action);
      if (!preventDefault.mock.calls.length) {
        bypassNextDispatchGuard = true;
        mockNavigation.dispatch(action);
      }
    }),
    popToTop: jest.fn(),
    dispatch: jest.fn((action: any) => {
      if (bypassNextDispatchGuard) {
        bypassNextDispatchGuard = false;
        executedActions.push(action);
        return;
      }
      if (action && removingActionTypes.has(action.type)) {
        const { preventDefault } = triggerBeforeRemove(action);
        if (preventDefault.mock.calls.length) {
          return;
        }
      }
      executedActions.push(action);
    }),
    addListener: jest.fn((event: string, cb: (e: any) => void) => {
      if (event === "beforeRemove") {
        beforeRemoveListeners.add(cb);
      }
      return () => {
        beforeRemoveListeners.delete(cb);
      };
    }),
  };

  function emitBeforeRemove(action: any = { type: "GO_BACK" }) {
    let result!: { preventDefault: jest.Mock; action: any };
    act(() => {
      result = triggerBeforeRemove(action);
    });
    return result;
  }

  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <AlertProvider>
          <ToastProvider>
            <CreateLiftingWorkoutScreen
              navigation={mockNavigation}
              route={
                {
                  key: "CreateLiftingWorkout",
                  name: "CreateLiftingWorkout",
                  params: workout
                    ? { workout, isImportPreview, doneMode: options?.doneMode }
                    : options?.doneMode
                      ? { doneMode: options.doneMode }
                      : undefined,
                } as any
              }
            />
          </ToastProvider>
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation, emitBeforeRemove, executedActions };
}

function pressBackToAutoSave(getByTestId: (id: string) => any) {
  fireEvent.press(getByTestId("btn-back-create-lifting"));
}

function openKebabAndPressDelete(getByTestId: (id: string) => any) {
  fireEvent.press(getByTestId("btn-lifting-menu"));
  fireEvent.press(getByTestId("btn-delete-lifting-workout"));
}

describe("CreateLiftingWorkoutScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("shows validation alert if workout name is empty on silent auto-save back press", async () => {
    const { getByTestId, getByText, queryByTestId, mockNavigation } =
      renderScreen();

    fireEvent.changeText(getByTestId("lifting-workout-name-input"), "   ");
    pressBackToAutoSave(getByTestId);

    await waitFor(() => {
      expect(getByText("Missing Information")).toBeTruthy();
      expect(
        getByText("Please enter a name for your lifting workout.")
      ).toBeTruthy();
    });
    expect(queryByTestId("toast-banner")).toBeNull();
    expect(mockNavigation.dispatch).not.toHaveBeenCalled();
  });

  it("creates a manual lifting workout with multi-band stacking, flipped set headers, mode-toggle state preservation, and + Add Set inheritance", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const { getByTestId, getByText, queryByTestId, toJSON, mockNavigation } =
      renderScreen();

    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Upper Push A"
    );
    fireEvent.press(getByTestId("btn-add-lifting-exercise"));

    // Directly opens Exercise Details Bottom Sheet with 3 default sets (no chooser modal)
    expect(queryByTestId("add-exercise-chooser-sheet")).toBeNull();
    expect(getByTestId("exercise-details-sheet")).toBeTruthy();
    expect(getByTestId("exercise-details-set-reps-input-0")).toBeTruthy();
    expect(getByTestId("exercise-details-set-reps-input-1")).toBeTruthy();
    expect(getByTestId("exercise-details-set-reps-input-2")).toBeTruthy();

    // Remove sets 2 and 3 so we can verify + Add Set inheritance from scratch
    fireEvent.press(getByTestId("exercise-details-remove-set-btn-2"));
    fireEvent.press(getByTestId("exercise-details-remove-set-btn-1"));

    // Exercise-level "Used Fitness Band" toggle is removed
    expect(queryByTestId("band-toggle-0")).toBeNull();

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
      SetResistanceRowModule.SET_ROW_COL_MODE_WIDTH
    );
    expect(StyleSheet.flatten(headerColumns[4].props.style).width).toBe(
      SetResistanceRowModule.SET_ROW_COL_ACTION_WIDTH
    );

    fireEvent.changeText(
      getByTestId("exercise-details-name-input"),
      "Incline Dumbbell Press"
    );
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "60");
    fireEvent.changeText(getByTestId("exercise-details-set-reps-input-0"), "10");

    // Add a second set — inherits weight mode, 60 lbs, and 10 reps
    fireEvent.press(getByTestId("exercise-details-add-set-btn"));
    expect(getByTestId("exercise-details-set-weight-input-1").props.value).toBe("60");
    expect(getByTestId("exercise-details-set-reps-input-1").props.value).toBe("10");

    // Switch Set 2 to Band mode and stack orange + purple (then deselect default red)
    fireEvent.press(getByTestId("exercise-details-set-mode-toggle-1"));
    expect(queryByTestId("exercise-details-set-weight-input-1")).toBeNull();
    expect(
      within(getByTestId("exercise-details-set-mode-toggle-1")).getByTestId(
        "resistance-band-icon"
      )
    ).toBeTruthy();
    fireEvent.press(getByTestId("exercise-details-set-band-pill-1"));
    fireEvent.press(getByTestId("exercise-details-set-band-color-1-orange"));
    fireEvent.press(getByTestId("exercise-details-set-band-color-1-purple"));
    fireEvent.press(getByTestId("exercise-details-set-band-color-1-red"));
    fireEvent.changeText(getByTestId("exercise-details-set-reps-input-1"), "12");

    // Toggling Set 2 back to Weight restores previously typed "60", and back to Band restores ["orange", "purple"]
    fireEvent.press(getByTestId("exercise-details-set-mode-toggle-1"));
    expect(getByTestId("exercise-details-set-weight-input-1").props.value).toBe("60");
    fireEvent.press(getByTestId("exercise-details-set-mode-toggle-1"));
    expect(queryByTestId("exercise-details-set-weight-input-1")).toBeNull();

    // Add a third set — inherits Band mode, ["orange", "purple"], and 12 reps
    fireEvent.press(getByTestId("exercise-details-add-set-btn"));
    expect(queryByTestId("exercise-details-set-weight-input-2")).toBeNull();
    expect(getByTestId("exercise-details-set-reps-input-2").props.value).toBe("12");
    fireEvent.press(getByTestId("exercise-details-set-band-pill-2"));
    expect(
      getByTestId("exercise-details-set-band-color-2-orange").props.accessibilityState.selected
    ).toBe(true);
    expect(
      getByTestId("exercise-details-set-band-color-2-purple").props.accessibilityState.selected
    ).toBe(true);
    // Add yellow to Set 3 -> ["yellow", "orange", "purple"]
    fireEvent.press(getByTestId("exercise-details-set-band-color-2-yellow"));

    // Add exercise notes
    fireEvent.changeText(
      getByTestId("exercise-details-notes-input"),
      "30-degree bench incline"
    );

    // Confirm via upper-right checkmark
    fireEvent.press(getByTestId("exercise-details-done-btn"));
    expect(queryByTestId("exercise-details-sheet")).toBeNull();
    expect(getByTestId("exercise-card-name-0").props.children).toBe(
      "Incline Dumbbell Press"
    );

    pressBackToAutoSave(getByTestId);

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Upper Push A");
      expect(saved[0].exercises).toHaveLength(1);
      expect(saved[0].exercises[0].name).toBe("Incline Dumbbell Press");
      expect(saved[0].exercises[0].notes).toBe("30-degree bench incline");
      expect(saved[0].exercises[0].sets).toHaveLength(3);
      expect(saved[0].exercises[0].sets[0]).toMatchObject({
        weightLbs: 60,
        reps: 10,
        resistanceType: "weight",
      });
      expect(saved[0].exercises[0].sets[1]).toMatchObject({
        weightLbs: 0,
        reps: 12,
        resistanceType: "band",
        bandColor: "orange",
        bandColors: ["orange", "purple"],
      });
      expect(saved[0].exercises[0].sets[2]).toMatchObject({
        weightLbs: 0,
        reps: 12,
        resistanceType: "band",
        bandColor: "yellow",
        bandColors: ["yellow", "orange", "purple"],
      });
    });

    expect(getByText("Upper Push A saved.")).toBeTruthy();
    expect(logEventSpy).toHaveBeenCalledWith("lifting_workout_created", {
      mode: "create",
      is_ai_generated: false,
      exercise_count: 1,
      total_sets: 3,
    });
    expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
  });

  it("converts kg inputs to canonical lbs when user preference is kg", async () => {
    await setWeightUnitPreference("kg");
    const { getByTestId, getByText } = renderScreen();

    await waitFor(() => {
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();
    });

    fireEvent.changeText(getByTestId("lifting-workout-name-input"), "Metric Leg Day");
    fireEvent.press(getByTestId("btn-add-lifting-exercise"));

    await waitFor(() => {
      expect(getByText("Weight (kg)")).toBeTruthy();
    });

    fireEvent.changeText(getByTestId("exercise-details-name-input"), "Back Squat");
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "100");
    fireEvent.changeText(getByTestId("exercise-details-set-reps-input-0"), "5");
    fireEvent.press(getByTestId("exercise-details-done-btn"));

    pressBackToAutoSave(getByTestId);

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      // 100 kg = ~220.462 lbs
      expect(saved[0].exercises[0].sets[0].weightLbs).toBeCloseTo(220.462, 2);
    });
  });

  it("adds an exercise from the in-sheet Library picker while preserving existing sets and notes", async () => {
    const { getByTestId } = renderScreen();

    fireEvent.changeText(getByTestId("lifting-workout-name-input"), "Library Workout");
    fireEvent.press(getByTestId("btn-add-lifting-exercise"));

    // Pre-fill a set weight and notes before picking from Library
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "135");
    fireEvent.changeText(getByTestId("exercise-details-notes-input"), "Slow tempo");

    fireEvent.press(getByTestId("exercise-details-library-btn"));
    await waitFor(() => {
      expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
    });

    // Quick-add an exercise from the rendered library picker
    fireEvent.press(getByTestId("btn-quick-add-glute_bridge_pelvic_tilt"));

    await waitFor(() => {
      expect(getByTestId("exercise-details-name-input").props.value).toBe(
        "Glute Bridge with Pelvic Tilt"
      );
    });
    expect(getByTestId("exercise-details-set-weight-input-0").props.value).toBe("135");
    expect(getByTestId("exercise-details-notes-input").props.value).toBe("Slow tempo");

    fireEvent.press(getByTestId("exercise-details-done-btn"));
    expect(getByTestId("exercise-card-name-0").props.children).toBe(
      "Glute Bridge with Pelvic Tilt"
    );
  });

  it("edits an existing lifting workout and directly overwrites on Back -> Save without a Save as New prompt", async () => {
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

    const { getByTestId, getByText, queryByText, mockNavigation } =
      renderScreen(existing);

    expect(getByTestId("lifting-workout-name-input").props.value).toBe("Pull Day");
    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Pull Day Heavy"
    );
    fireEvent.press(getByTestId("exercise-card-0"));
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "155");
    fireEvent.press(getByTestId("exercise-details-done-btn"));

    pressBackToAutoSave(getByTestId);

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("lift_existing");
      expect(saved[0].name).toBe("Pull Day Heavy");
      expect(saved[0].exercises[0].sets[0].weightLbs).toBe(155);
    });
    expect(queryByText("Unsaved Changes")).toBeNull();
    expect(queryByText("Save Changes?")).toBeNull();
    expect(queryByText("Save as New")).toBeNull();
    expect(getByText("Pull Day Heavy saved.")).toBeTruthy();
    expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
  });

  it("renders edge-to-edge collapsible top header card with Edit-only kebab Delete menu, 2-line name input, removes Save footer and top-right +, and anchors the + FAB", () => {
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const existing: LiftingWorkout = {
      id: "lift_hdr",
      name: "Header Test",
      createdAt: 1000,
      updatedAt: 1000,
      exercises: [],
    };
    const editScreen = renderScreen(existing);
    const header = editScreen.getByTestId("lifting-editor-header");
    const headerStyle = StyleSheet.flatten(header.props.style);
    expect(headerStyle.backgroundColor).toBe(Colors.surface.card);
    expect(headerStyle.borderBottomLeftRadius).toBe(RADIUS.md);
    expect(headerStyle.borderBottomRightRadius).toBe(RADIUS.md);
    expect(headerStyle.elevation).toBe(SHADOWS.card.elevation);
    expect(headerStyle.paddingTop).toBe(Math.max(44, Spacing.md) + Spacing.sm);
    expect(headerStyle.paddingBottom).toBe(Spacing.md);

    const headerContent = within(header).getByTestId("lifting-header-content");
    const headerContentStyle = StyleSheet.flatten(headerContent.props.style);
    expect(headerContentStyle.paddingHorizontal).toBe(Spacing.screen);

    // Row 1: [Back] [Name] [Kebab] (no Workout Color trigger in Row 1)
    expect(within(headerContent).getByTestId("btn-back-create-lifting")).toBeTruthy();
    const nameInput = within(headerContent).getByTestId("lifting-workout-name-input");
    expect(nameInput.props.multiline).toBe(true);
    expect(nameInput.props.blurOnSubmit).toBe(true);
    expect(nameInput.props.returnKeyType).toBe("done");
    expect(within(headerContent).queryByTestId("workout-color-trigger")).toBeNull();

    const row1Children = headerContent.props.children.filter(Boolean);
    const backIdx = row1Children.findIndex(
      (child: any) => child?.props?.testID === "btn-back-create-lifting"
    );
    const nameFieldIdx = row1Children.findIndex(
      (child: any) => child?.props?.testID === "lifting-header-name-field"
    );
    const kebabIdx = row1Children.findIndex(
      (child: any) => child?.props?.triggerTestID === "btn-lifting-menu"
    );
    expect(backIdx).toBeGreaterThan(-1);
    expect(nameFieldIdx).toBeGreaterThan(backIdx);
    expect(kebabIdx).toBeGreaterThan(nameFieldIdx);

    // Row 2: indented under name field with "Color" label above 1x8 inline palette
    const bottomRow = within(header).getByTestId("lifting-header-bottom-row");
    const bottomRowStyle = StyleSheet.flatten(bottomRow.props.style);
    expect(bottomRowStyle.paddingLeft).toBe(
      Spacing.screen + TOUCH_TARGET.icon - 10 + Spacing.sm
    );
    expect(bottomRowStyle.paddingRight).toBe(Spacing.screen);

    const colorLabel = within(bottomRow).getByTestId("lifting-header-color-label");
    expect(colorLabel.props.children).toBe("Color");
    const colorLabelStyle = StyleSheet.flatten(colorLabel.props.style);
    expect(colorLabelStyle.fontSize).toBe(FontSize.xs);
    expect(colorLabelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(colorLabelStyle.color).toBe(Colors.textScale.secondary);

    const inlinePalette = within(bottomRow).getByTestId(
      "lifting-workout-color-palette"
    );
    expect(StyleSheet.flatten(inlinePalette.props.style).flexDirection).toBe(
      "row"
    );
    expect(within(inlinePalette).getByTestId("workout-color-option-none")).toBeTruthy();
    for (const hex of INTERVAL_COLOR_PALETTE) {
      expect(
        within(inlinePalette).getByTestId(`workout-color-option-${hex}`)
      ).toBeTruthy();
    }
    expect(within(header).queryByTestId("workout-color-trigger")).toBeNull();
    expect(within(header).queryByTestId("workout-color-tray")).toBeNull();

    // Done / newline in 2-line name input strips newlines and dismisses keyboard
    fireEvent.changeText(nameInput, "Upper Body\nHypertrophy");
    expect(editScreen.getByTestId("lifting-workout-name-input").props.value).toBe(
      "Upper Body Hypertrophy"
    );
    expect(dismissSpy).toHaveBeenCalledTimes(1);
    fireEvent(nameInput, "submitEditing");
    expect(dismissSpy).toHaveBeenCalledTimes(2);

    // Delete is hidden inside the Edit-mode kebab menu, not exposed directly in the header
    expect(within(header).queryByTestId("btn-delete-lifting-workout")).toBeNull();
    const menuBtn = within(header).getByTestId("btn-lifting-menu");
    expect(menuBtn.props.accessibilityRole).toBe("button");
    expect(within(menuBtn).getByTestId("icon-ellipsis-vertical")).toBeTruthy();

    fireEvent.press(menuBtn);
    expect(editScreen.getByTestId("lifting-kebab-menu")).toBeTruthy();
    expect(editScreen.getByTestId("btn-delete-lifting-workout")).toBeTruthy();
    fireEvent.press(editScreen.getByTestId("editor-kebab-menu-backdrop"));
    expect(editScreen.queryByTestId("lifting-kebab-menu")).toBeNull();

    expect(editScreen.queryByTestId("lifting-editor-footer")).toBeNull();
    expect(editScreen.queryByTestId("save-lifting-workout-btn")).toBeNull();
    expect(editScreen.queryByTestId("primary-button-surface")).toBeNull();
    expect(editScreen.queryByTestId("header-add-exercise-btn")).toBeNull();

    const expectedFabBottom = Math.max(34, Spacing.md) + Spacing.sm;
    const fabContainerStyle = StyleSheet.flatten(
      editScreen.getByTestId("lifting-add-exercise-fab-container").props.style
    );
    expect(fabContainerStyle.bottom).toBe(expectedFabBottom);
    const fabStyle = StyleSheet.flatten(
      editScreen.getByTestId("btn-add-lifting-exercise").props.style
    );
    expect(fabStyle).toMatchObject({
      width: 56,
      height: 56,
      borderRadius: RADIUS.md,
      backgroundColor: Colors.primary,
    });
    const listContentStyle = StyleSheet.flatten(
      editScreen.getByTestId("lifting-exercises-reorderable-list").props
        .contentContainerStyle
    );
    expect(listContentStyle.paddingBottom).toBe(
      expectedFabBottom + 56 + Spacing.md
    );
    editScreen.unmount();

    const createScreen = renderScreen();
    expect(createScreen.queryByTestId("btn-lifting-menu")).toBeNull();
    expect(createScreen.queryByTestId("btn-delete-lifting-workout")).toBeNull();
    expect(createScreen.queryByTestId("lifting-editor-footer")).toBeNull();
    expect(createScreen.queryByTestId("header-add-exercise-btn")).toBeNull();
    createScreen.unmount();

    const importScreen = renderScreen(
      { ...existing, id: "shared_lift_1", createdAt: 0 },
      true
    );
    expect(importScreen.queryByTestId("btn-lifting-menu")).toBeNull();
    expect(importScreen.queryByTestId("btn-delete-lifting-workout")).toBeNull();
    expect(importScreen.getByTestId("lifting-import-banner")).toBeTruthy();
    importScreen.unmount();
    dismissSpy.mockRestore();
  });

  it("deletes an existing lifting workout via kebab menu after confirmation, logs lifting_workout_deleted, and navigates via popToTop", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const existing: LiftingWorkout = {
      id: "lift_del_1",
      name: "Delete Me",
      createdAt: 1000,
      updatedAt: 1000,
      exercises: [
        {
          id: "ex_1",
          name: "Squat",
          sets: [{ id: "s1", reps: 5, weightLbs: 185, resistanceType: "weight" }],
        },
      ],
    };
    await saveLiftingWorkouts([existing]);

    const { getByTestId, getByText, mockNavigation } = renderScreen(existing);

    // Cancel keeps workout intact
    openKebabAndPressDelete(getByTestId);
    await waitFor(() => {
      expect(getByText("Delete Lifting Workout")).toBeTruthy();
      expect(getByText('Are you sure you want to delete "Delete Me"?')).toBeTruthy();
    });
    fireEvent.press(getByText("Cancel"));
    expect(await getLiftingWorkouts()).toHaveLength(1);
    expect(mockNavigation.popToTop).not.toHaveBeenCalled();

    // Confirm deletes workout and navigates cleanly
    openKebabAndPressDelete(getByTestId);
    await waitFor(() => expect(getByText("Delete")).toBeTruthy());
    fireEvent.press(getByText("Delete"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });
    expect(await getLiftingWorkouts()).toHaveLength(0);
    expect(logEventSpy).toHaveBeenCalledWith("lifting_workout_deleted", {
      count: 1,
    });
    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success
    );
  });

  it("collapses the top header card on downward scroll (> 8px) without dismissing keyboard, auto-closes the color tray, renders 2-line collapsed name with optional 10x10 color dot subhead and kebab menu, and expands on upward scroll or tap without auto-focus", async () => {
    let now = 1_000_000;
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const focusSpy = jest
      .spyOn(TextInput.prototype, "focus")
      .mockImplementation(jest.fn());
    try {
      const existing: LiftingWorkout = {
        id: "lift_collapse",
        name: "Upper Hypertrophy",
        color: "#F95738",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [],
      };
      const { getByTestId, queryByTestId } = renderScreen(existing);
      const list = getByTestId("lifting-exercises-reorderable-list");

      // Expanded header renders indented Row 2 with inline palette directly inside header card
      const headerCard = getByTestId("lifting-editor-header");
      const bottomRow = within(headerCard).getByTestId(
        "lifting-header-bottom-row"
      );
      expect(bottomRow).toBeTruthy();
      expect(bottomRow.props.onLayout).toBeUndefined();
      expect(
        within(bottomRow).getByTestId("lifting-header-bottom-row-content").props
          .onLayout
      ).toEqual(expect.any(Function));
      expect(StyleSheet.flatten(bottomRow.props.style).marginTop).toBe(
        Spacing.md
      );
      expect(StyleSheet.flatten(bottomRow.props.style).maxHeight).toBe(
        UNCLAMPED_HEADER_MAX_HEIGHT
      );
      expect(
        within(headerCard).getByTestId("lifting-workout-color-palette")
      ).toBeTruthy();
      expect(queryByTestId("workout-color-trigger")).toBeNull();
      expect(queryByTestId("workout-color-tray")).toBeNull();

      // Small downward scroll (<= 8px) stays expanded
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 8 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();
      expect(queryByTestId("lifting-header-collapsed-name")).toBeNull();
      expect(dismissSpy).not.toHaveBeenCalled();

      // Downward scroll past 8px collapses header, dismisses keyboard, closes color tray,
      // hides Row 2, and renders 10x10 color dot subhead under collapsed name
      expect(
        StyleSheet.flatten(getByTestId("lifting-header-bottom-row").props.style)
          .opacity
      ).toBe(1);
      expect(
        getByTestId("lifting-header-bottom-row").props.pointerEvents
      ).toBe("auto");
      expect(
        StyleSheet.flatten(
          getByTestId("lifting-header-collapsed-meta", {
            includeHiddenElements: true,
          }).props.style
        ).opacity
      ).toBe(0);

      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 24 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(dismissSpy).not.toHaveBeenCalled();
      expect(queryByTestId("lifting-workout-name-input")).toBeNull();
      expect(
        getByTestId("lifting-workout-name-input", {
          includeHiddenElements: true,
        }).props.editable
      ).toBe(false);
      const hiddenBottomRow = getByTestId("lifting-header-bottom-row", {
        includeHiddenElements: true,
      });
      expect(hiddenBottomRow.props.pointerEvents).toBe("none");
      const collapsedBottomRowStyle = StyleSheet.flatten(
        hiddenBottomRow.props.style
      );
      expect(collapsedBottomRowStyle.opacity).toBe(0);
      expect(collapsedBottomRowStyle.marginTop).toBe(0);
      expect(collapsedBottomRowStyle.maxHeight).toBe(0);
      expect(queryByTestId("lifting-workout-color-palette")).toBeNull();
      const collapsedName = getByTestId("lifting-header-collapsed-name");
      expect(collapsedName.props.children).toBe("Upper Hypertrophy");
      expect(collapsedName.props.numberOfLines).toBe(2);
      expect(collapsedName.props.ellipsizeMode).toBe("tail");
      const nameField = getByTestId("lifting-header-name-field");
      const titleContainer = within(nameField).getByTestId(
        "lifting-header-title-container"
      );
      const collapsedNameLayer = within(nameField).getByTestId(
        "lifting-header-collapsed-name-layer"
      );
      const inputLayer = within(nameField).getByTestId(
        "lifting-header-input-layer",
        { includeHiddenElements: true }
      );
      expect(inputLayer.props.onLayout).toEqual(expect.any(Function));
      expect(collapsedNameLayer.props.onLayout).toEqual(expect.any(Function));
      // Simulate 1-line input (40px) wrapping to 2-line bold collapsed title (56px)
      fireEvent(inputLayer, "layout", {
        nativeEvent: { layout: { height: 40 } },
      });
      fireEvent(collapsedNameLayer, "layout", {
        nativeEvent: { layout: { height: 56 } },
      });
      // Re-collapse/expand check: container reserves full 56px for 2-line collapsed title above color dot
      const collapsedMeta = within(nameField).getByTestId(
        "lifting-header-collapsed-meta"
      );
      expect(collapsedMeta.props.onLayout).toBeUndefined();
      expect(
        within(collapsedMeta).getByTestId(
          "lifting-header-collapsed-meta-content"
        ).props.onLayout
      ).toEqual(expect.any(Function));
      const collapsedMetaStyle = StyleSheet.flatten(collapsedMeta.props.style);
      expect(collapsedMetaStyle.opacity).toBe(1);
      expect(collapsedMetaStyle.marginTop).toBe(Spacing.xs);
      expect(collapsedMetaStyle.maxHeight).toBe(UNCLAMPED_HEADER_MAX_HEIGHT);
      const colorDot = within(collapsedMeta).getByTestId(
        "lifting-header-collapsed-color-dot"
      );
      const colorDotStyle = StyleSheet.flatten(colorDot.props.style);
      expect(colorDotStyle.width).toBe(10);
      expect(colorDotStyle.height).toBe(10);
      expect(colorDotStyle.borderRadius).toBe(RADIUS.full);
      expect(colorDotStyle.backgroundColor).toBe("#F95738");
      expect(getByTestId("btn-lifting-menu")).toBeTruthy();

      // Tap collapsed header expands without auto-focusing workout name input
      fireEvent.press(getByTestId("lifting-header-expand-trigger"));
      expect(StyleSheet.flatten(titleContainer.props.style).height).toBe(40);
      expect(getByTestId("lifting-workout-name-input").props.editable).toBe(
        true
      );
      const reexpandedBottomRowStyle = StyleSheet.flatten(
        getByTestId("lifting-header-bottom-row").props.style
      );
      expect(reexpandedBottomRowStyle.opacity).toBe(1);
      expect(reexpandedBottomRowStyle.maxHeight).toBe(
        UNCLAMPED_HEADER_MAX_HEIGHT
      );
      expect(
        getByTestId("lifting-header-bottom-row").props.pointerEvents
      ).toBe("auto");
      expect(queryByTestId("lifting-header-collapsed-name")).toBeNull();
      expect(focusSpy).not.toHaveBeenCalled();

      // Clear color to None inline, collapse again -> subhead & color dot are omitted,
      // and title container sizes cleanly to the measured 56px 2-line collapsed height
      fireEvent.press(getByTestId("workout-color-option-none"));
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 60 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(queryByTestId("lifting-workout-name-input")).toBeNull();
      expect(queryByTestId("lifting-header-collapsed-meta")).toBeNull();
      expect(queryByTestId("lifting-header-collapsed-color-dot")).toBeNull();
      expect(
        StyleSheet.flatten(
          getByTestId("lifting-header-title-container").props.style
        ).height
      ).toBe(56);

      // Expand via upward scroll
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 40 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();

      // Clear name, collapse -> shows muted placeholder, then scroll back to top (y=0) -> expands
      fireEvent.changeText(getByTestId("lifting-workout-name-input"), "");
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 70 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      const emptyCollapsed = getByTestId("lifting-header-collapsed-name");
      expect(emptyCollapsed.props.children).toBe("Upper Body Push");
      expect(StyleSheet.flatten(emptyCollapsed.props.style).color).toBe(
        Colors.textScale.muted
      );
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();
    } finally {
      dismissSpy.mockRestore();
      focusSpy.mockRestore();
      dateNowSpy.mockRestore();
    }
  });

  it("keeps the Weight Lifting header expanded on short lists and ignores layout-induced scroll bounce during collapse/expand transitions", () => {
    let now = 2_000_000;
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    try {
      const { getByTestId, queryByTestId } = renderScreen();
      const list = getByTestId("lifting-exercises-reorderable-list");

      // Short list (overflow = 50px) stays expanded
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 24 },
          contentSize: { width: 375, height: 550 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();
      expect(queryByTestId("lifting-header-collapsed-name")).toBeNull();

      // Long list collapses once and ignores immediate layout-induced bounce to 0
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 48 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-header-collapsed-name")).toBeTruthy();

      now += 50;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 560 },
        },
      });
      expect(getByTestId("lifting-header-collapsed-name")).toBeTruthy();
      expect(queryByTestId("lifting-workout-name-input")).toBeNull();
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("locks header expanded while renaming with keyboard open, dismisses keyboard on outside tap without collapsing, reconciles lockout scroll-top, and expands collapsed header without auto-focus", () => {
    jest.useFakeTimers();
    const listeners: Record<string, Array<(e?: any) => void>> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: any) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: () => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          },
        } as any;
      });
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const focusSpy = jest
      .spyOn(TextInput.prototype, "focus")
      .mockImplementation(jest.fn());

    try {
      const { getByTestId, queryByTestId } = renderScreen();
      const list = getByTestId("lifting-exercises-reorderable-list");
      const nameInput = getByTestId("lifting-workout-name-input");
      expect(list.props.keyboardDismissMode).toBe("none");

      // Focus title input and open keyboard -> scrolling up/down locks header expanded and never dismisses keyboard
      fireEvent(nameInput, "focus");
      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) => cb());
      });
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 120 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 40 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-workout-name-input").props.editable).toBe(true);
      expect(queryByTestId("lifting-header-collapsed-name")).toBeNull();
      expect(dismissSpy).not.toHaveBeenCalled();

      // Tapping outside title input on header dismisses keyboard cleanly and keeps header expanded
      fireEvent.press(getByTestId("lifting-header-expand-trigger"));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("lifting-workout-name-input").props.editable).toBe(true);
      fireEvent(nameInput, "blur");
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) => cb());
      });
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-workout-name-input").props.editable).toBe(true);

      // Legitimate downward scroll collapses header; y <= 0 during lockout reconciles after lockout expires
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 60 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-header-collapsed-name")).toBeTruthy();
      jest.advanceTimersByTime(50);
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 560 },
        },
      });
      expect(getByTestId("lifting-header-collapsed-name")).toBeTruthy();
      act(() => {
        jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
      });
      expect(getByTestId("lifting-workout-name-input").props.editable).toBe(true);

      // Collapse again, then tap collapsed header -> expands without auto-focusing title input
      act(() => {
        jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      });
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 80 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-header-collapsed-name")).toBeTruthy();
      fireEvent.press(getByTestId("lifting-header-expand-trigger"));
      expect(getByTestId("lifting-workout-name-input").props.editable).toBe(true);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      addListenerSpy.mockRestore();
      dismissSpy.mockRestore();
      focusSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("interpolates animated top card colors from design tokens to transparent when collapsed", () => {
    const { getByTestId } = renderScreen();
    const expandedStyle = StyleSheet.flatten(
      getByTestId("lifting-header-name-field").props.style
    );
    expect(expandedStyle.borderColor).toBe(Colors.borderInput);
    expect(expandedStyle.backgroundColor).toBe(Colors.surface.card);

    fireEvent.scroll(getByTestId("lifting-exercises-reorderable-list"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 24 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    const collapsedStyle = StyleSheet.flatten(
      getByTestId("lifting-header-name-field").props.style
    );
    expect(collapsedStyle.borderColor).toBe(Colors.transparent);
    expect(collapsedStyle.backgroundColor).toBe(Colors.transparent);
  });

  it("hydrates legacy exercise-level band sets into per-set Band mode when editing", async () => {
    const legacyWorkout: LiftingWorkout = {
      id: "lift_legacy_edit",
      name: "Band Mobility",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_band",
          name: "Band Pull-Apart",
          usedBand: true,
          bandColor: "blue",
          sets: [{ id: "s1", reps: 15, weightLbs: 0 }],
        },
      ],
    };

    const { getByTestId, queryByTestId, getByText } = renderScreen(legacyWorkout);

    expect(getByTestId("exercise-card-name-0").props.children).toBe(
      "Band Pull-Apart"
    );
    expect(getByTestId("exercise-card-summary-0").props.children).toBe(
      "1 × 15 • Blue Band"
    );

    fireEvent.press(getByTestId("exercise-card-0"));
    expect(queryByTestId("exercise-details-set-weight-input-0")).toBeNull();
    expect(getByTestId("exercise-details-set-band-pill-0")).toBeTruthy();
    expect(
      within(getByTestId("exercise-details-set-mode-toggle-0")).getByTestId(
        "resistance-band-icon"
      )
    ).toBeTruthy();
    expect(getByText("Blue")).toBeTruthy();
  });

  it("saves an edited AI-generated preview workout immediately without showing an Overwrite prompt", async () => {
    const generatedPreview: LiftingWorkout = {
      id: "lift_generated_unsaved",
      name: "Iron Goblin Gala",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      isAiGenerated: true,
      exercises: [
        {
          id: "ex_gen_1",
          name: "Goblet Squat",
          sets: [{ id: "set_gen_1", reps: 10, weightLbs: 45, resistanceType: "weight" }],
        },
      ],
    };

    const { getByTestId, queryByText, mockNavigation } = renderScreen(generatedPreview);

    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Iron Goblin Gala Custom"
    );
    pressBackToAutoSave(getByTestId);

    await waitFor(() => {
      expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    });
    expect(queryByText("Save Changes?")).toBeNull();

    const saved = await getLiftingWorkouts();
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe("lift_generated_unsaved");
    expect(saved[0].name).toBe("Iron Goblin Gala Custom");
  });

  describe("ergonomics and long-press reorder", () => {
    const twoExerciseWorkout: LiftingWorkout = {
      id: "lift_reorder",
      name: "Reorder Me",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_a",
          name: "Squat",
          sets: [{ id: "a1", reps: 5, weightLbs: 100, resistanceType: "weight" }],
        },
        {
          id: "ex_b",
          name: "Deadlift",
          sets: [{ id: "b1", reps: 5, weightLbs: 200, resistanceType: "weight" }],
        },
      ],
    };

    it("clips the scroll container and omits both top and bottom scroll shadow overlays even when scrolling", () => {
      const { getByTestId, queryByTestId } = renderScreen();
      const listContainerStyle = StyleSheet.flatten(
        getByTestId("lifting-editor-list-container").props.style
      );
      expect(listContainerStyle.overflow).toBe("hidden");

      expect(queryByTestId("lifting-editor-header-shadow")).toBeNull();
      expect(queryByTestId("lifting-editor-footer-shadow")).toBeNull();

      const list = getByTestId("lifting-exercises-reorderable-list");
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 120 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(queryByTestId("lifting-editor-header-shadow")).toBeNull();
      expect(queryByTestId("lifting-editor-footer-shadow")).toBeNull();
    });

    it("disables inner scrolling on multiline notes inputs in the sheet and keeps keyboard open on scroll", () => {
      const { getByTestId } = renderScreen(twoExerciseWorkout);
      const list = getByTestId("lifting-exercises-reorderable-list");
      expect(list.props.keyboardShouldPersistTaps).toBe("handled");
      expect(list.props.keyboardDismissMode).toBe("none");

      fireEvent.press(getByTestId("exercise-card-0"));
      expect(getByTestId("exercise-details-notes-input").props.scrollEnabled).toBe(
        false
      );
    });

    it("reorders exercise cards by long-pressing a card and persists the new order", async () => {
      await saveLiftingWorkouts([twoExerciseWorkout]);
      const { getByTestId, getByText, mockNavigation } = renderScreen(twoExerciseWorkout);

      for (let i = 0; i < 2; i++) {
        fireEvent(getByTestId(`reorderable-item-${i}`), "layout", {
          nativeEvent: { layout: { x: 0, y: i * 300, width: 343, height: 290 } },
        });
      }

      fireEvent(getByTestId("exercise-card-0"), "longPress");
      act(() => {
        fireGestureHandler(
          getByGestureTestId("lifting-exercises-reorderable-list-pan"),
          [
            { state: State.BEGAN, translationY: 0 },
            { state: State.ACTIVE, translationY: 0 },
            { translationY: 320 },
            { state: State.END, translationY: 320 },
          ]
        );
      });

      await waitFor(() =>
        expect(getByTestId("exercise-card-name-0").props.children).toBe("Deadlift")
      );
      expect(getByTestId("exercise-card-name-1").props.children).toBe("Squat");

      pressBackToAutoSave(getByTestId);
      await waitFor(() =>
        expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" })
      );

      const saved = await getLiftingWorkouts();
      expect(saved[0].exercises.map((e) => e.name)).toEqual(["Deadlift", "Squat"]);
    });

    it("renders a visible permanent drag-indicator grab bar on each exercise card that initiates drag immediately on pressIn", async () => {
      await saveLiftingWorkouts([twoExerciseWorkout]);
      const { getByTestId, getAllByTestId, mockNavigation } = renderScreen(twoExerciseWorkout);

      const handle0 = getByTestId("drag-handle-exercise-0");
      const handle1 = getByTestId("drag-handle-exercise-1");
      expect(handle0).toBeTruthy();
      expect(handle1).toBeTruthy();
      expect(handle0.props.accessibilityRole).toBe("button");
      expect(handle0.props.accessibilityLabel).toBe("Reorder Squat");
      expect(handle0.props.accessibilityHint).toBe("Press and drag to change order");
      expect(getAllByTestId("icon-drag-indicator")).toHaveLength(2);

      for (let i = 0; i < 2; i++) {
        fireEvent(getByTestId(`reorderable-item-${i}`), "layout", {
          nativeEvent: { layout: { x: 0, y: i * 300, width: 343, height: 290 } },
        });
      }

      // Immediate pressIn on grab bar initiates drag without waiting for longPress
      fireEvent(handle0, "pressIn");
      act(() => {
        fireGestureHandler(
          getByGestureTestId("lifting-exercises-reorderable-list-pan"),
          [
            { state: State.BEGAN, translationY: 0 },
            { state: State.ACTIVE, translationY: 0 },
            { translationY: 320 },
            { state: State.END, translationY: 320 },
          ]
        );
      });

      await waitFor(() =>
        expect(getByTestId("exercise-card-name-0").props.children).toBe("Deadlift")
      );
      expect(getByTestId("exercise-card-name-1").props.children).toBe("Squat");

      pressBackToAutoSave(getByTestId);
      await waitFor(() =>
        expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" })
      );

      const saved = await getLiftingWorkouts();
      expect(saved[0].exercises.map((e) => e.name)).toEqual(["Deadlift", "Squat"]);
    });

    it("renders closed summary cards with permanent left drag handle (>=44px touch target), compact summary, and no chevron", () => {
      const { getByTestId, queryByTestId } = renderScreen(twoExerciseWorkout);

      const card0 = getByTestId("exercise-card-0");
      expect(within(card0).getByTestId("exercise-card-name-0").props.children).toBe(
        "Squat"
      );
      expect(within(card0).getByTestId("exercise-card-summary-0").props.children).toBe(
        "1 × 5 • 100 lbs"
      );

      // No inline inputs or chevrons on closed cards
      expect(queryByTestId("exercise-name-input-0")).toBeNull();
      expect(queryByTestId("icon-chevron-down")).toBeNull();
      expect(queryByTestId("icon-chevron-up")).toBeNull();
      expect(queryByTestId("icon-chevron-forward")).toBeNull();

      const handle = within(card0).getByTestId("drag-handle-exercise-0");
      const handleStyle = StyleSheet.flatten(handle.props.style);
      const hitSlop = handle.props.hitSlop ?? {};
      const touchWidth =
        (typeof handleStyle.width === "number" ? handleStyle.width : 0) +
        (hitSlop.left ?? 0) +
        (hitSlop.right ?? 0);
      const touchHeight =
        (typeof handleStyle.height === "number" ? handleStyle.height : 0) +
        (hitSlop.top ?? 0) +
        (hitSlop.bottom ?? 0);
      expect(touchWidth).toBeGreaterThanOrEqual(44);
      expect(touchHeight).toBeGreaterThanOrEqual(44);
    });

    it("adjusts keyboard viewport on iOS and Android show/hide", () => {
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
        const iosView = renderScreen();
        act(() => {
          (listeners.keyboardWillShow ?? []).forEach((cb) =>
            cb({ endCoordinates: { height: 310, screenY: 534 } })
          );
        });
        expect(
          StyleSheet.flatten(
            iosView.getByTestId("create-lifting-keyboard-viewport").props.style
          )
        ).toMatchObject({ paddingBottom: 310 });
        act(() => {
          (listeners.keyboardWillHide ?? []).forEach((cb) =>
            cb({ endCoordinates: { height: 0, screenY: 844 } })
          );
        });
        expect(
          StyleSheet.flatten(
            iosView.getByTestId("create-lifting-keyboard-viewport").props.style
          ).paddingBottom ?? 0
        ).toBe(0);
        iosView.unmount();

        Object.defineProperty(Platform, "OS", {
          configurable: true,
          value: "android",
        });
        const androidView = renderScreen();
        act(() => {
          (listeners.keyboardDidShow ?? []).forEach((cb) =>
            cb({ endCoordinates: { height: 290, screenY: 554 } })
          );
        });
        expect(
          StyleSheet.flatten(
            androidView.getByTestId("create-lifting-keyboard-viewport").props
              .style
          )
        ).toMatchObject({ paddingBottom: 290 });
        androidView.unmount();
      } finally {
        Object.defineProperty(Platform, "OS", {
          configurable: true,
          value: originalOS,
        });
        addListenerSpy.mockRestore();
      }
    });
  });

  describe("silent auto-save on back press and background persistence", () => {
    it("allows navigating back immediately without saving or showing a toast when clean in create and edit modes", async () => {
      const createView = renderScreen();
      fireEvent.press(createView.getByTestId("btn-back-create-lifting"));
      expect(createView.mockNavigation.dispatch).toHaveBeenCalledWith({
        type: "GO_BACK",
      });
      expect(createView.queryByText("Unsaved Changes")).toBeNull();
      expect(createView.queryByTestId("toast-banner")).toBeNull();
      const createEvt = createView.emitBeforeRemove({ type: "GO_BACK" });
      expect(createEvt.preventDefault).not.toHaveBeenCalled();
      createView.unmount();

      const existing: LiftingWorkout = {
        id: "lift_clean",
        name: "Leg Day",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [
          {
            id: "ex_clean",
            name: "Squat",
            usedBand: false,
            sets: [{ id: "s1", reps: 5, weightLbs: 225 }],
          },
        ],
      };
      const editView = renderScreen(existing);
      fireEvent.press(editView.getByTestId("btn-back-create-lifting"));
      expect(editView.mockNavigation.dispatch).toHaveBeenCalledWith({
        type: "GO_BACK",
      });
      expect(editView.queryByTestId("toast-banner")).toBeNull();
      const editEvt = editView.emitBeforeRemove({ type: "POP" });
      expect(editEvt.preventDefault).not.toHaveBeenCalled();
      expect(editView.queryByText("Unsaved Changes")).toBeNull();
      editView.unmount();

      // Existing workout containing an exercise with 0 sets should also be clean
      const emptySetsWorkout: LiftingWorkout = {
        id: "lift_empty_sets",
        name: "Empty Set Day",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [
          {
            id: "ex_empty_sets",
            name: "Plank",
            usedBand: false,
            sets: [],
          },
        ],
      };
      const emptySetView = renderScreen(emptySetsWorkout);
      const emptySetEvt = emptySetView.emitBeforeRemove({ type: "GO_BACK" });
      expect(emptySetEvt.preventDefault).not.toHaveBeenCalled();
      expect(emptySetView.queryByText("Unsaved Changes")).toBeNull();
      expect(emptySetView.queryByTestId("toast-banner")).toBeNull();
    });

    it("auto-saves silently on system/hardware back without an unsaved-changes modal, overwrites the existing workout, and shows the saved toast", async () => {
      const existing: LiftingWorkout = {
        id: "lift_direct_overwrite",
        name: "Pull Base",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [
          {
            id: "ex1",
            name: "Barbell Row",
            usedBand: false,
            sets: [{ id: "s1", reps: 8, weightLbs: 135 }],
          },
        ],
      };
      await saveLiftingWorkouts([existing]);

      const {
        getByTestId,
        getByText,
        queryByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderScreen(existing);

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Pull Base Updated"
      );

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);
      expect(queryByText("Unsaved Changes")).toBeNull();

      await waitFor(() => {
        expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      });
      expect(queryByText("Save Changes?")).toBeNull();
      expect(getByText("Pull Base Updated saved.")).toBeTruthy();

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("lift_direct_overwrite");
      expect(saved[0].name).toBe("Pull Base Updated");
    });

    it("shows validation alert with Discard + OK when auto-save on back fails validation, staying on OK and exiting without saving on Discard", async () => {
      const {
        getByTestId,
        getByText,
        queryByText,
        queryByTestId,
        mockNavigation,
        emitBeforeRemove,
      } = renderScreen();

      // Dirty with a name but no exercises -> validation error
      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Empty Exercises"
      );

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
        expect(getByText("Missing Information")).toBeTruthy();
        expect(
          getByText("Please add at least one exercise with a name.")
        ).toBeTruthy();
        expect(getByText("Discard")).toBeTruthy();
        expect(getByText("OK")).toBeTruthy();
      });
      expect(queryByTestId("toast-banner")).toBeNull();
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();
      expect(mockNavigation.popToTop).not.toHaveBeenCalled();

      // Tapping OK dismisses the alert and keeps the draft intact on screen
      fireEvent.press(getByText("OK"));
      await waitFor(() => {
        expect(queryByText("Missing Information") === null).toBe(true);
      });
      expect(getByTestId("lifting-workout-name-input").props.value).toBe(
        "Empty Exercises"
      );
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();

      // Pressing Back again and tapping Discard exits without creating a workout
      emitBeforeRemove(action);
      await waitFor(() => {
        expect(getByText("Discard")).toBeTruthy();
      });
      fireEvent.press(getByText("Discard"));

      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      expect(await getLiftingWorkouts()).toHaveLength(0);
    });

    it("discards invalid edits in edit mode on Back without modifying the previously saved Weight Lifting Workout", async () => {
      const existingWorkout: LiftingWorkout = {
        id: "lift_keep_intact",
        name: "Original Push",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [
          {
            id: "ex_1",
            name: "Bench Press",
            usedBand: false,
            sets: [{ id: "s_1", reps: 8, weightLbs: 135 }],
          },
        ],
      };
      await saveLiftingWorkouts([existingWorkout]);

      const {
        getByTestId,
        getByText,
        queryByTestId,
        mockNavigation,
        emitBeforeRemove,
      } = renderScreen(existingWorkout);

      // Clear workout name so the draft becomes invalid
      fireEvent.changeText(getByTestId("lifting-workout-name-input"), "   ");

      const action = { type: "GO_BACK" };
      emitBeforeRemove(action);

      await waitFor(() => {
        expect(
          getByText("Please enter a name for your lifting workout.")
        ).toBeTruthy();
        expect(getByText("Discard")).toBeTruthy();
      });

      fireEvent.press(getByText("Discard"));

      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      expect(queryByTestId("toast-banner")).toBeNull();
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Original Push");
      expect(saved[0].exercises).toHaveLength(1);
    });

    it("auto-saves valid unsaved changes on AppState background/inactive without creating duplicate Weight Lifting Workouts on subsequent saves or back press", async () => {
      const appStateListeners: ((state: any) => void)[] = [];
      const appStateSpy = jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation((event: any, cb: any) => {
          if (event === "change") {
            appStateListeners.push(cb);
          }
          return {
            remove: jest.fn(() => {
              const idx = appStateListeners.indexOf(cb);
              if (idx >= 0) appStateListeners.splice(idx, 1);
            }),
          } as any;
        });

      try {
        const { getByTestId, queryByTestId, mockNavigation } = renderScreen();

        // Invalid draft (name only, 0 exercises) -> backgrounding does not save or show alert/toast
        fireEvent.changeText(
          getByTestId("lifting-workout-name-input"),
          "Incomplete Lift"
        );
        await act(async () => {
          appStateListeners.forEach((cb) => cb("background"));
        });
        expect(await getLiftingWorkouts()).toHaveLength(0);
        expect(queryByTestId("toast-banner")).toBeNull();

        // Add an exercise -> valid draft -> backgrounding saves silently (no toast)
        fireEvent.press(getByTestId("btn-add-lifting-exercise"));
        fireEvent.changeText(
          getByTestId("exercise-details-name-input"),
          "Bench Press"
        );
        fireEvent.press(getByTestId("exercise-details-done-btn"));

        await act(async () => {
          appStateListeners.forEach((cb) => cb("background"));
        });

        await waitFor(async () => {
          const stored = await getLiftingWorkouts();
          expect(stored).toHaveLength(1);
          expect(stored[0].name).toBe("Incomplete Lift");
        });
        expect(queryByTestId("toast-banner")).toBeNull();

        const [{ id: persistedId }] = await getLiftingWorkouts();

        // Further edit + inactive -> overwrites same record without duplicating
        fireEvent.changeText(
          getByTestId("lifting-workout-name-input"),
          "Complete Lift"
        );
        await act(async () => {
          appStateListeners.forEach((cb) => cb("inactive"));
        });

        await waitFor(async () => {
          const stored = await getLiftingWorkouts();
          expect(stored).toHaveLength(1);
          expect(stored[0].id).toBe(persistedId);
          expect(stored[0].name).toBe("Complete Lift");
        });

        // Pressing Back with no further edits exits silently without duplicating or showing toast
        fireEvent.press(getByTestId("btn-back-create-lifting"));
        expect(mockNavigation.dispatch).toHaveBeenCalledWith({
          type: "GO_BACK",
        });
        expect(queryByTestId("toast-banner")).toBeNull();
        expect(await getLiftingWorkouts()).toHaveLength(1);
      } finally {
        appStateSpy.mockRestore();
      }
    });
  });

  describe("shared Weight Lifting Workout import preview", () => {
    it("renders import preview banner beneath the top header card and auto-saves unmodified import on back press with a saved toast", async () => {
      const existing: LiftingWorkout = {
        id: "lift_existing_1",
        name: "Shared Push Day",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_existing",
            name: "Incline Press",
            sets: [{ id: "s_ex", reps: 10, weightLbs: 135, resistanceType: "weight" }],
          },
        ],
      };
      await saveLiftingWorkouts([existing]);

      const importedWorkout: LiftingWorkout = {
        id: "shared_lift_abc",
        name: "Shared Push Day",
        createdAt: 0,
        updatedAt: 0,
        exercises: [
          {
            id: "lex_imp_1",
            name: "Bench Press",
            notes: "Control the eccentric",
            sets: [{ id: "lset_imp_1", reps: 8, weightLbs: 185, resistanceType: "weight" }],
          },
        ],
      };

      const { getByTestId, getByText, queryByText, executedActions } = renderScreen(
        importedWorkout,
        true,
        { canGoBack: false }
      );

      expect(getByTestId("lifting-import-banner")).toBeTruthy();
      expect(getByText("Review & Import Shared Workout")).toBeTruthy();
      expect(getByTestId("lifting-workout-name-input").props.value).toBe(
        "Shared Push Day"
      );
      expect(getByTestId("exercise-card-name-0").props.children).toBe("Bench Press");
      expect(getByTestId("exercise-card-summary-0").props.children).toBe(
        "1 × 8 • 185 lbs"
      );

      pressBackToAutoSave(getByTestId);
      expect(queryByText("Unsaved Changes")).toBeNull();

      await waitFor(() => {
        expect(executedActions).toEqual([
          {
            type: "RESET",
            payload: { index: 0, routes: [{ name: "Root" }] },
          },
        ]);
      });
      expect(queryByText("Save Changes?")).toBeNull();
      expect(getByText("Shared Push Day saved.")).toBeTruthy();

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(2);
      const original = saved.find((w) => w.id === "lift_existing_1");
      const newlyImported = saved.find((w) => w.id !== "lift_existing_1");
      expect(original?.exercises[0].name).toBe("Incline Press");
      expect(newlyImported).toBeDefined();
      expect(newlyImported!.id).not.toBe("shared_lift_abc");
      expect(newlyImported!.name).toBe("Shared Push Day");
      expect(newlyImported!.exercises[0].name).toBe("Bench Press");
      expect(newlyImported!.createdAt).toBeGreaterThan(0);
    });
  });

  describe("set-row polish, corner radii, and header alignment", () => {
    it("uses 16px corners on set-row controls, centers headers and input values, and aligns Add Set cleanly", () => {
      const { getByTestId, getByText } = renderScreen();
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));

      // Centered column headers
      for (const label of ["Set", "Reps", "Weight (lbs)"]) {
        const headerStyle = StyleSheet.flatten(getByText(label).props.style);
        expect(headerStyle.textAlign).toBe("center");
      }

      // 16px corner radius and centered values on reps & weight inputs
      for (const id of [
        "exercise-details-set-reps-input-0",
        "exercise-details-set-weight-input-0",
      ]) {
        const inputStyle = StyleSheet.flatten(getByTestId(id).props.style);
        expect(inputStyle.borderRadius).toBe(16);
        expect(inputStyle.textAlign).toBe("center");
        expect(inputStyle.textAlignVertical).toBe("center");
        expect(inputStyle.includeFontPadding).toBe(false);
        expect(inputStyle.paddingHorizontal).toBe(Spacing.sm);
      }

      // 16px corner radius on resistance mode toggle
      const modeToggle = getByTestId("exercise-details-set-mode-toggle-0");
      expect(StyleSheet.flatten(modeToggle.props.style).borderRadius).toBe(16);

      // 16px corner radius on band pill when toggled to band mode
      fireEvent.press(modeToggle);
      const bandPill = getByTestId("exercise-details-set-band-pill-0");
      expect(StyleSheet.flatten(bandPill.props.style).borderRadius).toBe(16);

      // 16px corner radius, consistent touch-target height, and balanced alignment on Add Set
      const addSetStyle = StyleSheet.flatten(
        getByTestId("exercise-details-add-set-btn").props.style
      );
      expect(addSetStyle.borderRadius).toBe(16);
      expect(addSetStyle.minHeight).toBeGreaterThanOrEqual(44);
      expect(addSetStyle.alignSelf).toBe("stretch");
    });

    it("deletes an exercise immediately from the Exercise Details Bottom Sheet bottom-left Delete button and closes the sheet", () => {
      const existing: LiftingWorkout = {
        id: "lift_polish_1",
        name: "Polish Workout",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_1",
            name: "Bench Press",
            notes: "Pause at chest",
            sets: [{ id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" }],
          },
        ],
      };
      const { getByTestId, queryByTestId } = renderScreen(existing);

      fireEvent.press(getByTestId("exercise-card-0"));
      const removeBtn = getByTestId("exercise-details-delete-btn");
      const removeBtnStyle = StyleSheet.flatten(removeBtn.props.style);
      expect(removeBtnStyle.width).toBe(TOUCH_TARGET.icon);
      expect(removeBtnStyle.height).toBe(TOUCH_TARGET.icon);
      expect(removeBtnStyle.borderRadius).toBe(RADIUS.md);
      expect(removeBtnStyle.borderWidth).toBe(1);
      expect(removeBtnStyle.borderColor).toBe(Colors.destructive);
      expect(removeBtnStyle.backgroundColor).toBe(Colors.destructiveSurface);

      const trashIcon = within(removeBtn).getByTestId("icon-trash-outline");
      expect(trashIcon.props.size).toBe(22);

      fireEvent.press(removeBtn);
      expect(queryByTestId("exercise-details-sheet")).toBeNull();
      expect(getByTestId("empty-exercises-card")).toBeTruthy();
    });
  });

  describe("Inline Workout Color palette", () => {
    it("selects a color directly in one tap from the inline palette and persists color on save", async () => {
      const { getByTestId, queryByTestId, mockNavigation } = renderScreen();

      expect(queryByTestId("workout-color-trigger")).toBeNull();
      expect(queryByTestId("workout-color-tray")).toBeNull();
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });

      fireEvent.press(getByTestId("workout-color-option-#F95738"));
      expect(
        getByTestId("workout-color-option-#F95738").props.accessibilityState
      ).toEqual({ selected: true });
      expect(
        within(getByTestId("workout-color-option-#F95738")).getByTestId(
          "icon-checkmark"
        )
      ).toBeTruthy();

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Orange Push"
      );
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));
      fireEvent.changeText(getByTestId("exercise-details-name-input"), "Bench Press");
      fireEvent.press(getByTestId("exercise-details-done-btn"));

      pressBackToAutoSave(getByTestId);
      await waitFor(() =>
        expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" })
      );

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Orange Push");
      expect(saved[0].color).toBe("#F95738");
    });

    it("loads existing normalized color in edit mode, detects unsaved color changes, and clears color when None is saved", async () => {
      const existing: LiftingWorkout = {
        id: "lift_color_1",
        name: "Green Pull",
        color: "#1acc6c",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "lex_1",
            name: "Pull-Up",
            sets: [{ id: "set_1", weightKg: 0, reps: 10 }],
          },
        ],
      };
      await saveLiftingWorkouts([existing]);

      const {
        getByTestId,
        getByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderScreen(existing);

      expect(
        getByTestId("workout-color-option-#1ACC6C").props.accessibilityState
      ).toEqual({ selected: true });
      expect(
        within(getByTestId("workout-color-option-#1ACC6C")).getByTestId(
          "icon-checkmark"
        )
      ).toBeTruthy();

      // Changing to None inline marks draft dirty and auto-saves silently on back
      fireEvent.press(getByTestId("workout-color-option-none"));
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });

      const evt = emitBeforeRemove({ type: "GO_BACK" });
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      await waitFor(() => expect(mockNavigation.dispatch).toHaveBeenCalled());
      expect(getByText("Green Pull saved.")).toBeTruthy();

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].color).toBeUndefined();
    });

    it("normalizes off-palette color on edit load to None", () => {
      const offPaletteWorkout: LiftingWorkout = {
        id: "lift_off_palette",
        name: "Legacy Lifting",
        color: "#ABCDEF",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "lex_1",
            name: "Squat",
            sets: [{ id: "set_1", weightKg: 60, reps: 5 }],
          },
        ],
      };

      const { getByTestId } = renderScreen(offPaletteWorkout);
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });
    });

    it("renders the inline Workout Color palette borderlessly directly on the header card", () => {
      const { getByTestId } = renderScreen();
      const paletteStyle = StyleSheet.flatten(
        getByTestId("lifting-workout-color-palette").props.style
      );
      expect(paletteStyle.backgroundColor).toBeUndefined();
      expect(paletteStyle.borderWidth).toBeUndefined();
    });
  });

  describe("Add Exercise FAB and single-overlay bottom sheet", () => {
    it("removes the top-right header + button and renders a bottom-right 56x56 primary + FAB", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      expect(queryByTestId("btn-add-from-library")).toBeNull();
      expect(queryByTestId("btn-add-custom-exercise")).toBeNull();
      expect(queryByTestId("header-add-exercise-btn")).toBeNull();

      const addFab = getByTestId("btn-add-lifting-exercise");
      expect(addFab.props.accessibilityRole).toBe("button");
      expect(addFab.props.accessibilityLabel).toBe("Add Exercise");
      const btnStyle = StyleSheet.flatten(addFab.props.style);
      expect(btnStyle.width).toBe(56);
      expect(btnStyle.height).toBe(56);
      expect(btnStyle.borderRadius).toBe(RADIUS.md);
      expect(btnStyle.backgroundColor).toBe(Colors.primary);
    });

    it("opens a blank Exercise Details Bottom Sheet with 3 default sets from + FAB and empty-state card, and supports in-sheet Library drill-down with hardware back", () => {
      const backListeners: (() => boolean)[] = [];
      const backSpy = jest
        .spyOn(BackHandler, "addEventListener")
        .mockImplementation((_eventName, handler) => {
          backListeners.push(handler as () => boolean);
          return {
            remove: jest.fn(() => {
              const idx = backListeners.indexOf(handler as () => boolean);
              if (idx >= 0) backListeners.splice(idx, 1);
            }),
          } as unknown as ReturnType<typeof BackHandler.addEventListener>;
        });

      const fireHardwareBack = () => {
        for (let i = backListeners.length - 1; i >= 0; i--) {
          if (backListeners[i]()) break;
        }
      };

      try {
        const { getByTestId, getAllByTestId, queryByTestId, getByText } =
          renderScreen();

        // Tapping empty-state card opens blank Exercise Details sheet directly (3 default sets, no chooser)
        const emptyCard = getByTestId("empty-exercises-card");
        expect(emptyCard.props.accessibilityRole).toBe("button");
        fireEvent.press(emptyCard);

        expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);
        expect(queryByTestId("add-exercise-chooser-sheet")).toBeNull();
        expect(getByTestId("exercise-details-sheet")).toBeTruthy();
        expect(getByText("Exercise Details")).toBeTruthy();
        expect(getByTestId("exercise-details-set-reps-input-0").props.value).toBe("10");
        expect(getByTestId("exercise-details-set-reps-input-1").props.value).toBe("10");
        expect(getByTestId("exercise-details-set-reps-input-2").props.value).toBe("10");

        // Transition in-place to Exercise Library picker inside the same single sheet
        fireEvent.press(getByTestId("exercise-details-library-btn"));
        expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);
        expect(queryByTestId("exercise-details-sheet")).toBeNull();
        expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();

        // Hardware back in library returns to Exercise Details form
        act(() => {
          fireHardwareBack();
        });
        expect(getByTestId("exercise-details-sheet")).toBeTruthy();

        // Hardware back with blank name on new exercise discards silently and closes
        act(() => {
          fireHardwareBack();
        });
        expect(queryByTestId("exercise-details-sheet")).toBeNull();
        expect(getByTestId("empty-exercises-card")).toBeTruthy();
      } finally {
        backSpy.mockRestore();
      }
    });

    it("duplicates an exercise from the sheet with ' (Copy)', fresh IDs, inserted immediately after, and switches the open sheet to the copy", async () => {
      const existing: LiftingWorkout = {
        id: "lift_dup_1",
        name: "Dup Workout",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [
          {
            id: "ex_1",
            name: "Bench Press",
            notes: "Arch back",
            sets: [{ id: "s1", reps: 8, weightLbs: 185, resistanceType: "weight" }],
          },
          {
            id: "ex_2",
            name: "Overhead Press",
            sets: [{ id: "s2", reps: 10, weightLbs: 95, resistanceType: "weight" }],
          },
        ],
      };
      await saveLiftingWorkouts([existing]);

      const { getByTestId } = renderScreen(existing);

      // Open Bench Press (index 0) and tap Duplicate
      fireEvent.press(getByTestId("exercise-card-0"));
      fireEvent.press(getByTestId("exercise-details-duplicate-btn"));

      // Sheet stays open and switches to "Bench Press (Copy)"
      expect(getByTestId("exercise-details-sheet")).toBeTruthy();
      expect(getByTestId("exercise-details-name-input").props.value).toBe(
        "Bench Press (Copy)"
      );
      expect(getByTestId("exercise-details-notes-input").props.value).toBe(
        "Arch back"
      );

      // Close sheet and verify order: Bench Press, Bench Press (Copy), Overhead Press
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe("Bench Press");
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Bench Press (Copy)"
      );
      expect(getByTestId("exercise-card-name-2").props.children).toBe(
        "Overhead Press"
      );

      // Save and verify fresh IDs for both exercise and sets
      pressBackToAutoSave(getByTestId);
      await waitFor(async () => {
        const saved = await getLiftingWorkouts();
        expect(saved[0].exercises).toHaveLength(3);
        const orig = saved[0].exercises[0];
        const copy = saved[0].exercises[1];
        expect(copy.id).not.toBe(orig.id);
        expect(copy.sets[0].id).not.toBe(orig.sets[0].id);
        expect(copy.name).toBe("Bench Press (Copy)");
      });
    });

    it("commits a new exercise when duplicating from a new blank sheet and reverts cleared existing exercise name on backdrop tap", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      // New exercise: enter name and press Duplicate -> commits both original and copy
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));
      fireEvent.changeText(getByTestId("exercise-details-name-input"), "Pull-Up");
      fireEvent.press(getByTestId("exercise-details-duplicate-btn"));
      expect(getByTestId("exercise-details-name-input").props.value).toBe(
        "Pull-Up (Copy)"
      );
      fireEvent.press(getByTestId("exercise-details-done-btn"));

      expect(getByTestId("exercise-card-name-0").props.children).toBe("Pull-Up");
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Pull-Up (Copy)"
      );

      // Reopen existing exercise, clear name, tap checkmark -> inline error; tap backdrop -> reverts to "Pull-Up"
      fireEvent.press(getByTestId("exercise-card-0"));
      fireEvent.changeText(getByTestId("exercise-details-name-input"), "   ");
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-details-name-error")).toBeTruthy();

      fireEvent.press(getByTestId("bottom-sheet-backdrop"));
      expect(queryByTestId("exercise-details-sheet")).toBeNull();
      expect(getByTestId("exercise-card-name-0").props.children).toBe("Pull-Up");
    });

    it("shows a 44x44 floating Undo button left of the + FAB only after edits and steps back one change at a time across name, color, add, edit, reorder, and delete", async () => {
      const { getByTestId, queryByTestId } = renderScreen();

      // Hidden initially when no edits have been made
      expect(queryByTestId("btn-undo-lifting")).toBeNull();

      // Edit 1: change name
      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Lower Strength"
      );
      const undoBtn = getByTestId("btn-undo-lifting");
      expect(undoBtn).toBeTruthy();
      expect(StyleSheet.flatten(undoBtn.props.style)).toMatchObject({
        width: 44,
        height: 44,
        shadowColor: "#000000",
        elevation: 6,
      });
      expect(
        StyleSheet.flatten(getByTestId("btn-add-lifting-exercise").props.style)
      ).toMatchObject({
        shadowColor: "#000000",
        elevation: 6,
      });
      const fabRow = getByTestId("lifting-add-exercise-fab-container");
      const fabRowStyle = StyleSheet.flatten(fabRow.props.style);
      expect(fabRowStyle.flexDirection).toBe("row");
      const childTestIds = fabRow.children
        .map((c: any) => c?.props?.testID)
        .filter(Boolean);
      expect(childTestIds).toEqual([
        "btn-undo-lifting",
        "btn-add-lifting-exercise",
      ]);

      // Edit 2: select Workout Color inline
      fireEvent.press(getByTestId("workout-color-option-#F95738"));
      expect(
        getByTestId("workout-color-option-#F95738").props.accessibilityState
      ).toEqual({ selected: true });

      // Edit 3: add Exercise 1 ("Squat")
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));
      fireEvent.changeText(getByTestId("exercise-details-name-input"), "Squat");
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe("Squat");

      // Edit 4: add Exercise 2 ("Deadlift")
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));
      fireEvent.changeText(
        getByTestId("exercise-details-name-input"),
        "Deadlift"
      );
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Deadlift"
      );

      // Edit 5: edit "Squat" -> "Back Squat"
      fireEvent.press(getByTestId("exercise-card-0"));
      fireEvent.changeText(
        getByTestId("exercise-details-name-input"),
        "Back Squat"
      );
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe(
        "Back Squat"
      );

      // Edit 6: reorder ("Back Squat" dragged below "Deadlift")
      for (let i = 0; i < 2; i++) {
        fireEvent(getByTestId(`reorderable-item-${i}`), "layout", {
          nativeEvent: { layout: { x: 0, y: i * 300, width: 343, height: 290 } },
        });
      }
      fireEvent(getByTestId("drag-handle-exercise-0"), "pressIn");
      act(() => {
        fireGestureHandler(
          getByGestureTestId("lifting-exercises-reorderable-list-pan"),
          [
            { state: State.BEGAN, translationY: 0 },
            { state: State.ACTIVE, translationY: 0 },
            { translationY: 320 },
            { state: State.END, translationY: 320 },
          ]
        );
      });
      await waitFor(() =>
        expect(getByTestId("exercise-card-name-0").props.children).toBe(
          "Deadlift"
        )
      );
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Back Squat"
      );

      // Edit 7: delete "Deadlift" from sheet
      fireEvent.press(getByTestId("exercise-card-0"));
      fireEvent.press(getByTestId("exercise-details-delete-btn"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe(
        "Back Squat"
      );
      expect(queryByTestId("exercise-card-1")).toBeNull();

      // Undo 1 -> restores deleted "Deadlift" in reordered position
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe(
        "Deadlift"
      );
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Back Squat"
      );
      expect(getByTestId("toast-message").props.children).toBe("Delete undone");

      // Undo 2 -> reverts reorder
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe(
        "Back Squat"
      );
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Deadlift"
      );
      expect(getByTestId("toast-message").props.children).toBe("Move undone");

      // Undo 3 -> reverts edit ("Back Squat" -> "Squat")
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe("Squat");
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Deadlift"
      );
      expect(getByTestId("toast-message").props.children).toBe("Edit undone");

      // Undo 4 -> removes "Deadlift"
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(getByTestId("exercise-card-name-0").props.children).toBe("Squat");
      expect(queryByTestId("exercise-card-1")).toBeNull();
      expect(getByTestId("toast-message").props.children).toBe("Add undone");

      // Undo 5 -> removes "Squat"
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(getByTestId("empty-exercises-card")).toBeTruthy();
      expect(getByTestId("toast-message").props.children).toBe("Add undone");

      // Undo 6 -> reverts Workout Color back to None
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(
        getByTestId("workout-color-option-none").props.accessibilityState
      ).toEqual({ selected: true });
      expect(getByTestId("lifting-workout-name-input").props.value).toBe(
        "Lower Strength"
      );
      expect(getByTestId("toast-message").props.children).toBe(
        "Color selection undone"
      );

      // Undo 7 -> reverts name back to "" and hides Undo button
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(getByTestId("lifting-workout-name-input").props.value).toBe("");
      expect(getByTestId("toast-message").props.children).toBe(
        "Name change undone"
      );
      expect(queryByTestId("btn-undo-lifting")).toBeNull();
    });

    it("shows Duplicate undone toast when undoing an exercise duplication", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      // Add an exercise first
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));
      fireEvent.changeText(
        getByTestId("exercise-details-name-input"),
        "Bench Press"
      );
      fireEvent.press(getByTestId("exercise-details-done-btn"));

      // Duplicate it from the sheet
      fireEvent.press(getByTestId("exercise-card-0"));
      fireEvent.press(getByTestId("exercise-details-duplicate-btn"));
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-card-name-1").props.children).toBe(
        "Bench Press (Copy)"
      );

      // Undo duplication
      fireEvent.press(getByTestId("btn-undo-lifting"));
      expect(queryByTestId("exercise-card-1")).toBeNull();
      expect(getByTestId("toast-message").props.children).toBe(
        "Duplicate undone"
      );
    });

    it("opens the Exercise Details Bottom Sheet with dynamic sizing, direct BottomSheetScrollView, and header inside scroll content", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      fireEvent.press(getByTestId("btn-add-lifting-exercise"));

      const modal = getByTestId("bottom-sheet-modal");
      expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
      expect(modal.props.sheetProps.snapPoints).toBeUndefined();
      expect(queryByTestId("bottom-sheet-content")).toBeNull();

      const scrollView = getByTestId("exercise-details-scroll");
      expect(scrollView.type).toBe("RCTScrollView");
      expect(within(scrollView).getByTestId("exercise-details-header")).toBeTruthy();
    });
  });

  it("matches Timer Interval card padding and tightens title-to-summary spacing on Exercise summary cards", () => {
    const workout: LiftingWorkout = {
      id: "lift_card_padding",
      name: "Upper Push",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_1",
          name: "Incline Dumbbell Press",
          sets: [
            { id: "s1", reps: 10, weightLbs: 60, resistanceType: "weight" },
            { id: "s2", reps: 10, weightLbs: 60, resistanceType: "weight" },
            { id: "s3", reps: 10, weightLbs: 60, resistanceType: "weight" },
          ],
        },
      ],
    };

    const { getByTestId } = renderScreen(workout);

    const cardNode = getByTestId("exercise-card-0");
    const rawCardStyle =
      typeof cardNode.props.style === "function"
        ? cardNode.props.style({ pressed: false })
        : cardNode.props.style;
    const cardStyle = StyleSheet.flatten(rawCardStyle);

    expect(cardStyle.paddingVertical).toBe(8);
    expect(cardStyle.paddingLeft).toBe(8);
    expect(cardStyle.paddingRight).toBe(16);
    expect(cardStyle.minHeight).toBe(48);

    const nameNode = getByTestId("exercise-card-name-0");
    const summaryNode = getByTestId("exercise-card-summary-0");
    const textColStyle = StyleSheet.flatten(
      getByTestId("exercise-card-text-0").props.style
    );
    const nameStyle = StyleSheet.flatten(nameNode.props.style);
    const summaryStyle = StyleSheet.flatten(summaryNode.props.style);

    expect(textColStyle.gap).toBeLessThan(4);
    expect(textColStyle.gap).toBe(2);
    expect(nameStyle.includeFontPadding).toBe(false);
    expect(summaryStyle.includeFontPadding).toBe(false);
  });

  describe("Header Play button", () => {
    it("renders compact single-row color palette, 1px vertical divider, expanded Play slot, and primary 44x44 Ionicons play button in Row 2", () => {
      const { getByTestId } = renderScreen();

      const header = getByTestId("lifting-editor-header");
      const bottomRowContent = within(header).getByTestId(
        "lifting-header-bottom-row-content"
      );
      const bottomRowContentStyle = StyleSheet.flatten(
        bottomRowContent.props.style
      );
      expect(bottomRowContentStyle.flexDirection).toBe("row");
      expect(bottomRowContentStyle.gap).toBe(Spacing.sm);

      // Order in Row 2: [Color section] [1px divider] [44x44 expanded Play slot]
      const row2Children = bottomRowContent.props.children.filter(Boolean);
      const colorSectionIdx = row2Children.findIndex(
        (child: any) => child?.props?.testID === "lifting-header-color-section"
      );
      const dividerIdx = row2Children.findIndex(
        (child: any) => child?.props?.testID === "lifting-header-play-divider"
      );
      const playSlotIdx = row2Children.findIndex(
        (child: any) =>
          child?.props?.testID === "lifting-header-expanded-play-slot"
      );
      expect(colorSectionIdx).toBeGreaterThan(-1);
      expect(dividerIdx).toBe(colorSectionIdx + 1);
      expect(playSlotIdx).toBe(dividerIdx + 1);

      const dividerStyle = StyleSheet.flatten(
        within(bottomRowContent).getByTestId("lifting-header-play-divider")
          .props.style
      );
      expect(dividerStyle.width).toBe(1);
      expect(dividerStyle.alignSelf).toBe("stretch");
      expect(dividerStyle.backgroundColor).toBe(Colors.borderDefault);

      const expandedPlaySlotStyle = StyleSheet.flatten(
        within(bottomRowContent).getByTestId(
          "lifting-header-expanded-play-slot"
        ).props.style
      );
      expect(expandedPlaySlotStyle.width).toBe(TOUCH_TARGET.icon);
      expect(expandedPlaySlotStyle.height).toBe(TOUCH_TARGET.icon);

      // Compact single-row color palette: 8 swatches (24px each) fit cleanly on compact phones without overlap
      const palette = within(bottomRowContent).getByTestId(
        "lifting-workout-color-palette"
      );
      expect(StyleSheet.flatten(palette.props.style).flexDirection).toBe("row");
      const noneSwatch = within(palette).getByTestId(
        "workout-color-option-none"
      );
      const noneSwatchStyle = StyleSheet.flatten(noneSwatch.props.style);
      expect(noneSwatchStyle.width).toBe(24);
      expect(noneSwatchStyle.height).toBe(24);
      expect(
        noneSwatchStyle.width +
          noneSwatch.props.hitSlop.left +
          noneSwatch.props.hitSlop.right
      ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

      const availablePaletteWidthOn360 =
        360 -
        (Spacing.screen + TOUCH_TARGET.icon - 10 + Spacing.sm) -
        Spacing.screen -
        TOUCH_TARGET.icon -
        1 -
        Spacing.sm * 2;
      expect(
        (1 + INTERVAL_COLOR_PALETTE.length) * noneSwatchStyle.width
      ).toBeLessThan(availablePaletteWidthOn360);

      // Floating primary 44x44 Play button with standardized Ionicons play glyph
      const playButton = within(header).getByTestId(
        "btn-start-lifting-workout"
      );
      expect(playButton.props.accessibilityRole).toBe("button");
      const playButtonStyle = StyleSheet.flatten(playButton.props.style);
      expect(playButtonStyle).toMatchObject({
        width: TOUCH_TARGET.icon,
        height: TOUCH_TARGET.icon,
        borderRadius: RADIUS.md,
        backgroundColor: Colors.primary,
      });
      expect(within(playButton).getByTestId("icon-play")).toBeTruthy();
    });

    it("renders 24px swatches at standard widths (360px/390px) and adapts to 22px swatches on 320px narrow viewports without overflow", () => {
      const dimSpy = jest.spyOn(ReactNative, "useWindowDimensions");
      const existing: LiftingWorkout = {
        id: "lift_narrow_viewport",
        name: "Pull Day",
        color: INTERVAL_COLOR_PALETTE[0],
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [],
      };

      try {
        for (const viewportWidth of [360, 390]) {
          dimSpy.mockReturnValue({
            width: viewportWidth,
            height: 844,
            scale: 2,
            fontScale: 1,
          });
          const { getByTestId, unmount } = renderScreen(existing);
          const palette = getByTestId("lifting-workout-color-palette");
          expect(StyleSheet.flatten(palette.props.style).flexDirection).toBe(
            "row"
          );
          const noneSwatch = within(palette).getByTestId(
            "workout-color-option-none"
          );
          const noneStyle = StyleSheet.flatten(noneSwatch.props.style);
          expect(noneStyle.width).toBe(24);
          expect(noneStyle.height).toBe(24);
          const noneSlash = noneSwatch.children[0] as any;
          expect(StyleSheet.flatten(noneSlash.props.style).width).toBe(20);
          expect(
            noneStyle.width +
              noneSwatch.props.hitSlop.left +
              noneSwatch.props.hitSlop.right
          ).toBe(TOUCH_TARGET.icon);

          const selectedSwatch = within(palette).getByTestId(
            `workout-color-option-${INTERVAL_COLOR_PALETTE[0]}`
          );
          expect(
            within(selectedSwatch).getByTestId("icon-checkmark").props.size
          ).toBe(14);
          unmount();
        }

        // Narrow 320px viewport: 8 x 22px = 176px <= 185px available width, 44px touch targets
        dimSpy.mockReturnValue({
          width: 320,
          height: 568,
          scale: 2,
          fontScale: 1,
        });
        const { getByTestId, unmount } = renderScreen(existing);
        const palette = getByTestId("lifting-workout-color-palette");
        expect(StyleSheet.flatten(palette.props.style).flexDirection).toBe(
          "row"
        );
        const noneSwatch = within(palette).getByTestId(
          "workout-color-option-none"
        );
        const noneStyle = StyleSheet.flatten(noneSwatch.props.style);
        expect(noneStyle.width).toBe(22);
        expect(noneStyle.height).toBe(22);
        const noneSlash = noneSwatch.children[0] as any;
        expect(StyleSheet.flatten(noneSlash.props.style).width).toBe(19);
        expect(
          noneStyle.width +
            noneSwatch.props.hitSlop.left +
            noneSwatch.props.hitSlop.right
        ).toBe(TOUCH_TARGET.icon);

        const selectedSwatch = within(palette).getByTestId(
          `workout-color-option-${INTERVAL_COLOR_PALETTE[0]}`
        );
        expect(
          within(selectedSwatch).getByTestId("icon-checkmark").props.size
        ).toBe(13);

        const availablePaletteWidthOn320 =
          320 -
          (Spacing.screen + TOUCH_TARGET.icon - 10 + Spacing.sm) -
          Spacing.screen -
          TOUCH_TARGET.icon -
          1 -
          Spacing.sm * 2;
        expect(availablePaletteWidthOn320).toBe(185);
        expect(
          (1 + INTERVAL_COLOR_PALETTE.length) * noneStyle.width
        ).toBeLessThanOrEqual(availablePaletteWidthOn320);
        unmount();
      } finally {
        dimSpy.mockRestore();
      }
    });

    it("animates the Play button into a 36x36 Row 1 slot left of kebab in edit mode and flush right in create and import modes, with expanded hitSlop when collapsed", () => {
      const scrollEvent = (y: number) => ({
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });

      const existing: LiftingWorkout = {
        id: "lift_play_collapse",
        name: "Push Day",
        color: "#3B82F6",
        createdAt: 1000,
        updatedAt: 1000,
        exercises: [
          {
            id: "ex_1",
            name: "Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" }],
          },
        ],
      };

      // Edit mode: Play animates left of kebab menu
      const editScreen = renderScreen(existing);
      const expandedPlayTransforms = StyleSheet.flatten(
        editScreen.getByTestId("lifting-header-play-button-animated").props
          .style
      ).transform as Array<Record<string, number>>;
      const expandedTranslateY = expandedPlayTransforms.find(
        (t) => "translateY" in t
      )?.translateY;
      expect(expandedPlayTransforms).toEqual(
        expect.arrayContaining([{ translateX: 0 }, { scale: 1 }])
      );
      expect(
        StyleSheet.flatten(
          editScreen.getByTestId("lifting-header-compact-play-slot").props.style
        ).width
      ).toBe(0);
      expect(
        editScreen.getByTestId("btn-start-lifting-workout").props.hitSlop
      ).toBeUndefined();

      fireEvent.scroll(
        editScreen.getByTestId("lifting-exercises-reorderable-list"),
        scrollEvent(40)
      );

      const headerRow = editScreen.getByTestId("lifting-header-content");
      const compactSlot = within(headerRow).getByTestId(
        "lifting-header-compact-play-slot"
      );
      expect(StyleSheet.flatten(compactSlot.props.style).width).toBe(36);
      const rowChildren = headerRow.props.children.filter(Boolean);
      const playSlotIdx = rowChildren.findIndex(
        (child: any) =>
          child?.props?.testID === "lifting-header-compact-play-slot"
      );
      const kebabIdx = rowChildren.findIndex(
        (child: any) => child?.props?.triggerTestID === "btn-lifting-menu"
      );
      expect(playSlotIdx).toBeGreaterThan(-1);
      expect(kebabIdx).toBe(playSlotIdx + 1);

      const collapsedPlayBtn = editScreen.getByTestId(
        "btn-start-lifting-workout"
      );
      expect(collapsedPlayBtn.props.hitSlop).toEqual(
        Spacing.compact.chip.hitSlop
      );
      const collapsedPlayTransforms = StyleSheet.flatten(
        editScreen.getByTestId("lifting-header-play-button-animated").props
          .style
      ).transform as Array<Record<string, number>>;
      const collapsedTranslateX = collapsedPlayTransforms.find(
        (t) => "translateX" in t
      )?.translateX;
      const collapsedTranslateY = collapsedPlayTransforms.find(
        (t) => "translateY" in t
      )?.translateY;
      const collapsedScale = collapsedPlayTransforms.find(
        (t) => "scale" in t
      )?.scale;
      expect(collapsedTranslateX).toBeLessThan(0);
      expect(collapsedTranslateY).toBeLessThan(expandedTranslateY!);
      expect(collapsedScale).toBeCloseTo(36 / TOUCH_TARGET.icon, 5);

      // Tapping collapsed header expands back and resets Play transform + hitSlop
      fireEvent.press(editScreen.getByTestId("lifting-header-expand-trigger"));
      const reExpandedTransforms = StyleSheet.flatten(
        editScreen.getByTestId("lifting-header-play-button-animated").props
          .style
      ).transform as Array<Record<string, number>>;
      expect(reExpandedTransforms).toEqual(
        expect.arrayContaining([{ translateX: 0 }, { scale: 1 }])
      );
      expect(
        editScreen.getByTestId("btn-start-lifting-workout").props.hitSlop
      ).toBeUndefined();
      editScreen.unmount();

      // Create mode (no kebab menu): Play aligns flush right in Row 1
      const createScreen = renderScreen();
      fireEvent.scroll(
        createScreen.getByTestId("lifting-exercises-reorderable-list"),
        scrollEvent(40)
      );
      expect(createScreen.queryByTestId("btn-lifting-menu")).toBeNull();
      expect(
        StyleSheet.flatten(
          createScreen.getByTestId("lifting-header-compact-play-slot").props
            .style
        ).width
      ).toBe(36);
      const createCollapsedTransforms = StyleSheet.flatten(
        createScreen.getByTestId("lifting-header-play-button-animated").props
          .style
      ).transform as Array<Record<string, number>>;
      const createTranslateX = createCollapsedTransforms.find(
        (t) => "translateX" in t
      )?.translateX;
      const createScale = createCollapsedTransforms.find(
        (t) => "scale" in t
      )?.scale;
      expect(createTranslateX).toBe((TOUCH_TARGET.icon - 36) / 2);
      expect(createScale).toBeCloseTo(36 / TOUCH_TARGET.icon, 5);
      createScreen.unmount();

      // Import mode (no kebab menu): Play also aligns flush right in Row 1
      const importScreen = renderScreen(
        { ...existing, id: "shared_lift_play", createdAt: 0 },
        true
      );
      fireEvent.scroll(
        importScreen.getByTestId("lifting-exercises-reorderable-list"),
        scrollEvent(40)
      );
      expect(importScreen.queryByTestId("btn-lifting-menu")).toBeNull();
      expect(
        StyleSheet.flatten(
          importScreen.getByTestId("lifting-header-compact-play-slot").props
            .style
        ).width
      ).toBe(36);
      const importCollapsedTransforms = StyleSheet.flatten(
        importScreen.getByTestId("lifting-header-play-button-animated").props
          .style
      ).transform as Array<Record<string, number>>;
      expect(
        importCollapsedTransforms.find((t) => "translateX" in t)?.translateX
      ).toBe((TOUCH_TARGET.icon - 36) / 2);
      importScreen.unmount();
    });

    it("shows the existing validation alert without saving or navigating when tapping Play with a missing name or no exercises", async () => {
      const { getByTestId, getByText, queryByText, mockNavigation } =
        renderScreen();

      // Missing name (whitespace-only)
      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "   "
      );
      fireEvent.press(getByTestId("btn-start-lifting-workout"));

      expect(
        getByText("Please enter a name for your lifting workout.")
      ).toBeTruthy();
      expect(queryByText("Discard")).toBeNull();
      expect(mockNavigation.navigate).not.toHaveBeenCalled();
      expect(await getLiftingWorkouts()).toHaveLength(0);

      fireEvent.press(getByText("OK"));

      // Valid name, but no exercises
      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Leg Day"
      );
      fireEvent.press(getByTestId("btn-start-lifting-workout"));

      expect(
        getByText("Please add at least one exercise with a name.")
      ).toBeTruthy();
      expect(queryByText("Discard")).toBeNull();
      expect(mockNavigation.navigate).not.toHaveBeenCalled();
      expect(await getLiftingWorkouts()).toHaveLength(0);
    });

    it("silently saves the draft without a toast, clears dirty state, and navigates to LiftingWorkout on Play in create mode", async () => {
      const { getByTestId, queryByText, mockNavigation, emitBeforeRemove } =
        renderScreen();

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "  Upper Power  "
      );
      fireEvent.press(getByTestId("workout-color-option-#1ACC6C"));
      fireEvent.press(getByTestId("btn-add-lifting-exercise"));
      fireEvent.changeText(
        getByTestId("exercise-details-name-input"),
        "Overhead Press"
      );
      fireEvent.press(getByTestId("exercise-details-done-btn"));

      fireEvent.press(getByTestId("btn-start-lifting-workout"));

      await waitFor(() => {
        expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
      });

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Upper Power");
      expect(saved[0].color).toBe("#1ACC6C");
      expect(saved[0].exercises).toHaveLength(1);
      expect(saved[0].exercises[0].name).toBe("Overhead Press");

      expect(mockNavigation.navigate).toHaveBeenCalledWith("LiftingWorkout", {
        workout: saved[0],
      });
      expect(queryByText("Upper Power saved.")).toBeNull();

      // Snapshot is clean after Play save, so navigating back does not intercept or re-save
      const evt = emitBeforeRemove({ type: "GO_BACK" });
      expect(evt.preventDefault).not.toHaveBeenCalled();
    });

    it("silently saves edits preserving template metadata without a toast and navigates to LiftingWorkout on Play in edit mode", async () => {
      const existing: LiftingWorkout = {
        id: "lift_edit_play",
        name: "Pull Day",
        color: "#3B82F6",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        lastPerformedAt: 1700000500000,
        exercises: [
          {
            id: "lex_pull_1",
            name: "Barbell Row",
            sets: [{ id: "set_1", weightLbs: 155, reps: 8 }],
          },
        ],
      };
      await saveLiftingWorkouts([existing]);

      const { getByTestId, queryByText, mockNavigation, emitBeforeRemove } =
        renderScreen(existing);

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Pull Day Heavy"
      );
      fireEvent.press(getByTestId("btn-start-lifting-workout"));

      await waitFor(() => {
        expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
      });

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("lift_edit_play");
      expect(saved[0].name).toBe("Pull Day Heavy");
      expect(saved[0].createdAt).toBe(1700000000000);
      expect(saved[0].lastPerformedAt).toBe(1700000500000);

      expect(mockNavigation.navigate).toHaveBeenCalledWith("LiftingWorkout", {
        workout: saved[0],
      });
      expect(queryByText("Pull Day Heavy saved.")).toBeNull();

      const evt = emitBeforeRemove({ type: "GO_BACK" });
      expect(evt.preventDefault).not.toHaveBeenCalled();
    });

    it("silently persists an imported workout without a toast, marks import persisted, and navigates to LiftingWorkout on Play in import mode", async () => {
      const importedWorkout: LiftingWorkout = {
        id: "shared_lift_import_play",
        name: "Shared Full Body",
        color: "#F95738",
        createdAt: 0,
        updatedAt: 0,
        exercises: [
          {
            id: "lex_imp_1",
            name: "Deadlift",
            sets: [{ id: "set_imp_1", weightLbs: 225, reps: 5 }],
          },
        ],
      };

      const { getByTestId, queryByText, mockNavigation, emitBeforeRemove } =
        renderScreen(importedWorkout, true);

      fireEvent.press(getByTestId("btn-start-lifting-workout"));

      await waitFor(() => {
        expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
      });

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Shared Full Body");
      expect(saved[0].color).toBe("#F95738");
      expect(saved[0].createdAt).toBeGreaterThan(0);

      expect(mockNavigation.navigate).toHaveBeenCalledWith("LiftingWorkout", {
        workout: saved[0],
      });
      expect(queryByText("Shared Full Body saved.")).toBeNull();

      // Import persistence ref is updated so back navigation does not re-save or show a toast
      const evt = emitBeforeRemove({ type: "GO_BACK" });
      expect(evt.preventDefault).not.toHaveBeenCalled();
    });
  });

  describe("Editor kebab menu Duplicate action", () => {
    const baseWorkout: LiftingWorkout = {
      id: "lift_dup_base",
      name: "Upper Push",
      color: "#F95738",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      lastPerformedAt: 1700005000000,
      deloadState: {
        active: true,
        triggeredAt: 1700004000000,
        reason: "fatigue",
      },
      exercises: [
        {
          id: "lex_dup_1",
          name: "Bench Press",
          notes: "Pause on chest",
          sets: [
            { id: "set_dup_1", weightLbs: 185, reps: 8, resistanceType: "weight" },
          ],
        },
      ],
    };

    it("renders Duplicate above Delete in edit mode kebab menu and hides it in create and import modes", () => {
      const editScreen = renderScreen(baseWorkout);
      fireEvent.press(editScreen.getByTestId("btn-lifting-menu"));
      const menu = editScreen.getByTestId("lifting-kebab-menu");
      const shareItem = within(menu).getByTestId("btn-share-lifting-workout");
      const dupItem = within(menu).getByTestId("btn-duplicate-lifting-workout");
      const delItem = within(menu).getByTestId("btn-delete-lifting-workout");
      expect(shareItem).toBeTruthy();
      expect(dupItem).toBeTruthy();
      expect(delItem).toBeTruthy();
      const serialized = JSON.stringify(editScreen.toJSON());
      expect(serialized.indexOf("btn-share-lifting-workout")).toBeLessThan(
        serialized.indexOf("btn-duplicate-lifting-workout")
      );
      expect(serialized.indexOf("btn-duplicate-lifting-workout")).toBeLessThan(
        serialized.indexOf("btn-delete-lifting-workout")
      );
      editScreen.unmount();

      const createScreen = renderScreen();
      expect(createScreen.queryByTestId("btn-lifting-menu")).toBeNull();
      expect(
        createScreen.queryByTestId("btn-duplicate-lifting-workout")
      ).toBeNull();
      createScreen.unmount();

      const importScreen = renderScreen(
        { ...baseWorkout, id: "shared_lift_import", createdAt: 0 },
        true
      );
      expect(importScreen.queryByTestId("btn-lifting-menu")).toBeNull();
      expect(
        importScreen.queryByTestId("btn-duplicate-lifting-workout")
      ).toBeNull();
      importScreen.unmount();
    });

    it("shares the current lifting workout via the kebab menu Share action and logs analytics on success", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
        action: Share.sharedAction,
        activityType: "com.apple.UIKit.activity.Message",
      });

      try {
        const { getByTestId } = renderScreen(baseWorkout);

        fireEvent.changeText(
          getByTestId("lifting-workout-name-input"),
          "Upper Push Heavy"
        );
        fireEvent.press(getByTestId("btn-lifting-menu"));
        fireEvent.press(getByTestId("btn-share-lifting-workout"));

        await waitFor(() => {
          expect(shareSpy).toHaveBeenCalledTimes(1);
        });

        const [shareContent, shareOptions] = shareSpy.mock.calls[0];
        expect(shareContent.title).toBe("Share Workout: Upper Push Heavy");
        expect(shareContent.message).toContain("Upper Push Heavy");
        expect(shareContent.message).toContain(
          "https://interval.plyonest.com/workout/?d="
        );
        expect(shareOptions).toEqual({
          dialogTitle: "Share Workout: Upper Push Heavy",
          subject: "Share Workout: Upper Push Heavy",
        });

        await waitFor(() => {
          expect(firebaseLogEvent).toHaveBeenCalledWith(
            expect.anything(),
            "lifting_workout_shared",
            { method: "link", exercise_count: 1 }
          );
        });
      } finally {
        shareSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });

    it("handles share failures via the shared share-error handler in the Weight Lifting Workout editor", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      const shareError = new Error("Lifting share sheet failed");
      const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

      try {
        const { getByTestId, getByText } = renderScreen(baseWorkout);

        fireEvent.press(getByTestId("btn-lifting-menu"));
        fireEvent.press(getByTestId("btn-share-lifting-workout"));

        await waitFor(() => {
          expect(getByText("Unable to Share")).toBeTruthy();
          expect(
            getByText("Something went wrong while sharing. Please try again.")
          ).toBeTruthy();
        });

        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          shareError,
          "share.liftingWorkout"
        );
      } finally {
        shareSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });

    it("shows the validation alert and does not share when the workout name is blank", async () => {
      const shareSpy = jest.spyOn(Share, "share");

      try {
        const { getByTestId, getByText } = renderScreen(baseWorkout);

        fireEvent.changeText(getByTestId("lifting-workout-name-input"), "   ");
        fireEvent.press(getByTestId("btn-lifting-menu"));
        fireEvent.press(getByTestId("btn-share-lifting-workout"));

        await waitFor(() => {
          expect(
            getByText("Please enter a name for your lifting workout.")
          ).toBeTruthy();
        });
        expect(shareSpy).not.toHaveBeenCalled();
      } finally {
        shareSpy.mockRestore();
      }
    });

    it("shows the validation alert and does not create a copy when duplicating an invalid draft", async () => {
      await saveLiftingWorkouts([baseWorkout]);

      const { getByTestId, getByText } = renderScreen(baseWorkout);

      // Blank workout name -> validation alert, no copy created
      fireEvent.changeText(getByTestId("lifting-workout-name-input"), "   ");
      fireEvent.press(getByTestId("btn-lifting-menu"));
      fireEvent.press(getByTestId("btn-duplicate-lifting-workout"));

      await waitFor(() => {
        expect(getByText("Missing Information")).toBeTruthy();
        expect(
          getByText("Please enter a name for your lifting workout.")
        ).toBeTruthy();
      });
      fireEvent.press(getByText("OK"));
      expect(await getLiftingWorkouts()).toHaveLength(1);

      // Restore valid name, delete the only exercise -> validation alert, no copy created
      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Upper Push"
      );
      fireEvent.press(getByTestId("exercise-card-0"));
      fireEvent.press(getByTestId("exercise-details-delete-btn"));

      fireEvent.press(getByTestId("btn-lifting-menu"));
      fireEvent.press(getByTestId("btn-duplicate-lifting-workout"));

      await waitFor(() => {
        expect(getByText("Missing Information")).toBeTruthy();
        expect(
          getByText("Please add at least one exercise with a name.")
        ).toBeTruthy();
      });
      fireEvent.press(getByText("OK"));

      const stored = await getLiftingWorkouts();
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe(baseWorkout.id);
      expect(stored[0].exercises).toHaveLength(1);
    });

    it("silently auto-saves valid edits to the original, clones with cleared history metadata, inserts right after original in unified order, resets Undo, and switches in-place", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      (firebaseLogEvent as jest.Mock).mockClear();

      try {
        const otherWorkout: LiftingWorkout = {
          ...baseWorkout,
          id: "lift_dup_other",
          name: "Leg Day",
        };
        const existingCopy: LiftingWorkout = {
          ...baseWorkout,
          id: "lift_dup_existing_copy",
          name: "Upper Push (Copy)",
        };
        const existingTimer = {
          id: "timer_unified_1",
          name: "HIIT Sprint",
          rounds: 3,
          createdAt: 1700000000000,
          intervals: [
            {
              id: "int_1",
              name: "Work",
              duration: 30,
              color: "#F95738",
              sound: "bell",
            },
          ],
        };

        await saveLiftingWorkouts([baseWorkout, otherWorkout, existingCopy]);
        await AsyncStorage.setItem(
          "@hiit_timers",
          JSON.stringify([existingTimer])
        );
        await AsyncStorage.setItem(
          UNIFIED_WORKOUT_ORDER_STORAGE_KEY,
          JSON.stringify([
            { type: "lifting", id: baseWorkout.id },
            { type: "timer", id: existingTimer.id },
            { type: "lifting", id: otherWorkout.id },
            { type: "lifting", id: existingCopy.id },
          ])
        );

        const { getByTestId, getByText, queryByTestId, queryByText } =
          renderScreen(baseWorkout);

        // Make a valid unsaved edit (update set weight from 185 -> 205) so Undo stack is active
        fireEvent.press(getByTestId("exercise-card-0"));
        fireEvent.changeText(
          getByTestId("exercise-details-set-weight-input-0"),
          "205"
        );
        fireEvent.press(getByTestId("exercise-details-done-btn"));
        expect(getByTestId("btn-undo-lifting")).toBeTruthy();

        // Tap Duplicate in kebab menu
        fireEvent.press(getByTestId("btn-lifting-menu"));
        fireEvent.press(getByTestId("btn-duplicate-lifting-workout"));

        await waitFor(() => {
          expect(getByText("Upper Push (Copy 2) created")).toBeTruthy();
        });

        // Silent auto-save must NOT fire the saved toast
        expect(queryByText("Upper Push saved.")).toBeNull();

        // Undo stack is freshly reset
        expect(queryByTestId("btn-undo-lifting")).toBeNull();

        // Editor switched in-place onto the new copy
        expect(getByTestId("lifting-workout-name-input").props.value).toBe(
          "Upper Push (Copy 2)"
        );

        // Success haptics & analytics logged
        expect(Haptics.notificationAsync).toHaveBeenCalledWith(
          Haptics.NotificationFeedbackType.Success
        );
        await waitFor(() => {
          expect(firebaseLogEvent).toHaveBeenCalledWith(
            expect.anything(),
            "lifting_workout_duplicated",
            { exercise_count: 1 }
          );
        });

        // Original was saved with weightLbs=205 and retained metadata; duplicate has fresh IDs & cleared metadata
        const storedWorkouts = await getLiftingWorkouts();
        expect(storedWorkouts).toHaveLength(4);
        const savedOriginal = storedWorkouts.find((w) => w.id === baseWorkout.id);
        const savedDuplicate = storedWorkouts.find(
          (w) => w.name === "Upper Push (Copy 2)"
        );
        expect(savedOriginal?.exercises[0].sets[0].weightLbs).toBe(205);
        expect(savedOriginal?.lastPerformedAt).toBe(baseWorkout.lastPerformedAt);
        expect(savedOriginal?.deloadState).toEqual(baseWorkout.deloadState);

        expect(savedDuplicate).toBeDefined();
        expect(savedDuplicate?.id).not.toBe(baseWorkout.id);
        expect(savedDuplicate?.exercises[0].id).not.toBe(
          baseWorkout.exercises[0].id
        );
        expect(savedDuplicate?.exercises[0].sets[0].id).not.toBe(
          baseWorkout.exercises[0].sets[0].id
        );
        expect(savedDuplicate?.exercises[0].sets[0].weightLbs).toBe(205);
        expect(savedDuplicate?.lastPerformedAt).toBeUndefined();
        expect(savedDuplicate?.deloadState).toBeUndefined();

        // Duplicate inserted immediately after original in unified workout order
        const unifiedOrder = JSON.parse(
          (await AsyncStorage.getItem(UNIFIED_WORKOUT_ORDER_STORAGE_KEY)) || "[]"
        );
        expect(unifiedOrder).toEqual([
          { type: "lifting", id: baseWorkout.id },
          { type: "lifting", id: savedDuplicate!.id },
          { type: "timer", id: existingTimer.id },
          { type: "lifting", id: otherWorkout.id },
          { type: "lifting", id: existingCopy.id },
        ]);
      } finally {
        (global as any).__DEV__ = originalDev;
      }
    });

    it("targets the newly created duplicate for subsequent edits, Play, and Delete while keeping the original intact", async () => {
      await saveLiftingWorkouts([baseWorkout]);

      const { getByTestId, getByText, mockNavigation } =
        renderScreen(baseWorkout);

      // Duplicate the workout
      fireEvent.press(getByTestId("btn-lifting-menu"));
      fireEvent.press(getByTestId("btn-duplicate-lifting-workout"));

      await waitFor(() => {
        expect(getByText("Upper Push (Copy) created")).toBeTruthy();
      });

      const storedAfterDuplicate = await getLiftingWorkouts();
      const duplicateWorkout = storedAfterDuplicate.find(
        (w) => w.id !== baseWorkout.id
      )!;
      expect(duplicateWorkout).toBeDefined();

      // Rename the copy and press Play -> persists & launches copy with its new ID, name, and cleared metadata
      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Custom Copy"
      );
      fireEvent.press(getByTestId("btn-start-lifting-workout"));

      await waitFor(() => {
        expect(mockNavigation.navigate).toHaveBeenCalledWith(
          "LiftingWorkout",
          expect.objectContaining({
            workout: expect.objectContaining({
              id: duplicateWorkout.id,
              name: "Custom Copy",
              lastPerformedAt: undefined,
              deloadState: undefined,
            }),
          })
        );
      });

      // Verify original in storage was not modified by editing/playing the copy
      const storedAfterPlay = await getLiftingWorkouts();
      expect(storedAfterPlay).toHaveLength(2);
      const originalAfterPlay = storedAfterPlay.find(
        (w) => w.id === baseWorkout.id
      )!;
      const copyAfterPlay = storedAfterPlay.find(
        (w) => w.id === duplicateWorkout.id
      )!;
      expect(originalAfterPlay.name).toBe("Upper Push");
      expect(originalAfterPlay.lastPerformedAt).toBe(
        baseWorkout.lastPerformedAt
      );
      expect(copyAfterPlay.name).toBe("Custom Copy");
      expect(copyAfterPlay.lastPerformedAt).toBeUndefined();
      expect(copyAfterPlay.deloadState).toBeUndefined();

      // Delete from kebab menu -> confirmation shows copy's name and deletes the duplicate, preserving the original
      openKebabAndPressDelete(getByTestId);
      await waitFor(() => {
        expect(
          getByText('Are you sure you want to delete "Custom Copy"?')
        ).toBeTruthy();
      });
      fireEvent.press(getByText("Delete"));

      await waitFor(() => {
        expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
      });

      const storedAfterDelete = await getLiftingWorkouts();
      expect(storedAfterDelete).toHaveLength(1);
      expect(storedAfterDelete[0].id).toBe(baseWorkout.id);
      expect(storedAfterDelete[0].name).toBe("Upper Push");
    });
  });

  describe("Done mode (post-generation / post-import)", () => {
    const generatedWorkout: LiftingWorkout = {
      id: "lift_gen_done_1",
      name: "AI Upper Blast",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      isAiGenerated: true,
      exercises: [
        {
          id: "lex_gen_1",
          name: "Bench Press",
          sets: [
            { id: "set_gen_1", reps: 8, weightLbs: 135, completed: false },
          ],
        },
      ],
    };

    it("hides the left Back arrow while keeping the kebab menu and Play button, renders a bottom-docked Done button with dynamic bottom scroll shadow, and elevates the FAB row above the measured Done footer", async () => {
      await saveLiftingWorkouts([generatedWorkout]);

      const { getByTestId, queryByTestId, getByText } = renderScreen(
        generatedWorkout,
        undefined,
        { doneMode: true }
      );

      // Left Back arrow is hidden
      expect(queryByTestId("btn-back-create-lifting")).toBeNull();

      // Kebab menu and Play button remain available
      expect(getByTestId("btn-lifting-menu")).toBeTruthy();
      expect(getByTestId("btn-start-lifting-workout")).toBeTruthy();

      // Bottom row aligns flush with Spacing.screen without back-arrow indent
      const bottomRowStyle = StyleSheet.flatten(
        getByTestId("lifting-header-bottom-row").props.style
      );
      expect(bottomRowStyle.paddingLeft).toBe(Spacing.screen);

      // Bottom-docked Done primary button renders with safe-area padding
      const doneFooter = getByTestId("lifting-done-footer");
      const doneFooterStyle = StyleSheet.flatten(doneFooter.props.style);
      expect(doneFooterStyle.paddingBottom).toBeGreaterThanOrEqual(34);
      expect(getByTestId("btn-done-create-lifting")).toBeTruthy();
      expect(getByText("Done")).toBeTruthy();

      // Measure footer height -> FAB row elevates cleanly above the Done footer
      fireEvent(doneFooter, "layout", {
        nativeEvent: { layout: { x: 0, y: 700, width: 390, height: 100 } },
      });

      const fabContainerStyle = StyleSheet.flatten(
        getByTestId("lifting-add-exercise-fab-container").props.style
      );
      expect(fabContainerStyle.bottom).toBe(100 + Spacing.md);

      const list = getByTestId("lifting-exercises-reorderable-list");
      const listContentStyle = StyleSheet.flatten(
        list.props.contentContainerStyle
      );
      expect(listContentStyle.paddingBottom).toBeGreaterThanOrEqual(
        56 + Spacing.md * 2
      );

      // Dynamic bottom scroll shadow appears when content overflows below
      expect(queryByTestId("lifting-editor-bottom-shadow")).toBeNull();
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 390, height: 1200 },
          layoutMeasurement: { width: 390, height: 500 },
        },
      });
      expect(getByTestId("lifting-editor-bottom-shadow")).toBeTruthy();

      // Disappears when scrolled to bottom
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 700 },
          contentSize: { width: 390, height: 1200 },
          layoutMeasurement: { width: 390, height: 500 },
        },
      });
      expect(queryByTestId("lifting-editor-bottom-shadow")).toBeNull();
    });

    it("tapping Done without further edits navigates cleanly to Root, and tapping Done after edits flushes persistence before returning to Root", async () => {
      await saveLiftingWorkouts([generatedWorkout]);

      // Case 1: no further edits -> returns cleanly to Root
      const unchanged = renderScreen(generatedWorkout, undefined, {
        doneMode: true,
      });
      fireEvent.press(unchanged.getByTestId("btn-done-create-lifting"));
      await waitFor(() => {
        expect(unchanged.mockNavigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "workouts",
            highlightItemId: generatedWorkout.id,
            highlightToken: expect.any(Number),
          })
        );
      });
      unchanged.unmount();

      // Case 2: further edits -> flushes edits to storage, shows toast, and pops to Root
      const edited = renderScreen(generatedWorkout, undefined, {
        doneMode: true,
      });
      fireEvent.changeText(
        edited.getByTestId("lifting-workout-name-input"),
        "AI Upper Blast Edited"
      );
      fireEvent.press(edited.getByTestId("btn-done-create-lifting"));

      await waitFor(async () => {
        const stored = await getLiftingWorkouts();
        expect(stored[0].name).toBe("AI Upper Blast Edited");
        expect(edited.mockNavigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "workouts",
            highlightItemId: generatedWorkout.id,
            highlightToken: expect.any(Number),
          })
        );
      });
      expect(edited.getByText("AI Upper Blast Edited saved.")).toBeTruthy();
    });

    it("hardware back in Done mode flushes further edits and exits cleanly", async () => {
      await saveLiftingWorkouts([generatedWorkout]);

      const { getByTestId, emitBeforeRemove, mockNavigation } = renderScreen(
        generatedWorkout,
        undefined,
        { doneMode: true }
      );

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Hardware Back Saved"
      );

      emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(async () => {
        const stored = await getLiftingWorkouts();
        expect(stored[0].name).toBe("Hardware Back Saved");
        expect(mockNavigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "workouts",
            highlightItemId: generatedWorkout.id,
            highlightToken: expect.any(Number),
          })
        );
      });
    });
  });

  describe("Unsaved custom exercise draft prefill", () => {
    it("opens an unsaved draft (createdAt: 0) without import banner or edit kebab menu, and auto-saves with a fresh lift ID on Back", async () => {
      const unsavedDraft: LiftingWorkout = {
        id: "custom_lift_draft_1",
        name: "Tibialis Raises Workout",
        createdAt: 0,
        updatedAt: 0,
        exercises: [
          {
            id: "lex_draft_1",
            exerciseId: "tibialis_raises",
            name: "Tibialis Raises",
            sets: [
              { id: "lset_1", reps: 10, weightLbs: 0, resistanceType: "weight" },
              { id: "lset_2", reps: 10, weightLbs: 0, resistanceType: "weight" },
              { id: "lset_3", reps: 10, weightLbs: 0, resistanceType: "weight" },
            ],
          },
        ],
      };

      const { getByTestId, queryByTestId, getByText } = renderScreen(unsavedDraft);

      expect(getByTestId("lifting-workout-name-input").props.value).toBe(
        "Tibialis Raises Workout"
      );
      expect(getByText("Tibialis Raises")).toBeTruthy();
      expect(queryByTestId("lifting-import-banner")).toBeNull();
      expect(queryByTestId("btn-lifting-menu")).toBeNull();

      pressBackToAutoSave(getByTestId);

      await waitFor(async () => {
        const stored = await getLiftingWorkouts();
        expect(stored).toHaveLength(1);
        expect(stored[0].name).toBe("Tibialis Raises Workout");
        expect(stored[0].id).toMatch(/^lift_/);
        expect(stored[0].id).not.toBe("custom_lift_draft_1");
        expect(stored[0].createdAt).toBeGreaterThan(0);
        expect(stored[0].exercises[0].exerciseId).toBe("tibialis_raises");
        expect(stored[0].exercises[0].sets).toHaveLength(3);
      });
    });
  });
});
