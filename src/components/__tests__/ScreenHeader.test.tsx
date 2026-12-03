import React from "react";
import { StyleSheet, Text } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { ScreenHeader } from "../ScreenHeader";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import { TOUCH_TARGET } from "../../constants/Spacing";

describe("ScreenHeader Component", () => {
  it("renders transparent 44x44 arrow-back button and left-aligned 20px Poppins-Bold header title", () => {
    const onBack = jest.fn();
    const { getByTestId, getByRole } = render(
      <ScreenHeader title="Weight Lifting Generator" onBack={onBack} />
    );

    const backButton = getByTestId("header-back-button");
    expect(backButton.props.accessibilityRole).toBe("button");
    expect(backButton.props.accessibilityLabel).toBe("Back");

    const backStyle = StyleSheet.flatten(backButton.props.style);
    expect(backStyle.width).toBe(TOUCH_TARGET.icon);
    expect(backStyle.height).toBe(TOUCH_TARGET.icon);
    expect(backStyle.marginLeft).toBe(-10);
    expect(backStyle.backgroundColor).toBe(Colors.transparent);

    const backIcon = getByTestId("icon-arrow-back");
    expect(backIcon.props.size).toBe(24);
    expect(backIcon.props.color).toBe(Colors.textScale.primary);

    const title = getByRole("header");
    expect(title.props.children).toBe("Weight Lifting Generator");
    expect(title.props.numberOfLines).toBe(1);

    const titleStyle = StyleSheet.flatten(title.props.style);
    expect(titleStyle.fontSize).toBe(FontSize.lg);
    expect(titleStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(titleStyle.textAlign).toBe("left");
    expect(titleStyle.color).toBe(Colors.textScale.primary);

    fireEvent.press(backButton);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders optional subtitle and rightAction slot", () => {
    const onBack = jest.fn();
    const { getByText, getByTestId } = render(
      <ScreenHeader
        title="Push Day"
        subtitle="00:12:45"
        onBack={onBack}
        rightAction={<Text testID="header-right-action">Done</Text>}
      />
    );

    expect(getByText("Push Day")).toBeTruthy();
    const subtitle = getByText("00:12:45");
    expect(subtitle.props.numberOfLines).toBe(1);
    const subtitleStyle = StyleSheet.flatten(subtitle.props.style);
    expect(subtitleStyle.textAlign).toBe("left");
    expect(subtitleStyle.color).toBe(Colors.textScale.secondary);

    expect(getByTestId("header-right-action")).toBeTruthy();
  });

  it("supports custom tintColor, backgroundColor, includeTopInset=false, and omitting onBack", () => {
    const { queryByTestId, getByTestId, getByRole } = render(
      <ScreenHeader
        testID="custom-header"
        title="Active Timer"
        tintColor={Colors.white}
        backgroundColor={Colors.transparent}
        includeTopInset={false}
      />
    );

    expect(queryByTestId("header-back-button")).toBeNull();

    const header = getByTestId("custom-header");
    const headerStyle = StyleSheet.flatten(header.props.style);
    expect(headerStyle.backgroundColor).toBe(Colors.transparent);

    const title = getByRole("header");
    const titleStyle = StyleSheet.flatten(title.props.style);
    expect(titleStyle.color).toBe(Colors.white);
  });
});
