import React from "react";
import { StyleSheet, Text } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { PrimaryButton } from "../PrimaryButton";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { COMPACT_CONTROL, RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("PrimaryButton Component", () => {
  it("renders solid primary blue at 48px minHeight, 16px borderRadius, 14px bold label, and handles onPress", () => {
    const onPress = jest.fn();
    const { getByText, getByTestId, getByRole } = render(
      <PrimaryButton title="Start Workout" onPress={onPress} />
    );

    const label = getByText("Start Workout");
    const labelStyle = StyleSheet.flatten(label.props.style);
    expect(labelStyle.fontSize).toBe(FontSize.sm);
    expect(labelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(labelStyle.color).toBe(Colors.white);
    expect(labelStyle.textAlignVertical).toBe("center");
    expect(labelStyle.includeFontPadding).toBe(false);

    const surface = getByTestId("primary-button-surface");
    const style = StyleSheet.flatten(surface.props.style);
    expect(style.backgroundColor).toBe(Colors.primary);
    expect(style.minHeight).toBe(TOUCH_TARGET.min);
    expect(style.borderRadius).toBe(RADIUS.md);

    const button = getByRole("button", { name: "Start Workout" });
    expect(button.props.accessibilityState).toEqual({ disabled: false });

    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("supports variant='ai' with AI gradient, 14px bold label, 48px minHeight, and optional icon", () => {
    const onPress = jest.fn();
    const { getByText, getByTestId, getByRole } = render(
      <PrimaryButton
        title="Generate Workout"
        variant="ai"
        icon={<Text testID="custom-ai-icon">✨</Text>}
        onPress={onPress}
      />
    );

    const label = getByText("Generate Workout");
    const labelStyle = StyleSheet.flatten(label.props.style);
    expect(labelStyle.fontSize).toBe(FontSize.sm);
    expect(labelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(labelStyle.color).toBe(Colors.white);

    expect(getByTestId("custom-ai-icon")).toBeTruthy();

    const surface = getByTestId("primary-button-surface");
    expect(surface.props.colors).toEqual(Colors.aiGradient);
    expect(surface.props.start).toEqual(Colors.aiGradientCoordinates.start);
    expect(surface.props.end).toEqual(Colors.aiGradientCoordinates.end);
    const style = StyleSheet.flatten(surface.props.style);
    expect(style.minHeight).toBe(TOUCH_TARGET.cta);
    expect(style.borderRadius).toBe(RADIUS.md);

    fireEvent.press(getByRole("button", { name: "Generate Workout" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("respects disabled state and does not invoke onPress", () => {
    const onPress = jest.fn();
    const { getByRole } = render(
      <PrimaryButton
        title="Save"
        disabled
        accessibilityHint="Fill in required fields"
        onPress={onPress}
      />
    );

    const button = getByRole("button", { name: "Save" });
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    expect(button.props.accessibilityHint).toBe("Fill in required fields");

    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("supports size='compact' for non-full-width buttons with 40px minHeight, 8px/16px padding, and >= 44px effective touch target via hitSlop", () => {
    const onPress = jest.fn();
    const { getByTestId, getByRole } = render(
      <PrimaryButton
        title="Log Body Weight"
        size="compact"
        onPress={onPress}
      />
    );

    const surface = getByTestId("primary-button-surface");
    const style = StyleSheet.flatten(surface.props.style);
    expect(style.minHeight).toBe(40);
    expect(style.paddingVertical).toBe(8);
    expect(style.paddingHorizontal).toBe(16);
    expect(style.borderRadius).toBe(RADIUS.md);

    const button = getByRole("button", { name: "Log Body Weight" });
    expect(button.props.hitSlop).toEqual(COMPACT_CONTROL.button.hitSlop);
    const effectiveHeight =
      style.minHeight + button.props.hitSlop.top + button.props.hitSlop.bottom;
    expect(effectiveHeight).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("supports size='compact' with variant='ai' gradient", () => {
    const onPress = jest.fn();
    const { getByTestId, getByRole } = render(
      <PrimaryButton
        title="Quick Generate"
        variant="ai"
        size="compact"
        onPress={onPress}
      />
    );

    const surface = getByTestId("primary-button-surface");
    const style = StyleSheet.flatten(surface.props.style);
    expect(style.minHeight).toBe(40);
    expect(style.paddingVertical).toBe(8);
    expect(style.paddingHorizontal).toBe(16);

    const button = getByRole("button", { name: "Quick Generate" });
    expect(button.props.hitSlop).toEqual(COMPACT_CONTROL.button.hitSlop);
  });
});
