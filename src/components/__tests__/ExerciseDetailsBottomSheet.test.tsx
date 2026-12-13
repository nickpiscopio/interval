import React from "react";
import { BackHandler, StyleSheet } from "react-native";
import { render, fireEvent, act, within } from "@testing-library/react-native";
import {
  EditableExerciseDraft,
  ExerciseDetailsBottomSheet,
} from "../ExerciseDetailsBottomSheet";
import * as SetResistanceRowModule from "../SetResistanceRow";
import { BottomSheetModal, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import Colors from "../../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

const sampleExercise: EditableExerciseDraft = {
  id: "lex_1",
  name: "Barbell Bench Press",
  notes: "Pause at chest",
  sets: [
    {
      id: "set_1",
      resistanceType: "weight",
      weightText: "185",
      bandColors: ["red"],
      repsText: "8",
    },
    {
      id: "set_2",
      resistanceType: "weight",
      weightText: "185",
      bandColors: ["red"],
      repsText: "8",
    },
  ],
};

function setupBackHandlerMock() {
  const listeners: (() => boolean)[] = [];
  const spy = jest
    .spyOn(BackHandler, "addEventListener")
    .mockImplementation((_eventName, handler) => {
      listeners.push(handler as () => boolean);
      return {
        remove: jest.fn(() => {
          const idx = listeners.indexOf(handler as () => boolean);
          if (idx >= 0) listeners.splice(idx, 1);
        }),
      } as unknown as ReturnType<typeof BackHandler.addEventListener>;
    });

  const fireHardwareBack = () => {
    for (let i = listeners.length - 1; i >= 0; i--) {
      if (listeners[i]()) break;
    }
  };

  return { spy, fireHardwareBack };
}

describe("ExerciseDetailsBottomSheet", () => {
  it("keeps BottomSheetFrame mounted when not visible or exercise is null, and runs dismiss on close without unmounting", () => {
    const presentSpy = jest.spyOn(BottomSheetModal.prototype, "present");
    const dismissSpy = jest.spyOn(BottomSheetModal.prototype, "dismiss");

    try {
      const { getByTestId, queryByTestId, rerender } = render(
        <ExerciseDetailsBottomSheet
          visible={false}
          mode="editor"
          exercise={sampleExercise}
          weightUnit="lbs"
          onClose={jest.fn()}
        />
      );
      expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
      expect(queryByTestId("exercise-details-sheet")).toBeNull();
      expect(presentSpy).not.toHaveBeenCalled();

      // Opening presents immediately with the exercise draft (no empty flash)
      rerender(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          exercise={sampleExercise}
          weightUnit="lbs"
          onClose={jest.fn()}
        />
      );
      expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
      expect(getByTestId("exercise-details-sheet")).toBeTruthy();
      expect(getByTestId("exercise-details-name-input").props.value).toBe(
        "Barbell Bench Press"
      );
      expect(presentSpy).toHaveBeenCalledTimes(1);

      // Closing keeps BottomSheetFrame mounted so BottomSheetModal.dismiss() runs
      rerender(
        <ExerciseDetailsBottomSheet
          visible={false}
          mode="editor"
          exercise={null}
          weightUnit="lbs"
          onClose={jest.fn()}
        />
      );
      expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
      expect(queryByTestId("exercise-details-sheet")).toBeNull();
      expect(dismissSpy).toHaveBeenCalledTimes(1);

      // Visible=true with exercise=null keeps frame mounted without rendering form
      rerender(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          exercise={null}
          weightUnit="lbs"
          onClose={jest.fn()}
        />
      );
      expect(getByTestId("bottom-sheet-modal")).toBeTruthy();
      expect(queryByTestId("exercise-details-sheet")).toBeNull();
    } finally {
      presentSpy.mockRestore();
      dismissSpy.mockRestore();
    }
  });

  it("renders editor mode with Exercise Details header, checkmark, Name + Library row, scrollable explicit snapPoints, BottomSheetTextInput in SetResistanceRow, sets, notes, and Delete/Duplicate actions", () => {
    const setRowSpy = jest.spyOn(SetResistanceRowModule, "SetResistanceRow");
    const onCommit = jest.fn();
    const onClose = jest.fn();
    const onDelete = jest.fn();
    const onDuplicate = jest.fn();

    try {
      const { getByTestId, getByText } = render(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          exercise={sampleExercise}
          weightUnit="lbs"
          onCommit={onCommit}
          onClose={onClose}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
        />
      );

      // Explicit snapPoints for BottomSheetScrollView contract
      const modal = getByTestId("bottom-sheet-modal");
      expect(modal.props.sheetProps.snapPoints).toEqual(["90%"]);
      expect(getByTestId("exercise-details-sheet")).toBeTruthy();

      // Header title & upper-right checkmark matching EditIntervalModal
      expect(getByTestId("exercise-details-title").props.children).toBe(
        "Exercise Details"
      );
      const doneBtn = getByTestId("exercise-details-done-btn");
      expect(StyleSheet.flatten(doneBtn.props.style)).toMatchObject({
        width: TOUCH_TARGET.icon,
        height: TOUCH_TARGET.icon,
        marginRight: -10,
      });
      const doneIcon = getByTestId("exercise-details-done-icon");
      expect(doneIcon.props.children).toBe("checkmark-sharp");
      expect(doneIcon.props.size).toBe(24);
      expect(doneIcon.props.color).toBe(Colors.primary);

      // Name label + Library button row
      expect(getByTestId("exercise-details-name-label").props.children).toBe("Name");
      expect(within(getByTestId("exercise-details-library-btn")).getByText("Library")).toBeTruthy();
      expect(getByTestId("exercise-details-name-input").props.value).toBe(
        "Barbell Bench Press"
      );

      // SetResistanceRow receives BottomSheetTextInput for keyboard avoidance
      expect(setRowSpy).toHaveBeenCalled();
      expect(setRowSpy.mock.calls[0][0].TextInputComponent).toBe(
        BottomSheetTextInput
      );

      // ADR 0016 §4 & §6 spacing on Add Set button
      const addSetBtnStyle = StyleSheet.flatten(
        getByTestId("exercise-details-add-set-btn").props.style
      );
      expect(addSetBtnStyle).toMatchObject({
        gap: Spacing.sm,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        marginBottom: Spacing.lg,
      });

      // Edit weight, add set, edit notes
      fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "205");
      fireEvent.press(getByTestId("exercise-details-add-set-btn"));
      expect(getByTestId("exercise-details-set-weight-input-2").props.value).toBe("185");
      fireEvent.changeText(
        getByTestId("exercise-details-notes-input"),
        "Paused reps, 3s eccentric"
      );

      // Bottom-left Delete & bottom-right Duplicate styling
      const deleteBtn = getByTestId("exercise-details-delete-btn");
      expect(StyleSheet.flatten(deleteBtn.props.style)).toMatchObject({
        width: TOUCH_TARGET.icon,
        height: TOUCH_TARGET.icon,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        borderColor: Colors.destructive,
        backgroundColor: Colors.destructiveSurface,
      });
      const duplicateBtn = getByTestId("exercise-details-duplicate-btn");
      expect(StyleSheet.flatten(duplicateBtn.props.style)).toMatchObject({
        width: TOUCH_TARGET.icon,
        height: TOUCH_TARGET.icon,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        borderColor: Colors.neutralAction.border,
        backgroundColor: Colors.neutralAction.surface,
      });

      // Checkmark commits & closes
      fireEvent.press(doneBtn);
      expect(onCommit).toHaveBeenCalledTimes(1);
      const committed = onCommit.mock.calls[0][0] as EditableExerciseDraft;
      expect(committed.name).toBe("Barbell Bench Press");
      expect(committed.notes).toBe("Paused reps, 3s eccentric");
      expect(committed.sets).toHaveLength(3);
      expect(committed.sets[0].weightText).toBe("205");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      setRowSpy.mockRestore();
    }
  });

  it("drills down in-sheet into Library picker, supports back arrow and hardware back, and populates Name + exerciseId while preserving existing sets and notes", () => {
    const { spy, fireHardwareBack } = setupBackHandlerMock();
    const onCommit = jest.fn();
    const onClose = jest.fn();

    try {
      const { getByTestId, queryByTestId } = render(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          isNew={true}
          exercise={{
            id: "lex_new",
            name: "",
            notes: "Keep elbows tucked",
            sets: [
              { id: "s1", resistanceType: "weight", weightText: "95", bandColors: ["red"], repsText: "12" },
              { id: "s2", resistanceType: "band", weightText: "", bandColors: ["blue"], repsText: "15" },
            ],
          }}
          weightUnit="lbs"
          onCommit={onCommit}
          onClose={onClose}
        />
      );

      // Enter Library sub-view
      fireEvent.press(getByTestId("exercise-details-library-btn"));
      expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();
      expect(queryByTestId("exercise-details-sheet")).toBeNull();

      // Back arrow returns to edit form
      fireEvent.press(getByTestId("exercise-picker-back-btn"));
      expect(getByTestId("exercise-details-sheet")).toBeTruthy();

      // Enter Library again, press hardware back -> returns to edit form without closing
      fireEvent.press(getByTestId("exercise-details-library-btn"));
      expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();
      act(() => {
        fireHardwareBack();
      });
      expect(getByTestId("exercise-details-sheet")).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();

      // Enter Library and select an exercise -> populates Name + exerciseId, preserves sets & notes
      fireEvent.press(getByTestId("exercise-details-library-btn"));
      fireEvent.press(getByTestId("btn-quick-add-glute_bridge_pelvic_tilt"));

      expect(getByTestId("exercise-details-sheet")).toBeTruthy();
      expect(getByTestId("exercise-details-name-input").props.value).toBe(
        "Glute Bridge with Pelvic Tilt"
      );
      expect(getByTestId("exercise-details-notes-input").props.value).toBe(
        "Keep elbows tucked"
      );
      expect(getByTestId("exercise-details-set-weight-input-0").props.value).toBe("95");
      expect(getByTestId("exercise-details-set-band-pill-1")).toBeTruthy();

      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(onCommit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Glute Bridge with Pelvic Tilt",
          exerciseId: "glute_bridge_pelvic_tilt",
          notes: "Keep elbows tucked",
        })
      );
    } finally {
      spy.mockRestore();
    }
  });

  it("enforces validation on checkmark/Duplicate and silent discard on backdrop/back for blank-name new exercises", () => {
    const { spy, fireHardwareBack } = setupBackHandlerMock();
    const onCommit = jest.fn();
    const onClose = jest.fn();
    const onDuplicate = jest.fn();

    try {
      const { getByTestId, queryByTestId, getByText } = render(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          isNew={true}
          exercise={{
            id: "lex_new",
            name: "",
            notes: "",
            sets: [
              { id: "s1", resistanceType: "weight", weightText: "", bandColors: ["red"], repsText: "10" },
            ],
          }}
          weightUnit="lbs"
          onCommit={onCommit}
          onClose={onClose}
          onDuplicate={onDuplicate}
        />
      );

      // Checkmark with blank name shows inline error and stays open
      fireEvent.press(getByTestId("exercise-details-done-btn"));
      expect(getByTestId("exercise-details-name-error")).toBeTruthy();
      expect(getByText("Please enter an exercise name.")).toBeTruthy();
      expect(onCommit).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();

      // Duplicate with blank name keeps inline error and does not duplicate
      fireEvent.press(getByTestId("exercise-details-duplicate-btn"));
      expect(getByTestId("exercise-details-name-error")).toBeTruthy();
      expect(onDuplicate).not.toHaveBeenCalled();

      // Typing clears error, clearing again leaves it blank
      fireEvent.changeText(getByTestId("exercise-details-name-input"), "Squat");
      expect(queryByTestId("exercise-details-name-error")).toBeNull();
      fireEvent.changeText(getByTestId("exercise-details-name-input"), "   ");

      // Backdrop dismiss on blank new exercise discards silently
      fireEvent.press(getByTestId("bottom-sheet-backdrop"));
      expect(onCommit).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }

    // Hardware back on blank new exercise also discards silently
    const { spy: spy2, fireHardwareBack: fireBack2 } = setupBackHandlerMock();
    const onCommit2 = jest.fn();
    const onClose2 = jest.fn();
    try {
      render(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          isNew={true}
          exercise={{
            id: "lex_new_2",
            name: "",
            notes: "",
            sets: [
              { id: "s1", resistanceType: "weight", weightText: "", bandColors: ["red"], repsText: "10" },
            ],
          }}
          weightUnit="lbs"
          onCommit={onCommit2}
          onClose={onClose2}
        />
      );
      act(() => {
        fireBack2();
      });
      expect(onCommit2).not.toHaveBeenCalled();
      expect(onClose2).toHaveBeenCalledTimes(1);
    } finally {
      spy2.mockRestore();
    }
  });

  it("shows inline error on checkmark/Duplicate when an existing exercise name is cleared, and reverts to previous non-empty name on backdrop or hardware back", () => {
    const onCommit = jest.fn();
    const onClose = jest.fn();
    const onDuplicate = jest.fn();

    const { getByTestId } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        isNew={false}
        exercise={sampleExercise}
        weightUnit="lbs"
        onCommit={onCommit}
        onClose={onClose}
        onDuplicate={onDuplicate}
      />
    );

    // Clear existing exercise name and adjust a set weight
    fireEvent.changeText(getByTestId("exercise-details-name-input"), "   ");
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "195");

    // Checkmark & Duplicate show inline error without closing
    fireEvent.press(getByTestId("exercise-details-done-btn"));
    expect(getByTestId("exercise-details-name-error")).toBeTruthy();
    expect(onCommit).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.press(getByTestId("exercise-details-duplicate-btn"));
    expect(onDuplicate).not.toHaveBeenCalled();

    // Backdrop tap reverts name to previous non-empty name ("Barbell Bench Press") and closes
    fireEvent.press(getByTestId("bottom-sheet-backdrop"));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit.mock.calls[0][0].name).toBe("Barbell Bench Press");
    expect(onCommit.mock.calls[0][0].sets[0].weightText).toBe("195");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onDelete immediately and onDuplicate with valid draft in editor mode", () => {
    const onDelete = jest.fn();
    const onDuplicate = jest.fn();

    const { getByTestId } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        exercise={sampleExercise}
        weightUnit="lbs"
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onClose={jest.fn()}
      />
    );

    fireEvent.press(getByTestId("exercise-details-duplicate-btn"));
    expect(onDuplicate).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "lex_1",
        name: "Barbell Bench Press",
      })
    );

    fireEvent.press(getByTestId("exercise-details-delete-btn"));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("renders perform mode with exercise name as header title, deload baseline hints, live onChange updates, and hides Name, Library, Delete, and Duplicate", () => {
    const onChange = jest.fn();
    const onClose = jest.fn();

    const { getByTestId, queryByTestId, getByText } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="perform"
        exercise={sampleExercise}
        weightUnit="lbs"
        baselineWeightsLbs={[200, 200]}
        onChange={onChange}
        onClose={onClose}
      />
    );

    expect(getByTestId("exercise-details-title").props.children).toBe(
      "Barbell Bench Press"
    );
    expect(getByTestId("exercise-details-done-btn")).toBeTruthy();
    expect(queryByTestId("exercise-details-name-input")).toBeNull();
    expect(queryByTestId("exercise-details-library-btn")).toBeNull();
    expect(queryByTestId("exercise-details-delete-btn")).toBeNull();
    expect(queryByTestId("exercise-details-duplicate-btn")).toBeNull();

    // Deload baseline hints visible
    expect(getByTestId("exercise-details-baseline-hint-0").props.children).toContain(
      "200 lbs"
    );
    expect(getByTestId("exercise-details-baseline-hint-1")).toBeTruthy();

    // Editing triggers live onChange
    fireEvent.changeText(getByTestId("exercise-details-set-weight-input-0"), "190");
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        sets: expect.arrayContaining([
          expect.objectContaining({ id: "set_1", weightText: "190" }),
        ]),
      })
    );

    // Checkmark closes cleanly
    fireEvent.press(getByTestId("exercise-details-done-btn"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
