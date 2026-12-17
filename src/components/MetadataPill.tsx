import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";

import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS } from "../constants/Spacing";

export type MetadataPillVariant = "primary" | "accent" | "neutral";

export interface MetadataPillProps {
  label: string;
  variant?: MetadataPillVariant;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
  textTestID?: string;
  accessibilityLabel?: string;
}

export function MetadataPill({
  label,
  variant = "neutral",
  style,
  textStyle,
  testID,
  textTestID,
  accessibilityLabel,
}: MetadataPillProps) {
  const variantPillStyle =
    variant === "primary"
      ? styles.pillPrimary
      : variant === "accent"
        ? styles.pillAccent
        : styles.pillNeutral;

  const variantTextStyle =
    variant === "primary"
      ? styles.pillTextPrimary
      : variant === "accent"
        ? styles.pillTextAccent
        : styles.pillTextNeutral;

  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[styles.pill, variantPillStyle, style]}
    >
      <Text
        testID={textTestID}
        textBreakStrategy="simple"
        style={[styles.pillText, variantTextStyle, textStyle]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.full,
    borderWidth: 0,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    alignSelf: "flex-start",
  },
  pillPrimary: {
    backgroundColor: Colors.surface.tintActive,
  },
  pillAccent: {
    backgroundColor: Colors.accentTint,
  },
  pillNeutral: {
    backgroundColor: Colors.neutralAction.surface,
  },
  pillText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    textAlign: "center",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  pillTextPrimary: {
    color: Colors.primary,
  },
  pillTextAccent: {
    color: Colors.accentDark,
  },
  pillTextNeutral: {
    color: Colors.neutralAction.text,
  },
});
