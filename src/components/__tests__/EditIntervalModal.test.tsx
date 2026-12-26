import React from "react";
import { render, fireEvent, waitFor, act } from "@testing-library/react-native";
import { EditIntervalModal } from "../EditIntervalModal";
import { Interval } from "../../model/Interval";
import {
  StyleSheet,
  BackHandler,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
} from "react-native";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { RootKeyboardViewport } from "../RootKeyboardViewport";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";

const styleOf = (el: any) => StyleSheet.flatten(el.props.style) ?? {};

describe("EditIntervalModal", () => {
  const sampleInterval: Interval = {
    id: "int-1",
    name: "Jumping Jacks",
    duration: 45,
    color: "#3B82F6",
  };

  it("returns null when interval is not provided", () => {
    const { toJSON } = render(
      <EditIntervalModal
        visible={true}
        interval={null}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
        onOpenExercisePicker={jest.fn()}
      />
    );
    expect(toJSON()).toBeNull();
  });

  it("renders interval details and triggers updates, exercise picker, and actions", async () => {
    const onClose = jest.fn();
    const onUpdate = jest.fn();
    const onDelete = jest.fn();
    const onDuplicate = jest.fn();
    const onOpenExercisePicker = jest.fn();

    const { getByText, getByDisplayValue, getByPlaceholderText, getByTestId } = render(
      <EditIntervalModal
        visible={true}
        interval={sampleInterval}
        onClose={onClose}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onOpenExercisePicker={onOpenExercisePicker}
      />
    );

    expect(getByText("Edit Interval")).toBeTruthy();
    expect(getByTestId("edit-interval-done-btn")).toBeTruthy();
    const doneIcon = getByTestId("edit-interval-done-icon");
    expect(doneIcon.props.children).toBe("checkmark-sharp");
    expect(doneIcon.props.size).toBe(24);

    // Section title
    expect(getByText("Name")).toBeTruthy();

    // Edit Name
    const nameInput = getByPlaceholderText("Interval name");
    fireEvent.changeText(nameInput, "High Knees");
    expect(onUpdate).toHaveBeenCalledWith({ name: "High Knees" });

    // Open Library Picker
    const libraryBtn = getByText("Library");
    fireEvent.press(libraryBtn);
    expect(onOpenExercisePicker).toHaveBeenCalled();
    fireEvent.press(getByTestId("exercise-picker-back-btn"));

    // Duration Shift Register
    const durationInput = getByDisplayValue("00:00:45");
    fireEvent.changeText(durationInput, "30");
    expect(onUpdate).toHaveBeenCalledWith({ duration: 30 });

    // Change duration to 0 and blur
    fireEvent.changeText(durationInput, "0");
    fireEvent(durationInput, "blur");
    expect(onUpdate).toHaveBeenCalledWith({ duration: 0 });

    // Clear duration
    fireEvent.changeText(durationInput, "");
    expect(onUpdate).toHaveBeenCalledWith({ duration: -1 });

    // Select Color
    const checkmark = getByTestId("icon-checkmark");
    fireEvent.press(checkmark);
    expect(onUpdate).toHaveBeenCalledWith({ color: "#3B82F6" });

    // Duplicate Action
    const duplicateBtn = getByTestId("icon-copy-outline");
    fireEvent.press(duplicateBtn);
    expect(onDuplicate).toHaveBeenCalled();

    // Delete Action
    const deleteBtn = getByTestId("icon-trash-outline");
    fireEvent.press(deleteBtn);
    await waitFor(() => {
      expect(onDelete).toHaveBeenCalled();
    });

    // Done Action via Checkmark Button
    const doneBtn = getByTestId("edit-interval-done-btn");
    fireEvent.press(doneBtn);
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("renders dynamic sequenceNumber placeholder and duration placeholder for new interval", () => {
    const { getByPlaceholderText } = render(
      <EditIntervalModal
        visible={true}
        interval={{ id: "new-1", name: "", duration: -1, color: "#1ACC6C" }}
        sequenceNumber={3}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
        onOpenExercisePicker={jest.fn()}
      />
    );

    expect(getByPlaceholderText("Interval 3")).toBeTruthy();
    expect(getByPlaceholderText("00:00:30")).toBeTruthy();
  });
});

describe("EditIntervalModal sound picker", () => {
  const { createAudioPlayer, setAudioModeAsync } = require("expo-audio");
  const base = { id: "int-1", name: "Work", duration: 30, color: "#3B82F6" };

  function setup(interval: any, onUpdate = jest.fn()) {
    const utils = render(
      <EditIntervalModal
        visible={true}
        interval={interval}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
        onOpenExercisePicker={jest.fn()}
      />
    );
    return { ...utils, onUpdate };
  }

  beforeEach(() => {
    createAudioPlayer.mockClear();
    setAudioModeAsync.mockClear();
  });

  it("renders sound pills without speaker or checkmark icons and highlights selected with active tinting", () => {
    const { getByText, getByTestId, queryByTestId } = setup(base);
    expect(getByText("Sound")).toBeTruthy();
    expect(getByText("Beep")).toBeTruthy();
    expect(getByText("Triple Beep")).toBeTruthy();
    expect(getByText("None")).toBeTruthy();

    // Checkmark icons should not be present
    expect(queryByTestId("sound-checkmark-beep")).toBeNull();
    expect(queryByTestId("sound-checkmark-beep_3")).toBeNull();
    expect(queryByTestId("sound-checkmark-none")).toBeNull();

    // Active pill styling (shared SelectableChip primitive)
    const beepTouchable = getByTestId("sound-pill-beep");
    expect(beepTouchable.props.accessibilityState).toEqual({
      selected: true,
      disabled: false,
    });
    const beepPill = styleOf(beepTouchable);
    expect(beepPill.borderWidth).toBe(1.5);
    expect(beepPill.borderColor).toBe(Colors.primary);
    expect(beepPill.backgroundColor).toBe(Colors.surface.tintActive);

    const beepText = styleOf(getByText("Beep"));
    expect(beepText.fontFamily).toBe("Poppins-Bold");
    expect(beepText.color).toBe(Colors.primary);

    // Resting pill styling (Poppins-Bold in both states so text never shifts weight)
    const noneTouchable = getByTestId("sound-pill-none");
    expect(noneTouchable.props.accessibilityState).toEqual({
      selected: false,
      disabled: false,
    });
    const nonePill = styleOf(noneTouchable);
    expect(nonePill.borderWidth).toBe(1.5);
    expect(nonePill.borderColor).toBe(Colors.borderInput);
    expect(nonePill.backgroundColor).toBe(Colors.surface.card);

    const noneText = styleOf(getByText("None"));
    expect(noneText.fontFamily).toBe("Poppins-Bold");
    expect(noneText.color).toBe(Colors.textScale.primary);
  });

  it("highlights stored sound with active pill styling", () => {
    const { getByTestId } = setup({ ...base, sound: "none" });
    const nonePill = styleOf(getByTestId("sound-pill-none"));
    expect(nonePill.borderColor).toBe(Colors.primary);
    expect(nonePill.backgroundColor).toBe(Colors.surface.tintActive);

    const beepPill = styleOf(getByTestId("sound-pill-beep"));
    expect(beepPill.borderColor).toBe(Colors.borderInput);
  });

  it("selects a sound and previews it with mixWithOthers", () => {
    const { getByText, onUpdate } = setup(base);
    fireEvent.press(getByText("Triple Beep"));
    expect(onUpdate).toHaveBeenCalledWith({ sound: "beep_3" });
    expect(setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: true,
      interruptionMode: "mixWithOthers",
    });
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    expect(createAudioPlayer.mock.results[0].value.play).toHaveBeenCalled();
  });

  it("selects None without a preview", () => {
    const { getByText, onUpdate } = setup(base);
    fireEvent.press(getByText("None"));
    expect(onUpdate).toHaveBeenCalledWith({ sound: "none" });
    expect(createAudioPlayer).not.toHaveBeenCalled();
  });

  it("ignores duplicate tap on the already selected sound", () => {
    const { getByText, onUpdate } = setup(base); // default resolved sound is 'beep'
    fireEvent.press(getByText("Beep"));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(createAudioPlayer).not.toHaveBeenCalled();
  });

  it("pauses and releases the previous preview when replaced", () => {
    const { getByText } = setup(base);
    fireEvent.press(getByText("Triple Beep"));
    expect(createAudioPlayer).toHaveBeenCalledTimes(1);
    const firstPlayer = createAudioPlayer.mock.results[0].value;

    fireEvent.press(getByText("Double Beep"));
    expect(firstPlayer.pause).toHaveBeenCalledTimes(1);
    expect(firstPlayer.release).toHaveBeenCalledTimes(1);
  });

  it("pauses and releases the active preview player on unmount", () => {
    const { getByText, unmount } = setup(base);
    fireEvent.press(getByText("Triple Beep"));
    const player = createAudioPlayer.mock.results[0].value;
    unmount();
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.release).toHaveBeenCalledTimes(1);
  });

  it("pauses and releases the active preview player when sheet is closed", () => {
    const onUpdate = jest.fn();
    const { getByText, rerender } = render(
      <EditIntervalModal
        visible={true}
        interval={base}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );
    fireEvent.press(getByText("Triple Beep"));
    const player = createAudioPlayer.mock.results[0].value;
    expect(player.pause).not.toHaveBeenCalled();

    rerender(
      <EditIntervalModal
        visible={false}
        interval={base}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.release).toHaveBeenCalledTimes(1);
  });

  it("pauses and releases the active preview player when navigating to in-sheet library", () => {
    const { getByText } = render(
      <EditIntervalModal
        visible={true}
        interval={base}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );
    fireEvent.press(getByText("Triple Beep"));
    const player = createAudioPlayer.mock.results[0].value;
    expect(player.pause).not.toHaveBeenCalled();

    fireEvent.press(getByText("Library"));
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.release).toHaveBeenCalledTimes(1);
  });
});

describe("EditIntervalModal sheet spacing & layout refinement", () => {
  const interval = { id: "int-1", name: "Work", duration: 30, color: "#3B82F6" };

  function renderSheet(overrides: Partial<React.ComponentProps<typeof EditIntervalModal>> = {}) {
    return render(
      <EditIntervalModal
        visible={true}
        interval={interval}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
        onOpenExercisePicker={jest.fn()}
        {...overrides}
      />
    );
  }

  it("separates the header from the form by 16px and renders a 44x44 checkmark button", () => {
    const { getByTestId } = renderSheet();
    expect(styleOf(getByTestId("edit-interval-header")).marginBottom).toBe(Spacing.md);

    const doneTouchable = getByTestId("edit-interval-done-btn");
    const doneBtn = styleOf(doneTouchable);
    expect(doneBtn.width).toBe(TOUCH_TARGET.icon);
    expect(doneBtn.height).toBe(TOUCH_TARGET.icon);
    expect(doneBtn.marginRight).toBe(-10);
    expect(doneTouchable.props.hitSlop).toBeUndefined();
    expect(getByTestId("edit-interval-done-icon").props.children).toBe("checkmark-sharp");
  });

  it("separates sections by 24px and omits extra bottom margin on actions", () => {
    const { getByTestId } = renderSheet();
    expect(styleOf(getByTestId("edit-interval-input-row")).marginBottom).toBe(Spacing.lg);
    expect(styleOf(getByTestId("edit-interval-color-palette")).marginBottom).toBe(Spacing.lg);
    expect(styleOf(getByTestId("edit-interval-sound-palette")).marginBottom).toBe(Spacing.lg);
    expect(styleOf(getByTestId("edit-interval-actions")).marginTop ?? 0).toBe(0);
    expect(styleOf(getByTestId("edit-interval-actions")).marginBottom ?? 0).toBe(0);
  });

  it("bolds section titles in Title Case with Poppins-Bold", () => {
    const { getByTestId } = renderSheet();
    const nameLabel = getByTestId("edit-interval-name-label");
    const durationLabel = getByTestId("edit-interval-duration-label");
    const colorLabel = getByTestId("edit-interval-color-label");
    const soundLabel = getByTestId("edit-interval-sound-label");

    expect(nameLabel.props.children).toBe("Name");
    expect(durationLabel.props.children).toBe("Duration");
    expect(colorLabel.props.children).toBe("Color");
    expect(soundLabel.props.children).toBe("Sound");

    for (const label of [nameLabel, durationLabel, colorLabel, soundLabel]) {
      const s = styleOf(label);
      expect(s.fontFamily).toBe("Poppins-Bold");
    }

    const libraryBtn = getByTestId("edit-interval-library-btn");
    const libraryText = libraryBtn.findByType ? libraryBtn : getByTestId("edit-interval-name-label-row");
  });

  it("normalizes label rows so name and duration inputs align vertically without duplicate margins or extra vertical slack", () => {
    const { getByTestId, getByText } = renderSheet();
    const nameLabelRow = styleOf(getByTestId("edit-interval-name-label-row"));
    const durationLabelRow = styleOf(getByTestId("edit-interval-duration-label-row"));

    expect(nameLabelRow.marginBottom).toBe(4);
    expect(durationLabelRow.marginBottom).toBe(4);
    expect(nameLabelRow.minHeight).toBe(16);
    expect(durationLabelRow.minHeight).toBe(16);
    expect(nameLabelRow.alignItems).toBe("flex-end");
    expect(durationLabelRow.alignItems).toBe("flex-end");

    const libraryBtn = styleOf(getByTestId("edit-interval-library-btn"));
    expect(libraryBtn.paddingVertical ?? 0).toBe(0);

    const libraryBtnText = styleOf(getByText("Library"));
    expect(libraryBtnText.fontFamily).toBe("Poppins-Bold");
    expect(libraryBtnText.lineHeight).toBe(16);

    const nameLabel = styleOf(getByTestId("edit-interval-name-label"));
    const durationLabel = styleOf(getByTestId("edit-interval-duration-label"));
    expect(nameLabel.lineHeight).toBe(16);
    expect(durationLabel.lineHeight).toBe(16);
    expect(nameLabel.marginBottom ?? 0).toBe(0);
    expect(durationLabel.marginBottom ?? 0).toBe(0);
  });

  it("applies explicit 16px lineHeight and optical 4px inputLabelGap to color and sound section labels", () => {
    const { getByTestId } = renderSheet();
    const colorLabel = styleOf(getByTestId("edit-interval-color-label"));
    const soundLabel = styleOf(getByTestId("edit-interval-sound-label"));

    expect(colorLabel.lineHeight).toBe(16);
    expect(soundLabel.lineHeight).toBe(16);
    expect(colorLabel.marginBottom).toBe(4);
    expect(soundLabel.marginBottom).toBe(4);
    expect(Spacing.inputLabelGap).toBe(4);
  });

  it("expands header title with flex: 1 and isolates done button touch target to 44x44", () => {
    const onClose = jest.fn();
    const { getByTestId } = renderSheet({ onClose });

    const title = styleOf(getByTestId("edit-interval-title"));
    expect(title.flex).toBe(1);

    const doneTouchable = getByTestId("edit-interval-done-btn");
    const doneBtn = styleOf(doneTouchable);
    expect(doneBtn.width).toBe(44);
    expect(doneBtn.height).toBe(44);
    expect(doneBtn.marginRight).toBe(-10);
    expect(doneTouchable.props.hitSlop).toBeUndefined();

    // Done button triggers onClose
    fireEvent.press(doneTouchable);
    expect(onClose).toHaveBeenCalled();
  });

  it("normalizes header title vertical metrics and optically nudges the checkmark icon upward", () => {
    const { getByTestId } = renderSheet();

    const title = styleOf(getByTestId("edit-interval-title"));
    expect(title).toMatchObject({
      fontSize: FontSize.lg,
      lineHeight: FontSize.lineHeight.lg,
      includeFontPadding: false,
      textAlignVertical: "center",
    });

    const doneBtn = styleOf(getByTestId("edit-interval-done-btn"));
    expect(doneBtn).toMatchObject({
      width: TOUCH_TARGET.icon,
      height: TOUCH_TARGET.icon,
      marginRight: -10,
    });

    const doneIcon = getByTestId("edit-interval-done-icon");
    expect(doneIcon.props.size).toBe(24);
    expect(doneIcon.props.color).toBe(Colors.primary);
    expect(styleOf(doneIcon).transform).toEqual([{ translateY: -Spacing.xxs }]);
  });

  it("gives the interval name input 16px horizontal inner padding", () => {
    const { getByTestId } = renderSheet();
    const nameInput = styleOf(getByTestId("edit-interval-name-input"));
    const durationInput = styleOf(getByTestId("edit-interval-duration-input"));

    expect(nameInput.paddingHorizontal).toBe(Spacing.md);
    expect(durationInput.paddingHorizontal).toBe(Spacing.sm);
  });

  it("gives Name and Duration inputs 48px minHeight (no rigid height) and explicit 20px lineHeight for matching alignment", () => {
    const { getByTestId } = renderSheet();
    const nameInput = styleOf(getByTestId("edit-interval-name-input"));
    const durationInput = styleOf(getByTestId("edit-interval-duration-input"));

    expect(nameInput.minHeight).toBe(48);
    expect(nameInput.height).toBeUndefined();
    expect(durationInput.minHeight).toBe(48);
    expect(durationInput.height).toBeUndefined();
    expect(nameInput.lineHeight).toBe(20);
    expect(durationInput.lineHeight).toBe(20);
    expect(nameInput.paddingVertical).toBe(durationInput.paddingVertical);
    expect(nameInput.borderWidth).toBe(durationInput.borderWidth);
  });

  it("applies 16px (RADIUS.md) corners to text inputs and Delete/Duplicate icon buttons", () => {
    const { getByTestId } = renderSheet();
    const nameInput = styleOf(getByTestId("edit-interval-name-input"));
    const durationInput = styleOf(getByTestId("edit-interval-duration-input"));
    const deleteBtn = styleOf(getByTestId("edit-interval-delete-btn"));
    const duplicateBtn = styleOf(getByTestId("edit-interval-duplicate-btn"));

    expect(RADIUS.md).toBe(16);
    expect(nameInput.borderRadius).toBe(16);
    expect(durationInput.borderRadius).toBe(16);
    expect(deleteBtn.borderRadius).toBe(16);
    expect(duplicateBtn.borderRadius).toBe(16);
  });

  it("adds no inner padding to palettes and gaps sound pills by 8px", () => {
    const { getByTestId } = renderSheet();
    const color = styleOf(getByTestId("edit-interval-color-palette"));
    const sound = styleOf(getByTestId("edit-interval-sound-palette"));
    for (const s of [color, sound]) {
      expect(s.paddingHorizontal).toBeUndefined();
      expect(s.paddingVertical).toBeUndefined();
    }
    expect(sound.gap).toBe(Spacing.sm);
  });

  it("styles library button with 4px gap and translateY: 0 optical alignment on the barbell icon", () => {
    const { getByTestId } = renderSheet();
    const libraryBtn = styleOf(getByTestId("edit-interval-library-btn"));
    expect(libraryBtn.gap).toBe(4);

    const icon = getByTestId("icon-barbell-outline");
    const iconStyle = styleOf(icon);
    expect(iconStyle.transform).toEqual([{ translateY: 0 }, { translateX: -1 }]);
  });

  it("uses BottomSheetFrame scrollable parity with useBottomSheetFrameScrollPadding() on BottomSheetScrollView and zero action margin", () => {
    const { getByTestId, queryByTestId, UNSAFE_getAllByType } = renderSheet();
    // Under scrollable={true}, BottomSheetFrame mounts BottomSheetScrollView directly (no bottom-sheet-content wrapper)
    expect(queryByTestId("bottom-sheet-content")).toBeNull();
    expect(UNSAFE_getAllByType(BottomSheetScrollView).length).toBeGreaterThanOrEqual(1);

    const sheet = getByTestId("edit-interval-sheet");
    const contentStyle = StyleSheet.flatten(sheet.props.contentContainerStyle) ?? {};
    // In jest.setup, insets.bottom = 34. useBottomSheetFrameScrollPadding() supplies top/horizontal Spacing.md and bottom 34 + Spacing.md = 50.
    expect(contentStyle.paddingTop).toBe(Spacing.md);
    expect(contentStyle.paddingHorizontal).toBe(Spacing.md);
    expect(contentStyle.paddingBottom).toBe(34 + Spacing.md);

    const actions = styleOf(getByTestId("edit-interval-actions"));
    expect(actions.marginBottom ?? 0).toBe(0);
  });

  it("navigates into library in the same bottom sheet and returns via back button", () => {
    const { getByText, getByTestId, queryByTestId } = renderSheet();
    expect(getByTestId("edit-interval-header")).toBeTruthy();

    // Tap Library
    fireEvent.press(getByText("Library"));

    // Library view displayed inside same sheet with 90% snap point and no close button
    expect(queryByTestId("edit-interval-header")).toBeNull();
    expect(getByTestId("exercise-picker-back-btn")).toBeTruthy();
    expect(queryByTestId("exercise-picker-close-btn")).toBeNull();
    expect(getByText("Tibialis Raises")).toBeTruthy();

    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.snapPoints).toEqual(["90%"]);

    // Tap back button
    fireEvent.press(getByTestId("exercise-picker-back-btn"));

    // Returns to Edit Interval view
    expect(getByTestId("edit-interval-header")).toBeTruthy();
    expect(queryByTestId("exercise-picker-back-btn")).toBeNull();
  });

  it("selects exercise from in-sheet library and returns to edit form", () => {
    const onUpdate = jest.fn();
    const onSelectExercise = jest.fn();
    const { getByText, getByTestId } = render(
      <EditIntervalModal
        visible={true}
        interval={interval}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
        onSelectExercise={onSelectExercise}
      />
    );

    fireEvent.press(getByText("Library"));
    const quickAddBtn = getByTestId("btn-quick-add-tibialis_raises");
    fireEvent.press(quickAddBtn);

    expect(onSelectExercise).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tibialis_raises", name: "Tibialis Raises" })
    );
    expect(getByTestId("edit-interval-header")).toBeTruthy();
  });

  it("returns from library mode to edit mode when hardware back button is pressed", () => {
    let backHandler: (() => boolean) | null = null;
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      backHandler = handler as () => boolean;
      return { remove: jest.fn() } as any;
    });

    const { getByText, getByTestId, queryByTestId } = renderSheet();
    fireEvent.press(getByText("Library"));
    expect(queryByTestId("edit-interval-header")).toBeNull();

    // Trigger hardware back
    expect(backHandler).not.toBeNull();
    let consumed: boolean | undefined;
    act(() => {
      consumed = backHandler!();
    });
    expect(consumed).toBe(true);
    expect(getByTestId("edit-interval-header")).toBeTruthy();
  });

  it("dismisses keyboard on name input submitEditing without calling onClose and configures autoCorrect=false", () => {
    const { Keyboard } = require("react-native");
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const onClose = jest.fn();
    const { getByTestId } = renderSheet({ onClose });

    const nameInput = getByTestId("edit-interval-name-input");
    expect(nameInput.props.autoCorrect).toBe(false);
    expect(nameInput.props.spellCheck).toBe(false);
    expect(nameInput.props.blurOnSubmit).toBe(true);

    fireEvent(nameInput, "submitEditing");
    expect(dismissSpy).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // Tapping Done button and triggering sheet dismiss in the same close cycle invokes onClose strictly once
    const onDismiss = getByTestId("bottom-sheet-modal").props.sheetProps.onDismiss;
    fireEvent.press(getByTestId("edit-interval-done-btn"));
    onDismiss?.();
    expect(onClose).toHaveBeenCalledTimes(1);

    dismissSpy.mockRestore();
  });

  it("uses uncontrolled defaultValue for interval name input so mid-string backspace removes strictly one character", () => {
    const onUpdate = jest.fn();
    const { getByTestId, rerender } = render(
      <EditIntervalModal
        visible={true}
        interval={{ id: "int-1", name: "High Interval", duration: 30, color: "#3B82F6" }}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );

    const nameInput = getByTestId("edit-interval-name-input");
    expect(nameInput.props.defaultValue).toBe("High Interval");
    expect(nameInput.props.value).toBeUndefined();

    // Simulate single-character backspace in the middle of the string ("High Interval" -> "Hig Interval")
    fireEvent.changeText(nameInput, "Hig Interval");
    expect(onUpdate).toHaveBeenCalledWith({ name: "Hig Interval" });
    expect(getByTestId("edit-interval-name-input").props.value).toBeUndefined();

    // Switching to another interval resets defaultValue cleanly
    rerender(
      <EditIntervalModal
        visible={true}
        interval={{ id: "int-2", name: "Low Interval", duration: 15, color: "#1ACC6C" }}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );
    expect(getByTestId("edit-interval-name-input").props.defaultValue).toBe("Low Interval");
  });

  it("renders borderless Exercise Library sheet header with 16px spacing, Poppins-Bold title, and no back button hitSlop", () => {
    const { getByText, getByTestId } = renderSheet();
    fireEvent.press(getByText("Library"));

    const header = styleOf(getByTestId("exercise-library-sheet-header"));
    expect(header.borderBottomWidth).toBeUndefined();
    expect(header.borderBottomColor).toBeUndefined();
    expect(header.paddingTop).toBe(16);
    expect(header.paddingHorizontal).toBe(16);
    expect(header.paddingBottom ?? 0).toBe(0);
    expect(header.marginBottom).toBe(16);

    const searchBar = styleOf(getByTestId("exercise-search-bar"));
    expect(searchBar.marginTop).toBe(0);

    const title = styleOf(getByText("Exercise Library"));
    expect(title.fontFamily).toBe("Poppins-Bold");

    const backBtn = getByTestId("exercise-picker-back-btn");
    expect(backBtn.props.hitSlop).toBeUndefined();
  });

  it("replaces Exercise Library in-place with ExerciseDetailView inside the single bottom sheet with 16px padding", () => {
    const { getByText, getByTestId, queryByTestId, getAllByTestId } = renderSheet();
    fireEvent.press(getByText("Library"));
    expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);

    fireEvent.press(getByTestId("exercise-card-tibialis_raises"));

    // Strictly one bottom sheet mounted (no stacked modal)
    expect(getAllByTestId("bottom-sheet-modal")).toHaveLength(1);
    expect(getByTestId("exercise-detail-header")).toBeTruthy();
    expect(getByTestId("exercise-detail-title").props.children).toBe("Tibialis Raises");
    expect(queryByTestId("exercise-library-sheet-header")).toBeNull();
    expect(queryByTestId("exercise-search-bar")).toBeNull();

    const detailContainer = styleOf(getByTestId("exercise-detail-sheet-container"));
    expect(detailContainer.paddingTop).toBe(16);
    expect(detailContainer.paddingHorizontal).toBe(16);
  });

  it("returns from Exercise Detail to Exercise Library via back button while preserving search, category, and body part filters", () => {
    const { getByText, getAllByText, getByPlaceholderText, getByTestId, queryByText, queryByTestId } = renderSheet();
    fireEvent.press(getByText("Library"));

    // Apply category, body part, and search filters
    fireEvent.press(getAllByText("Physical Therapy")[0]);
    fireEvent.press(getAllByText("Ankle & Feet")[0]);
    const searchInput = getByPlaceholderText("Search exercises...");
    fireEvent.changeText(searchInput, "tibialis");
    expect(getByText("Tibialis Raises")).toBeTruthy();
    expect(queryByText("Push-Ups")).toBeNull();

    // Drill down into Exercise Detail
    fireEvent.press(getByTestId("exercise-card-tibialis_raises"));
    expect(getByTestId("exercise-detail-header")).toBeTruthy();

    // Press detail back button -> returns 1 step to Exercise Library with filters preserved
    fireEvent.press(getByTestId("exercise-detail-back-btn"));
    expect(queryByTestId("exercise-detail-header")).toBeNull();
    expect(queryByTestId("edit-interval-header")).toBeNull();
    expect(getByPlaceholderText("Search exercises...").props.value).toBe("tibialis");
    expect(getByText("Tibialis Raises")).toBeTruthy();
    expect(queryByText("Push-Ups")).toBeNull();

    // Press library back button -> returns to Interval Edit form
    fireEvent.press(getByTestId("exercise-picker-back-btn"));
    expect(getByTestId("edit-interval-header")).toBeTruthy();
  });

  it("unwinds Android hardware back one level at a time from Exercise Detail to Exercise Library to Interval Edit", () => {
    const listeners: Array<() => boolean> = [];
    const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      const fn = handler as () => boolean;
      listeners.push(fn);
      return {
        remove: () => {
          const idx = listeners.lastIndexOf(fn);
          if (idx !== -1) listeners.splice(idx, 1);
        },
      } as any;
    });

    const pressHardwareBack = () => {
      let handled = false;
      act(() => {
        for (let i = listeners.length - 1; i >= 0; i--) {
          if (listeners[i]()) {
            handled = true;
            break;
          }
        }
      });
      return handled;
    };

    try {
      const { getByText, getByPlaceholderText, getByTestId, queryByTestId } = renderSheet();
      fireEvent.press(getByText("Library"));
      fireEvent.changeText(getByPlaceholderText("Search exercises..."), "tibialis");
      fireEvent.press(getByTestId("exercise-card-tibialis_raises"));
      expect(getByTestId("exercise-detail-header")).toBeTruthy();

      // 1st hardware back: Detail -> Exercise Library (filters preserved)
      expect(pressHardwareBack()).toBe(true);
      expect(queryByTestId("exercise-detail-header")).toBeNull();
      expect(queryByTestId("edit-interval-header")).toBeNull();
      expect(getByTestId("exercise-library-sheet-header")).toBeTruthy();
      expect(getByPlaceholderText("Search exercises...").props.value).toBe("tibialis");

      // 2nd hardware back: Exercise Library -> Interval Edit form
      expect(pressHardwareBack()).toBe(true);
      expect(getByTestId("edit-interval-header")).toBeTruthy();
      expect(queryByTestId("exercise-library-sheet-header")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it("selects exercise via Add to Timer in in-sheet Exercise Detail and returns directly to Interval Edit form", () => {
    const onSelectExercise = jest.fn();
    const { getByText, getByTestId, queryByTestId } = renderSheet({ onSelectExercise });

    fireEvent.press(getByText("Library"));
    fireEvent.press(getByTestId("exercise-card-tibialis_raises"));
    fireEvent.press(getByTestId("exercise-detail-add-to-timer-btn"));

    expect(onSelectExercise).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tibialis_raises", name: "Tibialis Raises" })
    );
    expect(getByTestId("edit-interval-header")).toBeTruthy();
    expect(queryByTestId("exercise-detail-header")).toBeNull();
    expect(queryByTestId("exercise-library-sheet-header")).toBeNull();
  });

  it("reopens cleanly on Interval Edit form after dismissing the sheet while on Exercise Detail", () => {
    const props = {
      interval,
      onClose: jest.fn(),
      onUpdate: jest.fn(),
      onDelete: jest.fn(),
      onDuplicate: jest.fn(),
      onOpenExercisePicker: jest.fn(),
    };
    const { getByText, getByTestId, queryByTestId, rerender } = render(
      <EditIntervalModal visible={true} {...props} />
    );

    fireEvent.press(getByText("Library"));
    fireEvent.press(getByTestId("exercise-card-tibialis_raises"));
    expect(getByTestId("exercise-detail-header")).toBeTruthy();

    // Dismiss sheet and reopen
    rerender(<EditIntervalModal visible={false} {...props} />);
    rerender(<EditIntervalModal visible={true} {...props} />);

    expect(getByTestId("edit-interval-header")).toBeTruthy();
    expect(queryByTestId("exercise-detail-header")).toBeNull();
    expect(queryByTestId("exercise-library-sheet-header")).toBeNull();
  });

  it("declares header role, button roles, labels, and color selection states", () => {
    const { getByRole, getByTestId, getByLabelText } = renderSheet();

    expect(getByRole("header").props.children).toBe("Edit Interval");
    expect(getByTestId("edit-interval-done-btn").props.accessibilityRole).toBe("button");
    expect(getByTestId("edit-interval-library-btn").props.accessibilityRole).toBe("button");
    expect(getByTestId("edit-interval-delete-btn").props.accessibilityRole).toBe("button");
    expect(getByLabelText("Delete")).toBeTruthy();
    expect(getByTestId("edit-interval-duplicate-btn").props.accessibilityRole).toBe("button");
    expect(getByLabelText("Duplicate interval")).toBeTruthy();

    const selectedColor = getByLabelText("Select color #3B82F6");
    expect(selectedColor.props.accessibilityRole).toBe("button");
    expect(selectedColor.props.accessibilityState).toEqual({ selected: true });
  });

  it("keeps edit mode compact and content-sized with keyboard-safe ScrollView and uninterrupted typing, while expanding to 90% only for Library", () => {
    const { Keyboard } = require("react-native");
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const onUpdate = jest.fn();

    try {
      const { getByTestId, getByText, rerender } = render(
        <EditIntervalModal
          visible={true}
          interval={interval}
          onClose={jest.fn()}
          onUpdate={onUpdate}
          onDelete={jest.fn()}
          onDuplicate={jest.fn()}
        />
      );

      // Edit mode is compact and content-sized (dynamic sizing enabled, no 90% snap point)
      const modal = getByTestId("bottom-sheet-modal");
      expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
      expect(modal.props.sheetProps.snapPoints).toBeUndefined();

      // Edit-mode scroll container handles taps cleanly while keyboard is open
      const sheetScroll = getByTestId("edit-interval-sheet");
      expect(sheetScroll.props.keyboardShouldPersistTaps).toBe("handled");

      // Typing in the name input for an existing interval updates uninterrupted without dismissing keyboard
      const nameInput = getByTestId("edit-interval-name-input");
      fireEvent(nameInput, "focus");
      fireEvent.changeText(nameInput, "Burpees");
      fireEvent.changeText(nameInput, "Burpees Fast");
      expect(onUpdate).toHaveBeenCalledWith({ name: "Burpees" });
      expect(onUpdate).toHaveBeenCalledWith({ name: "Burpees Fast" });
      expect(dismissSpy).not.toHaveBeenCalled();

      // Also works for a newly created interval (empty initial name)
      rerender(
        <EditIntervalModal
          visible={true}
          interval={{ id: "new-int", name: "", duration: -1, color: "#1ACC6C" }}
          sequenceNumber={2}
          onClose={jest.fn()}
          onUpdate={onUpdate}
          onDelete={jest.fn()}
          onDuplicate={jest.fn()}
        />
      );
      const newNameInput = getByTestId("edit-interval-name-input");
      fireEvent(newNameInput, "focus");
      fireEvent.changeText(newNameInput, "Mountain Climbers");
      expect(onUpdate).toHaveBeenCalledWith({ name: "Mountain Climbers" });
      expect(dismissSpy).not.toHaveBeenCalled();

      // Opening Exercise Library expands to 90% with edge-to-edge padding
      fireEvent.press(getByText("Library"));
      const libraryModal = getByTestId("bottom-sheet-modal");
      expect(libraryModal.props.sheetProps.enableDynamicSizing).toBe(false);
      expect(libraryModal.props.sheetProps.snapPoints).toEqual(["90%"]);
      const libraryContentStyle = styleOf(getByTestId("bottom-sheet-content"));
      expect(libraryContentStyle.paddingHorizontal).toBe(0);

      // Returning from Library restores compact dynamic-sized edit mode
      fireEvent.press(getByTestId("exercise-picker-back-btn"));
      const restoredModal = getByTestId("bottom-sheet-modal");
      expect(restoredModal.props.sheetProps.enableDynamicSizing).toBe(true);
      expect(restoredModal.props.sheetProps.snapPoints).toBeUndefined();
      expect(getByTestId("edit-interval-sheet").props.keyboardShouldPersistTaps).toBe(
        "handled"
      );
    } finally {
      dismissSpy.mockRestore();
    }
  });

  it("keeps 'Add to Timer' (not 'Add to Workout') in the Exercise Library picker for timer intervals", () => {
    const onUpdate = jest.fn();
    const { getByText, queryByText } = render(
      <EditIntervalModal
        visible={true}
        interval={interval}
        onClose={jest.fn()}
        onUpdate={onUpdate}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );

    fireEvent.press(getByText("Library"));
    fireEvent.press(getByText("Tibialis Raises"));

    expect(getByText("Add to Timer")).toBeTruthy();
    expect(queryByText("Add to Workout")).toBeNull();
  });

  it("renders interval name and duration fields via standard TextInput (zero BottomSheetTextInput) with vertical text centering", () => {
    const utils = render(
      <EditIntervalModal
        visible={true}
        interval={interval}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        onDuplicate={jest.fn()}
      />
    );

    expect(utils.UNSAFE_queryAllByType(BottomSheetTextInput)).toHaveLength(0);
    const inputs = utils.UNSAFE_queryAllByType(TextInput);
    expect(inputs.map((node) => node.props.testID)).toEqual([
      "edit-interval-name-input",
      "edit-interval-duration-input",
    ]);
    for (const input of inputs) {
      const style = styleOf(input);
      expect(style.includeFontPadding).toBe(false);
      expect(style.textAlignVertical).toBe("center");
    }
  });

  it("auto-scrolls an obscured focused input above keyboardTopY and drops/restores bottom safe-area padding cleanly", () => {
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

      const nameField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 590 + 44 = 634; keyboardTopY = 544; extra = 24 -> offset = 114
            cb(16, 590, 358, 44);
          }
        ),
      };
      const durationField = {
        measureInWindow: jest.fn(
          (cb: (x: number, y: number, w: number, h: number) => void) => {
            // bottom = 610 + 44 = 654; keyboardTopY = 544; extra = 24; currentOffset = 20 -> offset = 154
            cb(240, 610, 120, 44);
          }
        ),
      };

      let focusedField = nameField;
      TextInput.State.currentlyFocusedInput = jest.fn(
        () => focusedField
      ) as unknown as typeof TextInput.State.currentlyFocusedInput;

      const { getByTestId } = render(
        <RootKeyboardViewport>
          <EditIntervalModal
            visible={true}
            interval={interval}
            onClose={jest.fn()}
            onUpdate={jest.fn()}
            onDelete={jest.fn()}
            onDuplicate={jest.fn()}
          />
        </RootKeyboardViewport>
      );

      // Resting padding includes safe-area bottom inset
      expect(
        StyleSheet.flatten(getByTestId("edit-interval-sheet").props.contentContainerStyle)
          .paddingBottom
      ).toBe(34 + Spacing.md);

      // Keyboard opens -> drops insets.bottom and auto-scrolls obscured focused input
      act(() => {
        (listeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(getByTestId("edit-interval-sheet").props.contentContainerStyle)
          .paddingBottom
      ).toBe(Spacing.md);

      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 114, animated: true });

      // Focus transitions to duration input while keyboard is open
      scrollToSpy.mockClear();
      fireEvent.scroll(getByTestId("edit-interval-sheet"), {
        nativeEvent: { contentOffset: { x: 0, y: 20 } },
      });
      focusedField = durationField;
      fireEvent(getByTestId("edit-interval-duration-input"), "focus");
      act(() => {
        Array.from(pendingRafs.values()).forEach((cb) => cb(Date.now()));
        pendingRafs.clear();
      });
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 154, animated: true });

      // Keyboard hides -> restores resting safe-area bottom padding
      act(() => {
        (listeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(getByTestId("edit-interval-sheet").props.contentContainerStyle)
          .paddingBottom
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



