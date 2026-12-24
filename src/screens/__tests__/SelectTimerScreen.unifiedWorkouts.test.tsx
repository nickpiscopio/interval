import React from "react";
import { ScrollView, Share, StyleSheet } from "react-native";
import { act, render, fireEvent, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import SelectTimerScreen from "../SelectTimerScreen";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../../constants/Spacing";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { saveLiftingWorkouts, getLiftingWorkouts } from "../../services/liftingService";
import { getRoutineById, getRoutines, upsertRoutine } from "../../services/routineService";
import { getUserStats } from "../../services/badgeService";
import { SHARE_BASE_URL } from "../../constants/shareLinks";
import { decodeShareLink } from "../../utils/timerSharing";
import * as Haptics from "expo-haptics";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Timer } from "../../model/Timer";
import { RETURN_HIGHLIGHT_DURATION_MS } from "../../components/CardHighlightOverlay";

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

  it("supports Contextual Selection & batch deletion for Weight Lifting Workouts and shows share button for single selection", async () => {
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

    // Share button shows when a single lifting workout is selected
    expect(getByTestId("btn-header-share")).toBeTruthy();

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
      getByText("No Workouts Yet").props.style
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

  it("duplicates a single selected Timer and Weight Lifting Workout from the Workouts Contextual Selection Header", async () => {
    const { getByTestId, queryByTestId, getByText } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("timer-card-timer_hiit_1")).toBeTruthy();
        expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Long-press single Timer -> Duplicate shown alongside Share, Reorder, Delete
    fireEvent(getByTestId("timer-card-timer_hiit_1"), "longPress");
    expect(getByTestId("btn-header-duplicate")).toBeTruthy();
    expect(getByTestId("btn-header-share")).toBeTruthy();
    expect(getByTestId("btn-header-reorder")).toBeTruthy();
    expect(getByTestId("btn-header-delete")).toBeTruthy();

    // Selecting a second workout hides Duplicate (single selection only)
    fireEvent.press(getByTestId("lifting-card-lift_push_1"));
    expect(getByText("2 Selected")).toBeTruthy();
    expect(queryByTestId("btn-header-duplicate")).toBeNull();

    // Deselecting the second workout restores Duplicate
    fireEvent.press(getByTestId("lifting-card-lift_push_1"));
    expect(getByText("1 Selected")).toBeTruthy();
    expect(getByTestId("btn-header-duplicate")).toBeTruthy();

    // Duplicate the Timer -> creates "Tabata Sprint (Copy)", exits selection mode, triggers success haptic
    fireEvent.press(getByTestId("btn-header-duplicate"));

    await waitFor(() => {
      expect(getByText("Tabata Sprint (Copy)")).toBeTruthy();
      expect(queryByTestId("btn-close-selection") === null).toBe(true);
    });

    expect(Haptics.notificationAsync).toHaveBeenCalledWith(
      Haptics.NotificationFeedbackType.Success
    );

    const savedTimersRaw = await AsyncStorage.getItem("@hiit_timers");
    const savedTimers: Timer[] = savedTimersRaw ? JSON.parse(savedTimersRaw) : [];
    expect(savedTimers.map((item) => item.name)).toContain("Tabata Sprint (Copy)");

    // Duplicating the original Timer again increments suffix to "(Copy 2)"
    fireEvent(getByTestId("timer-card-timer_hiit_1"), "longPress");
    fireEvent.press(getByTestId("btn-header-duplicate"));

    await waitFor(() => {
      expect(getByText("Tabata Sprint (Copy 2)")).toBeTruthy();
    });

    // Long-press single Weight Lifting Workout -> Duplicate creates "Push Strength (Copy)"
    fireEvent(getByTestId("lifting-card-lift_push_1"), "longPress");
    expect(getByTestId("btn-header-duplicate")).toBeTruthy();
    fireEvent.press(getByTestId("btn-header-duplicate"));

    await waitFor(() => {
      expect(getByText("Push Strength (Copy)")).toBeTruthy();
      expect(queryByTestId("btn-close-selection") === null).toBe(true);
    });

    const savedLifting = await getLiftingWorkouts();
    expect(savedLifting.map((item) => item.name)).toContain(
      "Push Strength (Copy)"
    );
  });

  it("supports long-press Contextual Selection Mode on the Routines tab with Duplicate and batch Delete while omitting Reorder", async () => {
    await upsertRoutine({
      id: "routine_a",
      name: "Weekly Split",
      createdAt: 1700000100000,
      lastPerformedAt: 1700000500000,
      headIndex: 1,
      slots: [
        { slotId: "slot_a1", workoutType: "lifting", workoutId: "lift_push_1" },
        { slotId: "slot_a2", workoutType: "timer", workoutId: "timer_hiit_1" },
      ],
    });
    await upsertRoutine({
      id: "routine_b",
      name: "Quick Cardio",
      createdAt: 1700000200000,
      headIndex: 0,
      slots: [
        { slotId: "slot_b1", workoutType: "timer", workoutId: "timer_hiit_1" },
      ],
    });

    const { getByTestId, queryByTestId, getByText } = renderSelectTimerScreen();

    // Default tab is Routines when routines exist
    await waitFor(
      () => {
        expect(getByTestId("routine-card-routine_a")).toBeTruthy();
        expect(getByTestId("routine-card-routine_b")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Long-press enters Contextual Selection Mode with Close, counter, Duplicate, Delete, and NO Reorder
    fireEvent(getByTestId("routine-card-routine_a"), "longPress");
    expect(getByTestId("btn-close-selection")).toBeTruthy();
    expect(getByText("1 Selected")).toBeTruthy();
    expect(getByTestId("btn-header-duplicate")).toBeTruthy();
    expect(getByTestId("btn-header-delete")).toBeTruthy();
    expect(queryByTestId("btn-header-reorder")).toBeNull();

    // Tapping a second routine updates count to 2 and hides Duplicate
    fireEvent.press(getByTestId("routine-card-routine_b"));
    expect(getByText("2 Selected")).toBeTruthy();
    expect(queryByTestId("btn-header-duplicate")).toBeNull();
    expect(getByTestId("btn-header-delete")).toBeTruthy();

    // Close exits selection mode
    fireEvent.press(getByTestId("btn-close-selection"));
    expect(queryByTestId("btn-close-selection")).toBeNull();

    // Re-select single routine and tap Duplicate
    fireEvent(getByTestId("routine-card-routine_a"), "longPress");
    fireEvent.press(getByTestId("btn-header-duplicate"));

    await waitFor(() => {
      expect(getByText("Weekly Split (Copy)")).toBeTruthy();
      expect(queryByTestId("btn-close-selection") === null).toBe(true);
    });

    // Verify persisted duplicate keeps same workout references, fresh slotIds, headIndex 0, and did not clone underlying workouts
    const storedRoutines = await getRoutines();
    const copyRoutine = storedRoutines.find(
      (r) => r.name === "Weekly Split (Copy)"
    );
    expect(copyRoutine).toBeDefined();
    expect(copyRoutine!.id).not.toBe("routine_a");
    expect(copyRoutine!.headIndex).toBe(0);
    expect(copyRoutine!.lastPerformedAt).toBeUndefined();
    expect(
      copyRoutine!.slots.map((s) => ({
        workoutType: s.workoutType,
        workoutId: s.workoutId,
      }))
    ).toEqual([
      { workoutType: "lifting", workoutId: "lift_push_1" },
      { workoutType: "timer", workoutId: "timer_hiit_1" },
    ]);
    expect(copyRoutine!.slots[0].slotId).not.toBe("slot_a1");
    expect(copyRoutine!.slots[1].slotId).not.toBe("slot_a2");

    // Underlying timers and lifting workouts were NOT cloned
    const savedTimersRaw = await AsyncStorage.getItem("@hiit_timers");
    const savedTimers: Timer[] = savedTimersRaw ? JSON.parse(savedTimersRaw) : [];
    expect(savedTimers).toHaveLength(1);
    expect(await getLiftingWorkouts()).toHaveLength(1);

    // Batch delete 2 routines with confirmation alert
    fireEvent(getByTestId("routine-card-routine_a"), "longPress");
    fireEvent.press(getByTestId("routine-card-routine_b"));
    fireEvent.press(getByTestId("btn-header-delete"));

    expect(getByText("Delete Routines")).toBeTruthy();
    fireEvent.press(getByText("Delete"));

    await waitFor(() => {
      expect(queryByTestId("routine-card-routine_a") === null).toBe(true);
      expect(queryByTestId("routine-card-routine_b") === null).toBe(true);
      expect(queryByTestId("btn-close-selection") === null).toBe(true);
    });

    const remainingRoutines = await getRoutines();
    expect(remainingRoutines.map((r) => r.name)).toEqual(["Weekly Split (Copy)"]);
  });

  it("shares a single selected Weight Lifting Workout via native share sheet with a compressed HTTPS Share Link, crediting recordShare()", async () => {
    const shareSpy = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: Share.sharedAction, activityType: "com.apple.UIKit.activity.CopyToPasteboard" });

    try {
      const { getByTestId, queryByTestId } = renderSelectTimerScreen();

      await waitFor(
        () => {
          expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      // Long-press single Weight Lifting Workout -> Share button is shown
      fireEvent(getByTestId("lifting-card-lift_push_1"), "longPress");
      expect(getByTestId("btn-header-share")).toBeTruthy();

      // Selecting a second workout hides Share
      fireEvent.press(getByTestId("timer-card-timer_hiit_1"));
      expect(queryByTestId("btn-header-share")).toBeNull();

      // Deselecting the second workout reveals Share again
      fireEvent.press(getByTestId("timer-card-timer_hiit_1"));
      expect(getByTestId("btn-header-share")).toBeTruthy();

      fireEvent.press(getByTestId("btn-header-share"));

      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });

      const sharePayload = shareSpy.mock.calls[0][0] as { title?: string; message: string; url?: string };
      expect(sharePayload.message).toContain("Push Strength");
      expect(sharePayload.message).not.toContain("interval://");
      expect(sharePayload.message).toContain(`${SHARE_BASE_URL}/workout/?d=v2.`);
      expect(sharePayload.message).not.toContain("#");
      expect(sharePayload.url).toBeUndefined();

      const linkMatch = sharePayload.message.match(/https:\/\/[^\s]+/);
      expect(linkMatch).not.toBeNull();
      const decoded = decodeShareLink(linkMatch![0]);
      expect(decoded?.type).toBe("lifting");
      if (decoded?.type === "lifting") {
        expect(decoded.workout.name).toBe("Push Strength");
        expect(decoded.workout.exercises).toHaveLength(2);
      }

      // Completed share credits Hype Machine via recordShare()
      await waitFor(async () => {
        const stats = await getUserStats();
        expect(stats.totalShares).toBe(1);
      });
    } finally {
      shareSpy.mockRestore();
    }
  });

  it("shares a single selected Routine via native share sheet with a compressed HTTPS Share Link, crediting recordShare()", async () => {
    await upsertRoutine({
      id: "routine_share_1",
      name: "Hybrid Split",
      createdAt: 1700000100000,
      headIndex: 0,
      slots: [
        { slotId: "slot_s1", workoutType: "lifting", workoutId: "lift_push_1" },
        { slotId: "slot_s2", workoutType: "timer", workoutId: "timer_hiit_1" },
      ],
    });
    await upsertRoutine({
      id: "routine_share_2",
      name: "Cardio Only",
      createdAt: 1700000200000,
      headIndex: 0,
      slots: [
        { slotId: "slot_s3", workoutType: "timer", workoutId: "timer_hiit_1" },
      ],
    });

    const shareSpy = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: Share.sharedAction, activityType: "com.apple.UIKit.activity.Message" });

    try {
      const { getByTestId, queryByTestId } = renderSelectTimerScreen();

      await waitFor(
        () => {
          expect(getByTestId("routine-card-routine_share_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      // Long-press single Routine -> Share button is shown
      fireEvent(getByTestId("routine-card-routine_share_1"), "longPress");
      expect(getByTestId("btn-header-share")).toBeTruthy();

      // Selecting a second Routine hides Share
      fireEvent.press(getByTestId("routine-card-routine_share_2"));
      expect(queryByTestId("btn-header-share")).toBeNull();

      // Deselecting the second Routine shows Share again
      fireEvent.press(getByTestId("routine-card-routine_share_2"));
      expect(getByTestId("btn-header-share")).toBeTruthy();

      fireEvent.press(getByTestId("btn-header-share"));

      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });

      const sharePayload = shareSpy.mock.calls[0][0] as { title?: string; message: string; url?: string };
      expect(sharePayload.message).toContain("Hybrid Split");
      expect(sharePayload.message).not.toContain("interval://");
      expect(sharePayload.message).toContain(`${SHARE_BASE_URL}/routine/?d=v2.`);
      expect(sharePayload.message).not.toContain("#");
      expect(sharePayload.url).toBeUndefined();

      const linkMatch = sharePayload.message.match(/https:\/\/[^\s]+/);
      expect(linkMatch).not.toBeNull();
      const decoded = decodeShareLink(linkMatch![0]);
      expect(decoded?.type).toBe("routine");
      if (decoded?.type === "routine") {
        expect(decoded.routine.name).toBe("Hybrid Split");
        expect(decoded.routine.slots).toHaveLength(2);
        expect(decoded.routine.bundledLiftingWorkouts).toHaveLength(1);
        expect(decoded.routine.bundledLiftingWorkouts[0].name).toBe("Push Strength");
        expect(decoded.routine.bundledTimers).toHaveLength(1);
        expect(decoded.routine.bundledTimers[0].name).toBe("Tabata Sprint");
      }

      // Completed share credits Hype Machine via recordShare()
      await waitFor(async () => {
        const stats = await getUserStats();
        expect(stats.totalShares).toBe(1);
      });
    } finally {
      shareSpy.mockRestore();
    }
  });

  it("records a non-fatal Crashlytics error and shows a localized alert when sharing a Weight Lifting Workout fails", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const shareError = new Error("Lifting share failed");
    const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

    try {
      const { getByTestId, getByText } = renderSelectTimerScreen();

      await waitFor(
        () => {
          expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      fireEvent(getByTestId("lifting-card-lift_push_1"), "longPress");
      fireEvent.press(getByTestId("btn-header-share"));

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
      (global as any).__DEV__ = originalDev;
      shareSpy.mockRestore();
    }
  });

  it("records a non-fatal Crashlytics error and shows a localized alert when sharing a Routine fails", async () => {
    await upsertRoutine({
      id: "routine_share_err_1",
      name: "Hybrid Split",
      createdAt: 1700000100000,
      headIndex: 0,
      slots: [
        { slotId: "slot_s1", workoutType: "lifting", workoutId: "lift_push_1" },
      ],
    });

    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const shareError = new Error("Routine share failed");
    const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

    try {
      const { getByTestId, getByText } = renderSelectTimerScreen();

      await waitFor(
        () => {
          expect(getByTestId("routine-card-routine_share_err_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      fireEvent(getByTestId("routine-card-routine_share_err_1"), "longPress");
      fireEvent.press(getByTestId("btn-header-share"));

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
      (global as any).__DEV__ = originalDev;
      shareSpy.mockRestore();
    }
  });

  it("applies a wrapping 6px left-border accent on the rounded card surface of Timer and Weight Lifting cards when color is set, omits it when unset, and preserves card shadows and spacing", async () => {
    const coloredTimer: Timer = {
      ...SAMPLE_TIMER,
      id: "timer_colored",
      name: "Colored Sprint",
      color: " #3b82f6 ",
    };
    const offPaletteTimer: Timer = {
      ...SAMPLE_TIMER,
      id: "timer_off_palette",
      name: "Off Palette Sprint",
      color: "#123456",
    };
    const coloredLifting: LiftingWorkout = {
      ...SAMPLE_LIFTING,
      id: "lift_colored",
      name: "Colored Push",
      color: "#F95738",
    };

    await AsyncStorage.setItem(
      "@hiit_timers",
      JSON.stringify([SAMPLE_TIMER, coloredTimer, offPaletteTimer])
    );
    await saveLiftingWorkouts([SAMPLE_LIFTING, coloredLifting]);

    const { getByTestId, queryByTestId } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("timer-card-timer_colored")).toBeTruthy();
        expect(getByTestId("timer-card-timer_hiit_1")).toBeTruthy();
        expect(getByTestId("timer-card-timer_off_palette")).toBeTruthy();
        expect(getByTestId("lifting-card-lift_colored")).toBeTruthy();
        expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    const coloredTimerCard = getByTestId("timer-card-timer_colored");
    const coloredTimerStyle = StyleSheet.flatten(coloredTimerCard.props.style);
    expect(coloredTimerStyle.borderLeftWidth).toBeUndefined();
    expect(coloredTimerStyle.borderLeftColor).toBeUndefined();
    expect(coloredTimerStyle.overflow).toBeUndefined();
    expect(coloredTimerStyle).toMatchObject({
      backgroundColor: Colors.surface.card,
      borderRadius: RADIUS.md,
      marginBottom: Spacing.cardGap,
      ...SHADOWS.card,
    });

    const coloredTimerSurface = within(coloredTimerCard).getByTestId(
      "timer-card-surface-timer_colored"
    );
    expect(StyleSheet.flatten(coloredTimerSurface.props.style)).toMatchObject({
      borderRadius: RADIUS.md,
      overflow: "hidden",
      borderLeftWidth: 6,
      borderLeftColor: "#3B82F6",
    });
    expect(queryByTestId("timer-card-color-accent-timer_colored")).toBeNull();

    const coloredLiftingCard = getByTestId("lifting-card-lift_colored");
    const coloredLiftingStyle = StyleSheet.flatten(
      coloredLiftingCard.props.style
    );
    expect(coloredLiftingStyle.borderLeftWidth).toBeUndefined();
    expect(coloredLiftingStyle.borderLeftColor).toBeUndefined();
    expect(coloredLiftingStyle.overflow).toBeUndefined();
    expect(coloredLiftingStyle).toMatchObject({
      backgroundColor: Colors.surface.card,
      borderRadius: RADIUS.md,
      marginBottom: Spacing.cardGap,
      ...SHADOWS.card,
    });

    const coloredLiftingSurface = within(coloredLiftingCard).getByTestId(
      "lifting-card-surface-lift_colored"
    );
    expect(StyleSheet.flatten(coloredLiftingSurface.props.style)).toMatchObject(
      {
        borderRadius: RADIUS.md,
        overflow: "hidden",
        borderLeftWidth: 6,
        borderLeftColor: "#F95738",
      }
    );
    expect(queryByTestId("lifting-card-color-accent-lift_colored")).toBeNull();

    const plainTimerCard = getByTestId("timer-card-timer_hiit_1");
    const plainTimerStyle = StyleSheet.flatten(plainTimerCard.props.style);
    expect(plainTimerStyle.borderLeftWidth).toBeUndefined();
    expect(plainTimerStyle.borderLeftColor).toBeUndefined();
    expect(plainTimerStyle).toMatchObject({
      marginBottom: Spacing.cardGap,
      ...SHADOWS.card,
    });
    const plainTimerSurfaceStyle = StyleSheet.flatten(
      within(plainTimerCard).getByTestId("timer-card-surface-timer_hiit_1").props
        .style
    );
    expect(plainTimerSurfaceStyle.borderLeftWidth).toBeUndefined();
    expect(plainTimerSurfaceStyle.borderLeftColor).toBeUndefined();

    const offPaletteTimerCard = getByTestId("timer-card-timer_off_palette");
    const offPaletteTimerStyle = StyleSheet.flatten(
      offPaletteTimerCard.props.style
    );
    expect(offPaletteTimerStyle.borderLeftWidth).toBeUndefined();
    expect(offPaletteTimerStyle.borderLeftColor).toBeUndefined();
    const offPaletteTimerSurfaceStyle = StyleSheet.flatten(
      within(offPaletteTimerCard).getByTestId(
        "timer-card-surface-timer_off_palette"
      ).props.style
    );
    expect(offPaletteTimerSurfaceStyle.borderLeftWidth).toBeUndefined();
    expect(offPaletteTimerSurfaceStyle.borderLeftColor).toBeUndefined();

    const plainLiftingCard = getByTestId("lifting-card-lift_push_1");
    const plainLiftingStyle = StyleSheet.flatten(plainLiftingCard.props.style);
    expect(plainLiftingStyle.borderLeftWidth).toBeUndefined();
    expect(plainLiftingStyle.borderLeftColor).toBeUndefined();
    expect(plainLiftingStyle).toMatchObject({
      marginBottom: Spacing.cardGap,
      ...SHADOWS.card,
    });
    const plainLiftingSurfaceStyle = StyleSheet.flatten(
      within(plainLiftingCard).getByTestId("lifting-card-surface-lift_push_1")
        .props.style
    );
    expect(plainLiftingSurfaceStyle.borderLeftWidth).toBeUndefined();
    expect(plainLiftingSurfaceStyle.borderLeftColor).toBeUndefined();
  });

  it("encloses the entire card including the wrapping 6px Workout Color corner flare inside the 2px primary selection border for both Timer and Weight Lifting cards", async () => {
    const coloredTimer: Timer = {
      ...SAMPLE_TIMER,
      id: "timer_colored",
      name: "Colored Sprint",
      color: "#3B82F6",
    };
    const coloredLifting: LiftingWorkout = {
      ...SAMPLE_LIFTING,
      id: "lift_colored",
      name: "Colored Push",
      color: "#F95738",
    };

    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([coloredTimer]));
    await saveLiftingWorkouts([coloredLifting]);

    const { getByTestId } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("timer-card-timer_colored")).toBeTruthy();
        expect(getByTestId("lifting-card-lift_colored")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Long-press the colored Timer card to enter Contextual Selection Mode,
    // then tap the colored Weight Lifting Workout card to select both.
    fireEvent(getByTestId("timer-card-timer_colored"), "longPress");
    fireEvent.press(getByTestId("lifting-card-lift_colored"));

    const timerCard = getByTestId("timer-card-timer_colored");
    const liftingCard = getByTestId("lifting-card-lift_colored");

    expect(timerCard.props.accessibilityState).toEqual({ selected: true });
    expect(liftingCard.props.accessibilityState).toEqual({ selected: true });

    for (const { card, surfaceId, color } of [
      {
        card: timerCard,
        surfaceId: "timer-card-surface-timer_colored",
        color: "#3B82F6",
      },
      {
        card: liftingCard,
        surfaceId: "lifting-card-surface-lift_colored",
        color: "#F95738",
      },
    ]) {
      // Outer card has no borderLeftWidth inset so absoluteFill covers the full card edge-to-edge
      const outerStyle = StyleSheet.flatten(card.props.style);
      expect(outerStyle.borderLeftWidth).toBeUndefined();
      expect(outerStyle.borderRadius).toBe(RADIUS.md);

      // Wrapping left-border accent is applied directly on the rounded card surface
      const surface = within(card).getByTestId(surfaceId);
      expect(StyleSheet.flatten(surface.props.style)).toMatchObject({
        borderRadius: RADIUS.md,
        overflow: "hidden",
        borderLeftWidth: 6,
        borderLeftColor: color,
      });

      // Selection border overlays the entire outer card bounds (not nested inside the surface)
      const selectionBorder = within(card).getByTestId("card-selected-border");
      expect(within(surface).queryByTestId("card-selected-border")).toBeNull();
      expect(selectionBorder.props.pointerEvents).toBe("none");
      expect(StyleSheet.flatten(selectionBorder.props.style)).toMatchObject({
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        borderRadius: RADIUS.md,
        borderWidth: 2,
        borderColor: Colors.primary,
      });
    }
  });

  it("unifies Workouts tab Weight Lifting play button, type tag, and HIIT duration badge to Colors.primary on Colors.surface.tintActive", async () => {
    const { getByTestId } = renderSelectTimerScreen();

    await waitFor(
      () => {
        expect(getByTestId("timer-card-timer_hiit_1")).toBeTruthy();
        expect(getByTestId("lifting-card-lift_push_1")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Play buttons use unified Colors.primary
    expect(
      StyleSheet.flatten(getByTestId("btn-play-lifting-lift_push_1").props.style)
        .backgroundColor
    ).toBe(Colors.primary);
    expect(
      StyleSheet.flatten(getByTestId("btn-play-timer-timer_hiit_1").props.style)
        .backgroundColor
    ).toBe(Colors.primary);

    // Weight Lifting type tag uses Colors.primary foreground on Colors.surface.tintActive
    const liftingBadge = getByTestId("lifting-type-badge-lift_push_1");
    expect(StyleSheet.flatten(liftingBadge.props.style).backgroundColor).toBe(
      Colors.surface.tintActive
    );
    expect(within(liftingBadge).getByTestId("icon-barbell").props.color).toBe(
      Colors.primary
    );
    expect(
      StyleSheet.flatten(within(liftingBadge).getByText("Weight Lifting").props.style)
        .color
    ).toBe(Colors.primary);

    // HIIT Timer duration badge uses Colors.primary foreground on Colors.surface.tintActive (no hardcoded #1D4ED8)
    const durationBadge = getByTestId("timer-duration-badge-timer_hiit_1");
    expect(StyleSheet.flatten(durationBadge.props.style).backgroundColor).toBe(
      Colors.surface.tintActive
    );
    expect(within(durationBadge).getByTestId("icon-time-outline").props.color).toBe(
      Colors.primary
    );
    expect(
      StyleSheet.flatten(within(durationBadge).getByText("1m 20s").props.style).color
    ).toBe(Colors.primary);
  });
  it("switches to Workouts tab, scrolls to the targeted workout card, pulses highlight, clears it, and re-triggers on a new highlightToken", async () => {
    await upsertRoutine({
      id: "rt_existing_1",
      name: "Existing Routine",
      createdAt: 1700000100000,
      headIndex: 0,
      slots: [
        { slotId: "s_1", workoutType: "timer", workoutId: "timer_hiit_1" },
      ],
    });

    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => {});
    const scrollToEndSpy = jest
      .spyOn(ScrollView.prototype, "scrollToEnd")
      .mockImplementation(() => {});

    const mockNavigation: any = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      setParams: jest.fn(),
    };

    try {
      const { getByTestId, queryByTestId, rerender, unmount } = render(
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

      // Initial load with a Routine defaults to Routines tab
      await waitFor(
        () => {
          expect(getByTestId("tab-routines").props.accessibilityState.selected).toBe(
            true
          );
        },
        { timeout: 3500 }
      );

      // Simulate Done return targeting lift_push_1 on Workouts tab
      rerender(
        <GestureHandlerRootView style={{ flex: 1 }}>
          <PreferencesProvider>
            <AlertProvider>
              <SelectTimerScreen
                navigation={mockNavigation}
                route={
                  {
                    key: "Root",
                    name: "Root",
                    params: {
                      targetTab: "workouts",
                      highlightItemId: "lift_push_1",
                      highlightToken: 101,
                    },
                  } as any
                }
              />
            </AlertProvider>
          </PreferencesProvider>
        </GestureHandlerRootView>
      );

      await waitFor(
        () => {
          expect(getByTestId("tab-workouts").props.accessibilityState.selected).toBe(
            true
          );
          expect(getByTestId("workout-card-highlight-lift_push_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      await waitFor(
        () => {
          expect(
            scrollToSpy.mock.calls.length + scrollToEndSpy.mock.calls.length
          ).toBeGreaterThanOrEqual(1);
        },
        { timeout: 1500 }
      );

      // Highlight clears automatically after RETURN_HIGHLIGHT_DURATION_MS
      await act(async () => {
        await new Promise((resolve) =>
          setTimeout(resolve, RETURN_HIGHLIGHT_DURATION_MS + 100)
        );
      });
      expect(queryByTestId("workout-card-highlight-lift_push_1")).toBeNull();

      const priorScrollCount =
        scrollToSpy.mock.calls.length + scrollToEndSpy.mock.calls.length;

      // Repeated Done return to the same item with a new token re-triggers highlight & scroll
      rerender(
        <GestureHandlerRootView style={{ flex: 1 }}>
          <PreferencesProvider>
            <AlertProvider>
              <SelectTimerScreen
                navigation={mockNavigation}
                route={
                  {
                    key: "Root",
                    name: "Root",
                    params: {
                      targetTab: "workouts",
                      highlightItemId: "lift_push_1",
                      highlightToken: 102,
                    },
                  } as any
                }
              />
            </AlertProvider>
          </PreferencesProvider>
        </GestureHandlerRootView>
      );

      await waitFor(() => {
        expect(getByTestId("workout-card-highlight-lift_push_1")).toBeTruthy();
      });
      await waitFor(
        () => {
          expect(
            scrollToSpy.mock.calls.length + scrollToEndSpy.mock.calls.length
          ).toBeGreaterThan(priorScrollCount);
        },
        { timeout: 1500 }
      );
      unmount();
    } finally {
      scrollToSpy.mockRestore();
      scrollToEndSpy.mockRestore();
    }
  });

  it("switches to Routines tab, scrolls to the targeted routine card, and pulses highlight when returning from Routine Done mode", async () => {
    await upsertRoutine({
      id: "rt_target_1",
      name: "Imported Split",
      createdAt: 1700000200000,
      headIndex: 0,
      slots: [
        { slotId: "s_t1", workoutType: "lifting", workoutId: "lift_push_1" },
      ],
    });

    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => {});

    const mockNavigation: any = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      setParams: jest.fn(),
    };

    try {
      const { getByTestId, rerender, unmount } = render(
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

      await waitFor(
        () => {
          expect(getByTestId("routine-card-rt_target_1")).toBeTruthy();
        },
        { timeout: 3500 }
      );

      // Switch user manually to Workouts tab first
      fireEvent.press(getByTestId("tab-workouts"));
      expect(getByTestId("tab-workouts").props.accessibilityState.selected).toBe(
        true
      );

      // Simulate Done return targeting rt_target_1 on Routines tab
      rerender(
        <GestureHandlerRootView style={{ flex: 1 }}>
          <PreferencesProvider>
            <AlertProvider>
              <SelectTimerScreen
                navigation={mockNavigation}
                route={
                  {
                    key: "Root",
                    name: "Root",
                    params: {
                      targetTab: "routines",
                      highlightItemId: "rt_target_1",
                      highlightToken: 201,
                    },
                  } as any
                }
              />
            </AlertProvider>
          </PreferencesProvider>
        </GestureHandlerRootView>
      );

      await waitFor(() => {
        expect(getByTestId("tab-routines").props.accessibilityState.selected).toBe(
          true
        );
        expect(getByTestId("routine-card-highlight-rt_target_1")).toBeTruthy();
      });

      fireEvent(getByTestId("routine-card-rt_target_1"), "layout", {
        nativeEvent: { layout: { x: 0, y: 360, width: 358, height: 112 } },
      });

      expect(scrollToSpy).toHaveBeenCalledWith(
        expect.objectContaining({ animated: true })
      );
      unmount();
    } finally {
      scrollToSpy.mockRestore();
    }
  });
});
