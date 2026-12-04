import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";

import CreateRoutineScreen from "../CreateRoutineScreen";
import { AlertProvider } from "../../context/AlertContext";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";
import { saveLiftingWorkouts } from "../../services/liftingService";
import { getRoutines, upsertRoutine } from "../../services/routineService";
import { getUserStats } from "../../services/badgeService";
import { AchievementAlertProvider } from "../../context/AchievementAlertContext";
import { resetAchievementAlertState } from "../../services/achievementAlertBus";
import * as analyticsService from "../../services/analyticsService";
import { SHADOWS } from "../../constants/Spacing";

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
        <CreateRoutineScreen {...props} />
      </AlertProvider>
    </GestureHandlerRootView>
  );

describe("CreateRoutineScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([sampleTimer]));
    await saveLiftingWorkouts([sampleLifting]);
  });

  it("validates missing name and empty slots before saving", async () => {
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, getByText } = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    fireEvent.press(getByTestId("primary-button-surface"));
    await waitFor(() => {
      expect(getByText("Please enter a name for your routine.")).toBeTruthy();
    });
    fireEvent.press(getByText("OK"));

    fireEvent.changeText(getByTestId("input-routine-name"), "Hybrid Split");
    fireEvent.press(getByTestId("primary-button-surface"));
    await waitFor(() => {
      expect(
        getByText("Please add at least one workout to your routine.")
      ).toBeTruthy();
    });
    expect(mockNav.goBack).not.toHaveBeenCalled();
  });

  it("creates a routine with mixed Timers, Weight Lifting Workouts, and duplicate slots, and logs routine_created", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId } = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    fireEvent.changeText(getByTestId("input-routine-name"), "Push HIIT Push");

    // Add Push Day (1st time) via tappable empty card
    fireEvent.press(getByTestId("empty-routine-slots"));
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

    fireEvent.press(getByTestId("primary-button-surface"));

    await waitFor(() => {
      expect(mockNav.goBack).toHaveBeenCalled();
    });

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

    expect(logEventSpy).toHaveBeenCalledWith("routine_created", {
      mode: "create",
      slot_count: 3,
      timer_count: 1,
      lifting_count: 2,
    });
  });

  it("edits an existing routine in rotated order, allows removing a slot, resets headIndex to 0, and supports deletion", async () => {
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

    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, getByText } = renderScreen({
      navigation: mockNav,
      route: { params: { routine: existing } },
    });

    await waitFor(() => {
      expect(getByTestId("routine-slot-row-slot_b")).toBeTruthy();
      expect(getByTestId("routine-slot-row-slot_a")).toBeTruthy();
    });

    // Remove slot_a, rename, save
    fireEvent.press(getByTestId("btn-remove-slot-slot_a"));
    fireEvent.changeText(getByTestId("input-routine-name"), "Updated Split");
    fireEvent.press(getByTestId("primary-button-surface"));

    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());

    const afterSave = await getRoutines();
    expect(afterSave).toHaveLength(1);
    expect(afterSave[0].name).toBe("Updated Split");
    expect(afterSave[0].headIndex).toBe(0);
    expect(afterSave[0].slots.map((s) => s.slotId)).toEqual(["slot_b"]);

    // Delete routine
    fireEvent.press(getByTestId("btn-delete-routine"));
    await waitFor(() => expect(getByText("Delete")).toBeTruthy());
    fireEvent.press(getByText("Delete"));

    await waitFor(async () => {
      expect(await getRoutines()).toEqual([]);
      expect(mockNav.navigate).toHaveBeenCalledWith("Root");
    });
  });

  it("renders unified left-aligned ScreenHeader with arrow-back", () => {
    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const { getByRole, getByTestId } = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Create Routine");
    expect(getByTestId("btn-back-create-routine")).toBeTruthy();
    expect(getByTestId("icon-arrow-back")).toBeTruthy();
  });

  it("renders tappable empty card and hides Add Workout button when empty, then reveals compact Add Workout button once a slot is added", async () => {
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, queryByTestId, getByText } = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    const emptyCard = getByTestId("empty-routine-slots");
    expect(emptyCard.props.accessibilityRole).toBe("button");
    expect(
      getByText(
        "+ Add workout to build your split with Timers, Weight Lifting Workouts, or both."
      )
    ).toBeTruthy();
    expect(queryByTestId("btn-add-routine-slot")).toBeNull();

    // Tapping the empty card opens the workout picker sheet
    fireEvent.press(emptyCard);
    await waitFor(() => expect(getByTestId("pick-lifting-lift_1")).toBeTruthy());

    // Selecting a workout hides the empty card and shows the Add Workout button below the list
    fireEvent.press(getByTestId("pick-lifting-lift_1"));
    expect(queryByTestId("empty-routine-slots")).toBeNull();
    expect(getByTestId("btn-add-routine-slot")).toBeTruthy();
  });

  it("uses dynamic sizing without a 420px cap in the Add Workout to Routine sheet and renders a 12px scroll shadow when scrolled", async () => {
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, queryByTestId } = renderScreen({
      navigation: mockNav,
      route: { params: undefined },
    });

    fireEvent.press(getByTestId("empty-routine-slots"));
    await waitFor(() =>
      expect(getByTestId("routine-picker-scroll-view")).toBeTruthy()
    );

    const pickerScroll = getByTestId("routine-picker-scroll-view");
    const scrollStyle = StyleSheet.flatten(pickerScroll.props.style);
    expect(scrollStyle?.maxHeight).toBeUndefined();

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
    expect(getByTestId("btn-delete-routine").props.accessibilityRole).toBe(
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

      const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
      const { getByTestId, getByText } = renderScreen({
        navigation: mockNav,
        route: { params: { routine: existing } },
      });

      await waitFor(() => {
        expect(getByTestId("btn-delete-routine")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-delete-routine"));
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
    const mockNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId, findByTestId, findByText } = render(
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AlertProvider>
          <AchievementAlertProvider>
            <CreateRoutineScreen
              navigation={mockNav}
              route={{ key: "CreateRoutine", name: "CreateRoutine", params: undefined } as any}
            />
          </AchievementAlertProvider>
        </AlertProvider>
      </GestureHandlerRootView>
    );

    fireEvent.changeText(getByTestId("input-routine-name"), "First Routine");
    fireEvent.press(getByTestId("empty-routine-slots"));
    fireEvent.press(await findByTestId("pick-lifting-lift_1"));
    fireEvent.press(getByTestId("primary-button-surface"));

    await waitFor(() => {
      expect(mockNav.goBack).toHaveBeenCalled();
    });

    // Instant Achievement Alert surfaces Routine Architect
    expect(await findByTestId("instant-achievement-overlay")).toBeTruthy();
    expect(await findByText("Routine Architect")).toBeTruthy();

    const statsAfterCreate = await getUserStats();
    expect(statsAfterCreate.totalRoutinesCreated).toBe(1);
    expect(statsAfterCreate.unlockedBadgeIds).toContain("routine_architect");

    // Editing the saved Routine must NOT increment totalRoutinesCreated
    const [savedRoutine] = await getRoutines();
    const editNav: any = { goBack: jest.fn(), navigate: jest.fn() };
    const { getByTestId: getEditByTestId } = renderScreen({
      navigation: editNav,
      route: { params: { routine: savedRoutine } },
    });

    await waitFor(() => {
      expect(getEditByTestId("btn-delete-routine")).toBeTruthy();
    });
    fireEvent.changeText(getEditByTestId("input-routine-name"), "Renamed Routine");
    fireEvent.press(getEditByTestId("primary-button-surface"));

    await waitFor(() => {
      expect(editNav.goBack).toHaveBeenCalled();
    });

    const statsAfterEdit = await getUserStats();
    expect(statsAfterEdit.totalRoutinesCreated).toBe(1);
    resetAchievementAlertState();
  });
});
