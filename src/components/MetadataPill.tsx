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

export type SemanticPillVariant = "primary" | "accent" | "neutral";

export const SEMANTIC_PILL_TOKENS: Record<
  SemanticPillVariant,
  { backgroundColor: string; borderColor: string; textColor: string }
> = {
  primary: {
    backgroundColor: Colors.surface.tintActive,
    borderColor: Colors.primary,
    textColor: Colors.primary,
  },
  accent: {
    backgroundColor: Colors.accentTint,
    borderColor: Colors.accentDark,
    textColor: Colors.accentDark,
  },
  neutral: {
    backgroundColor: Colors.neutralAction.surface,
    borderColor: Colors.neutralAction.text,
    textColor: Colors.neutralAction.text,
  },
};

export type MetadataPillVariant = SemanticPillVariant;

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
  const tokens = SEMANTIC_PILL_TOKENS[variant];

  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[styles.pill, { backgroundColor: tokens.backgroundColor }, style]}
    >
      <Text
        testID={textTestID}
        textBreakStrategy="simple"
        style={[styles.pillText, { color: tokens.textColor }, textStyle]}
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
  pillText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    textAlign: "center",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
