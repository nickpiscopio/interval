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
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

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
  it("renders a bare 28px slashed None circle with no pill chrome or chevron and a 44x44 effective touch target via hitSlop", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ComposedWorkoutColorPicker color={undefined} onChangeColor={onChangeColor} />
    );

    const trigger = getByTestId("workout-color-trigger");
    const triggerStyle = StyleSheet.flatten(trigger.props.style);
    expect(triggerStyle.width).toBe(36);
    expect(triggerStyle.height).toBe(36);
    expect(triggerStyle.alignItems).toBe("center");
    expect(triggerStyle.justifyContent).toBe("center");
    expect(triggerStyle.borderWidth).toBeUndefined();
    expect(triggerStyle.borderColor).toBeUndefined();
    expect(triggerStyle.backgroundColor).toBeUndefined();
    expect(triggerStyle.minWidth).toBeUndefined();

    const hitSlop = trigger.props.hitSlop;
    expect(triggerStyle.width + hitSlop.left + hitSlop.right).toBeGreaterThanOrEqual(
      TOUCH_TARGET.icon
    );
    expect(triggerStyle.height + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(
      TOUCH_TARGET.icon
    );

    expect(trigger.props.accessibilityRole).toBe("button");
    expect(trigger.props.accessibilityState).toEqual({ expanded: false });
    expect(trigger.props.accessibilityLabel).toBe("Workout color: None");

    const ring = getByTestId("workout-color-trigger-ring");
    const ringStyle = StyleSheet.flatten(ring.props.style);
    expect(ringStyle.width).toBe(36);
    expect(ringStyle.height).toBe(36);
    expect(ringStyle.borderRadius).toBe(RADIUS.full);
    expect(ringStyle.borderWidth).toBe(2);
    expect(ringStyle.padding).toBe(2);
    expect(ringStyle.borderColor).toBe(Colors.transparent);

    const noneCircle = getByTestId("workout-color-trigger-none");
    const noneCircleStyle = StyleSheet.flatten(noneCircle.props.style);
    expect(noneCircleStyle.width).toBe(28);
    expect(noneCircleStyle.height).toBe(28);
    expect(noneCircleStyle.borderRadius).toBe(RADIUS.full);
    expect(queryByTestId("workout-color-trigger-swatch")).toBeNull();
    expect(within(trigger).queryByTestId("icon-chevron-down")).toBeNull();
    expect(within(trigger).queryByTestId("icon-chevron-up")).toBeNull();
    expect(queryByTestId("workout-color-tray")).toBeNull();
  });

  it("renders a 28px filled color circle when a valid palette color is selected and normalizes off-palette values to None", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId, rerender } = render(
      <ComposedWorkoutColorPicker
        color={INTERVAL_COLORS.blue}
        onChangeColor={onChangeColor}
      />
    );

    const swatch = getByTestId("workout-color-trigger-swatch");
    const swatchStyle = StyleSheet.flatten(swatch.props.style);
    expect(swatchStyle.width).toBe(28);
    expect(swatchStyle.height).toBe(28);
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

  it("toggles the inline swatch tray and non-shifting 2px primary outer ring without chevron icons", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ComposedWorkoutColorPicker
        color={INTERVAL_COLORS.blue}
        onChangeColor={onChangeColor}
      />
    );

    const trigger = getByTestId("workout-color-trigger");
    const closedRingStyle = StyleSheet.flatten(
      getByTestId("workout-color-trigger-ring").props.style
    );
    expect(closedRingStyle.borderColor).toBe(Colors.transparent);

    fireEvent.press(trigger);

    expect(trigger.props.accessibilityState).toEqual({ expanded: true });
    expect(within(trigger).queryByTestId("icon-chevron-up")).toBeNull();
    expect(within(trigger).queryByTestId("icon-chevron-down")).toBeNull();

    const openRingStyle = StyleSheet.flatten(
      getByTestId("workout-color-trigger-ring").props.style
    );
    expect(openRingStyle.borderColor).toBe(Colors.primary);
    expect(openRingStyle.width).toBe(closedRingStyle.width);
    expect(openRingStyle.height).toBe(closedRingStyle.height);
    expect(openRingStyle.borderWidth).toBe(2);
    expect(openRingStyle.padding).toBe(2);

    const tray = getByTestId("workout-color-tray");
    const noneOption = within(tray).getByTestId("workout-color-option-none");
    expect(noneOption.props.accessibilityRole).toBe("button");
    expect(noneOption.props.accessibilityState).toEqual({ selected: false });
    expect(StyleSheet.flatten(noneOption.props.style).borderRadius).toBe(RADIUS.full);

    for (const hex of INTERVAL_COLOR_PALETTE) {
      const option = within(tray).getByTestId(`workout-color-option-${hex}`);
      expect(option.props.accessibilityRole).toBe("button");
      expect(option.props.accessibilityState).toEqual({
        selected: hex === INTERVAL_COLORS.blue,
      });
      expect(StyleSheet.flatten(option.props.style).borderRadius).toBe(RADIUS.full);
    }

    // Pressing trigger again collapses the tray and hides the ring
    fireEvent.press(trigger);
    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(
      StyleSheet.flatten(getByTestId("workout-color-trigger-ring").props.style)
        .borderColor
    ).toBe(Colors.transparent);
    expect(within(trigger).queryByTestId("icon-chevron-down")).toBeNull();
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
