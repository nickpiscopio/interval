import React from "react";
import {
  BackHandler,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";
import * as GestureHandler from "react-native-gesture-handler";
import {
  render as rtlRender,
  fireEvent,
  act,
  within,
} from "@testing-library/react-native";

const render = (ui: React.ReactElement) =>
  rtlRender(ui, { wrapper: GestureHandler.GestureHandlerRootView });
import {
  EditableExerciseDraft,
  ExerciseDetailsBottomSheet,
} from "../ExerciseDetailsBottomSheet";
import { RootKeyboardViewport } from "../RootKeyboardViewport";
import * as SetResistanceRowModule from "../SetResistanceRow";
import {
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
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

  it("renders editor mode with Exercise Details header, checkmark, Name + Library row, sets, notes, and Delete/Duplicate actions", () => {
    const onCommit = jest.fn();
    const onClose = jest.fn();
    const onDelete = jest.fn();
    const onDuplicate = jest.fn();

    const { getByTestId } = render(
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
  });

  it("sizes dynamically up to 90% in form mode with single bottom padding, and switches to 90% full height in Library mode", () => {
    const expectedMaxHeight = Dimensions.get("window").height * 0.9;
    const { getByTestId, queryByTestId, UNSAFE_queryAllByType } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        exercise={sampleExercise}
        weightUnit="lbs"
        onClose={jest.fn()}
      />
    );

    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
    expect(modal.props.sheetProps.maxDynamicContentSize).toBeCloseTo(expectedMaxHeight);
    expect(modal.props.sheetProps.snapPoints).toBeUndefined();
    expect(UNSAFE_queryAllByType(BottomSheetView)).toHaveLength(0);

    // BottomSheetScrollView mounts directly inside BottomSheetModal (no outer wrapper stealing vertical padding)
    expect(queryByTestId("bottom-sheet-content")).toBeNull();

    // BottomSheetScrollView contentContainerStyle owns the single frame padding (16px top/sides, 34 + 16px bottom)
    const scrollView = getByTestId("exercise-details-scroll");
    const scrollContentStyle = StyleSheet.flatten(scrollView.props.contentContainerStyle);
    expect(scrollContentStyle).toMatchObject({
      paddingTop: Spacing.md,
      paddingHorizontal: Spacing.md,
      paddingBottom: 34 + Spacing.md,
    });

    // Header and bottom controls live inside BottomSheetScrollView so onContentSizeChange measures full height
    expect(within(scrollView).getByTestId("exercise-details-header")).toBeTruthy();
    expect(within(scrollView).getByTestId("exercise-details-add-set-btn")).toBeTruthy();
    expect(within(scrollView).getByTestId("exercise-details-notes-input")).toBeTruthy();
    expect(within(scrollView).getByTestId("exercise-details-delete-btn")).toBeTruthy();
    expect(within(scrollView).getByTestId("exercise-details-duplicate-btn")).toBeTruthy();
    const actionsStyle = StyleSheet.flatten(
      getByTestId("exercise-details-actions").props.style
    );
    expect(actionsStyle.marginBottom ?? 0).toBe(0);

    // Entering in-sheet Library mode switches to explicit 90% full-height snapPoints
    fireEvent.press(getByTestId("exercise-details-library-btn"));
    expect(modal.props.sheetProps.snapPoints).toEqual(["90%"]);
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(false);

    // Returning to form mode restores dynamic sizing
    fireEvent.press(getByTestId("exercise-picker-back-btn"));
    expect(modal.props.sheetProps.snapPoints).toBeUndefined();
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
  });

  it("renders the header inside BottomSheetScrollView as the first child in editor mode so dynamic sizing measures full content height", () => {
    const { getByTestId, queryByTestId } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        exercise={sampleExercise}
        weightUnit="lbs"
        onClose={jest.fn()}
      />
    );

    const scrollView = getByTestId("exercise-details-scroll");
    const sheet = getByTestId("exercise-details-sheet");

    // No outer padding wrapper outside BottomSheetScrollView
    expect(queryByTestId("bottom-sheet-content")).toBeNull();

    // Header lives inside BottomSheetScrollView as the first element of the sheet content
    expect(within(scrollView).getByTestId("exercise-details-header")).toBeTruthy();
    expect(within(sheet).getByTestId("exercise-details-header")).toBeTruthy();
    expect(
      StyleSheet.flatten(scrollView.props.contentContainerStyle)
    ).toMatchObject({
      paddingTop: Spacing.md,
      paddingHorizontal: Spacing.md,
      paddingBottom: 34 + Spacing.md,
    });
  });

  it("uses BottomSheetScrollView and standard TextInput (zero BottomSheetTextInput) directly under dynamic sizing while preserving keyboard interaction", () => {
    const setRowSpy = jest.spyOn(SetResistanceRowModule, "SetResistanceRow");
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");

    try {
      const { getByTestId, UNSAFE_getByType, UNSAFE_queryAllByType } = render(
        <ExerciseDetailsBottomSheet
          visible={true}
          mode="editor"
          exercise={sampleExercise}
          weightUnit="lbs"
          onClose={jest.fn()}
        />
      );

      // Direct BottomSheetScrollView without BottomSheetView or nested gesture-handler ScrollView
      expect(UNSAFE_queryAllByType(BottomSheetView)).toHaveLength(0);
      expect(UNSAFE_queryAllByType(GestureHandler.ScrollView)).toHaveLength(0);
      const bsScrollView = UNSAFE_getByType(BottomSheetScrollView);
      expect(bsScrollView.props).toMatchObject({
        testID: "exercise-details-scroll",
        keyboardShouldPersistTaps: "handled",
        keyboardDismissMode: "on-drag",
      });
      expect(bsScrollView.props.automaticallyAdjustKeyboardInsets).toBeUndefined();

      const scrollView = getByTestId("exercise-details-scroll");
      expect(scrollView.props.keyboardShouldPersistTaps).toBe("handled");
      expect(scrollView.props.keyboardDismissMode).toBe("on-drag");
      expect(scrollView.props.automaticallyAdjustKeyboardInsets).toBeUndefined();
      expect(scrollView.props.scrollEnabled).not.toBe(false);

      // SetResistanceRow uses default standard TextInput (not BottomSheetTextInput)
      expect(setRowSpy).toHaveBeenCalled();
      for (const [rowProps] of setRowSpy.mock.calls) {
        expect(rowProps.TextInputComponent).toBeUndefined();
      }

      // Zero BottomSheetTextInput; name, notes, and set inputs render via standard TextInput
      expect(UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
      const inputs = UNSAFE_queryAllByType(TextInput);
      const inputTestIDs = inputs.map((node) => node.props.testID);
      expect(inputTestIDs).toEqual(
        expect.arrayContaining([
          "exercise-details-name-input",
          "exercise-details-notes-input",
          "exercise-details-set-weight-input-0",
          "exercise-details-set-reps-input-0",
          "exercise-details-set-weight-input-1",
          "exercise-details-set-reps-input-1",
        ])
      );

      // Submitting name input dismisses the keyboard cleanly
      const nameInput = getByTestId("exercise-details-name-input");
      fireEvent(nameInput, "submitEditing");
      expect(dismissSpy).toHaveBeenCalled();
    } finally {
      setRowSpy.mockRestore();
      dismissSpy.mockRestore();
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

  it("renders the header inside BottomSheetScrollView with frame padding in perform mode so dynamic sizing measures full height", () => {
    const { getByTestId, queryByTestId, UNSAFE_getByType, UNSAFE_queryAllByType } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="perform"
        exercise={sampleExercise}
        weightUnit="lbs"
        baselineWeightsLbs={[200, 200]}
        onClose={jest.fn()}
      />
    );

    expect(UNSAFE_queryAllByType(BottomSheetView)).toHaveLength(0);
    expect(UNSAFE_queryAllByType(GestureHandler.ScrollView)).toHaveLength(0);
    expect(UNSAFE_getByType(BottomSheetScrollView)).toBeTruthy();
    expect(queryByTestId("bottom-sheet-content")).toBeNull();

    const scrollView = getByTestId("exercise-details-scroll");

    expect(within(scrollView).getByTestId("exercise-details-header")).toBeTruthy();
    expect(within(scrollView).getByTestId("exercise-details-baseline-hint-0")).toBeTruthy();
    expect(within(scrollView).getByTestId("exercise-details-notes-input")).toBeTruthy();
    expect(
      StyleSheet.flatten(scrollView.props.contentContainerStyle)
    ).toMatchObject({
      paddingTop: Spacing.md,
      paddingHorizontal: Spacing.md,
      paddingBottom: 34 + Spacing.md,
    });
  });

  it("does not enable automaticallyAdjustKeyboardInsets on BottomSheetScrollView so iOS avoids redundant keyboard scroll insets", () => {
    const { getByTestId } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        exercise={sampleExercise}
        weightUnit="lbs"
        onClose={jest.fn()}
      />
    );

    expect(
      getByTestId("exercise-details-scroll").props.automaticallyAdjustKeyboardInsets
    ).toBeUndefined();
  });

  it("normalizes header title vertical metrics and optically nudges the checkmark icon in both editor and 2-line perform modes", () => {
    const editor = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        exercise={sampleExercise}
        weightUnit="lbs"
        onClose={jest.fn()}
      />
    );

    expect(StyleSheet.flatten(editor.getByTestId("exercise-details-header").props.style)).toMatchObject({
      alignItems: "center",
    });
    const editorTitle = editor.getByTestId("exercise-details-title");
    expect(editorTitle.props.numberOfLines).toBe(2);
    expect(StyleSheet.flatten(editorTitle.props.style)).toMatchObject({
      flex: 1,
      fontSize: FontSize.lg,
      lineHeight: FontSize.lineHeight.lg,
      includeFontPadding: false,
      textAlignVertical: "center",
    });
    expect(StyleSheet.flatten(editor.getByTestId("exercise-details-done-btn").props.style)).toMatchObject({
      width: TOUCH_TARGET.icon,
      height: TOUCH_TARGET.icon,
      marginRight: -10,
    });
    const editorIcon = editor.getByTestId("exercise-details-done-icon");
    expect(editorIcon.props.size).toBe(24);
    expect(editorIcon.props.color).toBe(Colors.primary);
    expect(StyleSheet.flatten(editorIcon.props.style).transform).toEqual([
      { translateY: -Spacing.xxs },
    ]);

    const perform = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="perform"
        exercise={{
          ...sampleExercise,
          name: "Single-Arm Dumbbell Overhead Triceps Extension",
        }}
        weightUnit="lbs"
        onClose={jest.fn()}
      />
    );

    const performTitle = perform.getByTestId("exercise-details-title");
    expect(performTitle.props.children).toBe(
      "Single-Arm Dumbbell Overhead Triceps Extension"
    );
    expect(performTitle.props.numberOfLines).toBe(2);
    expect(StyleSheet.flatten(performTitle.props.style)).toMatchObject({
      flex: 1,
      fontSize: FontSize.lg,
      lineHeight: FontSize.lineHeight.lg,
      includeFontPadding: false,
      textAlignVertical: "center",
    });
    expect(StyleSheet.flatten(perform.getByTestId("exercise-details-done-btn").props.style)).toMatchObject({
      width: TOUCH_TARGET.icon,
      height: TOUCH_TARGET.icon,
      marginRight: -10,
    });
    expect(
      StyleSheet.flatten(perform.getByTestId("exercise-details-done-icon").props.style).transform
    ).toEqual([{ translateY: -Spacing.xxs }]);
  });

  it("displays 'Add to Workout' (not 'Add to Timer') when picking an exercise from the library", () => {
    const onSave = jest.fn();
    const { getByTestId, getByText, queryByText } = render(
      <ExerciseDetailsBottomSheet
        visible={true}
        mode="editor"
        exercise={sampleExercise}
        weightUnit="lbs"
        onSave={onSave}
        onClose={jest.fn()}
      />
    );

    fireEvent.press(getByTestId("exercise-details-library-btn"));
    fireEvent.press(getByText("Tibialis Raises"));

    expect(getByText("Add to Workout")).toBeTruthy();
    expect(queryByText("Add to Timer")).toBeNull();

    fireEvent.press(getByText("Add to Workout"));

    expect(getByTestId("exercise-details-name-input").props.value).toBe(
      "Tibialis Raises"
    );
  });

  it("auto-scrolls obscured notes and set inputs above keyboardTopY on keyboard show and focus transition without adding extra bottom whitespace", () => {
    const originalOS = Platform.OS;
    const originalCurrentlyFocusedInput = TextInput.State.currentlyFocusedInput;
    const originalRaf = global.requestAnimationFrame;
    const originalCancelRaf = global.cancelAnimationFrame;
    const listeners: Record<string, ((e: any) => void)[]> = {};
    const pendingRafs = new Map<number, FrameRequestCallback>();
    let rafId = 1;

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
    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(jest.fn());
    const dimsSpy = jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1,
    });

    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      global.requestAnimationFrame = jest.fn((cb: FrameRequestCallback) => {
        const id = rafId++;
        pendingRafs.set(id, cb);
        return id;
      });
      global.cancelAnimationFrame = jest.fn((id: number) => {
        pendingRafs.delete(id);
      });

      const notesField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 610 + 80 = 690; keyboardTopY = 544; extra = 24 -> offset = 170
            cb(16, 610, 358, 80);
          }
        ),
      };
      const setRepsField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 580 + 48 = 628; keyboardTopY = 544; extra = 24; currentOffset = 30 -> offset = 138
            cb(40, 580, 80, 48);
          }
        ),
      };

      let focusedField = notesField;
      TextInput.State.currentlyFocusedInput = jest.fn(
        () => focusedField
      ) as unknown as typeof TextInput.State.currentlyFocusedInput;

      const { getByTestId } = render(
        <RootKeyboardViewport>
          <ExerciseDetailsBottomSheet
            visible={true}
            mode="editor"
            exercise={sampleExercise}
            weightUnit="lbs"
            onClose={jest.fn()}
          />
        </RootKeyboardViewport>
      );

      // Resting padding includes safe-area bottom inset
      expect(
        StyleSheet.flatten(
          getByTestId("exercise-details-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34 + Spacing.md);

      // Keyboard opens -> drops insets.bottom and auto-scrolls obscured notes input
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          getByTestId("exercise-details-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(Spacing.md);

      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 170, animated: true });

      // Focus transitions to a SetResistanceRow input while keyboard stays open
      scrollToSpy.mockClear();
      fireEvent.scroll(getByTestId("exercise-details-scroll"), {
        nativeEvent: { contentOffset: { x: 0, y: 30 } },
      });
      focusedField = setRepsField;
      fireEvent(getByTestId("exercise-details-set-reps-input-0"), "focus");
      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 138, animated: true });

      // Keyboard hides -> restores resting bottom safe-area padding
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          getByTestId("exercise-details-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34 + Spacing.md);
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      TextInput.State.currentlyFocusedInput = originalCurrentlyFocusedInput;
      global.requestAnimationFrame = originalRaf;
      global.cancelAnimationFrame = originalCancelRaf;
      addListenerSpy.mockRestore();
      scrollToSpy.mockRestore();
      dimsSpy.mockRestore();
    }
  });
});
