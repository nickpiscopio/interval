import React from "react";
import { StyleSheet, Text } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { SelectableChip } from "../SelectableChip";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { COMPACT_CONTROL, RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("SelectableChip Component", () => {
  it("renders unselected pill chip with compact tokens, >= 44px effective touch target via hitSlop, Poppins-Bold text, and accessibility state", () => {
    const onPress = jest.fn();
    const { getByRole, getByText } = render(
      <SelectableChip label="Weight Loss" selected={false} onPress={onPress} />
    );

    const chip = getByRole("button", { name: "Weight Loss" });
    expect(chip.props.accessibilityState).toEqual({
      selected: false,
      disabled: false,
    });

    const chipStyle = StyleSheet.flatten(chip.props.style);
    expect(chipStyle.borderRadius).toBe(RADIUS.full);
    expect(chipStyle.minHeight).toBe(36);
    expect(chipStyle.paddingVertical).toBe(6);
    expect(chipStyle.paddingHorizontal).toBe(14);
    expect(chipStyle.borderWidth).toBe(1.5);
    expect(chipStyle.backgroundColor).toBe(Colors.surface.card);
    expect(chipStyle.borderColor).toBe(Colors.borderInput);

    expect(chip.props.hitSlop).toEqual(COMPACT_CONTROL.chip.hitSlop);
    const effectiveHeight =
      chipStyle.minHeight + chip.props.hitSlop.top + chip.props.hitSlop.bottom;
    expect(effectiveHeight).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    const label = getByText("Weight Loss");
    const labelStyle = StyleSheet.flatten(label.props.style);
    expect(labelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(labelStyle.color).toBe(Colors.textScale.primary);
    expect(labelStyle.textAlignVertical).toBe("center");
    expect(labelStyle.includeFontPadding).toBe(false);

    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("renders selected pill chip with active surface/border tokens and keeps Poppins-Bold typography", () => {
    const onPress = jest.fn();
    const { getByRole, getByText } = render(
      <SelectableChip label="Tone" selected onPress={onPress} />
    );

    const chip = getByRole("button", { name: "Tone" });
    expect(chip.props.accessibilityState).toEqual({
      selected: true,
      disabled: false,
    });

    const chipStyle = StyleSheet.flatten(chip.props.style);
    expect(chipStyle.backgroundColor).toBe(Colors.surface.tintActive);
    expect(chipStyle.borderColor).toBe(Colors.primary);
    expect(chipStyle.borderWidth).toBe(1.5);

    const label = getByText("Tone");
    const labelStyle = StyleSheet.flatten(label.props.style);
    expect(labelStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(labelStyle.color).toBe(Colors.primary);
  });

  it("supports optional icon, accessibilityHint, and disabled state", () => {
    const onPress = jest.fn();
    const { getByRole, getByTestId } = render(
      <SelectableChip
        label="Whistle"
        selected={false}
        disabled
        icon={<Text testID="chip-icon">♪</Text>}
        accessibilityHint="Select sound effect"
        onPress={onPress}
      />
    );

    expect(getByTestId("chip-icon")).toBeTruthy();

    const chip = getByRole("button", { name: "Whistle" });
    expect(chip.props.accessibilityState).toEqual({
      selected: false,
      disabled: true,
    });
    expect(chip.props.accessibilityHint).toBe("Select sound effect");

    fireEvent.press(chip);
    expect(onPress).not.toHaveBeenCalled();
  });
});
