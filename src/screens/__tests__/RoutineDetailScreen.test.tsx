import React from "react";
import { Share, StyleSheet } from "react-native";
import { render, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused } from "@react-navigation/native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";

import RoutineDetailScreen from "../RoutineDetailScreen";
import CompletionScreen from "../CompletionScreen";
import { AlertProvider } from "../../context/AlertContext";
import { ToastProvider } from "../../context/ToastContext";
import { MODAL_BUTTON_BORDER_WIDTH } from "../../components/CustomAlertModal";
import { TOUCH_TARGET } from "../../constants/Spacing";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";
import {
  completeLiftingSession,
  getLiftingSessions,
  saveLiftingWorkouts,
} from "../../services/liftingService";
import { getRoutineById, getRoutines, upsertRoutine } from "../../services/routineService";

const timerA: Timer = {
  id: "t_cardio",
  name: "Cardio HIIT",
  rounds: 2,
  intervals: [{ id: "i1", name: "Run", duration: 30, color: "#1A6CCC" }],
  createdAt: 1000,
};

const liftingB: LiftingWorkout = {
  id: "l_upper",
  name: "Upper Strength",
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

const liftingC: LiftingWorkout = {
  id: "l_lower",
  name: "Lower Strength",
  createdAt: 1000,
  updatedAt: 1000,
  exercises: [
    {
      id: "ex2",
      name: "Squat",
      usedBand: false,
      sets: [{ id: "s2", reps: 5, weightLbs: 225 }],
    },
  ],
};

const renderWithProviders = (ui: React.ReactElement) =>
  render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ToastProvider>
        <AlertProvider>{ui}</AlertProvider>
      </ToastProvider>
    </GestureHandlerRootView>
  );

describe("RoutineDetailScreen & Circular Execution", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    await AsyncStorage.setItem("@hiit_timers", JSON.stringify([timerA]));
    await saveLiftingWorkouts([liftingB, liftingC]);
  });

  it("displays slots in rotated order and launches LiftingWorkout and Timer with routineId and routineSlotId", async () => {
    const routine: Routine = {
      id: "r_main",
      name: "Hybrid Weekly",
      createdAt: 1000,
      headIndex: 1, // liftingB is Up Next, then liftingC, then timerA
      slots: [
        { slotId: "slot_timer", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "slot_upper", workoutType: "lifting", workoutId: "l_upper" },
        { slotId: "slot_lower", workoutType: "lifting", workoutId: "l_lower" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const { getByTestId, queryByTestId, getByText, queryByText, getByRole } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_main" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByText("Hybrid Weekly")).toBeTruthy();
      expect(getByTestId("routine-detail-slot-slot_upper")).toBeTruthy();
      expect(getByTestId("routine-up-next-badge")).toBeTruthy();
    });

    // Unified ScreenHeader with arrow-back, left-aligned title, and allowlisted MaterialCommunityIcons pencil-outline button
    const headerTitle = getByRole("header");
    expect(headerTitle.props.children).toBe("Hybrid Weekly");
    expect(getByTestId("btn-back-routine-detail")).toBeTruthy();
    expect(getByTestId("icon-arrow-back")).toBeTruthy();
    const editButton = getByTestId("btn-edit-routine");
    const editIcon = within(editButton).getByTestId("icon-pencil-outline");
    expect(editIcon.props.iconLibrary).toBe("MaterialCommunityIcons");
    expect(editIcon.props.children).toBe("pencil-outline");
    expect(editIcon.props.size).toBe(24);
    expect(editIcon.props.color).toBe(Colors.textScale.primary);
    expect(queryByTestId("icon-mode-edit-outline")).toBeNull();
    expect(queryByTestId("icon-mode-edit")).toBeNull();
    expect(queryByTestId("icon-create-outline")).toBeNull();

    // Redundant "Start next workout" button is removed; card tap edits & Play icon launches
    expect(queryByTestId("btn-start-next-workout")).toBeNull();
    expect(queryByTestId("primary-button-surface")).toBeNull();
    expect(getByTestId("btn-start-slot-slot_upper")).toBeTruthy();

    // Numbered position circles are removed while "Up Next" badge and slot actions remain
    expect(queryByText("1")).toBeNull();
    expect(queryByText("2")).toBeNull();
    expect(queryByText("3")).toBeNull();

    // Weight Lifting and HIIT Timer slots use unified Colors.primary on Colors.surface.tintActive
    const liftingPlayBtn = getByTestId("btn-start-slot-slot_upper");
    const timerPlayBtn = getByTestId("btn-start-slot-slot_timer");
    expect(StyleSheet.flatten(liftingPlayBtn.props.style).backgroundColor).toBe(Colors.primary);
    expect(StyleSheet.flatten(timerPlayBtn.props.style).backgroundColor).toBe(Colors.primary);

    const liftingSlot = getByTestId("routine-detail-slot-slot_upper");
    const liftingIcon = within(liftingSlot).getByTestId("icon-barbell");
    expect(liftingIcon.props.color).toBe(Colors.primary);
    const liftingBadge = getByTestId("routine-detail-type-badge-slot_upper");
    expect(StyleSheet.flatten(liftingBadge.props.style).backgroundColor).toBe(
      Colors.surface.tintActive
    );
    const liftingBadgeText = within(liftingBadge).getByText("Weight Lifting");
    expect(StyleSheet.flatten(liftingBadgeText.props.style).color).toBe(Colors.primary);

    const timerSlot = getByTestId("routine-detail-slot-slot_timer");
    const timerIcon = within(timerSlot).getByTestId("icon-timer-outline");
    expect(timerIcon.props.color).toBe(Colors.primary);
    const timerBadge = getByTestId("routine-detail-type-badge-slot_timer");
    expect(StyleSheet.flatten(timerBadge.props.style).backgroundColor).toBe(
      Colors.surface.tintActive
    );
    const timerBadgeText = within(timerBadge).getByText("HIIT Timer");
    expect(StyleSheet.flatten(timerBadgeText.props.style).color).toBe(Colors.primary);

    // Card tap on Weight Lifting Workout slot navigates to CreateLiftingWorkout editor
    fireEvent.press(getByTestId("routine-detail-slot-slot_upper"));
    expect(mockNav.navigate).toHaveBeenCalledWith("CreateLiftingWorkout", {
      workout: expect.objectContaining({
        id: liftingB.id,
        name: liftingB.name,
      }),
    });

    // Card tap on Timer slot navigates to CreateTimer editor
    mockNav.navigate.mockClear();
    fireEvent.press(getByTestId("routine-detail-slot-slot_timer"));
    expect(mockNav.navigate).toHaveBeenCalledWith("CreateTimer", {
      timer: timerA,
    });

    // Launch Up Next via Play icon with Routine context intact
    mockNav.navigate.mockClear();
    fireEvent.press(getByTestId("btn-start-slot-slot_upper"));
    expect(mockNav.navigate).toHaveBeenCalledWith("LiftingWorkout", {
      workout: expect.objectContaining({
        id: liftingB.id,
        name: liftingB.name,
      }),
      routineId: "r_main",
      routineSlotId: "slot_upper",
    });

    // Launch Timer slot via Play icon with Routine context intact
    mockNav.navigate.mockClear();
    fireEvent.press(getByTestId("btn-start-slot-slot_timer"));
    expect(mockNav.navigate).toHaveBeenCalledWith("Timer", {
      timer: timerA,
      routineId: "r_main",
      routineSlotId: "slot_timer",
    });
  });

  it("reflects saved Timer and Weight Lifting Workout edits when returning to RoutineDetailScreen", async () => {
    const mockUseIsFocused = useIsFocused as jest.Mock;
    mockUseIsFocused.mockReturnValue(true);

    try {
      const routine: Routine = {
        id: "r_edit_refresh",
        name: "Edit Refresh Split",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_t", workoutType: "timer", workoutId: "t_cardio" },
          { slotId: "slot_l", workoutType: "lifting", workoutId: "l_upper" },
        ],
      };
      await upsertRoutine(routine);

      const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
      const { getByTestId, getByText, rerender } = renderWithProviders(
        <RoutineDetailScreen
          navigation={mockNav}
          route={{ params: { routineId: "r_edit_refresh" } } as any}
        />
      );

      await waitFor(() => {
        expect(getByText("Cardio HIIT")).toBeTruthy();
        expect(getByText("Upper Strength")).toBeTruthy();
      });

      // Simulate navigating away to edit both workouts
      mockUseIsFocused.mockReturnValue(false);
      rerender(
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ToastProvider>
            <AlertProvider>
              <RoutineDetailScreen
                navigation={mockNav}
                route={{ params: { routineId: "r_edit_refresh" } } as any}
              />
            </AlertProvider>
          </ToastProvider>
        </GestureHandlerRootView>
      );

      await AsyncStorage.setItem(
        "@hiit_timers",
        JSON.stringify([{ ...timerA, name: "Sprint Intervals", color: "#1ACC6C" }])
      );
      await saveLiftingWorkouts([
        { ...liftingB, name: "Upper Power", color: "#8338EC" },
        liftingC,
      ]);

      // Simulate returning to RoutineDetailScreen
      mockUseIsFocused.mockReturnValue(true);
      rerender(
        <GestureHandlerRootView style={{ flex: 1 }}>
          <ToastProvider>
            <AlertProvider>
              <RoutineDetailScreen
                navigation={mockNav}
                route={{ params: { routineId: "r_edit_refresh" } } as any}
              />
            </AlertProvider>
          </ToastProvider>
        </GestureHandlerRootView>
      );

      await waitFor(() => {
        expect(getByText("Sprint Intervals")).toBeTruthy();
        expect(getByText("Upper Power")).toBeTruthy();
      });

      expect(
        StyleSheet.flatten(getByTestId("routine-detail-slot-slot_t").props.style)
      ).toMatchObject({
        borderLeftWidth: 6,
        borderLeftColor: "#1ACC6C",
      });
      expect(
        StyleSheet.flatten(getByTestId("routine-detail-slot-slot_l").props.style)
      ).toMatchObject({
        borderLeftWidth: 6,
        borderLeftColor: "#8338EC",
      });
    } finally {
      mockUseIsFocused.mockReturnValue(true);
    }
  });

  it("emits routine_started analytics event with zero PII when launching a slot from RoutineDetailScreen", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const routine: Routine = {
        id: "r_track",
        name: "My Secret Routine",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_timer", workoutType: "timer", workoutId: "t_cardio" },
          { slotId: "slot_upper", workoutType: "lifting", workoutId: "l_upper" },
        ],
      };
      await upsertRoutine(routine);

      const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
      const { getByTestId } = renderWithProviders(
        <RoutineDetailScreen
          navigation={mockNav}
          route={{ params: { routineId: "r_track" } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("btn-start-slot-slot_upper")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-start-slot-slot_upper"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "routine_started",
          {
            workout_type: "lifting",
            slot_count: 2,
            source: "routine_detail",
          }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("rotates routine headIndex and saves routineId/routineSlotId when a lifting session completes", async () => {
    const routine: Routine = {
      id: "r_lift",
      name: "ABC",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "sA", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "sB", workoutType: "lifting", workoutId: "l_upper" },
        { slotId: "sC", workoutType: "lifting", workoutId: "l_lower" },
      ],
    };
    await upsertRoutine(routine);

    await completeLiftingSession({
      workoutId: "l_upper",
      workoutName: "Upper Strength",
      routineId: "r_lift",
      routineSlotId: "sB",
      completedAt: 123456,
      durationSeconds: 1800,
      exercises: [
        {
          id: "ex1",
          name: "Bench Press",
          usedBand: false,
          sets: [{ id: "set1", reps: 8, weightLbs: 135, completed: true }],
        },
      ],
    });

    const updatedRoutine = await getRoutineById("r_lift");
    expect(updatedRoutine?.headIndex).toBe(2); // Next is sC
    expect(updatedRoutine?.lastPerformedAt).toBe(123456);

    const sessions = await getLiftingSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].routineId).toBe("r_lift");
    expect(sessions[0].routineSlotId).toBe("sB");
  });

  it("rotates routine headIndex and updates lastPerformedAt when a Timer launched from a Routine reaches CompletionScreen", async () => {
    const routine: Routine = {
      id: "r_timer",
      name: "Timer Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_t1", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "s_l1", workoutType: "lifting", workoutId: "l_upper" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() };
    renderWithProviders(
      <CompletionScreen
        navigation={mockNav}
        route={{
          params: {
            timer: timerA,
            performedSeconds: 60,
            completedIntervals: 2,
            qualifiesForCredit: true,
            routineId: "r_timer",
            routineSlotId: "s_t1",
          },
        } as any}
      />
    );

    await waitFor(async () => {
      const updated = await getRoutineById("r_timer");
      expect(updated?.headIndex).toBe(1);
      expect(updated?.lastPerformedAt).toBeDefined();
    });
  });

  it("does NOT advance routine headIndex or lastPerformedAt when a Routine-launched Timer fails the 85% Completion Integrity Threshold", async () => {
    const routine: Routine = {
      id: "r_timer_nonqual",
      name: "Strict Timer Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_t1", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "s_l1", workoutType: "lifting", workoutId: "l_upper" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() };
    renderWithProviders(
      <CompletionScreen
        navigation={mockNav}
        route={{
          params: {
            timer: timerA,
            performedSeconds: 20,
            completedIntervals: 0,
            qualifiesForCredit: false,
            routineId: "r_timer_nonqual",
            routineSlotId: "s_t1",
          },
        } as any}
      />
    );

    // Wait for CompletionScreen's async processCompletion effect to settle
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    const unchanged = await getRoutineById("r_timer_nonqual");
    expect(unchanged?.headIndex).toBe(0);
    expect(unchanged?.lastPerformedAt).toBeUndefined();
  });

  it("does NOT advance any routine headIndex when a Timer completes without routineId/routineSlotId even if that Timer is in a Routine", async () => {
    const routine: Routine = {
      id: "r_adhoc_timer",
      name: "Scheduled Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_t1", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "s_l1", workoutType: "lifting", workoutId: "l_upper" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() };
    renderWithProviders(
      <CompletionScreen
        navigation={mockNav}
        route={{
          params: {
            timer: timerA,
            performedSeconds: 60,
            completedIntervals: 2,
            qualifiesForCredit: true,
          },
        } as any}
      />
    );

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    const unchanged = await getRoutineById("r_adhoc_timer");
    expect(unchanged?.headIndex).toBe(0);
    expect(unchanged?.lastPerformedAt).toBeUndefined();
  });

  it("shows graceful empty state when all underlying workouts were deleted", async () => {
    const routine: Routine = {
      id: "r_empty",
      name: "Orphaned Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_missing", workoutType: "lifting", workoutId: "deleted_id" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const { getByTestId } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_empty" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("routine-empty-detail")).toBeTruthy();
    });

    const icon = getByTestId("icon-layers-outline");
    expect(icon.props.size).toBe(64);
    expect(icon.props.color).toBe(Colors.textScale.muted);
    const containerStyle = StyleSheet.flatten(
      getByTestId("routine-empty-detail").props.style
    );
    expect(containerStyle.flex).toBe(1);
    expect(containerStyle.justifyContent).toBe("center");
  });

  it("renders shared EmptyState when routine is not found", async () => {
    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const { getByTestId, getByText } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "nonexistent_routine" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("routine-not-found")).toBeTruthy();
    });

    const icon = getByTestId("icon-alert-circle-outline");
    expect(icon.props.size).toBe(64);
    expect(icon.props.color).toBe(Colors.textScale.muted);
    const titleStyle = StyleSheet.flatten(
      getByText("Routine Not Found").props.style
    );
    expect(titleStyle.fontSize).toBe(FontSize.lg);
    expect(titleStyle.fontFamily).toBe(FontSize.fontFamily.bold);
  });

  it("displays a dynamic 12px top scroll shadow under the header when the slot list scrolls", async () => {
    const routine: Routine = {
      id: "r_scroll",
      name: "Scrollable Routine",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_1", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "slot_2", workoutType: "lifting", workoutId: "l_upper" },
        { slotId: "slot_3", workoutType: "lifting", workoutId: "l_lower" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const { getByTestId, queryByTestId } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_scroll" } } as any}
      />
    );

    const list = await waitFor(() => getByTestId("routine-detail-list"));
    expect(queryByTestId("routine-detail-header-shadow")).toBeNull();

    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 40 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    const topShadow = getByTestId("routine-detail-header-shadow");
    expect(StyleSheet.flatten(topShadow.props.style).height).toBe(12);

    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("routine-detail-header-shadow")).toBeNull();
  });

  it("renders a left-edge color accent bar on slot cards when the underlying workout has a valid color and omits it when unset or off-palette", async () => {
    const coloredTimer: Timer = {
      ...timerA,
      id: "t_colored",
      name: "Green Sprint",
      color: " #1acc6c ",
    };
    const offPaletteTimer: Timer = {
      ...timerA,
      id: "t_off",
      name: "Off Palette Sprint",
      color: "#ABCDEF",
    };
    const coloredLifting: LiftingWorkout = {
      ...liftingB,
      id: "l_colored",
      name: "Purple Upper",
      color: "#8338EC",
    };

    await AsyncStorage.setItem(
      "@hiit_timers",
      JSON.stringify([coloredTimer, offPaletteTimer])
    );
    await saveLiftingWorkouts([coloredLifting, liftingC]);

    const routine: Routine = {
      id: "r_colors",
      name: "Color Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_t_colored", workoutType: "timer", workoutId: "t_colored" },
        { slotId: "slot_l_colored", workoutType: "lifting", workoutId: "l_colored" },
        { slotId: "slot_t_off", workoutType: "timer", workoutId: "t_off" },
        { slotId: "slot_l_plain", workoutType: "lifting", workoutId: "l_lower" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = { navigate: jest.fn(), goBack: jest.fn() };
    const { getByTestId } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_colors" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("routine-detail-slot-slot_t_colored")).toBeTruthy();
      expect(getByTestId("routine-detail-slot-slot_l_colored")).toBeTruthy();
      expect(getByTestId("routine-detail-slot-slot_t_off")).toBeTruthy();
      expect(getByTestId("routine-detail-slot-slot_l_plain")).toBeTruthy();
    });

    expect(
      StyleSheet.flatten(getByTestId("routine-detail-slot-slot_t_colored").props.style)
    ).toMatchObject({
      borderLeftWidth: 6,
      borderLeftColor: "#1ACC6C",
    });

    expect(
      StyleSheet.flatten(getByTestId("routine-detail-slot-slot_l_colored").props.style)
    ).toMatchObject({
      borderLeftWidth: 6,
      borderLeftColor: "#8338EC",
    });

    const offPaletteStyle = StyleSheet.flatten(
      getByTestId("routine-detail-slot-slot_t_off").props.style
    );
    expect(offPaletteStyle.borderLeftWidth).toBeUndefined();
    expect(offPaletteStyle.borderLeftColor).toBeUndefined();

    const plainLiftingStyle = StyleSheet.flatten(
      getByTestId("routine-detail-slot-slot_l_plain").props.style
    );
    expect(plainLiftingStyle.borderLeftWidth).toBeUndefined();
    expect(plainLiftingStyle.borderLeftColor).toBeUndefined();
  });

  it("renders the shared kebab menu next to the edit pencil icon with 44x44 touch targets and optical right-edge alignment", async () => {
    const routine: Routine = {
      id: "r_menu",
      name: "Push Pull Legs",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_1", workoutType: "lifting", workoutId: "l_upper" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      popToTop: jest.fn(),
      setParams: jest.fn(),
    };
    const { getByTestId, queryByTestId, getByText } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_menu" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("btn-edit-routine")).toBeTruthy();
      expect(getByTestId("btn-routine-detail-menu")).toBeTruthy();
    });

    const editButtonStyle = StyleSheet.flatten(
      getByTestId("btn-edit-routine").props.style
    );
    expect(editButtonStyle.width).toBe(TOUCH_TARGET.icon);
    expect(editButtonStyle.height).toBe(TOUCH_TARGET.icon);
    expect(editButtonStyle.marginRight).toBeUndefined();

    const menuButtonStyle = StyleSheet.flatten(
      getByTestId("btn-routine-detail-menu").props.style
    );
    expect(menuButtonStyle.width).toBe(TOUCH_TARGET.icon);
    expect(menuButtonStyle.height).toBe(TOUCH_TARGET.icon);
    expect(menuButtonStyle.marginRight).toBe(-10);

    expect(queryByTestId("routine-detail-kebab-menu")).toBeNull();

    fireEvent.press(getByTestId("btn-routine-detail-menu"));

    await waitFor(() => {
      expect(getByTestId("routine-detail-kebab-menu")).toBeTruthy();
    });

    expect(getByTestId("btn-share-routine-detail")).toBeTruthy();
    expect(getByTestId("btn-duplicate-routine-detail")).toBeTruthy();
    expect(getByTestId("btn-delete-routine-detail")).toBeTruthy();
    expect(getByText("Share")).toBeTruthy();
    expect(getByText("Duplicate")).toBeTruthy();
    expect(getByText("Delete Routine")).toBeTruthy();
  });

  it("shares the displayed routine via the kebab menu Share action and logs analytics on success", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const shareSpy = jest.spyOn(Share, "share").mockResolvedValueOnce({
      action: Share.sharedAction,
      activityType: "com.apple.UIKit.activity.Message",
    });

    try {
      const routine: Routine = {
        id: "r_share_detail",
        name: "Hybrid Weekly",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "s1", workoutType: "timer", workoutId: "t_cardio" },
          { slotId: "s2", workoutType: "lifting", workoutId: "l_upper" },
        ],
      };
      await upsertRoutine(routine);

      const mockNav: any = {
        navigate: jest.fn(),
        goBack: jest.fn(),
        popToTop: jest.fn(),
        setParams: jest.fn(),
      };
      const { getByTestId } = renderWithProviders(
        <RoutineDetailScreen
          navigation={mockNav}
          route={{ params: { routineId: "r_share_detail" } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("btn-routine-detail-menu")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-routine-detail-menu"));
      await waitFor(() => {
        expect(getByTestId("btn-share-routine-detail")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-share-routine-detail"));

      await waitFor(() => {
        expect(shareSpy).toHaveBeenCalledTimes(1);
      });

      const [shareContent, shareOptions] = shareSpy.mock.calls[0];
      expect(shareContent.title).toBe("Share Routine: Hybrid Weekly");
      expect(shareContent.message).toContain("Hybrid Weekly");
      expect(shareContent.message).toContain(
        "https://interval.plyonest.com/routine/?d="
      );
      expect(shareOptions).toEqual({
        dialogTitle: "Share Routine: Hybrid Weekly",
        subject: "Share Routine: Hybrid Weekly",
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

  it("handles share failures via the shared share-error handler in Routine Detail", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    const shareError = new Error("Routine detail share failed");
    const shareSpy = jest.spyOn(Share, "share").mockRejectedValueOnce(shareError);

    try {
      const routine: Routine = {
        id: "r_share_err",
        name: "Hybrid Weekly",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "s1", workoutType: "timer", workoutId: "t_cardio" },
        ],
      };
      await upsertRoutine(routine);

      const mockNav: any = {
        navigate: jest.fn(),
        goBack: jest.fn(),
        popToTop: jest.fn(),
        setParams: jest.fn(),
      };
      const { getByTestId, getByText } = renderWithProviders(
        <RoutineDetailScreen
          navigation={mockNav}
          route={{ params: { routineId: "r_share_err" } } as any}
        />
      );

      await waitFor(() => {
        expect(getByTestId("btn-routine-detail-menu")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-routine-detail-menu"));
      await waitFor(() => {
        expect(getByTestId("btn-share-routine-detail")).toBeTruthy();
      });

      fireEvent.press(getByTestId("btn-share-routine-detail"));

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

  it("duplicates the routine from the kebab menu, persists it with fresh slot IDs and headIndex 0, shows a toast, and switches to the copy", async () => {
    const routine: Routine = {
      id: "r_dup_src",
      name: "Hybrid Weekly",
      createdAt: 1000,
      lastPerformedAt: 5000,
      headIndex: 1,
      slots: [
        { slotId: "orig_slot_timer", workoutType: "timer", workoutId: "t_cardio" },
        { slotId: "orig_slot_upper", workoutType: "lifting", workoutId: "l_upper" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      popToTop: jest.fn(),
      setParams: jest.fn(),
    };
    const { getByTestId, getByRole } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_dup_src" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByRole("header").props.children).toBe("Hybrid Weekly");
    });

    fireEvent.press(getByTestId("btn-routine-detail-menu"));
    await waitFor(() => {
      expect(getByTestId("btn-duplicate-routine-detail")).toBeTruthy();
    });

    fireEvent.press(getByTestId("btn-duplicate-routine-detail"));

    await waitFor(() => {
      expect(getByRole("header").props.children).toBe("Hybrid Weekly (Copy)");
      expect(getByTestId("toast-message").props.children).toBe(
        "Hybrid Weekly (Copy) created"
      );
    });

    const allRoutines = await getRoutines();
    expect(allRoutines).toHaveLength(2);
    const original = allRoutines.find((r) => r.id === "r_dup_src");
    const copy = allRoutines.find((r) => r.id !== "r_dup_src");
    expect(original).toBeDefined();
    expect(copy).toBeDefined();
    expect(copy!.name).toBe("Hybrid Weekly (Copy)");
    expect(copy!.headIndex).toBe(0);
    expect(copy!.lastPerformedAt).toBeUndefined();
    expect(copy!.slots).toHaveLength(2);
    expect(copy!.slots.map((s) => ({ workoutType: s.workoutType, workoutId: s.workoutId }))).toEqual([
      { workoutType: "timer", workoutId: "t_cardio" },
      { workoutType: "lifting", workoutId: "l_upper" },
    ]);
    expect(copy!.slots[0].slotId).not.toBe("orig_slot_timer");
    expect(copy!.slots[1].slotId).not.toBe("orig_slot_upper");

    expect(mockNav.setParams).toHaveBeenCalledWith({ routineId: copy!.id });

    // Tapping Edit now opens the editor for the duplicated routine
    fireEvent.press(getByTestId("btn-edit-routine"));
    expect(mockNav.navigate).toHaveBeenCalledWith("CreateRoutine", {
      routine: copy,
      returnTo: "RoutineDetail",
    });
  });

  it("opens the standardized delete confirmation alert from the kebab menu, respects cancel, and deletes + returns to Routines tab on confirm", async () => {
    const routine: Routine = {
      id: "r_del",
      name: "Weekend Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "slot_del_1", workoutType: "lifting", workoutId: "l_upper" },
      ],
    };
    await upsertRoutine(routine);

    const mockNav: any = {
      navigate: jest.fn(),
      goBack: jest.fn(),
      popToTop: jest.fn(),
      setParams: jest.fn(),
    };
    const { getByTestId, getByLabelText, getByText } = renderWithProviders(
      <RoutineDetailScreen
        navigation={mockNav}
        route={{ params: { routineId: "r_del" } } as any}
      />
    );

    await waitFor(() => {
      expect(getByTestId("btn-routine-detail-menu")).toBeTruthy();
    });

    fireEvent.press(getByTestId("btn-routine-detail-menu"));
    await waitFor(() => {
      expect(getByTestId("btn-delete-routine-detail")).toBeTruthy();
    });

    fireEvent.press(getByTestId("btn-delete-routine-detail"));

    await waitFor(() => {
      expect(getByTestId("custom-alert-card")).toBeTruthy();
    });

    const alertCard = getByTestId("custom-alert-card");
    expect(within(alertCard).getByText("Delete Routine")).toBeTruthy();

    const cancelButton = within(alertCard).getByLabelText("Cancel");
    const cancelStyle = StyleSheet.flatten(cancelButton.props.style);
    expect(cancelStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(cancelStyle.borderWidth).toBe(MODAL_BUTTON_BORDER_WIDTH);
    expect(cancelStyle.borderColor).toBe(Colors.neutralAction.border);
    const cancelTextStyle = StyleSheet.flatten(
      within(cancelButton).getByText("Cancel").props.style
    );
    expect(cancelTextStyle.color).toBe(Colors.neutralAction.text);

    const deleteButton = within(alertCard).getByLabelText("Delete");
    const deleteStyle = StyleSheet.flatten(deleteButton.props.style);
    expect(deleteStyle.backgroundColor).toBe(Colors.destructive);
    const deleteTextStyle = StyleSheet.flatten(
      within(deleteButton).getByText("Delete").props.style
    );
    expect(deleteTextStyle.color).toBe(Colors.white);

    // Cancel keeps routine intact and does not navigate
    fireEvent.press(cancelButton);
    expect(await getRoutineById("r_del")).toBeDefined();
    expect(mockNav.popToTop).not.toHaveBeenCalled();
    expect(mockNav.goBack).not.toHaveBeenCalled();

    // Re-open menu and confirm delete
    fireEvent.press(getByTestId("btn-routine-detail-menu"));
    await waitFor(() => {
      expect(getByTestId("btn-delete-routine-detail")).toBeTruthy();
    });
    fireEvent.press(getByTestId("btn-delete-routine-detail"));

    await waitFor(() => {
      expect(getByLabelText("Delete")).toBeTruthy();
    });
    fireEvent.press(getByLabelText("Delete"));

    await waitFor(async () => {
      expect(await getRoutineById("r_del")).toBeUndefined();
      expect(mockNav.popToTop).toHaveBeenCalledTimes(1);
    });
    expect(getByText("Weekend Split")).toBeTruthy();
  });
});
