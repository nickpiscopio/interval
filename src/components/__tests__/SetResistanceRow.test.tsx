import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { SetResistanceRow } from "../SetResistanceRow";
import { BAND_COLORS } from "../../model/LiftingWorkout";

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
});
