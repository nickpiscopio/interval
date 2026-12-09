import React from "react";
import { BackHandler, Keyboard, Platform, StyleSheet } from "react-native";
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import Colors from "../../constants/Colors";
import CreateLiftingWorkoutScreen from "../CreateLiftingWorkoutScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { getLiftingWorkouts, saveLiftingWorkouts } from "../../services/liftingService";
import { setWeightUnitPreference } from "../../services/preferencesService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";
import * as SetResistanceRowModule from "../../components/SetResistanceRow";

function renderScreen(workout?: LiftingWorkout, isImportPreview?: boolean) {
  const beforeRemoveListeners = new Set<(e: any) => void>();
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
    popToTop: jest.fn(),
    canGoBack: jest.fn(() => true),
    dispatch: jest.fn(),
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
    const preventDefault = jest.fn();
    act(() => {
      beforeRemoveListeners.forEach((cb) => {
        cb({
          preventDefault,
          data: { action },
        });
      });
    });
    return { preventDefault, action };
  }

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
                params: workout
                  ? { workout, isImportPreview }
                  : undefined,
              } as any
            }
          />
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );

  return { ...utils, mockNavigation, emitBeforeRemove };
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

  it("creates a manual lifting workout with multi-band stacking, flipped set headers, mode-toggle state preservation, and + Add Set inheritance", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const { getByTestId, getByText, queryByTestId, toJSON, mockNavigation } =
      renderScreen();

    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Upper Push A"
    );
    fireEvent.press(getByTestId("header-add-exercise-btn"));
    fireEvent.press(getByTestId("btn-add-custom-exercise"));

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
      getByTestId("exercise-name-input-0"),
      "Incline Dumbbell Press"
    );
    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "60");
    fireEvent.changeText(getByTestId("set-reps-input-0-0"), "10");

    // Add a second set — inherits weight mode, 60 lbs, and 10 reps
    fireEvent.press(getByTestId("btn-add-set-0"));
    expect(getByTestId("set-weight-input-0-1").props.value).toBe("60");
    expect(getByTestId("set-reps-input-0-1").props.value).toBe("10");

    // Switch Set 2 to Band mode and stack orange + purple (then deselect default red)
    fireEvent.press(getByTestId("set-mode-toggle-0-1"));
    expect(queryByTestId("set-weight-input-0-1")).toBeNull();
    fireEvent.press(getByTestId("set-band-pill-0-1"));
    fireEvent.press(getByTestId("set-band-color-0-1-orange"));
    fireEvent.press(getByTestId("set-band-color-0-1-purple"));
    fireEvent.press(getByTestId("set-band-color-0-1-red"));
    fireEvent.changeText(getByTestId("set-reps-input-0-1"), "12");

    // Toggling Set 2 back to Weight restores previously typed "60", and back to Band restores ["orange", "purple"]
    fireEvent.press(getByTestId("set-mode-toggle-0-1"));
    expect(getByTestId("set-weight-input-0-1").props.value).toBe("60");
    fireEvent.press(getByTestId("set-mode-toggle-0-1"));
    expect(queryByTestId("set-weight-input-0-1")).toBeNull();

    // Add a third set — inherits Band mode, ["orange", "purple"], and 12 reps
    fireEvent.press(getByTestId("btn-add-set-0"));
    expect(queryByTestId("set-weight-input-0-2")).toBeNull();
    expect(getByTestId("set-reps-input-0-2").props.value).toBe("12");
    fireEvent.press(getByTestId("set-band-pill-0-2"));
    expect(
      getByTestId("set-band-color-0-2-orange").props.accessibilityState.selected
    ).toBe(true);
    expect(
      getByTestId("set-band-color-0-2-purple").props.accessibilityState.selected
    ).toBe(true);
    // Add yellow to Set 3 -> ["yellow", "orange", "purple"]
    fireEvent.press(getByTestId("set-band-color-0-2-yellow"));

    // Add exercise notes
    fireEvent.changeText(
      getByTestId("exercise-notes-input-0"),
      "30-degree bench incline"
    );

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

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

    expect(logEventSpy).toHaveBeenCalledWith("lifting_workout_created", {
      mode: "create",
      is_ai_generated: false,
      exercise_count: 1,
      total_sets: 3,
    });
    expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it("converts kg inputs to canonical lbs when user preference is kg", async () => {
    await setWeightUnitPreference("kg");
    const { getByTestId, getByText } = renderScreen();

    await waitFor(() => {
      expect(getByTestId("lifting-workout-name-input")).toBeTruthy();
    });

    fireEvent.changeText(getByTestId("lifting-workout-name-input"), "Metric Leg Day");
    fireEvent.press(getByTestId("header-add-exercise-btn"));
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
    fireEvent.press(getByTestId("header-add-exercise-btn"));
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

    const { getByTestId, getByText, getByLabelText, mockNavigation } =
      renderScreen(existing);

    expect(getByTestId("lifting-workout-name-input").props.value).toBe("Pull Day");
    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Pull Day Heavy"
    );
    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "155");

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Save Changes?")).toBeTruthy();
      expect(getByText("Overwrite")).toBeTruthy();
    });

    const overwriteBtn = getByLabelText("Overwrite");
    expect(StyleSheet.flatten(overwriteBtn.props.style).backgroundColor).toBe(
      Colors.destructive
    );
    const saveAsNewBtn = getByLabelText("Save as New");
    expect(StyleSheet.flatten(saveAsNewBtn.props.style).backgroundColor).toBe(
      Colors.primary
    );

    fireEvent.press(getByText("Overwrite"));

    await waitFor(async () => {
      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("lift_existing");
      expect(saved[0].name).toBe("Pull Day Heavy");
      expect(saved[0].exercises[0].sets[0].weightLbs).toBe(155);
    });
    expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it("renders unified left-aligned ScreenHeader and PrimaryButton Save CTA", () => {
    const { getByRole, getByTestId } = renderScreen();
    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Create Lifting Workout");
    expect(getByTestId("header-back-button")).toBeTruthy();
    expect(getByTestId("save-lifting-workout-btn")).toBeTruthy();
    expect(getByTestId("primary-button-surface")).toBeTruthy();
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

    expect(queryByTestId("set-weight-input-0-0")).toBeNull();
    expect(getByTestId("set-band-pill-0-0")).toBeTruthy();
    expect(getByText("Blue")).toBeTruthy();
  });

  it("saves an unsaved AI-generated preview workout immediately without showing an Overwrite prompt and navigates via popToTop", async () => {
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

    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });
    expect(queryByText("Save Changes?")).toBeNull();

    const saved = await getLiftingWorkouts();
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe("lift_generated_unsaved");
  });

  it("dismisses Overwrite vs. Save as New alert via upper-right X without saving or navigating", async () => {
    const existing: LiftingWorkout = {
      id: "lift_dismiss_1",
      name: "Leg Day",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_1",
          name: "Back Squat",
          sets: [{ id: "s1", reps: 8, weightLbs: 185, resistanceType: "weight" }],
        },
      ],
    };
    await saveLiftingWorkouts([existing]);

    const { getByTestId, getByText, queryByText, mockNavigation } =
      renderScreen(existing);

    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "205");
    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Save Changes?")).toBeTruthy();
      expect(getByText("Overwrite")).toBeTruthy();
      expect(getByText("Save as New")).toBeTruthy();
      expect(getByTestId("custom-alert-close-button")).toBeTruthy();
    });

    fireEvent.press(getByTestId("custom-alert-close-button"));

    await waitFor(() => {
      expect(queryByText("Save Changes?")).toBeNull();
    });
    expect(mockNavigation.popToTop).not.toHaveBeenCalled();

    const saved = await getLiftingWorkouts();
    expect(saved).toHaveLength(1);
    expect(saved[0].exercises[0].sets[0].weightLbs).toBe(185);
  });

  it("clones an existing lifting workout with fresh IDs, incrementing (Copy) suffix, preserved resistance fields, and cleared lastPerformedAt and deloadState when choosing Save as New", async () => {
    const existing: LiftingWorkout = {
      id: "lift_clone_src",
      name: "Push Day",
      createdAt: 1700000000000,
      updatedAt: 1700000100000,
      lastPerformedAt: 1700000200000,
      deloadState: {
        deloadPercent: 10,
        currentStepPercent: 90,
        startedAt: 1700000150000,
        baselineWeightsLbs: { ex_1: [135] },
      },
      exercises: [
        {
          id: "ex_1",
          name: "Bench Press",
          notes: "Controlled tempo",
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, resistanceType: "weight" },
            {
              id: "s2",
              reps: 15,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "purple",
            },
          ],
        },
      ],
    };
    const existingCopy: LiftingWorkout = {
      ...existing,
      id: "lift_clone_existing_copy",
      name: "Push Day (Copy)",
    };
    await saveLiftingWorkouts([existing, existingCopy]);

    const { getByTestId, getByText, mockNavigation } = renderScreen(existing);

    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "145");
    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Save as New")).toBeTruthy();
    });
    fireEvent.press(getByText("Save as New"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });

    const saved = await getLiftingWorkouts();
    expect(saved).toHaveLength(3);

    // Original preserved untouched
    expect(saved[0].id).toBe("lift_clone_src");
    expect(saved[0].exercises[0].sets[0].weightLbs).toBe(135);
    expect(saved[0].lastPerformedAt).toBe(1700000200000);
    expect(saved[0].deloadState).toBeDefined();

    // New copy has fresh IDs, incremented copy suffix, preserved resistance, cleared history & deload
    const created = saved[2];
    expect(created.id).not.toBe("lift_clone_src");
    expect(created.name).toBe("Push Day (Copy 2)");
    expect(created.lastPerformedAt).toBeUndefined();
    expect(created.deloadState).toBeUndefined();
    expect(created.exercises).toHaveLength(1);
    expect(created.exercises[0].id).not.toBe("ex_1");
    expect(created.exercises[0].sets).toHaveLength(2);
    expect(created.exercises[0].sets[0].id).not.toBe("s1");
    expect(created.exercises[0].sets[1].id).not.toBe("s2");
    expect(created.exercises[0].sets[0]).toMatchObject({
      reps: 8,
      weightLbs: 145,
      resistanceType: "weight",
    });
    expect(created.exercises[0].sets[1]).toMatchObject({
      reps: 15,
      weightLbs: 0,
      resistanceType: "band",
      bandColor: "purple",
    });
  });

  it("uses the edited name without (Copy) suffix when renaming before choosing Save as New on a lifting workout", async () => {
    const existing: LiftingWorkout = {
      id: "lift_rename_src",
      name: "Upper A",
      createdAt: 1700000000000,
      updatedAt: 1700000100000,
      lastPerformedAt: 1700000200000,
      exercises: [
        {
          id: "ex_1",
          name: "Overhead Press",
          sets: [{ id: "s1", reps: 10, weightLbs: 95, resistanceType: "weight" }],
        },
      ],
    };
    await saveLiftingWorkouts([existing]);

    const { getByTestId, getByText, mockNavigation } = renderScreen(existing);

    fireEvent.changeText(
      getByTestId("lifting-workout-name-input"),
      "Upper B"
    );
    fireEvent.press(getByTestId("save-lifting-workout-btn"));

    await waitFor(() => {
      expect(getByText("Save as New")).toBeTruthy();
    });
    fireEvent.press(getByText("Save as New"));

    await waitFor(() => {
      expect(mockNavigation.popToTop).toHaveBeenCalledTimes(1);
    });

    const saved = await getLiftingWorkouts();
    expect(saved).toHaveLength(2);
    expect(saved[0].name).toBe("Upper A");
    expect(saved[1].id).not.toBe("lift_rename_src");
    expect(saved[1].name).toBe("Upper B");
    expect(saved[1].lastPerformedAt).toBeUndefined();
    expect(saved[1].deloadState).toBeUndefined();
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

    it("keeps total scrolled-bottom whitespace above Save Workout equal to Spacing.screen (16px), clips scroll container, and docks Save Workout outside KeyboardViewport", () => {
      const { getByTestId } = renderScreen();
      const content = StyleSheet.flatten(
        getByTestId("lifting-exercises-reorderable-list").props.contentContainerStyle
      );
      const footerStyle = StyleSheet.flatten(
        getByTestId("lifting-editor-footer").props.style
      );
      const totalBottomGap =
        (typeof content.paddingBottom === "number" ? content.paddingBottom : 0) +
        (typeof footerStyle.paddingTop === "number" ? footerStyle.paddingTop : 0);
      expect(totalBottomGap).toBe(Spacing.screen);
      expect(totalBottomGap).toBe(16);

      const listContainerStyle = StyleSheet.flatten(
        getByTestId("lifting-editor-list-container").props.style
      );
      expect(listContainerStyle.overflow).toBe("hidden");

      const keyboardViewport = getByTestId("create-lifting-keyboard-viewport");
      expect(within(keyboardViewport).queryByTestId("save-lifting-workout-btn")).toBeNull();
      expect(getByTestId("save-lifting-workout-btn")).toBeTruthy();
    });

    it("applies Android and iOS keyboard clearance while subtracting docked footer height and restores on hide", () => {
      const originalOS = Platform.OS;
      const listeners: Record<string, ((event: any) => void)[]> = {};
      const addListenerSpy = jest
        .spyOn(Keyboard, "addListener")
        .mockImplementation((eventName: string, cb: (event: any) => void) => {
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
        Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
        const androidView = renderScreen();
        fireEvent(androidView.getByTestId("lifting-editor-footer"), "layout", {
          nativeEvent: { layout: { x: 0, y: 760, width: 390, height: 84 } },
        });
        act(() => {
          (listeners.keyboardDidShow ?? []).forEach((cb) =>
            cb({ endCoordinates: { height: 300, screenY: 544 } })
          );
        });
        expect(
          StyleSheet.flatten(
            androidView.getByTestId("create-lifting-keyboard-viewport").props.style
          )
        ).toMatchObject({ paddingBottom: 216 });
        act(() => {
          (listeners.keyboardDidHide ?? []).forEach((cb) =>
            cb({ endCoordinates: { height: 0, screenY: 844 } })
          );
        });
        expect(
          StyleSheet.flatten(
            androidView.getByTestId("create-lifting-keyboard-viewport").props.style
          ).paddingBottom ?? 0
        ).toBe(0);
        androidView.unmount();

        Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
        const iosView = renderScreen();
        fireEvent(iosView.getByTestId("lifting-editor-footer"), "layout", {
          nativeEvent: { layout: { x: 0, y: 760, width: 390, height: 84 } },
        });
        act(() => {
          (listeners.keyboardWillShow ?? []).forEach((cb) =>
            cb({ endCoordinates: { height: 300, screenY: 544 } })
          );
        });
        expect(
          StyleSheet.flatten(
            iosView.getByTestId("create-lifting-keyboard-viewport").props.style
          )
        ).toMatchObject({ paddingBottom: 216 });
        iosView.unmount();
      } finally {
        Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
        addListenerSpy.mockRestore();
      }
    });

    it("disables inner scrolling on multiline notes inputs and keeps keyboard open on scroll", () => {
      const { getByTestId } = renderScreen(twoExerciseWorkout);
      expect(getByTestId("exercise-notes-input-0").props.scrollEnabled).toBe(false);
      const list = getByTestId("lifting-exercises-reorderable-list");
      expect(list.props.keyboardShouldPersistTaps).toBe("handled");
      expect(list.props.keyboardDismissMode).toBe("none");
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
        expect(getByTestId("exercise-name-input-0").props.value).toBe("Deadlift")
      );
      expect(getByTestId("exercise-name-input-1").props.value).toBe("Squat");

      fireEvent.press(getByTestId("save-lifting-workout-btn"));
      await waitFor(() => expect(getByText("Overwrite")).toBeTruthy());
      fireEvent.press(getByText("Overwrite"));
      await waitFor(() => expect(mockNavigation.popToTop).toHaveBeenCalled());

      const saved = await getLiftingWorkouts();
      expect(saved[0].exercises.map((e) => e.name)).toEqual(["Deadlift", "Squat"]);
    });

    it("renders a visible permanent drag-indicator grab bar on each exercise card that initiates drag immediately on pressIn", async () => {
      await saveLiftingWorkouts([twoExerciseWorkout]);
      const { getByTestId, getAllByTestId, getByText, mockNavigation } = renderScreen(twoExerciseWorkout);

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
        expect(getByTestId("exercise-name-input-0").props.value).toBe("Deadlift")
      );
      expect(getByTestId("exercise-name-input-1").props.value).toBe("Squat");

      fireEvent.press(getByTestId("save-lifting-workout-btn"));
      await waitFor(() => expect(getByText("Overwrite")).toBeTruthy());
      fireEvent.press(getByText("Overwrite"));
      await waitFor(() => expect(mockNavigation.popToTop).toHaveBeenCalled());

      const saved = await getLiftingWorkouts();
      expect(saved[0].exercises.map((e) => e.name)).toEqual(["Deadlift", "Squat"]);
    });

    it("places the grab bar inline to the left of the Exercise Name label row with a >=44px touch target and aligns the input and remove button underneath", () => {
      const { getByTestId } = renderScreen(twoExerciseWorkout);

      const labelRow = getByTestId("exercise-label-row-0");
      const labelRowStyle = StyleSheet.flatten(labelRow.props.style);
      expect(labelRowStyle.flexDirection).toBe("row");
      expect(labelRowStyle.alignItems).toBe("center");

      const handle = within(labelRow).getByTestId("drag-handle-exercise-0");
      expect(within(labelRow).getByText("Exercise Name")).toBeTruthy();
      expect(within(labelRow).queryByTestId("exercise-name-input-0")).toBeNull();
      expect(within(labelRow).queryByTestId("remove-exercise-btn-0")).toBeNull();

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

      const inputRow = getByTestId("exercise-input-row-0");
      const inputRowStyle = StyleSheet.flatten(inputRow.props.style);
      expect(inputRowStyle.flexDirection).toBe("row");
      expect(within(inputRow).getByTestId("exercise-name-input-0")).toBeTruthy();
      expect(within(inputRow).getByTestId("remove-exercise-btn-0")).toBeTruthy();
      expect(within(inputRow).queryByTestId("drag-handle-exercise-0")).toBeNull();
    });

    it("memoizes exercise cards so starting a drag or editing one exercise does not re-render unaffected sibling cards", async () => {
      const setRowSpy = jest.spyOn(SetResistanceRowModule, "SetResistanceRow");
      const { getByTestId } = renderScreen(twoExerciseWorkout);

      await waitFor(() => {
        expect(getByTestId("drag-handle-exercise-0")).toBeTruthy();
      });

      // Clear initial mount + preference hydration renders
      setRowSpy.mockClear();

      // Press-in on exercise 0's grab bar -> only exercise 0's isActive changes; exercise 1 must not re-render
      fireEvent(getByTestId("drag-handle-exercise-0"), "pressIn");
      expect(setRowSpy).toHaveBeenCalledTimes(1);
      expect(setRowSpy.mock.calls[0][0].weightInputTestID).toBe("set-weight-input-0-0");

      // Editing exercise 0's name -> only exercise 0 re-renders; exercise 1 must not re-render
      setRowSpy.mockClear();
      fireEvent.changeText(getByTestId("exercise-name-input-0"), "Front Squat");
      expect(setRowSpy).toHaveBeenCalledTimes(1);
      expect(setRowSpy.mock.calls[0][0].weightInputTestID).toBe("set-weight-input-0-0");

      setRowSpy.mockRestore();
    });

    it("shows a dynamic 12px top scroll shadow under the header and bottom scroll shadow above the docked Save footer when content overflows", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      expect(getByTestId("lifting-editor-footer")).toBeTruthy();
      expect(queryByTestId("lifting-editor-header-shadow")).toBeNull();
      expect(queryByTestId("lifting-editor-footer-shadow")).toBeNull();

      const list = getByTestId("lifting-exercises-reorderable-list");

      // At top with overflow below -> bottom shadow visible, top shadow hidden
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(queryByTestId("lifting-editor-header-shadow")).toBeNull();
      const bottomShadow = getByTestId("lifting-editor-footer-shadow");
      expect(StyleSheet.flatten(bottomShadow.props.style).height).toBe(1);

      // Scrolled mid-way -> both top and bottom shadows visible
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 120 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      const topShadow = getByTestId("lifting-editor-header-shadow");
      expect(StyleSheet.flatten(topShadow.props.style).height).toBe(12);
      expect(getByTestId("lifting-editor-footer-shadow")).toBeTruthy();

      // Scrolled to bottom -> top shadow visible, bottom shadow hidden
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 700 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("lifting-editor-header-shadow")).toBeTruthy();
      expect(queryByTestId("lifting-editor-footer-shadow")).toBeNull();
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
        ).toMatchObject({ paddingBottom: 256 });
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

  describe("unsaved-changes back guard", () => {
    it("allows navigating back immediately without prompting when clean in create and edit modes", async () => {
      const createView = renderScreen();
      const createEvt = createView.emitBeforeRemove({ type: "GO_BACK" });
      expect(createEvt.preventDefault).not.toHaveBeenCalled();
      expect(createView.queryByText("Unsaved Changes")).toBeNull();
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
    });

    it("prompts with X, destructive Discard, and Save when dirty; X and backdrop stay; Discard leaves without saving", async () => {
      const {
        getByTestId,
        getByText,
        queryByText,
        mockNavigation,
        emitBeforeRemove,
      } = renderScreen();

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Dirty Push Day"
      );

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      expect(getByText("Unsaved Changes")).toBeTruthy();
      expect(getByTestId("custom-alert-close-button")).toBeTruthy();
      const alertButtons = within(getByTestId("custom-alert-buttons"));
      expect(
        StyleSheet.flatten(alertButtons.getByLabelText("Discard").props.style)
          .backgroundColor
      ).toBe(Colors.destructive);
      expect(
        StyleSheet.flatten(alertButtons.getByLabelText("Save").props.style)
          .backgroundColor
      ).toBe(Colors.primary);

      // X dismisses and stays with edits intact
      fireEvent.press(getByTestId("custom-alert-close-button"));
      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
      });
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();
      expect(getByTestId("lifting-workout-name-input").props.value).toBe(
        "Dirty Push Day"
      );

      // Backdrop dismisses and stays
      const evt2 = emitBeforeRemove(action);
      expect(evt2.preventDefault).toHaveBeenCalledTimes(1);
      fireEvent.press(getByTestId("custom-alert-backdrop"));
      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
      });
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();

      // Discard leaves without saving
      const evt3 = emitBeforeRemove(action);
      expect(evt3.preventDefault).toHaveBeenCalledTimes(1);
      fireEvent.press(within(getByTestId("custom-alert-buttons")).getByText("Discard"));
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      expect(await getLiftingWorkouts()).toHaveLength(0);
    });

    it("directly overwrites an existing workout and exits when tapping Save from the unsaved-changes alert", async () => {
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

      fireEvent.press(within(getByTestId("custom-alert-buttons")).getByText("Save"));

      await waitFor(() => {
        expect(mockNavigation.dispatch).toHaveBeenCalledWith(action);
      });
      expect(queryByText("Save Changes?")).toBeNull();

      const saved = await getLiftingWorkouts();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("lift_direct_overwrite");
      expect(saved[0].name).toBe("Pull Base Updated");
    });

    it("dismisses unsaved alert, shows validation alert, and stays on screen when Save fails validation", async () => {
      const {
        getByTestId,
        getByText,
        queryByText,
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

      fireEvent.press(within(getByTestId("custom-alert-buttons")).getByText("Save"));

      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
        expect(getByText("Missing Information")).toBeTruthy();
        expect(
          getByText("Please add at least one exercise with a name.")
        ).toBeTruthy();
      });
      expect(mockNavigation.dispatch).not.toHaveBeenCalled();
      expect(mockNavigation.popToTop).not.toHaveBeenCalled();
    });
  });

  describe("shared Weight Lifting Workout import preview", () => {
    it("renders import preview banner and saves as a brand new workout without overwriting existing workouts", async () => {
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

      const { getByTestId, getByText, queryByText, mockNavigation } = renderScreen(
        importedWorkout,
        true
      );

      expect(getByTestId("lifting-import-banner")).toBeTruthy();
      expect(getByText("Review & Import Shared Workout")).toBeTruthy();
      expect(getByTestId("lifting-workout-name-input").props.value).toBe(
        "Shared Push Day"
      );
      expect(getByTestId("exercise-name-input-0").props.value).toBe("Bench Press");

      fireEvent.press(getByTestId("save-lifting-workout-btn"));

      await waitFor(() => {
        expect(mockNavigation.popToTop).toHaveBeenCalled();
      });
      // Must NOT prompt Overwrite
      expect(queryByText("Save Changes?")).toBeNull();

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
      fireEvent.press(getByTestId("header-add-exercise-btn"));
      fireEvent.press(getByTestId("btn-add-custom-exercise"));

      // Centered column headers
      for (const label of ["Set", "Reps", "Weight (lbs)"]) {
        const headerStyle = StyleSheet.flatten(getByText(label).props.style);
        expect(headerStyle.textAlign).toBe("center");
      }

      // 16px corner radius and centered values on reps & weight inputs
      for (const id of ["set-reps-input-0-0", "set-weight-input-0-0"]) {
        const inputStyle = StyleSheet.flatten(getByTestId(id).props.style);
        expect(inputStyle.borderRadius).toBe(16);
        expect(inputStyle.textAlign).toBe("center");
        expect(inputStyle.textAlignVertical).toBe("center");
        expect(inputStyle.includeFontPadding).toBe(false);
        expect(inputStyle.paddingHorizontal).toBe(Spacing.sm);
      }

      // 16px corner radius on resistance mode toggle
      const modeToggle = getByTestId("set-mode-toggle-0-0");
      expect(StyleSheet.flatten(modeToggle.props.style).borderRadius).toBe(16);

      // 16px corner radius on band pill when toggled to band mode
      fireEvent.press(modeToggle);
      const bandPill = getByTestId("set-band-pill-0-0");
      expect(StyleSheet.flatten(bandPill.props.style).borderRadius).toBe(16);

      // 16px corner radius, consistent touch-target height, and balanced alignment on Add Set
      const addSetStyle = StyleSheet.flatten(
        getByTestId("btn-add-set-0").props.style
      );
      expect(addSetStyle.borderRadius).toBe(16);
      expect(addSetStyle.minHeight).toBeGreaterThanOrEqual(44);
      expect(addSetStyle.alignSelf).toBe("stretch");
    });

    it("styles each Exercise card delete button to match HIIT Timer delete button and removes redundant bottom margin under Exercise notes", () => {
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
      const { getByTestId } = renderScreen(existing);

      const removeBtn = getByTestId("remove-exercise-btn-0");
      const removeBtnStyle = StyleSheet.flatten(removeBtn.props.style);
      expect(removeBtnStyle.width).toBe(TOUCH_TARGET.icon);
      expect(removeBtnStyle.height).toBe(TOUCH_TARGET.icon);
      expect(removeBtnStyle.borderRadius).toBe(RADIUS.md);
      expect(removeBtnStyle.borderWidth).toBe(1);
      expect(removeBtnStyle.borderColor).toBe(Colors.destructive);
      expect(removeBtnStyle.backgroundColor).toBe(Colors.destructiveSurface);

      const trashIcon = within(removeBtn).getByTestId("icon-trash-outline");
      expect(trashIcon.props.size).toBe(22);

      const notesWrapper = getByTestId("exercise-notes-input-0").parent;
      const notesWrapperStyle = StyleSheet.flatten(notesWrapper?.props.style);
      expect(notesWrapperStyle?.marginBottom ?? 0).toBe(0);

      fireEvent.press(removeBtn);
      expect(getByTestId("empty-exercises-card")).toBeTruthy();
    });
  });

  describe("Workout Color dropdown", () => {
    it("toggles the inline swatch tray, selects a color, collapses the tray, and persists color on save", async () => {
      const { getByTestId, queryByTestId, mockNavigation } = renderScreen();

      expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
      expect(queryByTestId("workout-color-tray")).toBeNull();

      fireEvent.press(getByTestId("workout-color-trigger"));
      expect(getByTestId("workout-color-tray")).toBeTruthy();

      fireEvent.press(getByTestId("workout-color-option-#F95738"));
      expect(queryByTestId("workout-color-tray")).toBeNull();
      expect(
        StyleSheet.flatten(
          getByTestId("workout-color-trigger-swatch").props.style
        ).backgroundColor
      ).toBe("#F95738");

      fireEvent.changeText(
        getByTestId("lifting-workout-name-input"),
        "Orange Push"
      );
      fireEvent.press(getByTestId("header-add-exercise-btn"));
      fireEvent.press(getByTestId("btn-add-custom-exercise"));
      fireEvent.changeText(getByTestId("exercise-name-input-0"), "Bench Press");

      fireEvent.press(getByTestId("save-lifting-workout-btn"));
      await waitFor(() => expect(mockNavigation.popToTop).toHaveBeenCalled());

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
        StyleSheet.flatten(
          getByTestId("workout-color-trigger-swatch").props.style
        ).backgroundColor
      ).toBe("#1ACC6C");

      // Changing to None marks draft dirty
      fireEvent.press(getByTestId("workout-color-trigger"));
      fireEvent.press(getByTestId("workout-color-option-none"));
      expect(getByTestId("workout-color-trigger-none")).toBeTruthy();

      const evt = emitBeforeRemove({ type: "GO_BACK" });
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      // Dismiss unsaved alert (Save directly overwrites & exits)
      fireEvent.press(getByText("Save"));
      await waitFor(() => expect(mockNavigation.dispatch).toHaveBeenCalled());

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
      expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
    });

    it("renders the bare-circle Workout Color trigger with no pill background override", () => {
      const { getByTestId } = renderScreen();
      const triggerStyle = StyleSheet.flatten(
        getByTestId("workout-color-trigger").props.style
      );
      expect(triggerStyle.backgroundColor).toBeUndefined();
      expect(triggerStyle.borderWidth).toBeUndefined();
    });
  });

  describe("Add Exercise header button and single-overlay bottom sheet", () => {
    it("removes inline footer add buttons and renders an optically right-aligned header + button", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      expect(queryByTestId("btn-add-from-library")).toBeNull();
      expect(queryByTestId("btn-add-custom-exercise")).toBeNull();

      const headerAddBtn = getByTestId("header-add-exercise-btn");
      expect(headerAddBtn.props.accessibilityRole).toBe("button");
      expect(headerAddBtn.props.accessibilityLabel).toBe("Add Exercise");
      const btnStyle = StyleSheet.flatten(headerAddBtn.props.style);
      expect(btnStyle.width).toBe(TOUCH_TARGET.icon);
      expect(btnStyle.height).toBe(TOUCH_TARGET.icon);
      expect(btnStyle.marginRight).toBe(-10);
    });

    it("opens the chooser sheet from header +, transitions in-place to library mode with back arrow and hardware back support, and closes on close button or selection", async () => {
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

        // Open chooser sheet
        fireEvent.press(getByTestId("header-add-exercise-btn"));
        expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);
        expect(getByTestId("add-exercise-chooser-sheet")).toBeTruthy();
        expect(getByText("Add Exercise")).toBeTruthy();
        expect(getByTestId("btn-add-from-library")).toBeTruthy();
        expect(getByTestId("btn-add-custom-exercise")).toBeTruthy();

        const closeBtn = getByTestId("btn-close-add-exercise-sheet");
        const closeBtnStyle = StyleSheet.flatten(closeBtn.props.style);
        expect(closeBtnStyle.width).toBe(TOUCH_TARGET.icon);
        expect(closeBtnStyle.height).toBe(TOUCH_TARGET.icon);
        expect(closeBtnStyle.marginRight).toBe(-10);

        // Transition in-place to Exercise Library picker inside the same single sheet
        fireEvent.press(getByTestId("btn-add-from-library"));
        expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);
        expect(queryByTestId("add-exercise-chooser-sheet")).toBeNull();
        expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();

        // Back arrow returns to chooser mode without closing the sheet
        fireEvent.press(getByTestId("exercise-picker-back-btn"));
        expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);
        expect(getByTestId("add-exercise-chooser-sheet")).toBeTruthy();

        // Enter library again and press Android hardware back -> returns to chooser
        fireEvent.press(getByTestId("btn-add-from-library"));
        expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();
        act(() => {
          fireHardwareBack();
        });
        expect(getByTestId("add-exercise-chooser-sheet")).toBeTruthy();

        // Hardware back in chooser mode closes the sheet
        act(() => {
          fireHardwareBack();
        });
        expect(queryByTestId("add-exercise-chooser-sheet")).toBeNull();

        // Reopen and close via close button
        fireEvent.press(getByTestId("header-add-exercise-btn"));
        expect(getByTestId("add-exercise-chooser-sheet")).toBeTruthy();
        fireEvent.press(getByTestId("btn-close-add-exercise-sheet"));
        expect(queryByTestId("add-exercise-chooser-sheet")).toBeNull();
      } finally {
        backSpy.mockRestore();
      }
    });

    it("closes the chooser sheet immediately and appends a custom exercise when Add Custom Exercise is pressed", () => {
      const { getByTestId, queryByTestId } = renderScreen();

      fireEvent.press(getByTestId("header-add-exercise-btn"));
      expect(getByTestId("add-exercise-chooser-sheet")).toBeTruthy();

      fireEvent.press(getByTestId("btn-add-custom-exercise"));
      expect(queryByTestId("add-exercise-chooser-sheet")).toBeNull();
      expect(getByTestId("exercise-card-0")).toBeTruthy();
      expect(queryByTestId("empty-exercises-card")).toBeNull();
    });

    it("shows updated + hint copy on the empty-exercises card and opens the chooser sheet when tapped", () => {
      const { getByTestId, getByText } = renderScreen();

      const emptyCard = getByTestId("empty-exercises-card");
      expect(emptyCard.props.accessibilityRole).toBe("button");
      expect(
        getByText(
          "No exercises yet. Tap + to add from the Exercise Library or create a custom exercise."
        )
      ).toBeTruthy();

      fireEvent.press(emptyCard);
      expect(getByTestId("add-exercise-chooser-sheet")).toBeTruthy();
    });
  });
});
