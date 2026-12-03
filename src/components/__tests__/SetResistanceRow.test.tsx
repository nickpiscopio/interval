import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { SetResistanceRow } from "../SetResistanceRow";
import { BAND_COLORS } from "../../model/LiftingWorkout";
import Colors from "../../constants/Colors";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("SetResistanceRow", () => {
  it("renders weight mode with numeric weight and reps inputs and toggles to band mode", () => {
    const onToggleResistanceType = jest.fn();
    const onChangeWeight = jest.fn();
    const onChangeReps = jest.fn();
    const onSelectBandColor = jest.fn();
    const onRemove = jest.fn();

    const { getByTestId, queryByTestId, getByText } = render(
      <SetResistanceRow
        setNumber={1}
        resistanceType="weight"
        weightText="135"
        bandColor="red"
        repsText="10"
        weightUnit="lbs"
        canRemove={false}
        onToggleResistanceType={onToggleResistanceType}
        onChangeWeight={onChangeWeight}
        onSelectBandColor={onSelectBandColor}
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
    expect(queryByTestId("remove-set-btn-0-0")).toBeNull();

    fireEvent.changeText(getByTestId("set-weight-input-0-0"), "145");
    expect(onChangeWeight).toHaveBeenCalledWith("145");

    fireEvent.changeText(getByTestId("set-reps-input-0-0"), "8");
    expect(onChangeReps).toHaveBeenCalledWith("8");

    fireEvent.press(getByTestId("set-mode-toggle-0-0"));
    expect(onToggleResistanceType).toHaveBeenCalledTimes(1);
  });

  it("renders band mode with colored selector pill, opens inline 6-color dot picker, selects color, and supports remove", () => {
    const onSelectBandColor = jest.fn();
    const onRemove = jest.fn();

    const { getByTestId, queryByTestId, getByText } = render(
      <SetResistanceRow
        setNumber={2}
        resistanceType="band"
        weightText=""
        bandColor="blue"
        repsText="12"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onSelectBandColor={onSelectBandColor}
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

    // Weight input is replaced by the colored band selector pill
    expect(queryByTestId("set-weight-input-0-1")).toBeNull();
    expect(getByTestId("set-band-pill-0-1")).toBeTruthy();
    expect(getByText("Blue")).toBeTruthy();
    expect(queryByTestId("set-band-picker-0-1")).toBeNull();

    // Tap band pill to open inline 6-color dot picker
    fireEvent.press(getByTestId("set-band-pill-0-1"));
    expect(getByTestId("set-band-picker-0-1")).toBeTruthy();

    for (const color of BAND_COLORS) {
      expect(getByTestId(`set-band-color-0-1-${color}`)).toBeTruthy();
    }
    expect(
      getByTestId("set-band-color-0-1-blue").props.accessibilityState.selected
    ).toBe(true);

    // Select purple closes picker and fires callback
    fireEvent.press(getByTestId("set-band-color-0-1-purple"));
    expect(onSelectBandColor).toHaveBeenCalledWith("purple");
    expect(queryByTestId("set-band-picker-0-1")).toBeNull();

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
        bandColor="red"
        repsText="10"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onSelectBandColor={jest.fn()}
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

    expect(weightStyle.borderRadius).toBe(RADIUS.sm);
    expect(weightStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(repsStyle.borderRadius).toBe(RADIUS.sm);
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
        bandColor="blue"
        repsText="10"
        weightUnit="lbs"
        canRemove={true}
        onToggleResistanceType={jest.fn()}
        onChangeWeight={jest.fn()}
        onSelectBandColor={jest.fn()}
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
});
