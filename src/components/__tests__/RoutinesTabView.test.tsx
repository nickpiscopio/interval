import React from "react";
import { ScrollView, StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { RoutinesTabView } from "../RoutinesTabView";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import Colors from "../../constants/Colors";
import Spacing from "../../constants/Spacing";

const SAMPLE_TIMER: Timer = {
  id: "timer_1",
  name: "HIIT Sprint",
  rounds: 4,
  intervals: [{ id: "i1", name: "Sprint", duration: 30, color: "#1ACC6C" }],
  createdAt: 1700000000000,
};

const SAMPLE_LIFTING: LiftingWorkout = {
  id: "lift_1",
  name: "Push Day",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  exercises: [
    {
      id: "ex_1",
      name: "Bench Press",
      usedBand: false,
      sets: [{ id: "s1", reps: 8, weightLbs: 135 }],
    },
  ],
};

const ROUTINE_A: Routine = {
  id: "rt_a",
  name: "Weekly Split",
  createdAt: 1700000100000,
  lastPerformedAt: 1700000500000,
  headIndex: 0,
  slots: [
    { slotId: "slot_a1", workoutType: "timer", workoutId: "timer_1" },
    { slotId: "slot_a2", workoutType: "lifting", workoutId: "lift_1" },
  ],
};

const ROUTINE_B: Routine = {
  id: "rt_b",
  name: "Strength Rotation",
  createdAt: 1700000200000,
  headIndex: 0,
  slots: [{ slotId: "slot_b1", workoutType: "lifting", workoutId: "lift_1" }],
};

describe("RoutinesTabView", () => {
  it("opens a routine on tap, starts next slot on play, and invokes onLongPressRoutine on long press", () => {
    const onPressRoutine = jest.fn();
    const onStartNextSlot = jest.fn();
    const onLongPressRoutine = jest.fn();

    const { getByTestId } = render(
      <RoutinesTabView
        routines={[ROUTINE_A, ROUTINE_B]}
        timers={[SAMPLE_TIMER]}
        liftingWorkouts={[SAMPLE_LIFTING]}
        headerHeight={100}
        bottomDockOffset={80}
        onPressRoutine={onPressRoutine}
        onStartNextSlot={onStartNextSlot}
        onLongPressRoutine={onLongPressRoutine}
      />
    );

    fireEvent.press(getByTestId("routine-card-rt_a"));
    expect(onPressRoutine).toHaveBeenCalledWith(ROUTINE_A);

    fireEvent.press(getByTestId("btn-play-routine-rt_a"));
    expect(onStartNextSlot).toHaveBeenCalledTimes(1);

    fireEvent(getByTestId("routine-card-rt_a"), "longPress");
    expect(onLongPressRoutine).toHaveBeenCalledWith("rt_a");
  });

  it("renders selection border and toggles selection on tap while hiding play buttons when selection mode is active", () => {
    const onPressRoutine = jest.fn();
    const onStartNextSlot = jest.fn();
    const onLongPressRoutine = jest.fn();
    const onToggleSelectRoutine = jest.fn();

    const { getByTestId, queryByTestId, getAllByTestId } = render(
      <RoutinesTabView
        routines={[ROUTINE_A, ROUTINE_B]}
        timers={[SAMPLE_TIMER]}
        liftingWorkouts={[SAMPLE_LIFTING]}
        headerHeight={100}
        bottomDockOffset={80}
        onPressRoutine={onPressRoutine}
        onStartNextSlot={onStartNextSlot}
        isSelectionActive={true}
        selectedRoutineIds={["rt_a"]}
        onLongPressRoutine={onLongPressRoutine}
        onToggleSelectRoutine={onToggleSelectRoutine}
      />
    );

    // Only the selected card has the selected border overlay
    expect(getAllByTestId("card-selected-border")).toHaveLength(1);
    expect(getByTestId("routine-card-rt_a").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(getByTestId("routine-card-rt_b").props.accessibilityState).toEqual({
      selected: false,
    });

    // Play buttons are hidden during selection mode
    expect(queryByTestId("btn-play-routine-rt_a")).toBeNull();
    expect(queryByTestId("btn-play-routine-rt_b")).toBeNull();

    // Tapping a card toggles selection instead of opening RoutineDetail
    fireEvent.press(getByTestId("routine-card-rt_b"));
    expect(onToggleSelectRoutine).toHaveBeenCalledWith("rt_b");
    expect(onPressRoutine).not.toHaveBeenCalled();

    // Long pressing while already in selection mode does not re-trigger onLongPressRoutine
    fireEvent(getByTestId("routine-card-rt_b"), "longPress");
    expect(onLongPressRoutine).not.toHaveBeenCalled();
  });

  it("tints the Next up indicator dot with the next workout's Workout Color when set and uses unified Colors.primary for fallback dots and play buttons", () => {
    const coloredTimer: Timer = {
      ...SAMPLE_TIMER,
      id: "timer_colored",
      color: "#E63946",
    };
    const coloredLifting: LiftingWorkout = {
      ...SAMPLE_LIFTING,
      id: "lift_colored",
      color: "#8338EC",
    };

    const routineColoredTimer: Routine = {
      ...ROUTINE_A,
      id: "rt_colored_timer",
      slots: [{ slotId: "s_ct", workoutType: "timer", workoutId: "timer_colored" }],
    };
    const routineColoredLifting: Routine = {
      ...ROUTINE_B,
      id: "rt_colored_lifting",
      slots: [{ slotId: "s_cl", workoutType: "lifting", workoutId: "lift_colored" }],
    };

    const { getByTestId } = render(
      <RoutinesTabView
        routines={[ROUTINE_A, ROUTINE_B, routineColoredTimer, routineColoredLifting]}
        timers={[SAMPLE_TIMER, coloredTimer]}
        liftingWorkouts={[SAMPLE_LIFTING, coloredLifting]}
        headerHeight={100}
        bottomDockOffset={80}
        onPressRoutine={jest.fn()}
        onStartNextSlot={jest.fn()}
      />
    );

    expect(
      StyleSheet.flatten(getByTestId("routine-next-up-dot-rt_colored_timer").props.style)
    ).toMatchObject({ backgroundColor: "#E63946" });

    expect(
      StyleSheet.flatten(getByTestId("routine-next-up-dot-rt_colored_lifting").props.style)
    ).toMatchObject({ backgroundColor: "#8338EC" });

    expect(
      StyleSheet.flatten(getByTestId("routine-next-up-dot-rt_a").props.style)
    ).toMatchObject({ backgroundColor: Colors.primary });

    expect(
      StyleSheet.flatten(getByTestId("routine-next-up-dot-rt_b").props.style)
    ).toMatchObject({ backgroundColor: Colors.primary });

    expect(
      StyleSheet.flatten(getByTestId("btn-play-routine-rt_a").props.style)
    ).toMatchObject({ backgroundColor: Colors.primary });

    expect(
      StyleSheet.flatten(getByTestId("btn-play-routine-rt_b").props.style)
    ).toMatchObject({ backgroundColor: Colors.primary });
  });
  it("scrolls to a targeted routine card using its measured layout offset, re-triggers on new tokens, and renders/clears the highlight overlay", () => {
    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => {});

    try {
      const { getByTestId, queryByTestId, rerender } = render(
        <RoutinesTabView
          routines={[ROUTINE_A, ROUTINE_B]}
          timers={[SAMPLE_TIMER]}
          liftingWorkouts={[SAMPLE_LIFTING]}
          headerHeight={100}
          bottomDockOffset={80}
          onPressRoutine={jest.fn()}
          onStartNextSlot={jest.fn()}
          scrollToRoutineId="rt_b"
          scrollToRoutineToken={1}
          highlightedRoutineId="rt_b"
          highlightToken={1}
        />
      );

      // Highlight overlay is shown only on targeted routine
      expect(getByTestId("routine-card-highlight-rt_b")).toBeTruthy();
      expect(queryByTestId("routine-card-highlight-rt_a")).toBeNull();

      // Layout arrives after request -> scrolls to y - (headerHeight + Spacing.sm)
      fireEvent(getByTestId("routine-card-rt_b"), "layout", {
        nativeEvent: { layout: { x: 0, y: 420, width: 358, height: 112 } },
      });

      expect(scrollToSpy).toHaveBeenCalledTimes(1);
      expect(scrollToSpy).toHaveBeenCalledWith({
        y: 420 - (100 + Spacing.sm),
        animated: true,
      });

      // Repeated return to the same routine with a new token re-scrolls immediately using cached layout
      rerender(
        <RoutinesTabView
          routines={[ROUTINE_A, ROUTINE_B]}
          timers={[SAMPLE_TIMER]}
          liftingWorkouts={[SAMPLE_LIFTING]}
          headerHeight={100}
          bottomDockOffset={80}
          onPressRoutine={jest.fn()}
          onStartNextSlot={jest.fn()}
          scrollToRoutineId="rt_b"
          scrollToRoutineToken={2}
          highlightedRoutineId="rt_b"
          highlightToken={2}
        />
      );

      expect(scrollToSpy).toHaveBeenCalledTimes(2);
      expect(scrollToSpy).toHaveBeenLastCalledWith({
        y: 420 - (100 + Spacing.sm),
        animated: true,
      });

      // Clearing highlightedRoutineId removes the highlight overlay
      rerender(
        <RoutinesTabView
          routines={[ROUTINE_A, ROUTINE_B]}
          timers={[SAMPLE_TIMER]}
          liftingWorkouts={[SAMPLE_LIFTING]}
          headerHeight={100}
          bottomDockOffset={80}
          onPressRoutine={jest.fn()}
          onStartNextSlot={jest.fn()}
          scrollToRoutineId="rt_b"
          scrollToRoutineToken={2}
          highlightedRoutineId={null}
          highlightToken={2}
        />
      );

      expect(queryByTestId("routine-card-highlight-rt_b")).toBeNull();
    } finally {
      scrollToSpy.mockRestore();
    }
  });
});
