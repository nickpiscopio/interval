import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { render, fireEvent, within } from "@testing-library/react-native";
import {
  WorkoutColorTrigger,
  WorkoutColorTray,
  getWorkoutColorAccentStyle,
} from "../WorkoutColorDropdown";
import { INTERVAL_COLOR_PALETTE, INTERVAL_COLORS } from "../../model/Interval";
import Colors from "../../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

function ComposedWorkoutColorPicker({
  color,
  onChangeColor,
}: {
  color?: string;
  onChangeColor: (color: string | undefined) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View>
      <WorkoutColorTrigger
        color={color}
        isOpen={isOpen}
        onToggle={() => setIsOpen((prev) => !prev)}
      />
      <WorkoutColorTray
        color={color}
        isOpen={isOpen}
        onSelect={(nextColor) => {
          onChangeColor(nextColor);
          setIsOpen(false);
        }}
      />
    </View>
  );
}

describe("WorkoutColorTrigger & WorkoutColorTray", () => {
  it("renders a 44px-tall trigger matching TextInput border with None indicator, token sizing, and chevron-down when closed", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ComposedWorkoutColorPicker color={undefined} onChangeColor={onChangeColor} />
    );

    const trigger = getByTestId("workout-color-trigger");
    const triggerStyle = StyleSheet.flatten(trigger.props.style);
    expect(triggerStyle.height).toBe(TOUCH_TARGET.icon);
    expect(triggerStyle.minWidth).toBe(TOUCH_TARGET.icon + Spacing.md);
    expect(triggerStyle.borderWidth).toBe(1);
    expect(triggerStyle.borderColor).toBe(Colors.borderInput);
    expect(triggerStyle.borderRadius).toBe(RADIUS.md);
    expect(trigger.props.accessibilityRole).toBe("button");
    expect(trigger.props.accessibilityState).toEqual({ expanded: false });
    expect(trigger.props.accessibilityLabel).toBe("Workout color: None");

    const noneCircle = getByTestId("workout-color-trigger-none");
    expect(noneCircle).toBeTruthy();
    expect(StyleSheet.flatten(noneCircle.props.style).borderRadius).toBe(RADIUS.full);
    expect(queryByTestId("workout-color-trigger-swatch")).toBeNull();
    expect(within(trigger).getByTestId("icon-chevron-down")).toBeTruthy();
    expect(queryByTestId("workout-color-tray")).toBeNull();
  });

  it("renders a filled color circle when a valid palette color is selected and normalizes off-palette values to None", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId, rerender } = render(
      <ComposedWorkoutColorPicker
        color={INTERVAL_COLORS.blue}
        onChangeColor={onChangeColor}
      />
    );

    const swatch = getByTestId("workout-color-trigger-swatch");
    const swatchStyle = StyleSheet.flatten(swatch.props.style);
    expect(swatchStyle.backgroundColor).toBe(INTERVAL_COLORS.blue);
    expect(swatchStyle.borderRadius).toBe(RADIUS.full);
    expect(queryByTestId("workout-color-trigger-none")).toBeNull();
    expect(getByTestId("workout-color-trigger").props.accessibilityLabel).toBe(
      `Workout color ${INTERVAL_COLORS.blue}`
    );

    // Off-palette value normalizes to None
    rerender(
      <ComposedWorkoutColorPicker color="#123456" onChangeColor={onChangeColor} />
    );
    expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
    expect(queryByTestId("workout-color-trigger-swatch")).toBeNull();
  });

  it("toggles the inline swatch tray with None and all 7 approved palette colors using RADIUS.full", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ComposedWorkoutColorPicker
        color={INTERVAL_COLORS.purple}
        onChangeColor={onChangeColor}
      />
    );

    const trigger = getByTestId("workout-color-trigger");
    fireEvent.press(trigger);

    expect(trigger.props.accessibilityState).toEqual({ expanded: true });
    expect(within(trigger).getByTestId("icon-chevron-up")).toBeTruthy();

    const tray = getByTestId("workout-color-tray");
    const noneOption = within(tray).getByTestId("workout-color-option-none");
    expect(noneOption.props.accessibilityRole).toBe("button");
    expect(noneOption.props.accessibilityState).toEqual({ selected: false });
    expect(StyleSheet.flatten(noneOption.props.style).borderRadius).toBe(RADIUS.full);

    for (const hex of INTERVAL_COLOR_PALETTE) {
      const option = within(tray).getByTestId(`workout-color-option-${hex}`);
      expect(option.props.accessibilityRole).toBe("button");
      expect(option.props.accessibilityState).toEqual({
        selected: hex === INTERVAL_COLORS.purple,
      });
      expect(StyleSheet.flatten(option.props.style).borderRadius).toBe(RADIUS.full);
    }

    // Pressing trigger again collapses the tray
    fireEvent.press(trigger);
    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(within(trigger).getByTestId("icon-chevron-down")).toBeTruthy();
  });

  it("selects a palette color or None and collapses the tray immediately", () => {
    function ControlledHarness() {
      const [color, setColor] = useState<string | undefined>(undefined);
      return (
        <ComposedWorkoutColorPicker color={color} onChangeColor={setColor} />
      );
    }

    const { getByTestId, queryByTestId } = render(<ControlledHarness />);

    // Open tray and pick red
    fireEvent.press(getByTestId("workout-color-trigger"));
    fireEvent.press(getByTestId(`workout-color-option-${INTERVAL_COLORS.red}`));

    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(
      StyleSheet.flatten(getByTestId("workout-color-trigger-swatch").props.style)
        .backgroundColor
    ).toBe(INTERVAL_COLORS.red);

    // Re-open tray and pick None
    fireEvent.press(getByTestId("workout-color-trigger"));
    fireEvent.press(getByTestId("workout-color-option-none"));

    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
  });

  it("computes the 6px left-border accent style via getWorkoutColorAccentStyle", () => {
    expect(getWorkoutColorAccentStyle(undefined)).toBeUndefined();
    expect(getWorkoutColorAccentStyle("")).toBeUndefined();
    expect(getWorkoutColorAccentStyle(INTERVAL_COLORS.green)).toEqual({
      borderLeftWidth: 6,
      borderLeftColor: INTERVAL_COLORS.green,
    });
  });
});
