import React from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Text,
  StyleProp,
  ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { COMPACT_CONTROL, RADIUS, SHADOWS } from "../constants/Spacing";

export type PrimaryButtonVariant = "primary" | "ai";
export type PrimaryButtonSize = "default" | "compact";

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  variant?: PrimaryButtonVariant;
  size?: PrimaryButtonSize;
  icon?: React.ReactNode;
  disabled?: boolean;
  styles?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function PrimaryButton({
  title,
  onPress,
  variant = "primary",
  size = "default",
  icon,
  disabled = false,
  styles,
  style,
  testID,
  accessibilityLabel,
  accessibilityHint,
}: PrimaryButtonProps) {
  const isCompact = size === "compact";
  function onPressHandler() {
    onPress();
  }

  function getPrimaryColor(isPressed: boolean): string {
    return isPressed ? Colors.primaryDark : Colors.primary;
  }

  function getShadowStyles(isPressed: boolean): ViewStyle[] {
    if (variant === "ai") {
      return isPressed
        ? [componentStyles.pressedShadowProp, componentStyles.pressedElevation]
        : [componentStyles.aiShadowProp];
    }
    return isPressed
      ? [componentStyles.pressedShadowProp, componentStyles.pressedElevation]
      : [componentStyles.shadowProp, componentStyles.elevation];
  }

  const labelContent = (
    <>
      {icon ? <View style={componentStyles.iconContainer}>{icon}</View> : null}
      <Text style={componentStyles.buttonText}>{title}</Text>
    </>
  );

  return (
    <View style={[styles, style]}>
      <Pressable
        testID={testID}
        disabled={disabled}
        hitSlop={isCompact ? COMPACT_CONTROL.button.hitSlop : undefined}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        onPress={onPressHandler}
      >
        {({ pressed }) =>
          variant === "ai" ? (
            <View
              style={[
                componentStyles.aiWrapper,
                getShadowStyles(pressed),
                disabled && componentStyles.disabled,
              ]}
            >
              <LinearGradient
                testID="primary-button-surface"
                colors={Colors.aiGradient}
                start={Colors.aiGradientCoordinates.start}
                end={Colors.aiGradientCoordinates.end}
                style={[
                  componentStyles.button,
                  isCompact && componentStyles.buttonCompact,
                  pressed && componentStyles.aiPressed,
                ]}
              >
                {labelContent}
              </LinearGradient>
            </View>
          ) : (
            <View
              testID="primary-button-surface"
              style={[
                componentStyles.button,
                isCompact && componentStyles.buttonCompact,
                { backgroundColor: getPrimaryColor(pressed) },
                getShadowStyles(pressed),
                disabled && componentStyles.disabled,
              ]}
            >
              {labelContent}
            </View>
          )
        }
      </Pressable>
    </View>
  );
}

const componentStyles = StyleSheet.create({
  aiWrapper: {
    borderRadius: RADIUS.md,
    overflow: "hidden",
  },
  aiPressed: {
    opacity: 0.9,
  },
  button: {
    flexDirection: "row",
    paddingHorizontal: Spacing.button.horizontal,
    paddingVertical: Spacing.button.vertical,
    minHeight: Spacing.touchTarget.cta,
    borderRadius: RADIUS.md,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.sm,
  },
  buttonCompact: {
    minHeight: COMPACT_CONTROL.button.minHeight,
    paddingVertical: COMPACT_CONTROL.button.paddingVertical,
    paddingHorizontal: COMPACT_CONTROL.button.paddingHorizontal,
  },
  iconContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    color: Colors.white,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    fontSize: FontSize.button.title,
    lineHeight: FontSize.lineHeight.sm,
    textAlign: "center",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  disabled: {
    opacity: 0.5,
  },
  shadowProp: {
    ...SHADOWS.card,
  },
  aiShadowProp: {
    ...SHADOWS.fab,
  },
  pressedShadowProp: {
    ...SHADOWS.floating,
  },
  elevation: {
    elevation: 3,
  },
  pressedElevation: {
    elevation: 5,
  },
});
