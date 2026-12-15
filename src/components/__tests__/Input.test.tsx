import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { Input } from "../Input";
import { IntervalInput } from "../IntervalInput";

describe("Input Components", () => {
  it("renders Input with title, prefix, and vertically centered input text", () => {
    const { getByText, getByLabelText } = render(
      <Input title="Interval Name" prefix="Workout:" leftAlignText={true} />
    );
    expect(getByText("Interval Name")).toBeTruthy();
    expect(getByText("Workout:")).toBeTruthy();
    const inputStyle = StyleSheet.flatten(
      getByLabelText("Interval Name").props.style
    );
    expect(inputStyle.textAlignVertical).toBe("center");
    expect(inputStyle.includeFontPadding).toBe(false);
  });

  it("handles press to focus in Input component", () => {
    const { getByText } = render(
      <Input title="Test Title" leftAlignText={false} />
    );
    const pressable = getByText("Test Title");
    fireEvent.press(pressable);
  });

  it("renders IntervalInput with vertically centered inputs and handles text changes", () => {
    const { getByDisplayValue } = render(
      <IntervalInput defaultText="Jumping Jacks" />
    );

    const nameInput = getByDisplayValue("Jumping Jacks");
    const nameStyle = StyleSheet.flatten(nameInput.props.style);
    expect(nameStyle.textAlignVertical).toBe("center");
    expect(nameStyle.includeFontPadding).toBe(false);
    fireEvent.changeText(nameInput, "High Knees");
    expect(getByDisplayValue("High Knees")).toBeTruthy();

    const timeInput = getByDisplayValue("00m 00s");
    const timeStyle = StyleSheet.flatten(timeInput.props.style);
    expect(timeStyle.textAlignVertical).toBe("center");
    expect(timeStyle.includeFontPadding).toBe(false);
    fireEvent.changeText(timeInput, "00m 30s");
    expect(getByDisplayValue("00m 30s")).toBeTruthy();
  });
});
