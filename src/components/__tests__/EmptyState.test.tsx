import React from "react";
import { StyleSheet, Text } from "react-native";
import { render } from "@testing-library/react-native";
import { EmptyState } from "../EmptyState";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";

describe("EmptyState Component", () => {
  it("renders vertically centered empty state matching Routines typography and 64px muted icon", () => {
    const { getByTestId, getByText } = render(
      <EmptyState
        testID="routines-empty"
        icon="time-outline"
        title="No Routines Yet"
        subtitle="Tap + to group your Timers and Weight Lifting Workouts."
      />
    );

    const container = getByTestId("routines-empty");
    const containerStyle = StyleSheet.flatten(container.props.style);
    expect(containerStyle.flex).toBe(1);
    expect(containerStyle.justifyContent).toBe("center");
    expect(containerStyle.alignItems).toBe("center");

    const icon = getByTestId("icon-time-outline");
    expect(icon.props.size).toBe(64);
    expect(icon.props.color).toBe(Colors.textScale.muted);

    const title = getByText("No Routines Yet");
    const titleStyle = StyleSheet.flatten(title.props.style);
    expect(titleStyle.fontSize).toBe(FontSize.lg);
    expect(titleStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(titleStyle.color).toBe(Colors.textScale.heading);

    const subtitle = getByText(
      "Tap + to group your Timers and Weight Lifting Workouts."
    );
    const subtitleStyle = StyleSheet.flatten(subtitle.props.style);
    expect(subtitleStyle.fontSize).toBe(FontSize.sm);
    expect(subtitleStyle.fontFamily).toBe(FontSize.fontFamily.regular);
    expect(subtitleStyle.color).toBe(Colors.textScale.secondary);
    expect(subtitleStyle.lineHeight).toBe(FontSize.lineHeight.sm);
  });

  it("omits subtitle when not provided and renders optional action and custom style", () => {
    const { getByTestId, getByText } = render(
      <EmptyState
        testID="library-empty"
        icon="search-outline"
        title="No exercises found"
        action={<Text testID="empty-action">Reset</Text>}
        style={{ paddingTop: 40 }}
      />
    );

    const container = getByTestId("library-empty");
    const containerStyle = StyleSheet.flatten(container.props.style);
    expect(containerStyle.paddingTop).toBe(40);
    expect(getByText("No exercises found")).toBeTruthy();
    expect(getByTestId("empty-action")).toBeTruthy();
  });
});
