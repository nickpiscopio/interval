import React, { useState } from "react";
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  INTERVAL_COLOR_PALETTE,
  normalizeWorkoutColor,
} from "../model/Interval";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";

export interface WorkoutColorTriggerProps {
  color?: string;
  isOpen: boolean;
  onToggle: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function WorkoutColorTrigger({
  color,
  isOpen,
  onToggle,
  testID = "workout-color-trigger",
  style,
}: WorkoutColorTriggerProps) {
  const normalizedColor = normalizeWorkoutColor(color);
  const accessibilityLabel = normalizedColor
    ? t("accessibility.workoutColorTriggerSelected", { color: normalizedColor })
    : t("accessibility.workoutColorTriggerNone");

  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={t("accessibility.workoutColorTriggerHint")}
      accessibilityState={{ expanded: isOpen }}
      onPress={onToggle}
      style={[styles.trigger, style]}
      activeOpacity={0.75}
    >
      {normalizedColor ? (
        <View
          testID="workout-color-trigger-swatch"
          style={[styles.triggerSwatch, { backgroundColor: normalizedColor }]}
        />
      ) : (
        <View
          testID="workout-color-trigger-none"
          style={styles.triggerNoneCircle}
        >
          <View style={styles.triggerNoneSlash} />
        </View>
      )}
      <Ionicons
        name={isOpen ? "chevron-up" : "chevron-down"}
        size={14}
        color={Colors.textScale.secondary}
      />
    </TouchableOpacity>
  );
}

export interface WorkoutColorTrayProps {
  color?: string;
  isOpen: boolean;
  onSelect: (color: string | undefined) => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function WorkoutColorTray({
  color,
  isOpen,
  onSelect,
  testID = "workout-color-tray",
  style,
}: WorkoutColorTrayProps) {
  if (!isOpen) {
    return null;
  }

  const normalizedColor = normalizeWorkoutColor(color);
  const isNoneSelected = normalizedColor === undefined;

  return (
    <View testID={testID} style={[styles.tray, style]}>
      <View style={styles.swatchRow}>
        <TouchableOpacity
          testID="workout-color-option-none"
          accessibilityRole="button"
          accessibilityLabel={t("accessibility.workoutColorNoneOption")}
          accessibilityState={{ selected: isNoneSelected }}
          onPress={() => onSelect(undefined)}
          style={[
            styles.noneSwatchOption,
            isNoneSelected && styles.noneSwatchOptionSelected,
          ]}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.optionNoneSlash,
              isNoneSelected && styles.optionNoneSlashSelected,
            ]}
          />
        </TouchableOpacity>

        {INTERVAL_COLOR_PALETTE.map((paletteColor) => {
          const isSelected = normalizedColor === paletteColor;
          return (
            <TouchableOpacity
              key={paletteColor}
              testID={`workout-color-option-${paletteColor}`}
              accessibilityRole="button"
              accessibilityLabel={t("accessibility.workoutColorOption", {
                color: paletteColor,
              })}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(paletteColor)}
              style={[
                styles.colorSwatchOption,
                { backgroundColor: paletteColor },
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              activeOpacity={0.8}
            >
              {isSelected && (
                <Ionicons
                  name="checkmark"
                  size={18}
                  color={Colors.white}
                  testID="icon-checkmark"
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export interface WorkoutColorDropdownProps {
  color?: string;
  onChangeColor: (color: string | undefined) => void;
  triggerTestID?: string;
  trayTestID?: string;
  triggerStyle?: StyleProp<ViewStyle>;
  trayStyle?: StyleProp<ViewStyle>;
}

export function WorkoutColorDropdown({
  color,
  onChangeColor,
  triggerTestID,
  trayTestID,
  triggerStyle,
  trayStyle,
}: WorkoutColorDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View>
      <WorkoutColorTrigger
        color={color}
        isOpen={isOpen}
        onToggle={() => setIsOpen((prev) => !prev)}
        testID={triggerTestID}
        style={triggerStyle}
      />
      <WorkoutColorTray
        color={color}
        isOpen={isOpen}
        onSelect={(nextColor) => {
          onChangeColor(nextColor);
          setIsOpen(false);
        }}
        testID={trayTestID}
        style={trayStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    height: TOUCH_TARGET.icon,
    minWidth: TOUCH_TARGET.icon + 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.screen,
  },
  triggerSwatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  triggerNoneCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.textScale.muted,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  triggerNoneSlash: {
    width: 18,
    height: 1.5,
    backgroundColor: Colors.textScale.muted,
    transform: [{ rotate: "-45deg" }],
  },
  tray: {
    marginTop: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.screen,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
  },
  swatchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.xs,
  },
  noneSwatchOption: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.textScale.muted,
    backgroundColor: Colors.surface.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  noneSwatchOptionSelected: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  optionNoneSlash: {
    width: 28,
    height: 1.5,
    backgroundColor: Colors.textScale.muted,
    transform: [{ rotate: "-45deg" }],
  },
  optionNoneSlashSelected: {
    backgroundColor: Colors.primary,
  },
  colorSwatchOption: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default WorkoutColorDropdown;
