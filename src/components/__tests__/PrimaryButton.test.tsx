import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { PrimaryButton } from "../PrimaryButton";
import Colors from "../../constants/Colors";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("PrimaryButton Component", () => {
  it("renders solid primary blue at 48px minHeight and 16px borderRadius and handles onPress", () => {
    const onPress = jest.fn();
    const { getByText, getByTestId } = render(
      <PrimaryButton title="Start Workout" onPress={onPress} />
    );

    expect(getByText("Start Workout")).toBeTruthy();
    const surface = getByTestId("primary-button-surface");
    const style = StyleSheet.flatten(surface.props.style);
    expect(style.backgroundColor).toBe(Colors.primary);
    expect(style.minHeight).toBe(TOUCH_TARGET.min);
    expect(style.borderRadius).toBe(RADIUS.md);

    fireEvent.press(getByText("Start Workout"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
