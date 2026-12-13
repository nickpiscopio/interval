import React from "react";
import { StyleSheet, TextInput } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { SetResistanceRow } from "../SetResistanceRow";
import { BAND_COLORS, BAND_COLOR_HEX } from "../../model/LiftingWorkout";
import Colors from "../../constants/Colors";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("SetResistanceRow", () => {
  it("renders weight mode in Set | Reps | Weight | [Mode Toggle] | [Remove] column order and toggles to band mode", () => {
    const onToggleResistanceType = jest.fn();
    const onChangeWeight = jest.fn();
    const onChangeReps = jest.fn();
    const onToggleBandColor = jest.fn();
    const onRemove = jest.fn();

    const { getByTestId, queryByTestId, getByText, toJSON } = render(
      <SetResistanceRow
        setNumber={1}
        resistanceType="weight"
        weightText="135"
        bandColors={["red"]}
        repsText="10"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={onToggleResistanceType}
        onChangeWeight={onChangeWeight}
        onToggleBandColor={onToggleBandColor}
        onChangeReps={onChangeReps}
        onRemove={onRemove}
        weightInputTestID="set-weight-input-0-0"
        repsInputTestID="set-reps-input-0-0"
        modeToggleTestID="set-mode-toggle-0-0"
        bandPillTestID="set-band-pill-0-0"
        bandPickerTestID="set-band-picker-0-0"
        bandColorTestIDPrefix="set-band-color-0-0"
        removeButtonTestID="remove-set-btn-0-0"
      />
    );

    expect(getByText("1")).toBeTruthy();
    expect(getByTestId("set-weight-input-0-0").props.value).toBe("135");
    expect(getByTestId("set-reps-input-0-0").props.value).toBe("10");
    expect(queryByTestId("set-band-pill-0-0")).toBeNull();
    expect(queryByTestId("resistance-band-icon")).toBeNull();

    // Verify column order in rendered tree:
    // Set | Reps | Weight | Mode Toggle | Remove
    const serialized = JSON.stringify(toJSON());
    const idxSet = serialized.indexOf('"1"');
    const idxReps = serialized.indexOf('"set-reps-input-0-0"');
    const idxWeight = serialized.indexOf('"set-weight-input-0-0"');
    const idxToggle = serialized.indexOf('"set-mode-toggle-0-0"');
    const idxRemove = serialized.indexOf('"remove-set-btn-0-0"');
    expect(idxSet).toBeGreaterThan(-1);
    expect(idxReps).toBeGreaterThan(idxSet);
    expect(idxWeight).toBeGreaterThan(idxReps);
    expect(idxToggle).toBeGreaterThan(idxWeight);
    expect(idxRemove).toBeGreaterThan(idxToggle);

    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "145");
    expect(onChangeWeight).toHaveBeenCalledWith("145");

    fireEvent.changeText(getByTestId("set-reps-input-0-0"), "8");
    expect(onChangeReps).toHaveBeenCalledWith("8");

    fireEvent.press(getByTestId("set-mode-toggle-0-0"));
    expect(onToggleResistanceType).toHaveBeenCalledTimes(1);
  });

  it("renders band mode with custom SVG resistance-band loop icon, overlapping dots, accessible label, and multi-select 7-color dot picker", () => {
    const onToggleBandColor = jest.fn();
    const onRemove = jest.fn();

    const { getByTestId, queryByTestId, getByText, rerender, toJSON } = render(
      <SetResistanceRow
        setNumber={2}
        resistanceType="band"
        weightText="135"
        bandColors={["yellow", "orange", "red"]}
        repsText="12"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onToggleBandColor={onToggleBandColor}
        onChangeReps={jest.fn()}
        onRemove={onRemove}
        weightInputTestID="set-weight-input-0-1"
        repsInputTestID="set-reps-input-0-1"
        modeToggleTestID="set-mode-toggle-0-1"
        bandPillTestID="set-band-pill-0-1"
        bandPickerTestID="set-band-picker-0-1"
        bandColorTestIDPrefix="set-band-color-0-1"
        removeButtonTestID="remove-set-btn-0-1"
      />
    );

    // Uses custom SVG resistance-band icon instead of heart icon ("fitness-outline")
    expect(getByTestId("resistance-band-icon")).toBeTruthy();
    const serializedBand = JSON.stringify(toJSON());
    expect(serializedBand).not.toContain("fitness-outline");

    // Verify column order in band mode:
    // Set | Reps | Band Pill | Mode Toggle | Remove
    const idxSet = serializedBand.indexOf('"2"');
    const idxReps = serializedBand.indexOf('"set-reps-input-0-1"');
    const idxBandPill = serializedBand.indexOf('"set-band-pill-0-1"');
    const idxToggle = serializedBand.indexOf('"set-mode-toggle-0-1"');
    const idxRemove = serializedBand.indexOf('"remove-set-btn-0-1"');
    expect(idxSet).toBeGreaterThan(-1);
    expect(idxReps).toBeGreaterThan(idxSet);
    expect(idxBandPill).toBeGreaterThan(idxReps);
    expect(idxToggle).toBeGreaterThan(idxBandPill);
    expect(idxRemove).toBeGreaterThan(idxToggle);

    // Weight input is replaced by the band pill with overlapping dots and concise summary
    expect(queryByTestId("set-weight-input-0-1")).toBeNull();
    const pill = getByTestId("set-band-pill-0-1");
    expect(pill).toBeTruthy();
    expect(pill.props.accessibilityLabel).toContain("Yellow");
    expect(pill.props.accessibilityLabel).toContain("Orange");
    expect(pill.props.accessibilityLabel).toContain("Red");
    expect(getByText("3 Bands")).toBeTruthy();

    // Overlapping dots rendered for each selected band color
    const dotYellow = StyleSheet.flatten(
      getByTestId("set-band-pill-0-1-dot-yellow").props.style
    );
    const dotOrange = StyleSheet.flatten(
      getByTestId("set-band-pill-0-1-dot-orange").props.style
    );
    const dotRed = StyleSheet.flatten(
      getByTestId("set-band-pill-0-1-dot-red").props.style
    );
    expect(dotYellow.backgroundColor).toBe(BAND_COLOR_HEX.yellow);
    expect(dotOrange.backgroundColor).toBe(BAND_COLOR_HEX.orange);
    expect(dotOrange.marginLeft).toBeLessThan(0);
    expect(dotRed.backgroundColor).toBe(BAND_COLOR_HEX.red);
    expect(dotRed.marginLeft).toBeLessThan(0);

    // Tap band pill to open inline 7-color dot picker (light-to-heavy)
    fireEvent.press(pill);
    expect(getByTestId("set-band-picker-0-1")).toBeTruthy();

    for (const color of BAND_COLORS) {
      expect(getByTestId(`set-band-color-0-1-${color}`)).toBeTruthy();
    }
    expect(
      getByTestId("set-band-color-0-1-orange").props.accessibilityState.selected
    ).toBe(true);
    expect(
      getByTestId("set-band-color-0-1-blue").props.accessibilityState.selected
    ).toBe(false);

    // Tapping a color toggles it without closing the picker so user can stack bands
    fireEvent.press(getByTestId("set-band-color-0-1-purple"));
    expect(onToggleBandColor).toHaveBeenCalledWith("purple");
    expect(getByTestId("set-band-picker-0-1")).toBeTruthy();

    // Tapping pill again closes picker
    fireEvent.press(pill);
    expect(queryByTestId("set-band-picker-0-1")).toBeNull();

    // Two selected bands display concise "Yellow + Red" label
    rerender(
      <SetResistanceRow
        setNumber={2}
        resistanceType="band"
        weightText="135"
        bandColors={["yellow", "red"]}
        repsText="12"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onToggleBandColor={onToggleBandColor}
        onChangeReps={jest.fn()}
        onRemove={onRemove}
        weightInputTestID="set-weight-input-0-1"
        repsInputTestID="set-reps-input-0-1"
        modeToggleTestID="set-mode-toggle-0-1"
        bandPillTestID="set-band-pill-0-1"
        bandPickerTestID="set-band-picker-0-1"
        bandColorTestIDPrefix="set-band-color-0-1"
        removeButtonTestID="remove-set-btn-0-1"
      />
    );
    expect(getByText("Yellow + Red")).toBeTruthy();

    // Remove button works
    fireEvent.press(getByTestId("remove-set-btn-0-1"));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("enforces design-system radius and 44–48px minimum touch targets on all interactive controls", () => {
    const { getByTestId, rerender } = render(
      <SetResistanceRow
        setNumber={1}
        resistanceType="weight"
        weightText="135"
        bandColors={["red"]}
        repsText="10"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onToggleBandColor={jest.fn()}
        onChangeReps={jest.fn()}
        onRemove={jest.fn()}
        weightInputTestID="set-weight-input-0-0"
        repsInputTestID="set-reps-input-0-0"
        modeToggleTestID="set-mode-toggle-0-0"
        bandPillTestID="set-band-pill-0-0"
        bandPickerTestID="set-band-picker-0-0"
        bandColorTestIDPrefix="set-band-color-0-0"
        removeButtonTestID="remove-set-btn-0-0"
      />
    );

    const weightStyle = StyleSheet.flatten(
      getByTestId("set-weight-input-0-0").props.style
    );
    const repsStyle = StyleSheet.flatten(
      getByTestId("set-reps-input-0-0").props.style
    );
    const modeToggleStyle = StyleSheet.flatten(
      getByTestId("set-mode-toggle-0-0").props.style
    );
    const removeStyle = StyleSheet.flatten(
      getByTestId("remove-set-btn-0-0").props.style
    );

    expect(weightStyle.borderRadius).toBe(RADIUS.md);
    expect(weightStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(repsStyle.borderRadius).toBe(RADIUS.md);
    expect(repsStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(modeToggleStyle.width).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(modeToggleStyle.minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(removeStyle.width).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(removeStyle.height).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    rerender(
      <SetResistanceRow
        setNumber={1}
        resistanceType="band"
        weightText=""
        bandColors={["blue"]}
        repsText="10"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onToggleBandColor={jest.fn()}
        onChangeReps={jest.fn()}
        onRemove={jest.fn()}
        weightInputTestID="set-weight-input-0-0"
        repsInputTestID="set-reps-input-0-0"
        modeToggleTestID="set-mode-toggle-0-0"
        bandPillTestID="set-band-pill-0-0"
        bandPickerTestID="set-band-picker-0-0"
        bandColorTestIDPrefix="set-band-color-0-0"
        removeButtonTestID="remove-set-btn-0-0"
      />
    );

    const bandPillStyle = StyleSheet.flatten(
      getByTestId("set-band-pill-0-0").props.style
    );
    expect(bandPillStyle.minHeight).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    fireEvent.press(getByTestId("set-band-pill-0-0"));
    const unselectedDotStyle = StyleSheet.flatten(
      getByTestId("set-band-color-0-0-red").props.style
    );
    expect(unselectedDotStyle.width).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(unselectedDotStyle.height).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(unselectedDotStyle.borderColor).toBe(Colors.transparent);
  });

  it("renders reps and weight inputs using an injected TextInputComponent when provided", () => {
    const CustomInput = jest.fn((props: any) => (
      <TextInput {...props} data-custom-input="true" />
    ));

    const { getByTestId } = render(
      <SetResistanceRow
        setNumber={1}
        resistanceType="weight"
        weightText="135"
        bandColors={["red"]}
        repsText="10"
        weightUnit="lbs"
        canRemove={false}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onToggleBandColor={jest.fn()}
        onChangeReps={jest.fn()}
        onRemove={jest.fn()}
        weightInputTestID="custom-weight-input"
        repsInputTestID="custom-reps-input"
        modeToggleTestID="custom-mode-toggle"
        bandPillTestID="custom-band-pill"
        bandPickerTestID="custom-band-picker"
        bandColorTestIDPrefix="custom-band-color"
        removeButtonTestID="custom-remove-btn"
        TextInputComponent={CustomInput}
      />
    );

    expect(CustomInput).toHaveBeenCalledTimes(2);
    expect(getByTestId("custom-reps-input").props["data-custom-input"]).toBe("true");
    expect(getByTestId("custom-weight-input").props["data-custom-input"]).toBe("true");
  });
});
