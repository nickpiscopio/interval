import React from "react";
import { AppState, Keyboard, Platform, Share, StyleSheet, TextInput } from "react-native";
import { act, render, fireEvent, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import * as Haptics from "expo-haptics";
import * as Reanimated from "react-native-reanimated";

import CreateRoutineScreen from "../CreateRoutineScreen";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";
import { getLiftingWorkouts, saveLiftingWorkouts } from "../../services/liftingService";
import { getRoutines, upsertRoutine } from "../../services/routineService";
import { DecodedSharedRoutine } from "../../utils/timerSharing";
import { getUserStats } from "../../services/badgeService";
import { AchievementAlertProvider } from "../../context/AchievementAlertContext";
import { resetAchievementAlertState } from "../../services/achievementAlertBus";
import * as analyticsService from "../../services/analyticsService";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, SHADOWS } from "../../constants/Spacing";
import { HEADER_TRANSITION_LOCKOUT_MS } from "../../hooks/useCollapsibleEditorHeader";

const sampleTimer: Timer = {
  id: "timer_1",
  name: "HIIT Blast",
  rounds: 3,
  intervals: [{ id: "i1", name: "Sprint", duration: 30, color: "#1A6CCC" }],
  createdAt: 1000,
};

const sampleLifting: LiftingWorkout = {
  id: "lift_1",
  name: "Push Day",
  createdAt: 1000,
  updatedAt: 1000,
  exercises: [
    {
      id: "ex1",
      name: "Bench Press",
      usedBand: false,
      sets: [{ id: "s1", reps: 8, weightLbs: 135 }],
    },
  ],
};

const renderScreen = (props: any) =>
  render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AlertProvider>
        <ToastProvider>
          <CreateRoutineScreen {...props} />
        </ToastProvider>
      </AlertProvider>
    </GestureHandlerRootView>
  );

function createGuardNav(options?: { canGoBack?: boolean }) {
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

  const navigation: any = {
    canGoBack: jest.fn(() => canGoBackValue),
    goBack: jest.fn(() => {
      const action = { type: "GO_BACK" };
      const { preventDefault } = triggerBeforeRemove(action);
      if (!preventDefault.mock.calls.length) {
        bypassNextDispatchGuard = true;
        navigation.dispatch(action);
      }
    }),
    navigate: jest.fn((_name: string, _params?: any) => {
      // Faithfully models React Navigation: navigate() does not remove the
      // current screen and therefore does NOT fire beforeRemove.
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

  return { navigation, emitBeforeRemove, executedActions };
}

function pressBackToAutoSave(getByTestId: (id: string) => any) {
  fireEvent.press(getByTestId("btn-back-create-routine"));
}

function openKebabAndPressDelete(getByTestId: (id: string) => any) {
  fireEvent.press(getByTestId("btn-routine-menu"));
  fireEvent.press(getByTestId("btn-delete-routine"));
}

describe("CreateRoutineScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([sampleTimer]));
    await saveLiftingWorkouts([sampleLifting]);
  });

  it("validates missing name and empty slots on back press with Discard + OK options", async () => {
    const { navigation } = createGuardNav();
    const { getByTestId, getByText, queryByText, queryByTestId } = renderScreen({
      navigation,
      route: { params: undefined },
    });

    // Whitespace-only name -> dirty draft -> Back shows missing-name validation with Discard and OK
    fireEvent.changeText(getByTestId("input-routine-name"), "   ");
    pressBackToAutoSave(getByTestId);
    await waitFor(() => {
      expect(getByText("Please enter a name for your routine.")).toBeTruthy();
      expect(getByText("Discard")).toBeTruthy();
      expect(getByText("OK")).toBeTruthy();
    });
    expect(queryByTestId("toast-banner")).toBeNull();
    fireEvent.press(getByText("OK"));
    await waitFor(() => {
      expect(
        queryByText("Please enter a name for your routine.") === null
      ).toBe(true);
    });
    expect(navigation.dispatch).not.toHaveBeenCalled();

    // Valid name with zero slots -> Back shows missing-slots validation with Discard and OK
    fireEvent.changeText(getByTestId("input-routine-name"), "Hybrid Split");
    pressBackToAutoSave(getByTestId);
    await waitFor(() => {
      expect(
        getByText("Please add at least one workout to your routine.")
      ).toBeTruthy();
      expect(getByText("Discard")).toBeTruthy();
      expect(getByText("OK")).toBeTruthy();
    });
    expect(queryByTestId("toast-banner")).toBeNull();
    expect(navigation.dispatch).not.toHaveBeenCalled();

    // Tapping OK keeps the draft intact on screen
    fireEvent.press(getByText("OK"));
    expect(getByTestId("input-routine-name").props.value).toBe("Hybrid Split");
    expect(navigation.dispatch).not.toHaveBeenCalled();

    // Pressing Back again and tapping Discard exits without creating a routine
    pressBackToAutoSave(getByTestId);
    await waitFor(() => {
      expect(getByText("Discard")).toBeTruthy();
    });
    fireEvent.press(getByText("Discard"));
    expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    expect(await getRoutines()).toHaveLength(0);
  });

  it("discards invalid edits in edit mode on Back without modifying the previously saved routine", async () => {
    const existingRoutine: Routine = {
      id: "routine_keep_intact",
      name: "Original Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_1", workoutType: "timer", workoutId: sampleTimer.id },
      ],
    };
    await upsertRoutine(existingRoutine);

    const { navigation } = createGuardNav();
    const { getByTestId, getByText, queryByTestId } = renderScreen({
      navigation,
      route: { params: { routine: existingRoutine } },
    });

    await waitFor(() => {
      expect(getByText("HIIT Blast")).toBeTruthy();
    });

    // Clear routine name so the draft becomes invalid
    fireEvent.changeText(getByTestId("input-routine-name"), "");
    pressBackToAutoSave(getByTestId);

    await waitFor(() => {
      expect(getByText("Please enter a name for your routine.")).toBeTruthy();
      expect(getByText("Discard")).toBeTruthy();
    });

    fireEvent.press(getByText("Discard"));

    expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    expect(queryByTestId("toast-banner")).toBeNull();
    const stored = await getRoutines();
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe("Original Split");
    expect(stored[0].slots).toHaveLength(1);
  });

  it("creates a routine with mixed Timers, Weight Lifting Workouts, and duplicate slots via silent Back auto-save, shows saved toast, and logs routine_created", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const { navigation } = createGuardNav();
    const { getByTestId, getByText, queryByText } = renderScreen({
      navigation,
      route: { params: undefined },
    });

    fireEvent.changeText(getByTestId("input-routine-name"), "Push HIIT Push");

    // Add Push Day (1st time) via Add Workout FAB
    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => expect(getByTestId("pick-lifting-lift_1")).toBeTruthy());
    fireEvent.press(getByTestId("pick-lifting-lift_1"));

    // Add HIIT Blast
    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => expect(getByTestId("pick-timer-timer_1")).toBeTruthy());
    fireEvent.press(getByTestId("pick-timer-timer_1"));

    // Add Push Day (2nd time - duplicate)
    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => expect(getByTestId("pick-lifting-lift_1")).toBeTruthy());
    fireEvent.press(getByTestId("pick-lifting-lift_1"));

    pressBackToAutoSave(getByTestId);

    await waitFor(() => {
      expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    });

    // No unsaved-changes modal; saved toast is displayed
    expect(queryByText("Unsaved Changes")).toBeNull();
    expect(getByText("Push HIIT Push saved.")).toBeTruthy();

    const saved = await getRoutines();
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe("Push HIIT Push");
    expect(saved[0].headIndex).toBe(0);
    expect(saved[0].slots).toHaveLength(3);
    expect(saved[0].slots.map((s) => s.workoutId)).toEqual([
      "lift_1",
      "timer_1",
      "lift_1",
    ]);
    // Each duplicate slot has a distinct slotId
    expect(saved[0].slots[0].slotId).not.toBe(saved[0].slots[2].slotId);

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success
    );
    expect(logEventSpy).toHaveBeenCalledWith("routine_created", {
      mode: "create",
      slot_count: 3,
      timer_count: 1,
      lifting_count: 2,
    });
  });

  it("edits an existing routine in rotated order, allows removing a slot, resets headIndex to 0 via silent Back auto-save, and supports deletion via kebab menu", async () => {
    const existing: Routine = {
      id: "r_edit",
      name: "Old Split",
      createdAt: 1000,
      lastPerformedAt: 2000,
      headIndex: 1, // timer_1 is currently at head
      slots: [
        { slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" },
        { slotId: "slot_b", workoutType: "timer", workoutId: "timer_1" },
      ],
    };
    await upsertRoutine(existing);

    const { navigation } = createGuardNav();
    const { getByTestId, getByText } = renderScreen({
      navigation,
      route: { params: { routine: existing } },
    });

    await waitFor(() => {
      expect(getByTestId("routine-slot-row-slot_b")).toBeTruthy();
      expect(getByTestId("routine-slot-row-slot_a")).toBeTruthy();
    });

    // Remove slot_a, rename, save via silent Back auto-save
    fireEvent.press(getByTestId("btn-remove-slot-slot_a"));
    fireEvent.changeText(getByTestId("input-routine-name"), "Updated Split");
    pressBackToAutoSave(getByTestId);

    await waitFor(() =>
      expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" })
    );
    expect(getByText("Updated Split saved.")).toBeTruthy();

    const afterSave = await getRoutines();
    expect(afterSave).toHaveLength(1);
    expect(afterSave[0].name).toBe("Updated Split");
    expect(afterSave[0].headIndex).toBe(0);
    expect(afterSave[0].slots.map((s) => s.slotId)).toEqual(["slot_b"]);

    // Delete routine via Edit-mode kebab menu
    navigation.navigate.mockClear();
    openKebabAndPressDelete(getByTestId);
    await waitFor(() => expect(getByText("Delete")).toBeTruthy());
    fireEvent.press(getByText("Delete"));

    await waitFor(async () => {
      expect(await getRoutines()).toEqual([]);
      expect(navigation.popToTop).toHaveBeenCalledTimes(1);
    });
    expect(navigation.navigate).not.toHaveBeenCalledWith("Root");
  });

  it("renders an edge-to-edge white top card with rounded bottom corners, embedded editable Routine name input, back button, and no static screen title across Create, Edit, and Import modes", () => {
    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const createScreen = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    // Static create/edit/import header title is removed
    expect(createScreen.queryByText("Create Routine")).toBeNull();
    expect(createScreen.queryByRole("header")).toBeNull();

    const topCard = createScreen.getByTestId("routine-editor-header");
    const topCardStyle = StyleSheet.flatten(topCard.props.style);
    expect(topCardStyle.backgroundColor).toBe(Colors.surface.card);
    expect(topCardStyle.borderBottomLeftRadius).toBe(RADIUS.md);
    expect(topCardStyle.borderBottomRightRadius).toBe(RADIUS.md);
    expect(topCardStyle.marginHorizontal ?? 0).toBe(0);
    expect(topCardStyle.marginLeft ?? 0).toBe(0);
    expect(topCardStyle.marginRight ?? 0).toBe(0);
    // Card padding lives inside the expand Pressable so the full padded card area is tappable
    expect(topCardStyle.paddingTop ?? 0).toBe(0);
    expect(topCardStyle.paddingBottom ?? 0).toBe(0);
    expect(topCardStyle.paddingHorizontal ?? 0).toBe(0);
    expect(topCardStyle.shadowColor).toBe(SHADOWS.card.shadowColor);
    expect(topCardStyle.elevation).toBe(SHADOWS.card.elevation);

    const expandTrigger = within(topCard).getByTestId("routine-header-expand-trigger");
    const headerContentStyle = StyleSheet.flatten(
      within(expandTrigger).getByTestId("routine-header-content").props.style
    );
    expect(headerContentStyle.paddingTop).toBeGreaterThanOrEqual(44); // insets.top is 44 in jest.setup.js
    expect(headerContentStyle.paddingHorizontal).toBe(Spacing.screen);

    // Back button and Routine name input live inside the top card (not inside the list), without Workout Color
    expect(within(topCard).getByTestId("btn-back-create-routine")).toBeTruthy();
    expect(within(topCard).getByTestId("icon-arrow-back")).toBeTruthy();
    expect(within(topCard).queryByTestId("workout-color-trigger")).toBeNull();
    const nameInput = within(topCard).getByTestId("input-routine-name");
    expect(nameInput.props.editable).not.toBe(false);
    const nameInputStyle = StyleSheet.flatten(nameInput.props.style);
    expect(nameInputStyle.backgroundColor).toBe(Colors.transparent);
    expect(nameInputStyle.borderWidth).toBe(0);
    expect(
      within(createScreen.getByTestId("routine-slots-reorderable-list")).queryByTestId(
        "input-routine-name"
      )
    ).toBeNull();
    createScreen.unmount();

    // Edit mode also omits static "Edit Routine" title
    const existing: Routine = {
      id: "r_hdr_title",
      name: "Push Pull",
      createdAt: 1000,
      headIndex: 0,
      slots: [{ slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" }],
    };
    const editScreen = renderScreen({
      navigation: mockNav,
      route: { params: { routine: existing } },
    });
    expect(editScreen.queryByText("Edit Routine")).toBeNull();
    expect(
      within(editScreen.getByTestId("routine-editor-header")).getByTestId(
        "input-routine-name"
      ).props.value
    ).toBe("Push Pull");
    editScreen.unmount();

    // Import mode omits static "Import Routine" title and places import banner directly below the top card
    const importedRoutine: DecodedSharedRoutine = {
      name: "Shared Split",
      slots: [{ slotId: "imp_slot_1", workoutType: "timer", refIndex: 0 }],
      bundledTimers: [sampleTimer],
      bundledLiftingWorkouts: [],
    };
    const importScreen = renderScreen({
      navigation: mockNav,
      route: { params: { importedRoutine } },
    });
    expect(importScreen.queryByText("Import Routine")).toBeNull();
    const container = importScreen.getByTestId("routine-editor-container");
    const childTestIds = container.children
      .map((child: any) => child?.props?.testID)
      .filter(Boolean);
    expect(childTestIds.indexOf("routine-editor-header")).toBeLessThan(
      childTestIds.indexOf("routine-import-banner")
    );
    expect(childTestIds.indexOf("routine-import-banner")).toBe(
      childTestIds.indexOf("routine-editor-header") + 1
    );
    importScreen.unmount();
  });

  it("renders a bottom-right 56x56 Add Workout FAB instead of an inline footer button across Create, Edit, and Import modes", async () => {
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, queryByTestId, getByText, queryByText, unmount } =
      renderScreen({
        navigation: mockNav,
        route: { params: undefined },
      });

    const emptyHint = getByTestId("empty-routine-slots");
    expect(emptyHint.props.accessibilityRole).toBeUndefined();
    expect(emptyHint.props.onPress).toBeUndefined();
    const emptyHintStyle = StyleSheet.flatten(emptyHint.props.style);
    expect(emptyHintStyle.backgroundColor).toBeUndefined();
    expect(emptyHintStyle.shadowOpacity).toBeUndefined();
    expect(queryByTestId("icon-add-circle")).toBeNull();
    expect(
      getByText(
        "Tap Add Workout below to build your split with Timers, Weight Lifting Workouts, or both."
      )
    ).toBeTruthy();

    // Old inline footer button is absent
    expect(queryByText("Add Workout")).toBeNull();
    const list = getByTestId("routine-slots-reorderable-list");
    expect(list.props.ListFooterComponent).toBeUndefined();
    expect(within(list).queryByTestId("btn-add-routine-slot")).toBeNull();

    // Bottom-right FAB matches Routines tab FAB dimensions, radius, color, icon, and elevation
    const fabContainer = getByTestId("routine-add-workout-fab-container");
    const fabContainerStyle = StyleSheet.flatten(fabContainer.props.style);
    expect(fabContainerStyle.position).toBe("absolute");
    expect(fabContainerStyle.right).toBe(Spacing.screen);

    const addFab = getByTestId("btn-add-routine-slot");
    expect(addFab.props.accessibilityRole).toBe("button");
    expect(addFab.props.accessibilityLabel).toBe("Add Workout");
    const addFabStyle = StyleSheet.flatten(addFab.props.style);
    expect(addFabStyle.width).toBe(56);
    expect(addFabStyle.height).toBe(56);
    expect(addFabStyle.borderRadius).toBe(RADIUS.md);
    expect(addFabStyle.backgroundColor).toBe(Colors.primary);
    expect(addFabStyle.shadowColor).toBe("#000000");
    expect(addFabStyle.shadowOpacity).toBe(SHADOWS.fab.shadowOpacity);
    expect(addFabStyle.elevation).toBe(SHADOWS.fab.elevation);
    expect(within(addFab).getByTestId("icon-add")).toBeTruthy();

    // Tapping the FAB triggers light haptic feedback and opens the workout picker sheet
    fireEvent.press(addFab);
    expect(Haptics.impactAsync).toHaveBeenCalledWith(
      Haptics.ImpactFeedbackStyle.Light
    );
    await waitFor(() => expect(getByTestId("pick-lifting-lift_1")).toBeTruthy());

    // Selecting a workout hides the empty hint while keeping the FAB visible
    fireEvent.press(getByTestId("pick-lifting-lift_1"));
    expect(queryByTestId("empty-routine-slots")).toBeNull();
    expect(getByTestId("btn-add-routine-slot")).toBeTruthy();

    // Also add a Timer and a duplicate Weight Lifting Workout via the FAB
    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => expect(getByTestId("pick-timer-timer_1")).toBeTruthy());
    fireEvent.press(getByTestId("pick-timer-timer_1"));

    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => expect(getByTestId("pick-lifting-lift_1")).toBeTruthy());
    fireEvent.press(getByTestId("pick-lifting-lift_1"));

    expect(getByText("HIIT Blast")).toBeTruthy();
    unmount();

    // Edit mode also renders the bottom-right FAB and omits the inline footer button
    const existingRoutine: Routine = {
      id: "r_fab_edit",
      name: "Existing Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [{ slotId: "slot_1", workoutType: "lifting", workoutId: "lift_1" }],
    };
    const editScreen = renderScreen({
      navigation: mockNav,
      route: { params: { routine: existingRoutine } },
    });
    expect(editScreen.queryByText("Add Workout")).toBeNull();
    expect(
      editScreen.getByTestId("routine-slots-reorderable-list").props
        .ListFooterComponent
    ).toBeUndefined();
    expect(editScreen.getByTestId("btn-add-routine-slot")).toBeTruthy();
    editScreen.unmount();

    // Import mode also renders the bottom-right FAB and omits the inline footer button
    const importedRoutine: DecodedSharedRoutine = {
      name: "Shared Split",
      slots: [{ slotId: "imp_slot_1", workoutType: "timer", refIndex: 0 }],
      bundledTimers: [sampleTimer],
      bundledLiftingWorkouts: [],
    };
    const importScreen = renderScreen({
      navigation: mockNav,
      route: { params: { importedRoutine } },
    });
    expect(importScreen.queryByText("Add Workout")).toBeNull();
    expect(
      importScreen.getByTestId("routine-slots-reorderable-list").props
        .ListFooterComponent
    ).toBeUndefined();
    expect(importScreen.getByTestId("btn-add-routine-slot")).toBeTruthy();
    importScreen.unmount();
  });

  it("renders a 12px scroll shadow when scrolled in the Add Workout to Routine sheet and resets it on reopen", async () => {
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, queryByTestId } = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() =>
      expect(getByTestId("routine-picker-scroll-view")).toBeTruthy()
    );

    const pickerScroll = getByTestId("routine-picker-scroll-view");

    // Unscrolled initially -> no shadow
    expect(queryByTestId("routine-picker-scroll-shadow")).toBeNull();

    // Scroll down -> 12px shadow appears beneath sheet header
    fireEvent.scroll(pickerScroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 40 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    const shadow = getByTestId("routine-picker-scroll-shadow");
    expect(shadow).toBeTruthy();
    expect(StyleSheet.flatten(shadow.props.style).height).toBe(12);

    // Scroll back to top -> shadow hides
    fireEvent.scroll(pickerScroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("routine-picker-scroll-shadow")).toBeNull();

    // Scroll down, close, and reopen -> shadow state resets cleanly
    fireEvent.scroll(pickerScroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 60 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(getByTestId("routine-picker-scroll-shadow")).toBeTruthy();

    fireEvent.press(getByTestId("btn-close-workout-picker"));
    expect(queryByTestId("routine-picker-scroll-view")).toBeNull();

    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() =>
      expect(getByTestId("routine-picker-scroll-view")).toBeTruthy()
    );
    expect(queryByTestId("routine-picker-scroll-shadow")).toBeNull();
  });

  it("declares drag-to-reorder hint, button roles, and picker sheet header role", async () => {
    const existingRoutine = {
      id: "r_a11y",
      name: "PPL Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_1", workoutType: "lifting" as const, workoutId: "lift_1" },
      ],
    };

    const { getByTestId, getAllByRole, findByTestId } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { routine: existingRoutine } },
    });

    const dragHandle = await findByTestId("drag-handle-slot-slot_1");
    expect(dragHandle.props.accessibilityRole).toBe("button");
    expect(dragHandle.props.accessibilityHint).toBe(
      "Press and drag to change order"
    );

    expect(getByTestId("btn-remove-slot-slot_1").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("btn-routine-menu").props.accessibilityRole).toBe(
      "button"
    );

    fireEvent.press(getByTestId("btn-add-routine-slot"));
    const headers = getAllByRole("header");
    expect(headers.some((h) => h.props.children === "Add Workout to Routine")).toBe(
      true
    );
    expect(getByTestId("btn-close-workout-picker").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByTestId("pick-lifting-lift_1").props.accessibilityRole).toBe(
      "button"
    );
  });

  it("emits routine_deleted analytics event at the Firebase SDK seam when deleting a routine", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const existing: Routine = {
        id: "r_del",
        name: "Private Routine Title",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" },
          { slotId: "slot_b", workoutType: "timer", workoutId: "timer_1" },
        ],
      };
      await upsertRoutine(existing);

      const mockNav: any = {
        goBack: jest.fn(),
        navigate: jest.fn(),
        popToTop: jest.fn(),
      };
      const { getByTestId, getByText } = renderScreen({
        navigation: mockNav,
        route: { params: { routine: existing } },
      });

      await waitFor(() => {
        expect(getByTestId("btn-routine-menu")).toBeTruthy();
      });

      openKebabAndPressDelete(getByTestId);
      await waitFor(() => expect(getByText("Delete")).toBeTruthy());
      fireEvent.press(getByText("Delete"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "routine_deleted",
          { slot_count: 2 }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("does not toggle inner card floating shadow during drag so it never fights outer animated shadow interpolation", async () => {
    const existing: Routine = {
      id: "r_drag",
      name: "Drag Test Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" },
        { slotId: "slot_b", workoutType: "timer", workoutId: "timer_1" },
      ],
    };
    await upsertRoutine(existing);

    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId } = renderScreen({
      navigation: mockNav,
      route: { params: { routine: existing } },
    });

    await waitFor(() => {
      expect(getByTestId("routine-slot-row-slot_a")).toBeTruthy();
    });

    // Activate drag on first slot
    fireEvent(getByTestId("drag-handle-slot-slot_a"), "pressIn");

    // Outer ReorderableRow owns the animated floating shadow
    const outerRowStyle = StyleSheet.flatten(
      getByTestId("reorderable-item-0").props.style
    );
    expect(outerRowStyle.elevation).toBe(SHADOWS.floating.elevation);
    expect(outerRowStyle.shadowOpacity).toBe(SHADOWS.floating.shadowOpacity);

    // Inner slot card must keep resting SHADOWS.card (not SHADOWS.floating)
    const innerCardStyle = StyleSheet.flatten(
      getByTestId("routine-slot-row-slot_a").props.style
    );
    expect(innerCardStyle.elevation).toBe(SHADOWS.card.elevation);
    expect(innerCardStyle.shadowOpacity).toBe(SHADOWS.card.shadowOpacity);
  });

  it("unlocks Routine Architect via Instant Achievement Alert when creating a new Routine, and does not re-increment when editing", async () => {
    resetAchievementAlertState();
    const { navigation } = createGuardNav();
    const { getByTestId, findByTestId, findByText } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <AchievementAlertProvider>
            <CreateRoutineScreen
              navigation={navigation}
              route={{ key: "CreateRoutine", name: "CreateRoutine", params: undefined } as any}
            />
          </AchievementAlertProvider>
        </AlertProvider>
      </GestureHandlerRootView>
    );

    fireEvent.changeText(getByTestId("input-routine-name"), "First Routine");
    fireEvent.press(getByTestId("btn-add-routine-slot"));
    fireEvent.press(await findByTestId("pick-lifting-lift_1"));
    pressBackToAutoSave(getByTestId);

    await waitFor(() => {
      expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    });

    // Instant Achievement Alert surfaces Routine Architect
    expect(await findByTestId("instant-achievement-overlay")).toBeTruthy();
    expect(await findByText("Routine Architect")).toBeTruthy();

    const statsAfterCreate = await getUserStats();
    expect(statsAfterCreate.totalRoutinesCreated).toBe(1);
    expect(statsAfterCreate.unlockedBadgeIds).toContain("routine_architect");

    // Editing the saved Routine must NOT increment totalRoutinesCreated
    const [savedRoutine] = await getRoutines();
    const editGuard = createGuardNav();
    const { getByTestId: getEditByTestId } = renderScreen({
      navigation: editGuard.navigation,
      route: { params: { routine: savedRoutine } },
    });

    await waitFor(() => {
      expect(getEditByTestId("btn-routine-menu")).toBeTruthy();
    });
    fireEvent.changeText(getEditByTestId("input-routine-name"), "Renamed Routine");
    pressBackToAutoSave(getEditByTestId);

    await waitFor(() => {
      expect(editGuard.navigation.dispatch).toHaveBeenCalledWith({
        type: "GO_BACK",
      });
    });

    const statsAfterEdit = await getUserStats();
    expect(statsAfterEdit.totalRoutinesCreated).toBe(1);
    resetAchievementAlertState();
  });
  it("tucks Delete Routine inside an Edit-mode-only top-right kebab menu, omits the bottom Save footer, and hides the kebab menu in Create and Import modes", async () => {
    const existing: Routine = {
      id: "r_hdr",
      name: "Header Delete",
      createdAt: 1000,
      headIndex: 0,
      slots: [{ slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" }],
    };
    const editScreen = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { routine: existing } },
    });
    const header = editScreen.getByTestId("routine-editor-header");
    const menuTrigger = within(header).getByTestId("btn-routine-menu");
    expect(menuTrigger).toBeTruthy();
    expect(within(menuTrigger).getByTestId("icon-ellipsis-vertical")).toBeTruthy();
    // Destructive Delete action is hidden until kebab menu is opened
    expect(editScreen.queryByTestId("btn-delete-routine")).toBeNull();

    fireEvent.press(menuTrigger);
    expect(editScreen.getByTestId("routine-kebab-menu")).toBeTruthy();
    const deleteItem = editScreen.getByTestId("btn-delete-routine");
    expect(deleteItem).toBeTruthy();
    expect(within(deleteItem).getByTestId("icon-trash-outline")).toBeTruthy();

    expect(editScreen.queryByTestId("routine-editor-footer")).toBeNull();
    expect(editScreen.queryByTestId("btn-save-routine")).toBeNull();
    expect(editScreen.queryByTestId("primary-button-surface")).toBeNull();
    editScreen.unmount();

    const createScreen = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: undefined },
    });
    expect(createScreen.queryByTestId("btn-routine-menu")).toBeNull();
    expect(createScreen.queryByTestId("btn-delete-routine")).toBeNull();
    expect(createScreen.queryByTestId("routine-editor-footer")).toBeNull();
    expect(createScreen.queryByTestId("btn-save-routine")).toBeNull();
    expect(createScreen.queryByTestId("primary-button-surface")).toBeNull();
    createScreen.unmount();

    const importedRoutine: DecodedSharedRoutine = {
      name: "Shared Split",
      slots: [{ slotId: "imp_slot_1", workoutType: "timer", refIndex: 0 }],
      bundledTimers: [sampleTimer],
      bundledLiftingWorkouts: [],
    };
    const importScreen = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { importedRoutine } },
    });
    expect(importScreen.queryByTestId("btn-routine-menu")).toBeNull();
    expect(importScreen.queryByTestId("btn-delete-routine")).toBeNull();
    expect(importScreen.queryByTestId("routine-editor-footer")).toBeNull();
    expect(importScreen.queryByTestId("btn-save-routine")).toBeNull();
    expect(importScreen.queryByTestId("primary-button-surface")).toBeNull();
    importScreen.unmount();
  });

  it("omits both top and bottom scroll shadow overlays even when the workout list scrolls", async () => {
    const { getByTestId, queryByTestId } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: undefined },
    });
    expect(queryByTestId("routine-editor-header-shadow")).toBeNull();
    expect(queryByTestId("routine-editor-footer-shadow")).toBeNull();

    const list = getByTestId("routine-slots-reorderable-list");
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 40 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("routine-editor-header-shadow")).toBeNull();
    expect(queryByTestId("routine-editor-footer-shadow")).toBeNull();
  });

  it("collapses the top card into 2-line bold text without dismissing the keyboard on downward scroll (> 8px), supports 2-line expanded name input where Done dismisses keyboard, shows muted placeholder when empty, and expands on upward scroll", () => {
    let now = 1_000_000;
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    try {
      const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
      const { getByTestId, queryByTestId } = renderScreen({
        navigation: mockNav,
        route: { params: undefined },
      });

      const list = getByTestId("routine-slots-reorderable-list");
      const expandedPaddingBottom = StyleSheet.flatten(
        getByTestId("routine-header-content").props.style
      ).paddingBottom;
      const expandedNameFieldStyle = StyleSheet.flatten(
        getByTestId("routine-header-name-field").props.style
      );
      expect(expandedNameFieldStyle.borderWidth).toBe(1);
      expect(expandedNameFieldStyle.borderRadius).toBe(RADIUS.md);
      expect(expandedNameFieldStyle.paddingHorizontal).toBe(Spacing.md);

      // Starts active/expanded on mount with 2-line wrapping input where Done dismisses keyboard
      const initialInput = getByTestId("input-routine-name");
      expect(initialInput).toBeTruthy();
      expect(initialInput.props.editable).toBe(true);
      expect(initialInput.props.multiline).toBe(true);
      expect(initialInput.props.blurOnSubmit).toBe(true);
      expect(initialInput.props.returnKeyType).toBe("done");
      expect(
        StyleSheet.flatten(getByTestId("routine-header-input-layer").props.style)
          .opacity
      ).toBe(1);
      expect(getByTestId("routine-header-input-layer").props.pointerEvents).toBe(
        "auto"
      );
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer", {
            includeHiddenElements: true,
          }).props.style
        ).opacity
      ).toBe(0);

      // Small downward scroll (<= 8px) stays active/expanded
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 8 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer", {
            includeHiddenElements: true,
          }).props.style
        ).opacity
      ).toBe(0);
      expect(dismissSpy).not.toHaveBeenCalled();

      // Downward scroll past 8px collapses with muted placeholder when Routine name is empty without dismissing keyboard
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 24 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(dismissSpy).not.toHaveBeenCalled();
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
      const hiddenInputLayer = getByTestId("routine-header-input-layer", {
        includeHiddenElements: true,
      });
      expect(StyleSheet.flatten(hiddenInputLayer.props.style).opacity).toBe(0);
      expect(hiddenInputLayer.props.pointerEvents).toBe("none");
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer").props.style
        ).opacity
      ).toBe(1);
      const emptyCollapsedText = getByTestId("routine-header-collapsed-name");
      expect(emptyCollapsedText.props.children).toBe("e.g. Push / Pull / Legs");
      expect(emptyCollapsedText.props.numberOfLines).toBe(2);
      expect(emptyCollapsedText.props.ellipsizeMode).toBe("tail");
      expect(StyleSheet.flatten(emptyCollapsedText.props.style).color).toBe(
        Colors.textScale.muted
      );
      const collapsedPaddingBottom = StyleSheet.flatten(
        getByTestId("routine-header-content").props.style
      ).paddingBottom;
      expect(collapsedPaddingBottom).toBeLessThan(expandedPaddingBottom);
      const collapsedNameFieldStyle = StyleSheet.flatten(
        getByTestId("routine-header-name-field").props.style
      );
      expect(collapsedNameFieldStyle.borderWidth).toBe(0);
      expect(collapsedNameFieldStyle.borderRadius).toBe(0);
      expect(collapsedNameFieldStyle.paddingHorizontal).toBe(Spacing.xs);

      // Upward scroll after transition settles expands the top card back to editable state
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 10 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
      expect(
        StyleSheet.flatten(getByTestId("routine-header-input-layer").props.style)
          .opacity
      ).toBe(1);
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer", {
            includeHiddenElements: true,
          }).props.style
        ).opacity
      ).toBe(0);

      // Pressing Done / newline in name input strips newlines and dismisses keyboard
      fireEvent.changeText(
        getByTestId("input-routine-name"),
        "Upper Lower\nFull Body Conditioning Split"
      );
      expect(getByTestId("input-routine-name").props.value).toBe(
        "Upper Lower Full Body Conditioning Split"
      );
      expect(dismissSpy).toHaveBeenCalledTimes(1);

      // Scroll down again after transition settles -> displays 2-line bold Routine name
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 48 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer").props.style
        ).opacity
      ).toBe(1);
      const namedCollapsedText = getByTestId("routine-header-collapsed-name");
      expect(namedCollapsedText.props.children).toBe(
        "Upper Lower Full Body Conditioning Split"
      );
      expect(namedCollapsedText.props.numberOfLines).toBe(2);
      expect(namedCollapsedText.props.ellipsizeMode).toBe("tail");
      const namedStyle = StyleSheet.flatten(namedCollapsedText.props.style);
      expect(namedStyle.color).toBe(Colors.textScale.primary);
      expect(namedStyle.fontFamily).toBe("Poppins-Bold");
    } finally {
      dismissSpy.mockRestore();
      dateNowSpy.mockRestore();
    }
  });

  it("keeps the Routine header expanded on short lists and ignores layout-induced scroll bounce during collapse/expand transitions", () => {
    let now = 2_000_000;
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    try {
      const { getByTestId, queryByTestId } = renderScreen({
        navigation: { goBack: jest.fn(), navigate: jest.fn() },
        route: { params: undefined },
      });
      const list = getByTestId("routine-slots-reorderable-list");

      // Short list (overflow = 40px) does not collapse
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 24 },
          contentSize: { width: 375, height: 540 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer", {
            includeHiddenElements: true,
          }).props.style
        ).opacity
      ).toBe(0);

      // Long list collapses once and ignores immediate layout-induced bounce to 0
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 48 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer").props.style
        ).opacity
      ).toBe(1);

      now += 50;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 560 },
        },
      });
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer").props.style
        ).opacity
      ).toBe(1);
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
    } finally {
      dateNowSpy.mockRestore();
    }
  });

  it("interpolates animated top card colors using design tokens without scientific notation when collapse progress approaches 1", () => {
    const withTimingSpy = jest
      .spyOn(Reanimated, "withTiming")
      .mockImplementation(() => 1 - 9.85285e-7);

    try {
      const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
      const { getByTestId } = renderScreen({
        navigation: mockNav,
        route: { params: undefined },
      });

      const list = getByTestId("routine-slots-reorderable-list");
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 24 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });

      const nameFieldStyle = StyleSheet.flatten(
        getByTestId("routine-header-name-field").props.style
      );
      expect([Colors.borderInput, Colors.transparent]).toContain(
        nameFieldStyle.borderColor
      );
      expect([Colors.surface.card, Colors.transparent]).toContain(
        nameFieldStyle.backgroundColor
      );
      expect(String(nameFieldStyle.borderColor)).not.toMatch(/e-/i);
      expect(String(nameFieldStyle.backgroundColor)).not.toMatch(/e-/i);
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("expands the collapsed top card without auto-focusing the Routine name input when tapped outside Back and Delete, while keeping Back and Delete interactive", async () => {
    const focusSpy = jest
      .spyOn(TextInput.prototype, "focus")
      .mockImplementation(jest.fn());
    const existing: Routine = {
      id: "r_tap_expand",
      name: "Full Body",
      createdAt: 1000,
      headIndex: 0,
      slots: [{ slotId: "slot_1", workoutType: "lifting", workoutId: "lift_1" }],
    };
    await upsertRoutine(existing);

    const { navigation } = createGuardNav();
    const { getByTestId, queryByTestId, getByText } = renderScreen({
      navigation,
      route: { params: { routine: existing } },
    });

    await waitFor(() => {
      expect(getByTestId("routine-slot-row-slot_1")).toBeTruthy();
    });

    const list = getByTestId("routine-slots-reorderable-list");

    // Scroll down to collapse the top card
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 40 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(
      getByTestId("input-routine-name", { includeHiddenElements: true }).props
        .editable
    ).toBe(false);
    expect(
      StyleSheet.flatten(
        getByTestId("routine-header-collapsed-name-layer").props.style
      ).opacity
    ).toBe(1);

    // Tap the collapsed card -> expands and immediately focuses the Routine name input
    let now = Date.now();
    const dateNowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
    try {
      // Tap the collapsed card -> expands without auto-focusing the Routine name input
      fireEvent.press(getByTestId("routine-header-expand-trigger"));
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
      expect(
        StyleSheet.flatten(
          getByTestId("routine-header-collapsed-name-layer", {
            includeHiddenElements: true,
          }).props.style
        ).opacity
      ).toBe(0);
      expect(focusSpy).not.toHaveBeenCalled();

      // Collapse again after transition settles and verify kebab menu Delete still triggers delete confirmation while collapsed
      now += HEADER_TRANSITION_LOCKOUT_MS + 10;
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 80 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
    } finally {
      dateNowSpy.mockRestore();
    }
    openKebabAndPressDelete(getByTestId);
    await waitFor(() => expect(getByText("Delete")).toBeTruthy());
    fireEvent.press(getByText("Cancel"));

    // Verify Back button still navigates back while collapsed
    fireEvent.press(getByTestId("btn-back-create-routine"));
    expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });

    focusSpy.mockRestore();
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
      const { getByTestId } = renderScreen({
        navigation: { goBack: jest.fn(), navigate: jest.fn() },
        route: { params: undefined },
      });
      const list = getByTestId("routine-slots-reorderable-list");
      const nameInput = getByTestId("input-routine-name");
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
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
      expect(dismissSpy).not.toHaveBeenCalled();

      // Tapping outside title input on header dismisses keyboard cleanly and keeps header expanded
      fireEvent.press(getByTestId("routine-header-expand-trigger"));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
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
      expect(getByTestId("input-routine-name").props.editable).toBe(true);

      // Legitimate downward scroll collapses header; y <= 0 during lockout reconciles after lockout expires
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 60 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 500 },
        },
      });
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
      jest.advanceTimersByTime(50);
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 375, height: 1200 },
          layoutMeasurement: { width: 375, height: 560 },
        },
      });
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
      act(() => {
        jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
      });
      expect(getByTestId("input-routine-name").props.editable).toBe(true);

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
      expect(
        getByTestId("input-routine-name", { includeHiddenElements: true }).props
          .editable
      ).toBe(false);
      fireEvent.press(getByTestId("routine-header-expand-trigger"));
      expect(getByTestId("input-routine-name").props.editable).toBe(true);
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      addListenerSpy.mockRestore();
      dismissSpy.mockRestore();
      focusSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("anchors the FAB above the bottom safe area with matching list clearance and keeps the keyboard open on drag", () => {
    const { getByTestId, queryByTestId } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: undefined },
    });

    expect(queryByTestId("routine-editor-footer")).toBeNull();

    const listContainer = getByTestId("routine-editor-list-container");
    const listContainerStyle = StyleSheet.flatten(listContainer.props.style);
    expect(listContainerStyle.flex).toBe(1);
    expect(listContainerStyle.overflow).toBe("hidden");

    const expectedFabBottom = Math.max(34, Spacing.md) + Spacing.sm; // insets.bottom is 34 in jest.setup.js
    const fabContainerStyle = StyleSheet.flatten(
      getByTestId("routine-add-workout-fab-container").props.style
    );
    expect(fabContainerStyle.bottom).toBe(expectedFabBottom);

    const list = getByTestId("routine-slots-reorderable-list");
    expect(list.props.keyboardDismissMode).toBe("none");
    expect(list.props.keyboardShouldPersistTaps).toBe("handled");
    expect(
      StyleSheet.flatten(list.props.contentContainerStyle).paddingBottom
    ).toBe(expectedFabBottom + 56 + Spacing.md);
  });

  it("keeps slot grab bar and remove button touch targets at least 44px with tightened spacing", async () => {
    const existing: Routine = {
      id: "r_layout",
      name: "Layout",
      createdAt: 1000,
      headIndex: 0,
      slots: [{ slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" }],
    };
    const { findByTestId } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { routine: existing } },
    });
    const row = StyleSheet.flatten((await findByTestId("routine-slot-row-slot_a")).props.style);
    const handle = StyleSheet.flatten((await findByTestId("drag-handle-slot-slot_a")).props.style);
    const remove = StyleSheet.flatten((await findByTestId("btn-remove-slot-slot_a")).props.style);
    expect(row.paddingLeft).toBeLessThan(16);
    expect(row.paddingRight).toBeLessThan(16);
    expect(handle.height).toBeGreaterThanOrEqual(44);
    expect(remove.width).toBeGreaterThanOrEqual(44);
    expect(remove.height).toBeGreaterThanOrEqual(44);
  });

  it("completes navigation back when a back stack exists, and navigates to Root when there is no back stack", async () => {
    const backGuard = createGuardNav({ canGoBack: true });
    const backView = renderScreen({
      navigation: backGuard.navigation,
      route: { params: undefined },
    });
    fireEvent.changeText(backView.getByTestId("input-routine-name"), "New One");
    fireEvent.press(backView.getByTestId("btn-add-routine-slot"));
    fireEvent.press(
      await waitFor(() => backView.getByTestId("pick-lifting-lift_1"))
    );
    pressBackToAutoSave(backView.getByTestId);
    await waitFor(() =>
      expect(backGuard.navigation.dispatch).toHaveBeenCalledWith({
        type: "GO_BACK",
      })
    );
    expect(backGuard.navigation.navigate).not.toHaveBeenCalled();
    backView.unmount();

    const rootGuard = createGuardNav({ canGoBack: false });
    const rootView = renderScreen({
      navigation: rootGuard.navigation,
      route: { params: undefined },
    });
    fireEvent.changeText(
      rootView.getByTestId("input-routine-name"),
      "Deep Link Routine"
    );
    fireEvent.press(rootView.getByTestId("btn-add-routine-slot"));
    fireEvent.press(
      await waitFor(() => rootView.getByTestId("pick-lifting-lift_1"))
    );
    pressBackToAutoSave(rootView.getByTestId);
    await waitFor(() =>
      expect(rootGuard.executedActions).toEqual([
        {
          type: "RESET",
          payload: { index: 0, routes: [{ name: "Root" }] },
        },
      ])
    );
    expect(rootGuard.navigation.navigate).not.toHaveBeenCalled();
    expect(rootGuard.navigation.goBack).not.toHaveBeenCalled();
    rootView.unmount();
  });

  it("presents the populated Add Workout sheet with a 90% snap point, flex-based scrolling for 30+ items, and appends a RoutineSlot when tapping an item near the bottom", async () => {
    const manyTimers: Timer[] = Array.from({ length: 30 }, (_, i) => ({
      ...sampleTimer,
      id: `timer_${i}`,
      name: `Timer ${i}`,
    }));
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify(manyTimers));
    const { getByTestId, queryByTestId, getByText } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: undefined },
    });

    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => expect(getByTestId("pick-timer-timer_29")).toBeTruthy());

    // Sheet mounts in explicit-snap-point full-height mode rather than dynamic-sizing BottomSheetView
    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.snapPoints).toEqual(["90%"]);
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(false);
    expect(modal.props.sheetProps.maxDynamicContentSize).toBeUndefined();

    const sheetContent = StyleSheet.flatten(
      getByTestId("bottom-sheet-content").props.style
    );
    expect(sheetContent.flex).toBe(1);

    // Scroll wrapper and BottomSheetScrollView flex to fill remaining sheet height without manual maxHeight
    const wrapper = StyleSheet.flatten(
      getByTestId("routine-picker-scroll-wrapper").props.style
    );
    expect(wrapper.flex).toBe(1);
    expect(wrapper.maxHeight).toBeUndefined();

    const scrollView = getByTestId("routine-picker-scroll-view");
    const scrollViewStyle = StyleSheet.flatten(scrollView.props.style);
    expect(scrollViewStyle.flex).toBe(1);
    expect(scrollViewStyle.maxHeight).toBeUndefined();
    expect(scrollView.props.scrollEnabled).not.toBe(false);

    // Tapping an item near the bottom appends a RoutineSlot and closes the sheet
    fireEvent.press(getByTestId("pick-timer-timer_29"));
    expect(queryByTestId("routine-picker-scroll-view")).toBeNull();
    expect(getByText("Timer 29")).toBeTruthy();
  });

  it("keeps the Add Workout sheet in compact dynamic-sizing mode when no Timers or Weight Lifting Workouts exist", async () => {
    await AsyncStorage.removeItem("@hiit_timers");
    await saveLiftingWorkouts([]);

    const { getByTestId, queryByTestId, getByText } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: undefined },
    });

    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() =>
      expect(
        getByText(
          "No Timers or Weight Lifting Workouts available yet. Create a workout first."
        )
      ).toBeTruthy()
    );

    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
    expect(modal.props.sheetProps.snapPoints).toBeUndefined();

    const sheetContent = StyleSheet.flatten(
      getByTestId("bottom-sheet-content").props.style
    );
    expect(sheetContent.flex).toBeUndefined();

    expect(queryByTestId("routine-picker-scroll-wrapper")).toBeNull();
    expect(queryByTestId("routine-picker-scroll-view")).toBeNull();
  });

  it("adjusts KeyboardViewport clearance on iOS and Android show/hide without a bottom Save footer", () => {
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
      const iosView = renderScreen({
        navigation: { goBack: jest.fn(), navigate: jest.fn() },
        route: { params: undefined },
      });
      expect(iosView.queryByTestId("routine-editor-footer")).toBeNull();
      expect(iosView.queryByTestId("btn-save-routine")).toBeNull();

      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("create-routine-keyboard-viewport").props.style
        )
      ).toMatchObject({ paddingBottom: 300 });
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          iosView.getByTestId("create-routine-keyboard-viewport").props.style
        ).paddingBottom ?? 0
      ).toBe(0);
      iosView.unmount();

      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidView = renderScreen({
        navigation: { goBack: jest.fn(), navigate: jest.fn() },
        route: { params: undefined },
      });
      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 280, screenY: 564 } })
        );
      });
      // On Android edge-to-edge with no footer offset, KeyboardViewport uses full keyboardHeight
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("create-routine-keyboard-viewport").props
            .style
        )
      ).toMatchObject({ paddingBottom: 280 });
      act(() => {
        (listeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          androidView.getByTestId("create-routine-keyboard-viewport").props
            .style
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

  describe("silent auto-save on back press, undo, background persistence, and section header parity", () => {
    it("allows navigating back immediately without saving or showing a toast when clean in create and edit modes", async () => {
      const createGuard = createGuardNav();
      const createView = renderScreen({
        navigation: createGuard.navigation,
        route: { params: undefined },
      });
      fireEvent.press(createView.getByTestId("btn-back-create-routine"));
      expect(createGuard.navigation.dispatch).toHaveBeenCalledWith({
        type: "GO_BACK",
      });
      expect(createView.queryByText("Unsaved Changes")).toBeNull();
      expect(createView.queryByTestId("toast-banner")).toBeNull();
      const createEvt = createGuard.emitBeforeRemove({ type: "GO_BACK" });
      expect(createEvt.preventDefault).not.toHaveBeenCalled();
      createView.unmount();

      const existing: Routine = {
        id: "r_clean",
        name: "Clean Split",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_1", workoutType: "lifting", workoutId: "lift_1" },
        ],
      };
      await upsertRoutine(existing);

      const editGuard = createGuardNav();
      const editView = renderScreen({
        navigation: editGuard.navigation,
        route: { params: { routine: existing } },
      });
      await waitFor(() => {
        expect(editView.getByTestId("routine-slot-row-slot_1")).toBeTruthy();
      });

      fireEvent.press(editView.getByTestId("btn-back-create-routine"));
      expect(editGuard.navigation.dispatch).toHaveBeenCalledWith({
        type: "GO_BACK",
      });
      expect(editView.queryByTestId("toast-banner")).toBeNull();
      const editEvt = editGuard.emitBeforeRemove({ type: "POP" });
      expect(editEvt.preventDefault).not.toHaveBeenCalled();
      expect(editView.queryByText("Unsaved Changes")).toBeNull();
    });

    it("auto-saves silently on system/hardware back without showing an unsaved-changes modal and displays the saved toast", async () => {
      const existing: Routine = {
        id: "r_direct_save",
        name: "Old Routine",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_1", workoutType: "lifting", workoutId: "lift_1" },
        ],
      };
      await upsertRoutine(existing);

      const { navigation, emitBeforeRemove } = createGuardNav();
      const { getByTestId, getByText, queryByText } = renderScreen({
        navigation,
        route: { params: { routine: existing } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_1")).toBeTruthy();
      });

      fireEvent.changeText(
        getByTestId("input-routine-name"),
        "Updated Routine"
      );

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);
      expect(queryByText("Unsaved Changes")).toBeNull();

      await waitFor(() => {
        expect(navigation.dispatch).toHaveBeenCalledWith(action);
      });
      expect(getByText("Updated Routine saved.")).toBeTruthy();

      const saved = await getRoutines();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe("r_direct_save");
      expect(saved[0].name).toBe("Updated Routine");
    });

    it("shows validation alert and stays on screen when auto-save on back fails validation", async () => {
      const { navigation, emitBeforeRemove } = createGuardNav();
      const { getByTestId, getByText, queryByText, queryByTestId } = renderScreen({
        navigation,
        route: { params: undefined },
      });

      // Dirty name with zero slots -> validation fails
      fireEvent.changeText(getByTestId("input-routine-name"), "Empty Routine");

      const action = { type: "GO_BACK" };
      const evt = emitBeforeRemove(action);
      expect(evt.preventDefault).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(queryByText("Unsaved Changes")).toBeNull();
        expect(
          getByText("Please add at least one workout to your routine.")
        ).toBeTruthy();
      });
      expect(queryByTestId("toast-banner")).toBeNull();
      expect(navigation.dispatch).not.toHaveBeenCalled();
      expect(navigation.navigate).not.toHaveBeenCalled();
    });

    it("auto-saves an unmodified shared Routine on header back in Import mode with a saved toast and resets to Root when there is no back stack", async () => {
      const importedRoutine: DecodedSharedRoutine = {
        name: "Unmodified Shared Split",
        slots: [{ slotId: "imp_slot_1", workoutType: "timer", refIndex: 0 }],
        bundledTimers: [
          {
            ...sampleTimer,
            id: "shared_timer_1",
            name: "Imported HIIT",
          },
        ],
        bundledLiftingWorkouts: [],
      };

      const saveGuard = createGuardNav({ canGoBack: false });
      const saveView = renderScreen({
        navigation: saveGuard.navigation,
        route: { params: { importedRoutine } },
      });

      fireEvent.press(saveView.getByTestId("btn-back-create-routine"));
      expect(saveView.queryByText("Unsaved Changes")).toBeNull();

      await waitFor(() => {
        expect(saveGuard.executedActions).toEqual([
          {
            type: "RESET",
            payload: { index: 0, routes: [{ name: "Root" }] },
          },
        ]);
      });
      expect(saveView.getByText("Unmodified Shared Split saved.")).toBeTruthy();
      expect(saveGuard.navigation.navigate).not.toHaveBeenCalled();
      expect(Haptics.notificationAsync).toHaveBeenCalledWith(
        Haptics.NotificationFeedbackType.Success
      );
      const saved = await getRoutines();
      expect(saved).toHaveLength(1);
      expect(saved[0].name).toBe("Unmodified Shared Split");
      saveView.unmount();
    });

    it("shows a 44x44 floating Undo button left of the + FAB only after edits and steps back one change at a time", async () => {
      const { navigation } = createGuardNav();
      const { getByTestId, queryByTestId, getAllByTestId } = renderScreen({
        navigation,
        route: { params: undefined },
      });

      // Hidden initially when no edits have been made
      expect(queryByTestId("btn-undo-routine")).toBeNull();

      // Edit 1: enter name
      fireEvent.changeText(getByTestId("input-routine-name"), "Push Pull");
      expect(getByTestId("btn-undo-routine")).toBeTruthy();
      expect(
        StyleSheet.flatten(getByTestId("btn-undo-routine").props.style)
      ).toMatchObject({
        width: 44,
        height: 44,
        shadowColor: "#000000",
        elevation: SHADOWS.fab.elevation,
      });

      // Edit 2: add Push Day slot
      fireEvent.press(getByTestId("btn-add-routine-slot"));
      await waitFor(() => expect(getByTestId("pick-lifting-lift_1")).toBeTruthy());
      fireEvent.press(getByTestId("pick-lifting-lift_1"));
      expect(getAllByTestId(/^routine-slot-row-/)).toHaveLength(1);

      // Edit 3: add HIIT Blast slot
      fireEvent.press(getByTestId("btn-add-routine-slot"));
      await waitFor(() => expect(getByTestId("pick-timer-timer_1")).toBeTruthy());
      fireEvent.press(getByTestId("pick-timer-timer_1"));
      expect(getAllByTestId(/^routine-slot-row-/)).toHaveLength(2);

      // Undo 1 -> removes HIIT Blast and shows Add undone toast
      fireEvent.press(getByTestId("btn-undo-routine"));
      expect(getAllByTestId(/^routine-slot-row-/)).toHaveLength(1);
      expect(getByTestId("input-routine-name").props.value).toBe("Push Pull");
      expect(getByTestId("toast-message").props.children).toBe("Add undone");

      // Undo 2 -> removes Push Day and shows Add undone toast
      fireEvent.press(getByTestId("btn-undo-routine"));
      expect(queryByTestId("empty-routine-slots")).toBeTruthy();
      expect(getByTestId("input-routine-name").props.value).toBe("Push Pull");
      expect(getByTestId("toast-message").props.children).toBe("Add undone");

      // Undo 3 -> clears name back to initial empty state, shows Name change undone toast, and hides Undo button
      fireEvent.press(getByTestId("btn-undo-routine"));
      expect(getByTestId("input-routine-name").props.value).toBe("");
      expect(getByTestId("toast-message").props.children).toBe(
        "Name change undone"
      );
      expect(queryByTestId("btn-undo-routine")).toBeNull();
    });

    it("shows Delete undone and Move undone toasts when undoing slot removal and reorder", async () => {
      const ReorderableListModule = require("../../components/ReorderableList");
      const { FlatList } = require("react-native");
      let capturedProps: any = null;
      const renderSpy = jest
        .spyOn(ReorderableListModule.default, "render")
        .mockImplementation((props: any, ref: any) => {
          capturedProps = props;
          return React.createElement(FlatList, {
            ref,
            testID: props.testID,
            data: props.data,
            keyExtractor: props.keyExtractor,
            renderItem: ({ item }: any) =>
              props.renderItem({ item, drag: jest.fn(), isActive: false }),
          });
        });

      const existingRoutine: Routine = {
        id: "routine_undo_toasts",
        name: "Weekly Split",
        slots: [
          {
            slotId: "slot_a",
            workoutType: "lifting",
            workoutId: "lift_1",
          },
          {
            slotId: "slot_b",
            workoutType: "timer",
            workoutId: "timer_1",
          },
        ],
        headIndex: 0,
        createdAt: 1000,
        updatedAt: 1000,
      };

      try {
        const { navigation } = createGuardNav();
        const { getByTestId, findByTestId } = renderScreen({
          navigation,
          route: { params: { routine: existingRoutine } },
        });

        await findByTestId("btn-remove-slot-slot_a");

        // Reorder slots
        act(() => {
          capturedProps.onDragEnd({
            data: [...capturedProps.data].reverse(),
          });
        });

        // Remove slot_a
        fireEvent.press(getByTestId("btn-remove-slot-slot_a"));

        // Undo delete
        fireEvent.press(getByTestId("btn-undo-routine"));
        expect(getByTestId("toast-message").props.children).toBe(
          "Delete undone"
        );

        // Undo move
        fireEvent.press(getByTestId("btn-undo-routine"));
        expect(getByTestId("toast-message").props.children).toBe("Move undone");
      } finally {
        renderSpy.mockRestore();
      }
    });

    it("auto-saves valid unsaved changes on AppState background/inactive without creating duplicate Routines on subsequent saves or back press", async () => {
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
        const { navigation } = createGuardNav();
        const { getByTestId, queryByTestId } = renderScreen({
          navigation,
          route: { params: undefined },
        });

        // Invalid draft (name only, 0 slots) -> backgrounding does not save or show alert
        fireEvent.changeText(getByTestId("input-routine-name"), "Incomplete");
        await act(async () => {
          appStateListeners.forEach((cb) => cb("background"));
        });
        expect(await getRoutines()).toHaveLength(0);

        // Add a slot -> valid draft -> backgrounding saves silently (no toast)
        fireEvent.press(getByTestId("btn-add-routine-slot"));
        await waitFor(() =>
          expect(getByTestId("pick-lifting-lift_1")).toBeTruthy()
        );
        fireEvent.press(getByTestId("pick-lifting-lift_1"));

        await act(async () => {
          appStateListeners.forEach((cb) => cb("background"));
        });

        await waitFor(async () => {
          const stored = await getRoutines();
          expect(stored).toHaveLength(1);
          expect(stored[0].name).toBe("Incomplete");
        });
        expect(queryByTestId("toast-banner")).toBeNull();

        const [{ id: persistedId }] = await getRoutines();

        // Further edit + inactive -> overwrites same record without duplicating
        fireEvent.changeText(
          getByTestId("input-routine-name"),
          "Complete Split"
        );
        await act(async () => {
          appStateListeners.forEach((cb) => cb("inactive"));
        });

        await waitFor(async () => {
          const stored = await getRoutines();
          expect(stored).toHaveLength(1);
          expect(stored[0].id).toBe(persistedId);
          expect(stored[0].name).toBe("Complete Split");
        });

        // Pressing Back with no further edits exits silently without duplicating or showing toast
        fireEvent.press(getByTestId("btn-back-create-routine"));
        expect(navigation.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
        expect(queryByTestId("toast-banner")).toBeNull();
        expect(await getRoutines()).toHaveLength(1);
      } finally {
        appStateSpy.mockRestore();
      }
    });

    it("matches RoutineDetailScreen section heading and subtitle typography and spacing for Workouts in Order and reorder hint", async () => {
      const existing: Routine = {
        id: "r_heading_parity",
        name: "Parity Split",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_a", workoutType: "lifting", workoutId: "lift_1" },
          { slotId: "slot_b", workoutType: "timer", workoutId: "timer_1" },
        ],
      };
      await upsertRoutine(existing);

      const { getByTestId } = renderScreen({
        navigation: { goBack: jest.fn(), navigate: jest.fn() },
        route: { params: { routine: existing } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-reorder-hint")).toBeTruthy();
      });

      const headingStyle = StyleSheet.flatten(
        getByTestId("routine-workouts-heading").props.style
      );
      expect(headingStyle).toMatchObject({
        fontSize: FontSize.base,
        fontFamily: FontSize.fontFamily.bold,
        color: Colors.textScale.heading,
      });

      const hintStyle = StyleSheet.flatten(
        getByTestId("routine-reorder-hint").props.style
      );
      expect(hintStyle).toMatchObject({
        fontSize: FontSize.xs,
        fontFamily: FontSize.fontFamily.regular,
        color: Colors.textScale.secondary,
        marginTop: 2,
        lineHeight: FontSize.lineHeight.xs,
      });
    });
  });

  describe("shared Routine import preview", () => {
    it("displays import banner and bundled slots, persists bundled workouts non-destructively with deduplication, remaps slot IDs, and sets headIndex to 0", async () => {
      // User already has sampleTimer ("HIIT Blast", id "timer_1") and sampleLifting ("Push Day", id "lift_1")
      const importedRoutine: DecodedSharedRoutine = {
        name: "Shared Hybrid Split",
        slots: [
          { slotId: "imp_slot_1", workoutType: "lifting", refIndex: 0 },
          { slotId: "imp_slot_2", workoutType: "timer", refIndex: 0 },
          { slotId: "imp_slot_3", workoutType: "lifting", refIndex: 0 },
        ],
        bundledTimers: [
          {
            id: "ai_shared_t1",
            name: "HIIT Blast",
            rounds: 5,
            createdAt: 0,
            intervals: [
              { id: "imp_i1", name: "Burpees", duration: 40, color: "#1ACC6C" },
            ],
          },
        ],
        bundledLiftingWorkouts: [
          {
            id: "shared_lift_l1",
            name: "Push Day",
            createdAt: 0,
            updatedAt: 0,
            exercises: [
              {
                id: "imp_ex1",
                name: "Incline Dumbbell Press",
                sets: [{ id: "imp_s1", reps: 10, weightLbs: 65, resistanceType: "weight" }],
              },
            ],
          },
        ],
      };

      const { navigation, executedActions } = createGuardNav({ canGoBack: false });
      const { getByTestId, getByText, getAllByText } = renderScreen({
        navigation,
        route: { params: { importedRoutine } },
      });

      expect(getByTestId("routine-import-banner")).toBeTruthy();
      expect(getByText("Review & Import Shared Routine")).toBeTruthy();
      expect(getByTestId("input-routine-name").props.value).toBe(
        "Shared Hybrid Split"
      );
      expect(getAllByText("Push Day")).toHaveLength(2);
      expect(getByText("HIIT Blast")).toBeTruthy();

      // Save unmodified imported Routine via silent Back auto-save
      pressBackToAutoSave(getByTestId);

      await waitFor(() => {
        expect(executedActions).toEqual([
          {
            type: "RESET",
            payload: { index: 0, routes: [{ name: "Root" }] },
          },
        ]);
      });
      expect(navigation.navigate).not.toHaveBeenCalled();

      // Verify existing user workouts were NOT overwritten and bundled workouts were persisted as NEW records
      const storedTimersRaw = await AsyncStorage.getItem("@hiit_timers");
      const storedTimers: Timer[] = storedTimersRaw ? JSON.parse(storedTimersRaw) : [];
      expect(storedTimers).toHaveLength(2);
      const originalTimer = storedTimers.find((item) => item.id === "timer_1");
      const importedTimer = storedTimers.find((item) => item.id !== "timer_1");
      expect(originalTimer?.rounds).toBe(3);
      expect(importedTimer).toBeDefined();
      expect(importedTimer!.rounds).toBe(5);
      expect(importedTimer!.createdAt).toBeGreaterThan(0);

      const storedLifting = await getLiftingWorkouts();
      expect(storedLifting).toHaveLength(2);
      const originalLifting = storedLifting.find((item) => item.id === "lift_1");
      const importedLifting = storedLifting.find((item) => item.id !== "lift_1");
      expect(originalLifting?.exercises[0].name).toBe("Bench Press");
      expect(importedLifting).toBeDefined();
      expect(importedLifting!.exercises[0].name).toBe("Incline Dumbbell Press");
      expect(importedLifting!.createdAt).toBeGreaterThan(0);

      // Verify saved Routine has headIndex: 0 and remapped slot workoutIds pointing to the newly saved records
      const storedRoutines = await getRoutines();
      expect(storedRoutines).toHaveLength(1);
      const savedRoutine = storedRoutines[0];
      expect(savedRoutine.name).toBe("Shared Hybrid Split");
      expect(savedRoutine.headIndex).toBe(0);
      expect(savedRoutine.lastPerformedAt).toBeUndefined();
      expect(savedRoutine.slots).toHaveLength(3);
      expect(savedRoutine.slots[0].workoutType).toBe("lifting");
      expect(savedRoutine.slots[0].workoutId).toBe(importedLifting!.id);
      expect(savedRoutine.slots[1].workoutType).toBe("timer");
      expect(savedRoutine.slots[1].workoutId).toBe(importedTimer!.id);
      // Repeated refIndex 0 reuses the same newly persisted lifting workout ID
      expect(savedRoutine.slots[2].workoutType).toBe("lifting");
      expect(savedRoutine.slots[2].workoutId).toBe(importedLifting!.id);
    });

    it("renders left-edge color accent bars on imported routine slot cards when bundled workouts have a color", async () => {
      const importedRoutine: DecodedSharedRoutine = {
        name: "Colored Import",
        bundledTimers: [
          { ...sampleTimer, id: "imp_t_colored", color: "#10B981" },
          { ...sampleTimer, id: "imp_t_plain" },
        ],
        bundledLiftingWorkouts: [
          { ...sampleLifting, id: "imp_l_colored", color: "#F9C74F" },
        ],
        slots: [
          { slotId: "imp_s1", workoutType: "timer", refIndex: 0 },
          { slotId: "imp_s2", workoutType: "lifting", refIndex: 0 },
          { slotId: "imp_s3", workoutType: "timer", refIndex: 1 },
        ],
      };

      const { getByTestId } = renderScreen({
        navigation: { goBack: jest.fn(), navigate: jest.fn() },
        route: { params: { importedRoutine } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-imp_s1")).toBeTruthy();
      });

      expect(
        StyleSheet.flatten(getByTestId("routine-slot-row-imp_s1").props.style)
      ).toMatchObject({
        borderLeftWidth: 6,
        borderLeftColor: "#10B981",
      });
      expect(
        StyleSheet.flatten(getByTestId("routine-slot-row-imp_s2").props.style)
      ).toMatchObject({
        borderLeftWidth: 6,
        borderLeftColor: "#F9C74F",
      });
      const plainSlotStyle = StyleSheet.flatten(
        getByTestId("routine-slot-row-imp_s3").props.style
      );
      expect(plainSlotStyle.borderLeftWidth).toBeUndefined();
      expect(plainSlotStyle.borderLeftColor).toBeUndefined();
    });
  });

  it("renders left-edge color accent bars on routine slot cards and picker rows when color is set, omits when unset or off-palette, and preserves color when adding from picker", async () => {
    const coloredTimer: Timer = {
      ...sampleTimer,
      id: "timer_colored",
      name: "Blue HIIT",
      color: " #3b82f6 ",
    };
    const offPaletteTimer: Timer = {
      ...sampleTimer,
      id: "timer_off",
      name: "Off Palette HIIT",
      color: "#999999",
    };
    const coloredLifting: LiftingWorkout = {
      ...sampleLifting,
      id: "lift_colored",
      name: "Red Push",
      color: "#E63946",
    };

    await AsyncStorage.setItem(
      "@hiit_timers",
      JSON.stringify([coloredTimer, offPaletteTimer])
    );
    await saveLiftingWorkouts([coloredLifting, sampleLifting]);

    const existingRoutine: Routine = {
      id: "rt_edit_colors",
      name: "Color Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_t_col", workoutType: "timer", workoutId: "timer_colored" },
        { slotId: "s_t_off", workoutType: "timer", workoutId: "timer_off" },
        { slotId: "s_l_plain", workoutType: "lifting", workoutId: "lift_1" },
      ],
    };

    const { getByTestId, getAllByTestId } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { routine: existingRoutine } },
    });

    await waitFor(() => {
      expect(getByTestId("routine-slot-row-s_t_col")).toBeTruthy();
      expect(getByTestId("routine-slot-row-s_t_off")).toBeTruthy();
      expect(getByTestId("routine-slot-row-s_l_plain")).toBeTruthy();
    });

    expect(
      StyleSheet.flatten(getByTestId("routine-slot-row-s_t_col").props.style)
    ).toMatchObject({
      borderLeftWidth: 6,
      borderLeftColor: "#3B82F6",
    });

    const offSlotStyle = StyleSheet.flatten(
      getByTestId("routine-slot-row-s_t_off").props.style
    );
    expect(offSlotStyle.borderLeftWidth).toBeUndefined();
    expect(offSlotStyle.borderLeftColor).toBeUndefined();

    const plainSlotStyle = StyleSheet.flatten(
      getByTestId("routine-slot-row-s_l_plain").props.style
    );
    expect(plainSlotStyle.borderLeftWidth).toBeUndefined();
    expect(plainSlotStyle.borderLeftColor).toBeUndefined();

    // Open Add Workout to Routine picker
    fireEvent.press(getByTestId("btn-add-routine-slot"));

    await waitFor(() => {
      expect(getByTestId("pick-timer-timer_colored")).toBeTruthy();
      expect(getByTestId("pick-timer-timer_off")).toBeTruthy();
      expect(getByTestId("pick-lifting-lift_colored")).toBeTruthy();
      expect(getByTestId("pick-lifting-lift_1")).toBeTruthy();
    });

    expect(
      StyleSheet.flatten(getByTestId("pick-timer-timer_colored").props.style)
    ).toMatchObject({
      borderLeftWidth: 6,
      borderLeftColor: "#3B82F6",
    });
    expect(
      StyleSheet.flatten(getByTestId("pick-lifting-lift_colored").props.style)
    ).toMatchObject({
      borderLeftWidth: 6,
      borderLeftColor: "#E63946",
    });

    const offPickerStyle = StyleSheet.flatten(
      getByTestId("pick-timer-timer_off").props.style
    );
    expect(offPickerStyle.borderLeftWidth).toBeUndefined();
    expect(offPickerStyle.borderLeftColor).toBeUndefined();

    const plainPickerStyle = StyleSheet.flatten(
      getByTestId("pick-lifting-lift_1").props.style
    );
    expect(plainPickerStyle.borderLeftWidth).toBeUndefined();
    expect(plainPickerStyle.borderLeftColor).toBeUndefined();

    // Add colored lifting workout from picker and verify new slot card gets the accent bar
    fireEvent.press(getByTestId("pick-lifting-lift_colored"));

    await waitFor(() => {
      const slotRows = getAllByTestId(/^routine-slot-row-/);
      expect(slotRows).toHaveLength(4);
      const addedRow = slotRows[3];
      expect(StyleSheet.flatten(addedRow.props.style)).toMatchObject({
        borderLeftWidth: 6,
        borderLeftColor: "#E63946",
      });
    });
  });

  it("omits numbered position circles while keeping drag handles and unifies Weight Lifting slot and picker colors to Colors.primary", async () => {
    const existingRoutine: Routine = {
      id: "r_unified_colors",
      name: "Unified Colors Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_lift", workoutType: "lifting", workoutId: "lift_1" },
        { slotId: "slot_timer", workoutType: "timer", workoutId: "timer_1" },
      ],
    };

    const { getByTestId, queryByText } = renderScreen({
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { routine: existingRoutine } },
    });

    await waitFor(() => {
      expect(getByTestId("routine-slot-row-slot_lift")).toBeTruthy();
      expect(getByTestId("routine-slot-row-slot_timer")).toBeTruthy();
    });

    // Numbered position circles are removed; permanent drag handles and remove buttons remain
    expect(queryByText("1")).toBeNull();
    expect(queryByText("2")).toBeNull();
    expect(getByTestId("drag-handle-slot-slot_lift")).toBeTruthy();
    expect(getByTestId("drag-handle-slot-slot_timer")).toBeTruthy();
    expect(getByTestId("btn-remove-slot-slot_lift")).toBeTruthy();
    expect(getByTestId("btn-remove-slot-slot_timer")).toBeTruthy();

    // Weight Lifting slot type icon and text use Colors.primary
    const liftSlot = getByTestId("routine-slot-row-slot_lift");
    expect(within(liftSlot).getByTestId("icon-barbell").props.color).toBe(
      Colors.primary
    );
    expect(
      StyleSheet.flatten(within(liftSlot).getByText("Weight Lifting").props.style).color
    ).toBe(Colors.primary);

    // HIIT Timer slot type icon and text also use Colors.primary
    const timerSlot = getByTestId("routine-slot-row-slot_timer");
    expect(within(timerSlot).getByTestId("icon-timer-outline").props.color).toBe(
      Colors.primary
    );
    expect(
      StyleSheet.flatten(within(timerSlot).getByText("HIIT Timer").props.style).color
    ).toBe(Colors.primary);

    // Workout picker Weight Lifting icon uses Colors.primary
    fireEvent.press(getByTestId("btn-add-routine-slot"));
    await waitFor(() => {
      expect(getByTestId("pick-lifting-lift_1")).toBeTruthy();
      expect(getByTestId("pick-timer-timer_1")).toBeTruthy();
    });

    const liftPickerRow = getByTestId("pick-lifting-lift_1");
    expect(within(liftPickerRow).getByTestId("icon-barbell").props.color).toBe(
      Colors.primary
    );
    const timerPickerRow = getByTestId("pick-timer-timer_1");
    expect(within(timerPickerRow).getByTestId("icon-timer-outline").props.color).toBe(
      Colors.primary
    );
  });

  describe("Kebab Menu Duplicate", () => {
    const baseRoutine: Routine = {
      id: "routine_orig_1",
      name: "Weekly Split",
      createdAt: 1700000000000,
      lastPerformedAt: 1700005000000,
      headIndex: 1,
      slots: [
        { slotId: "slot_orig_1", workoutType: "lifting", workoutId: "lift_1" },
        { slotId: "slot_orig_2", workoutType: "timer", workoutId: "timer_1" },
      ],
    };

    it("shows Duplicate above Delete in edit mode and keeps the kebab menu hidden in create and import preview modes", async () => {
      // Create mode: no kebab menu
      const createNav = createGuardNav();
      const createRender = renderScreen({
        navigation: createNav.navigation,
        route: { params: undefined },
      });
      expect(createRender.queryByTestId("btn-routine-menu")).toBeNull();
      createRender.unmount();

      // Import preview mode: no kebab menu
      const importedRoutine: DecodedSharedRoutine = {
        name: "Imported Split",
        slots: [
          { slotId: "imp_slot_1", workoutType: "timer", refIndex: 0 },
        ],
        bundledTimers: [sampleTimer],
        bundledLiftingWorkouts: [],
      };
      const importNav = createGuardNav();
      const importRender = renderScreen({
        navigation: importNav.navigation,
        route: { params: { importedRoutine } },
      });
      expect(importRender.queryByTestId("btn-routine-menu")).toBeNull();
      importRender.unmount();

      // Edit mode: kebab menu shows Duplicate above Delete
      await upsertRoutine(baseRoutine);
      const editNav = createGuardNav();
      const { getByTestId } = renderScreen({
        navigation: editNav.navigation,
        route: { params: { routine: baseRoutine } },
      });

      await waitFor(() => {
        expect(getByTestId("btn-routine-menu")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-routine-menu"));

      const menuCard = getByTestId("routine-kebab-menu");
      const menuButtons = within(menuCard).getAllByRole("button");
      expect(menuButtons).toHaveLength(3);
      expect(menuButtons[0].props.testID).toBe("btn-share-routine");
      expect(menuButtons[1].props.testID).toBe("btn-duplicate-routine");
      expect(menuButtons[2].props.testID).toBe("btn-delete-routine");
    });

    it("shares the current routine via the kebab menu Share action and logs analytics on success", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
        action: Share.sharedAction,
        activityType: "com.apple.UIKit.activity.Message",
      });

      try {
        const { navigation } = createGuardNav();
        const { getByTestId } = renderScreen({
          navigation,
          route: { params: { routine: baseRoutine } },
        });

        await waitFor(() => {
          expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
        });

        fireEvent.changeText(
          getByTestId("input-routine-name"),
          "Upper Lower Split Pro"
        );
        fireEvent.press(getByTestId("btn-routine-menu"));
        fireEvent.press(getByTestId("btn-share-routine"));

        await waitFor(() => {
          expect(shareSpy).toHaveBeenCalledTimes(1);
        });

        const [shareContent, shareOptions] = shareSpy.mock.calls[0];
        expect(shareContent.title).toBe("Share Routine: Upper Lower Split Pro");
        expect(shareContent.message).toContain("Upper Lower Split Pro");
        expect(shareContent.message).toContain(
          "https://interval.plyonest.com/routine/?d="
        );
        expect(shareOptions).toEqual({
          dialogTitle: "Share Routine: Upper Lower Split Pro",
          subject: "Share Routine: Upper Lower Split Pro",
        });

        await waitFor(() => {
          expect(firebaseLogEvent).toHaveBeenCalledWith(
            expect.anything(),
            "routine_shared",
            { method: "link", slot_count: 2 }
          );
        });
      } finally {
        shareSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });

    it("handles share failures via the shared share-error handler in the Routine editor", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      const shareError = new Error("Routine share sheet failed");
      const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

      try {
        const { navigation } = createGuardNav();
        const { getByTestId, getByText } = renderScreen({
          navigation,
          route: { params: { routine: baseRoutine } },
        });

        await waitFor(() => {
          expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
        });

        fireEvent.press(getByTestId("btn-routine-menu"));
        fireEvent.press(getByTestId("btn-share-routine"));

        await waitFor(() => {
          expect(getByText("Unable to Share")).toBeTruthy();
          expect(
            getByText("Something went wrong while sharing. Please try again.")
          ).toBeTruthy();
        });

        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          shareError,
          "share.routine"
        );
      } finally {
        shareSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });

    it("blocks sharing and shows the validation alert when routine name is blank", async () => {
      const shareSpy = jest.spyOn(Share, "share");

      try {
        const { navigation } = createGuardNav();
        const { getByTestId, getByText } = renderScreen({
          navigation,
          route: { params: { routine: baseRoutine } },
        });

        await waitFor(() => {
          expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
        });

        fireEvent.changeText(getByTestId("input-routine-name"), "   ");
        fireEvent.press(getByTestId("btn-routine-menu"));
        fireEvent.press(getByTestId("btn-share-routine"));

        await waitFor(() => {
          expect(getByText("Please enter a name for your routine.")).toBeTruthy();
        });
        expect(shareSpy).not.toHaveBeenCalled();
      } finally {
        shareSpy.mockRestore();
      }
    });

    it("blocks duplication and shows the validation alert when name is blank or there are zero slots", async () => {
      await upsertRoutine(baseRoutine);

      const { navigation } = createGuardNav();
      const { getByTestId, getByText } = renderScreen({
        navigation,
        route: { params: { routine: baseRoutine } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
        expect(getByTestId("routine-slot-row-slot_orig_2")).toBeTruthy();
      });

      // Blank name -> shows missing-name validation alert, no copy created
      fireEvent.changeText(getByTestId("input-routine-name"), "   ");
      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-duplicate-routine"));

      await waitFor(() => {
        expect(getByText("Please enter a name for your routine.")).toBeTruthy();
      });
      fireEvent.press(getByText("OK"));
      expect(await getRoutines()).toHaveLength(1);

      // Restore valid name, remove all slots -> shows missing-slots validation alert, no copy created
      fireEvent.changeText(getByTestId("input-routine-name"), "Weekly Split");
      fireEvent.press(getByTestId("btn-remove-slot-slot_orig_1"));
      fireEvent.press(getByTestId("btn-remove-slot-slot_orig_2"));

      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-duplicate-routine"));

      await waitFor(() => {
        expect(
          getByText("Please add at least one workout to your routine.")
        ).toBeTruthy();
      });
      fireEvent.press(getByText("OK"));

      const stored = await getRoutines();
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe(baseRoutine.id);
    });

    it("silently auto-saves pending edits to the original, clones with incremented copy naming and fresh slotIds, switches in-place, resets undo, and shows duplicate toast", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      (firebaseLogEvent as jest.Mock).mockClear();

      try {
        const existingCopy: Routine = {
          ...baseRoutine,
          id: "routine_existing_copy",
          name: "Weekly Split (Copy)",
        };
        await upsertRoutine(baseRoutine);
        await upsertRoutine(existingCopy);

        const { navigation } = createGuardNav();
        const { getByTestId, getByText, queryByTestId, queryByText } =
          renderScreen({
            navigation,
            route: { params: { routine: baseRoutine } },
          });

        await waitFor(() => {
          expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
          expect(getByTestId("routine-slot-row-slot_orig_2")).toBeTruthy();
        });

        // Make a valid unsaved edit (add a 3rd slot) so draft is dirty and undo stack is active
        fireEvent.press(getByTestId("btn-add-routine-slot"));
        await waitFor(() => expect(getByTestId("pick-timer-timer_1")).toBeTruthy());
        fireEvent.press(getByTestId("pick-timer-timer_1"));
        expect(getByTestId("btn-undo-routine")).toBeTruthy();

        // Tap Duplicate in kebab menu
        fireEvent.press(getByTestId("btn-routine-menu"));
        fireEvent.press(getByTestId("btn-duplicate-routine"));

        await waitFor(() => {
          expect(getByText("Weekly Split (Copy 2) created")).toBeTruthy();
        });

        // Silent auto-save must NOT fire the saved toast
        expect(queryByText("Weekly Split saved.")).toBeNull();

        // Undo stack is freshly reset
        expect(queryByTestId("btn-undo-routine")).toBeNull();

        // Editor switched in-place onto the new copy
        expect(getByTestId("input-routine-name").props.value).toBe(
          "Weekly Split (Copy 2)"
        );

        // Success haptics & analytics logged
        expect(Haptics.notificationAsync).toHaveBeenCalledWith(
          Haptics.NotificationFeedbackType.Success
        );
        await waitFor(() => {
          expect(firebaseLogEvent).toHaveBeenCalledWith(
            expect.anything(),
            "routine_duplicated",
            { slot_count: 3 }
          );
        });

        // Original was saved with 3 slots; duplicate was persisted with fresh IDs, cleared lastPerformedAt, headIndex 0
        const stored = await getRoutines();
        expect(stored).toHaveLength(3);
        const savedOriginal = stored.find((r) => r.id === baseRoutine.id);
        const savedDuplicate = stored.find(
          (r) => r.name === "Weekly Split (Copy 2)"
        );
        expect(savedOriginal?.slots).toHaveLength(3);
        expect(savedOriginal?.lastPerformedAt).toBe(baseRoutine.lastPerformedAt);

        expect(savedDuplicate).toBeDefined();
        expect(savedDuplicate!.id).not.toBe(baseRoutine.id);
        expect(savedDuplicate!.lastPerformedAt).toBeUndefined();
        expect(savedDuplicate!.headIndex).toBe(0);
        expect(savedDuplicate!.slots).toHaveLength(3);
        expect(savedDuplicate!.slots.map((s) => s.workoutId)).toEqual(
          savedOriginal!.slots.map((s) => s.workoutId)
        );
        expect(savedDuplicate!.slots.map((s) => s.workoutType)).toEqual(
          savedOriginal!.slots.map((s) => s.workoutType)
        );
        const originalSlotIds = new Set(savedOriginal!.slots.map((s) => s.slotId));
        savedDuplicate!.slots.forEach((slot) => {
          expect(originalSlotIds.has(slot.slotId)).toBe(false);
        });
      } finally {
        (global as any).__DEV__ = originalDev;
      }
    });

    it("targets the newly created duplicate for subsequent edits and Delete while keeping the original intact", async () => {
      await upsertRoutine(baseRoutine);

      const { navigation } = createGuardNav();
      const { getByTestId, getByText } = renderScreen({
        navigation,
        route: { params: { routine: baseRoutine } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
      });

      // Duplicate the routine
      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-duplicate-routine"));

      await waitFor(() => {
        expect(getByText("Weekly Split (Copy) created")).toBeTruthy();
      });

      const storedAfterDuplicate = await getRoutines();
      const duplicateRoutine = storedAfterDuplicate.find(
        (r) => r.id !== baseRoutine.id
      )!;
      expect(duplicateRoutine).toBeDefined();

      // Rename the copy and trigger background auto-save -> updates only the copy, keeps lastPerformedAt undefined
      fireEvent.changeText(getByTestId("input-routine-name"), "Custom Copy");
      act(() => {
        (AppState as any)._emit?.("change", "background");
      });

      // Also verify Delete from kebab menu confirms using the copy's name and deletes only the copy
      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-delete-routine"));

      await waitFor(() => {
        expect(
          getByText(/Custom Copy/)
        ).toBeTruthy();
        expect(getByText("Delete")).toBeTruthy();
      });
      fireEvent.press(getByText("Delete"));

      await waitFor(() => {
        expect(navigation.popToTop).toHaveBeenCalledTimes(1);
      });

      const storedAfterDelete = await getRoutines();
      expect(storedAfterDelete).toHaveLength(1);
      expect(storedAfterDelete[0].id).toBe(baseRoutine.id);
      expect(storedAfterDelete[0].name).toBe("Weekly Split");
      expect(storedAfterDelete[0].lastPerformedAt).toBe(
        baseRoutine.lastPerformedAt
      );
    });

    it("updates the underlying RoutineDetail route params to the duplicate routineId when opened with returnTo='RoutineDetail' and returns cleanly on Back", async () => {
      await upsertRoutine(baseRoutine);

      const { navigation, executedActions } = createGuardNav();
      navigation.getState = jest.fn(() => ({
        index: 2,
        routes: [
          { key: "Root-1", name: "Root" },
          {
            key: "RoutineDetail-key-1",
            name: "RoutineDetail",
            params: { routineId: baseRoutine.id },
          },
          {
            key: "CreateRoutine-key-1",
            name: "CreateRoutine",
            params: { routine: baseRoutine, returnTo: "RoutineDetail" },
          },
        ],
      }));

      const { getByTestId, getByText } = renderScreen({
        navigation,
        route: {
          params: { routine: baseRoutine, returnTo: "RoutineDetail" },
        },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
      });

      // Duplicate the routine
      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-duplicate-routine"));

      await waitFor(() => {
        expect(getByText("Weekly Split (Copy) created")).toBeTruthy();
      });

      const storedAfterDup = await getRoutines();
      const duplicateRoutine = storedAfterDup.find(
        (r) => r.id !== baseRoutine.id
      )!;
      expect(duplicateRoutine).toBeDefined();

      // Underlying RoutineDetail route params updated in-place to the duplicate's routineId
      expect(navigation.dispatch).toHaveBeenCalledWith({
        type: "SET_PARAMS",
        payload: { params: { routineId: duplicateRoutine.id } },
        source: "RoutineDetail-key-1",
      });

      // Rename the duplicate and press Back -> auto-saves copy and pops back to RoutineDetail
      fireEvent.changeText(getByTestId("input-routine-name"), "Renamed Copy");
      pressBackToAutoSave(getByTestId);

      await waitFor(() => {
        expect(executedActions).toContainEqual({ type: "GO_BACK" });
      });

      const storedAfterBack = await getRoutines();
      const savedCopy = storedAfterBack.find(
        (r) => r.id === duplicateRoutine.id
      );
      const savedOriginal = storedAfterBack.find(
        (r) => r.id === baseRoutine.id
      );
      expect(savedCopy?.name).toBe("Renamed Copy");
      expect(savedCopy?.lastPerformedAt).toBeUndefined();
      expect(savedOriginal?.name).toBe("Weekly Split");
    });

    it("falls back to navigating to RoutineDetail with the duplicate routineId when returnTo='RoutineDetail' and no previous RoutineDetail route is in navigation state", async () => {
      await upsertRoutine(baseRoutine);

      const { navigation } = createGuardNav();
      const { getByTestId, getByText } = renderScreen({
        navigation,
        route: {
          params: { routine: baseRoutine, returnTo: "RoutineDetail" },
        },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-duplicate-routine"));

      await waitFor(() => {
        expect(getByText("Weekly Split (Copy) created")).toBeTruthy();
      });

      const stored = await getRoutines();
      const duplicateRoutine = stored.find((r) => r.id !== baseRoutine.id)!;

      pressBackToAutoSave(getByTestId);

      await waitFor(() => {
        expect(navigation.navigate).toHaveBeenCalledWith("RoutineDetail", {
          routineId: duplicateRoutine.id,
        });
      });
    });

    it("keeps standard back navigation to the Routines tab when opened without returnTo='RoutineDetail'", async () => {
      await upsertRoutine(baseRoutine);

      const { navigation, executedActions } = createGuardNav();
      const { getByTestId, getByText } = renderScreen({
        navigation,
        route: { params: { routine: baseRoutine } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-routine-menu"));
      fireEvent.press(getByTestId("btn-duplicate-routine"));

      await waitFor(() => {
        expect(getByText("Weekly Split (Copy) created")).toBeTruthy();
      });

      pressBackToAutoSave(getByTestId);

      await waitFor(() => {
        expect(executedActions).toContainEqual({ type: "GO_BACK" });
      });
      expect(navigation.navigate).not.toHaveBeenCalled();
    });

    it("records a non-fatal error and shows an error alert if duplicating fails", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      (firebaseRecordError as jest.Mock).mockClear();
      const consoleErrorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        await upsertRoutine(baseRoutine);

        const { navigation } = createGuardNav();
        const { getByTestId, getByText } = renderScreen({
          navigation,
          route: { params: { routine: baseRoutine } },
        });

        await waitFor(() => {
          expect(getByTestId("routine-slot-row-slot_orig_1")).toBeTruthy();
        });

        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
          new Error("disk full")
        );

        fireEvent.press(getByTestId("btn-routine-menu"));
        fireEvent.press(getByTestId("btn-duplicate-routine"));

        await waitFor(() => {
          expect(getByText("Save Error")).toBeTruthy();
          expect(
            getByText("Failed to save your workout. Please try again.")
          ).toBeTruthy();
        });
        expect(firebaseRecordError).toHaveBeenCalledWith(
          expect.anything(),
          expect.any(Error),
          "storage.duplicateRoutine"
        );
      } finally {
        consoleErrorSpy.mockRestore();
        (global as any).__DEV__ = originalDev;
      }
    });
  });

  describe("Done mode (post-import)", () => {
    const savedRoutine: Routine = {
      id: "routine_done_1",
      name: "Shared Split",
      createdAt: 1700000000000,
      headIndex: 0,
      slots: [
        { slotId: "slot_done_1", workoutType: "lifting", workoutId: "lift_1" },
        { slotId: "slot_done_2", workoutType: "timer", workoutId: "timer_1" },
      ],
    };

    it("hides the left Back arrow while keeping the kebab menu, renders a bottom-docked Done button with dynamic bottom scroll shadow, and elevates the FAB row above the measured Done footer", async () => {
      await upsertRoutine(savedRoutine);
      const { navigation } = createGuardNav();

      const { getByTestId, queryByTestId, getByText } = renderScreen({
        navigation,
        route: { params: { routine: savedRoutine, doneMode: true } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_done_1")).toBeTruthy();
      });

      // Left Back arrow is hidden
      expect(queryByTestId("btn-back-create-routine")).toBeNull();

      // Kebab menu remains available
      expect(getByTestId("btn-routine-menu")).toBeTruthy();

      // Bottom-docked Done primary button renders with safe-area padding
      const doneFooter = getByTestId("routine-done-footer");
      const doneFooterStyle = StyleSheet.flatten(doneFooter.props.style);
      expect(doneFooterStyle.paddingBottom).toBeGreaterThanOrEqual(34);
      expect(getByTestId("btn-done-create-routine")).toBeTruthy();
      expect(getByText("Done")).toBeTruthy();

      // Measure footer height -> FAB row elevates cleanly above Done footer
      fireEvent(doneFooter, "layout", {
        nativeEvent: { layout: { x: 0, y: 700, width: 390, height: 102 } },
      });

      const fabContainerStyle = StyleSheet.flatten(
        getByTestId("routine-add-workout-fab-container").props.style
      );
      expect(fabContainerStyle.bottom).toBe(102 + Spacing.md);

      const list = getByTestId("routine-slots-reorderable-list");
      const listContentStyle = StyleSheet.flatten(
        list.props.contentContainerStyle
      );
      expect(listContentStyle.paddingBottom).toBeGreaterThanOrEqual(
        56 + Spacing.md * 2
      );

      // Dynamic bottom scroll shadow appears when content overflows below
      expect(queryByTestId("routine-editor-bottom-shadow")).toBeNull();
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 0 },
          contentSize: { width: 390, height: 1200 },
          layoutMeasurement: { width: 390, height: 500 },
        },
      });
      expect(getByTestId("routine-editor-bottom-shadow")).toBeTruthy();

      // Disappears when scrolled to bottom
      fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: 700 },
          contentSize: { width: 390, height: 1200 },
          layoutMeasurement: { width: 390, height: 500 },
        },
      });
      expect(queryByTestId("routine-editor-bottom-shadow")).toBeNull();
    });

    it("tapping Done without further edits navigates cleanly to Root, and tapping Done after edits flushes persistence before returning to Root", async () => {
      await upsertRoutine(savedRoutine);

      // Case 1: no further edits
      const navUnchanged = createGuardNav();
      const unchanged = renderScreen({
        navigation: navUnchanged.navigation,
        route: { params: { routine: savedRoutine, doneMode: true } },
      });
      await waitFor(() => {
        expect(
          unchanged.getByTestId("routine-slot-row-slot_done_1")
        ).toBeTruthy();
      });
      fireEvent.press(unchanged.getByTestId("btn-done-create-routine"));
      await waitFor(() => {
        expect(navUnchanged.navigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "routines",
            highlightItemId: savedRoutine.id,
            highlightToken: expect.any(Number),
          })
        );
      });
      unchanged.unmount();

      // Case 2: further edits -> flushes edits, shows toast, pops to Root
      const navEdited = createGuardNav();
      const edited = renderScreen({
        navigation: navEdited.navigation,
        route: { params: { routine: savedRoutine, doneMode: true } },
      });
      await waitFor(() => {
        expect(edited.getByTestId("routine-slot-row-slot_done_1")).toBeTruthy();
      });
      fireEvent.changeText(
        edited.getByTestId("input-routine-name"),
        "Shared Split Edited"
      );
      fireEvent.press(edited.getByTestId("btn-done-create-routine"));

      await waitFor(async () => {
        const stored = await getRoutines();
        expect(stored[0].name).toBe("Shared Split Edited");
        expect(navEdited.navigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "routines",
            highlightItemId: savedRoutine.id,
            highlightToken: expect.any(Number),
          })
        );
      });
      expect(edited.getByText("Shared Split Edited saved.")).toBeTruthy();
    });

    it("hardware back in Done mode flushes further edits and exits cleanly", async () => {
      await upsertRoutine(savedRoutine);
      const { navigation, emitBeforeRemove } = createGuardNav();

      const { getByTestId } = renderScreen({
        navigation,
        route: { params: { routine: savedRoutine, doneMode: true } },
      });

      await waitFor(() => {
        expect(getByTestId("routine-slot-row-slot_done_1")).toBeTruthy();
      });

      fireEvent.changeText(
        getByTestId("input-routine-name"),
        "Routine Back Saved"
      );

      emitBeforeRemove({ type: "GO_BACK" });

      await waitFor(async () => {
        const stored = await getRoutines();
        expect(stored[0].name).toBe("Routine Back Saved");
        expect(navigation.navigate).toHaveBeenCalledWith(
          "Root",
          expect.objectContaining({
            targetTab: "routines",
            highlightItemId: savedRoutine.id,
            highlightToken: expect.any(Number),
          })
        );
      });
    });
  });
});
