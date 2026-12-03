import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import SelectTimerScreen from "../SelectTimerScreen";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { TOUCH_TARGET } from "../../constants/Spacing";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { saveLiftingWorkouts, getLiftingWorkouts } from "../../services/liftingService";
import { getRoutineById, upsertRoutine } from "../../services/routineService";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Timer } from "../../model/Timer";

const SAMPLE_TIMER: Timer = {
  id: "timer_hiit_1",
  name: "Tabata Sprint",
  rounds: 4,
  intervals: [{ id: "i1", name: "Sprint", duration: 20, color: "#1ACC6C" }],
  createdAt: 1700000000000,
};

const SAMPLE_LIFTING: LiftingWorkout = {
  id: "lift_push_1",
  name: "Push Strength",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  exercises: [
    {
      id: "ex_1",
      name: "Barbell Bench Press",
      usedBand: false,
      sets: [
        { id: "s1", reps: 8, weightLbs: 135 },
        { id: "s2", reps: 8, weightLbs: 145 },
      ],
    },
    {
      id: "ex_2",
      name: "Overhead Press",
      usedBand: false,
      sets: [{ id: "s3", reps: 10, weightLbs: 95 }],
    },
  ],
};

function renderSelectTimerScreen() {
  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  const utils = render(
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

  return { ...utils, mockNavigation };
}

describe("SelectTimerScreen unified Workouts list", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
    await AsyncStorage.setItem("@hiit_initialized", "true");
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([SAMPLE_TIMER]));
    await saveLiftingWorkouts([SAMPLE_LIFTING]);
    jest.clearAllMocks();
  });

  it("displays both Timers and Weight Lifting Workouts together with clear visual distinction and navigation", async () => {
    const { getByTestId, getByText, mockNavigation } =
      renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("timer-card-timer_hiit_1")).toBeTruthy();
        expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    expect(getByText("Tabata Sprint")).toBeTruthy();
    expect(getByText("Push Strength")).toBeTruthy();
    expect(getByText("Weight Lifting")).toBeTruthy();
    expect(getByText("2 exercises")).toBeTruthy();
    expect(getByText("3 sets")).toBeTruthy();

    // Tapping lifting card edits the workout
    fireEvent.press(getByTestId("lifting-card-lift_push_1"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      "CreateLiftingWorkout",
      { workout: expect.objectContaining({ id: "lift_push_1" }) }
    );

    // Tapping lifting play button launches the session logger
    fireEvent.press(getByTestId("btn-play-lifting-lift_push_1"));
    expect(mockNavigation.navigate).toHaveBeenCalledWith("LiftingWorkout", {
      workout: expect.objectContaining({ id: "lift_push_1" }),
    });
  });

  it("supports Contextual Selection & batch deletion for Weight Lifting Workouts and hides share button for non-timer selection", async () => {
    const { getByTestId, queryByTestId, getByText } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Long-press lifting card enters selection mode
    fireEvent(getByTestId("lifting-card-lift_push_1"), "longPress");

    await waitFor(() => {
      expect(getByText("1 Selected")).toBeTruthy();
    });

    // Share button should NOT show when a lifting workout is selected
    expect(queryByTestId("btn-header-share")).toBeNull();

    // Enter reorder mode and exit cleanly
    fireEvent.press(getByTestId("btn-header-reorder"));
    await waitFor(() => {
      expect(getByTestId("drag-handle-lifting-lift_push_1")).toBeTruthy();
    });
    fireEvent.press(getByTestId("btn-header-done-reorder"));

    // Select lifting workout again and delete
    fireEvent(getByTestId("lifting-card-lift_push_1"), "longPress");
    fireEvent.press(getByTestId("btn-header-delete"));

    await waitFor(() => {
      expect(getByText("Delete")).toBeTruthy();
    });
    fireEvent.press(getByText("Delete"));

    await waitFor(async () => {
      expect(queryByTestId("lifting-card-lift_push_1")).toBeNull();
      expect(getByTestId("timer-card-timer_hiit_1")).toBeTruthy();
      expect(await getLiftingWorkouts()).toHaveLength(0);
    });
  });

  it("never passes routineId/routineSlotId or modifies any Routine headIndex when launching Timers or Weight Lifting Workouts from the Workouts tab", async () => {
    await upsertRoutine({
      id: "routine_weekly",
      name: "Weekly Split",
      createdAt: 1700000000000,
      headIndex: 0,
      slots: [
        { slotId: "slot_t1", workoutType: "timer", workoutId: "timer_hiit_1" },
        { slotId: "slot_l1", workoutType: "lifting", workoutId: "lift_push_1" },
      ],
    });

    const { getByTestId, mockNavigation } = renderSelectTimerScreen();

    // Since a Routine exists, app defaults to Routines tab; switch to Workouts ("Let's workout") tab
    await waitFor(
      () => {
        expect(getByTestId("tab-workouts")).toBeTruthy();
      },
      { timeout: 3500 }
    );
    fireEvent.press(getByTestId("tab-workouts"));

    await waitFor(
      () => {
        expect(getByTestId("btn-play-timer-timer_hiit_1")).toBeTruthy();
        expect(getByTestId("btn-play-lifting-lift_push_1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Launch Timer from Workouts tab
    fireEvent.press(getByTestId("btn-play-timer-timer_hiit_1"));
    const timerCall = mockNavigation.navigate.mock.calls.find(
      ([screen]: [string]) => screen === "Timer"
    );
    expect(timerCall).toBeDefined();
    expect(timerCall[1]).toEqual({
      timer: expect.objectContaining({ id: "timer_hiit_1" }),
    });
    expect(timerCall[1]).not.toHaveProperty("routineId");
    expect(timerCall[1]).not.toHaveProperty("routineSlotId");

    // Launch Weight Lifting Workout from Workouts tab
    fireEvent.press(getByTestId("btn-play-lifting-lift_push_1"));
    const liftingCall = mockNavigation.navigate.mock.calls.find(
      ([screen]: [string]) => screen === "LiftingWorkout"
    );
    expect(liftingCall).toBeDefined();
    expect(liftingCall[1]).toEqual({
      workout: expect.objectContaining({ id: "lift_push_1" }),
    });
    expect(liftingCall[1]).not.toHaveProperty("routineId");
    expect(liftingCall[1]).not.toHaveProperty("routineSlotId");

    // Routine headIndex and lastPerformedAt remain completely untouched
    const routineAfter = await getRoutineById("routine_weekly");
    expect(routineAfter?.headIndex).toBe(0);
    expect(routineAfter?.lastPerformedAt).toBeUndefined();
  });

  it("renders shared EmptyState on Workouts and Routines tabs when empty", async () => {
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([]));
    await saveLiftingWorkouts([]);

    const { getByTestId, getByText } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("empty-timers-state")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    const workoutEmptyIcon = getByTestId("icon-timer-outline");
    expect(workoutEmptyIcon.props.size).toBe(64);
    expect(workoutEmptyIcon.props.color).toBe(Colors.textScale.muted);
    const workoutEmptyTitleStyle = StyleSheet.flatten(
      getByText("No Timers Yet").props.style
    );
    expect(workoutEmptyTitleStyle.fontSize).toBe(FontSize.lg);
    expect(workoutEmptyTitleStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(workoutEmptyTitleStyle.color).toBe(Colors.textScale.heading);

    // Switch to Routines tab and check shared EmptyState
    fireEvent.press(getByTestId("tab-routines"));
    expect(getByTestId("routines-empty-state")).toBeTruthy();
    const routinesEmptyIcon = getByTestId("icon-time-outline");
    expect(routinesEmptyIcon.props.size).toBe(64);
    expect(routinesEmptyIcon.props.color).toBe(Colors.textScale.muted);
  });

  it("renders settings gear button without circular background, border, or corner radius while keeping 44x44 touch target", async () => {
    const { getByTestId } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("settings-header-btn")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    const settingsStyle = StyleSheet.flatten(
      getByTestId("settings-header-btn").props.style
    );
    expect(settingsStyle.width).toBe(TOUCH_TARGET.icon);
    expect(settingsStyle.height).toBe(TOUCH_TARGET.icon);
    expect(settingsStyle.backgroundColor).toBe(Colors.transparent);
    expect(settingsStyle.borderRadius).toBeUndefined();
    expect(settingsStyle.borderWidth).toBeUndefined();
    expect(settingsStyle.borderColor).toBeUndefined();
  });

  it("shows 12px header scroll shadow when Analytics tab scrolls and resets header shadow state on root tab switch", async () => {
    const { getByTestId, findByTestId, queryByTestId } =
      renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("tab-analytics")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Switch to Analytics tab
    fireEvent.press(getByTestId("tab-analytics"));
    const analyticsScroll = await findByTestId("analytics-tab-view");

    // Unscrolled initially -> no shadow
    expect(queryByTestId("root-header-scroll-shadow")).toBeNull();

    // Scroll Analytics -> 12px directional drop shadow appears
    fireEvent.scroll(analyticsScroll, {
      nativeEvent: {
        contentOffset: { x: 0, y: 80 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 600 },
      },
    });
    const shadow = getByTestId("root-header-scroll-shadow");
    expect(shadow).toBeTruthy();
    expect(StyleSheet.flatten(shadow.props.style).height).toBe(12);

    // Switching root tabs resets header shadow state so unscrolled Workouts tab shows no stale shadow
    fireEvent.press(getByTestId("tab-workouts"));
    expect(queryByTestId("root-header-scroll-shadow")).toBeNull();
  });

  it("emits routine_started from Routines tab and lifting_workout_deleted when deleting lifting workouts", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      await upsertRoutine({
        id: "routine_weekly",
        name: "Private Weekly Split",
        createdAt: 1700000000000,
        headIndex: 0,
        slots: [
          { slotId: "slot_1", workoutType: "lifting", workoutId: "lift_push_1" },
          { slotId: "slot_2", workoutType: "timer", workoutId: "timer_hiit_1" },
        ],
      });

      const { getByTestId, getByText } = renderSelectTimerScreen();

      // Default tab is Routines when routines exist; start next slot
      await waitFor(
        () => {
          expect(getByTestId("btn-play-routine-routine_weekly")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      fireEvent.press(getByTestId("btn-play-routine-routine_weekly"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "routine_started",
          {
            workout_type: "lifting",
            slot_count: 2,
            source: "routines_tab",
          }
        );
      });

      // Switch to Workouts tab and delete the lifting workout
      fireEvent.press(getByTestId("tab-workouts"));
      await waitFor(
        () => {
          expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      fireEvent(getByTestId("lifting-card-lift_push_1"), "longPress");
      fireEvent.press(getByTestId("btn-header-delete"));
      fireEvent.press(getByText("Delete"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "lifting_workout_deleted",
          { count: 1 }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });
});
