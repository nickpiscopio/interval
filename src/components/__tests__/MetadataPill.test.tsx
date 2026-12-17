import React from "react";
import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { MetadataPill } from "../MetadataPill";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS } from "../../constants/Spacing";

describe("MetadataPill Component", () => {
  it("renders a borderless full-pill neutral metadata tag by default with token spacing and vertical text centering", () => {
    const { getByTestId, getByText } = render(
      <MetadataPill label="Dumbbells" testID="pill-neutral" />
    );

    const pill = getByTestId("pill-neutral");
    const pillStyle = StyleSheet.flatten(pill.props.style);
    expect(pillStyle.borderRadius).toBe(RADIUS.full);
    expect(pillStyle.borderWidth).toBe(0);
    expect(pillStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(pillStyle.paddingVertical).toBe(Spacing.xs);
    expect(pillStyle.paddingHorizontal).toBe(Spacing.sm);

    const text = getByText("Dumbbells");
    const textStyle = StyleSheet.flatten(text.props.style);
    expect(textStyle.color).toBe(Colors.neutralAction.text);
    expect(textStyle.fontSize).toBe(FontSize.xs);
    expect(textStyle.lineHeight).toBe(FontSize.lineHeight.xs);
    expect(textStyle.fontFamily).toBe(FontSize.fontFamily.bold);
    expect(textStyle.textAlignVertical).toBe("center");
    expect(textStyle.includeFontPadding).toBe(false);
  });

  it("renders primary (blue) semantic tone borderless for Category metadata", () => {
    const { getByTestId } = render(
      <MetadataPill
        label="Strength"
        variant="primary"
        testID="pill-primary"
        textTestID="pill-primary-text"
      />
    );

    const pillStyle = StyleSheet.flatten(getByTestId("pill-primary").props.style);
    expect(pillStyle.borderRadius).toBe(RADIUS.full);
    expect(pillStyle.borderWidth).toBe(0);
    expect(pillStyle.backgroundColor).toBe(Colors.surface.tintActive);

    const textStyle = StyleSheet.flatten(
      getByTestId("pill-primary-text").props.style
    );
    expect(textStyle.color).toBe(Colors.primary);
    expect(textStyle.textAlignVertical).toBe("center");
    expect(textStyle.includeFontPadding).toBe(false);
  });

  it("renders accent (green) semantic tone borderless for Body Part Focus metadata", () => {
    const { getByTestId } = render(
      <MetadataPill
        label="Shoulders"
        variant="accent"
        testID="pill-accent"
        textTestID="pill-accent-text"
      />
    );

    const pillStyle = StyleSheet.flatten(getByTestId("pill-accent").props.style);
    expect(pillStyle.borderRadius).toBe(RADIUS.full);
    expect(pillStyle.borderWidth).toBe(0);
    expect(pillStyle.backgroundColor).toBe(Colors.accentTint);

    const textStyle = StyleSheet.flatten(
      getByTestId("pill-accent-text").props.style
    );
    expect(textStyle.color).toBe(Colors.accentDark);
    expect(textStyle.textAlignVertical).toBe("center");
    expect(textStyle.includeFontPadding).toBe(false);
  });

  it("supports custom accessibilityLabel and style overrides", () => {
    const { getByTestId } = render(
      <MetadataPill
        label="INTERMEDIATE"
        variant="neutral"
        testID="pill-custom"
        textTestID="pill-custom-text"
        accessibilityLabel="Difficulty: Intermediate"
        style={{ marginRight: Spacing.xs }}
      />
    );

    const pill = getByTestId("pill-custom");
    expect(pill.props.accessibilityLabel).toBe("Difficulty: Intermediate");
    expect(StyleSheet.flatten(pill.props.style).marginRight).toBe(Spacing.xs);
    expect(getByTestId("pill-custom-text").props.children).toBe("INTERMEDIATE");
  });
});
