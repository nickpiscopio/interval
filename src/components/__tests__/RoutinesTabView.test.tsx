import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { RoutinesTabView } from "../RoutinesTabView";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";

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
});
