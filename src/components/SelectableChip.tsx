import React from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";

import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { COMPACT_CONTROL, RADIUS } from "../constants/Spacing";

export interface SelectableChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityRole?: "button" | "checkbox";
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function SelectableChip({
  label,
  selected,
  onPress,
  disabled = false,
  icon,
  style,
  testID,
  accessibilityRole = "button",
  accessibilityLabel,
  accessibilityHint,
}: SelectableChipProps) {
  return (
    <TouchableOpacity
      testID={testID}
      disabled={disabled}
      activeOpacity={0.75}
      hitSlop={COMPACT_CONTROL.chip.hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={
        accessibilityRole === "checkbox"
          ? { checked: selected, selected, disabled }
          : { selected, disabled }
      }
      onPress={onPress}
      style={[
        styles.chip,
        selected && styles.chipSelected,
        disabled && styles.chipDisabled,
        style,
      ]}
    >
      {icon ? <View style={styles.iconContainer}>{icon}</View> : null}
      <Text
        textBreakStrategy="simple"
        style={[styles.label, selected && styles.labelSelected]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    minHeight: COMPACT_CONTROL.chip.minHeight,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface.card,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.xs,
    flexShrink: 0,
  },
  chipSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  chipDisabled: {
    opacity: 0.5,
  },
  iconContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  label: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    fontWeight: "700",
    color: Colors.textScale.primary,
    textAlign: "center",
    flexShrink: 0,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  labelSelected: {
    color: Colors.primary,
  },
});
