import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  INTERVAL_COLOR_PALETTE,
  normalizeWorkoutColor,
} from "../model/Interval";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import Spacing, { COMPACT_CONTROL, RADIUS } from "../constants/Spacing";

const TRIGGER_SWATCH_SIZE = 28;
const TRIGGER_RING_BORDER = 2;
const TRIGGER_RING_GAP = 2;
const TRIGGER_RING_SIZE =
  TRIGGER_SWATCH_SIZE + (TRIGGER_RING_BORDER + TRIGGER_RING_GAP) * 2;

const TRIGGER_PRESS_SCALE = 0.9;
const TRIGGER_OPEN_SCALE = 1.04;
const TRIGGER_PRESS_SPRING = { damping: 18, stiffness: 320, mass: 0.6 };
const TRIGGER_RELEASE_SPRING = { damping: 14, stiffness: 260, mass: 0.7 };
const TRIGGER_RING_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

const TRAY_OPEN_DURATION_MS = 200;
const TRAY_CLOSE_DURATION_MS = 160;
const TRAY_EXPANDED_MAX_HEIGHT = 72;
const TRAY_COLLAPSED_TRANSLATE_Y = -8;

const SWATCH_PRESS_SCALE = 0.86;
const SWATCH_SELECTED_SCALE = 1.06;
const SWATCH_PRESS_SPRING = { damping: 18, stiffness: 340, mass: 0.55 };
const SWATCH_RELEASE_SPRING = { damping: 14, stiffness: 260, mass: 0.65 };
const SWATCH_SELECTION_SPRING = { damping: 16, stiffness: 280, mass: 0.65 };
const SWATCH_HIT_SLOP = {
  top: Spacing.sm,
  bottom: Spacing.sm,
  left: Spacing.sm,
  right: Spacing.sm,
};

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

export function getWorkoutColorAccentStyle(
  color?: string
): ViewStyle | undefined {
  return color ? { borderLeftWidth: 6, borderLeftColor: color } : undefined;
}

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

  const pressScale = useSharedValue(1);
  const ringProgress = useSharedValue(isOpen ? 1 : 0);
  const lastSpringTargetRef = useRef(isOpen ? 1 : 0);

  useEffect(() => {
    const target = isOpen ? 1 : 0;
    if (lastSpringTargetRef.current !== target) {
      lastSpringTargetRef.current = target;
      ringProgress.value = withSpring(target, TRIGGER_RING_SPRING);
    }
  }, [isOpen, ringProgress]);

  const handlePressIn = useCallback(() => {
    pressScale.value = withSpring(TRIGGER_PRESS_SCALE, TRIGGER_PRESS_SPRING);
  }, [pressScale]);

  const handlePressOut = useCallback(() => {
    pressScale.value = withSpring(1, TRIGGER_RELEASE_SPRING);
  }, [pressScale]);

  const handlePress = useCallback(() => {
    const nextTarget = isOpen ? 0 : 1;
    lastSpringTargetRef.current = nextTarget;
    ringProgress.value = withSpring(nextTarget, TRIGGER_RING_SPRING);
    onToggle();
  }, [isOpen, onToggle, ringProgress]);

  const ringAnimatedStyle = useAnimatedStyle(() => {
    const clamped = Math.max(0, Math.min(1, ringProgress.value));
    const openScale = 1 + (TRIGGER_OPEN_SCALE - 1) * clamped;
    return {
      borderColor: interpolateColor(
        clamped,
        [0, 1],
        [Colors.transparent, Colors.primary]
      ),
      transform: [{ scale: pressScale.value * openScale }],
    };
  });

  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={t("accessibility.workoutColorTriggerHint")}
      accessibilityState={{ expanded: isOpen }}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={COMPACT_CONTROL.chip.hitSlop}
      style={[styles.trigger, style]}
      activeOpacity={0.85}
    >
      <Animated.View
        testID="workout-color-trigger-ring"
        style={[styles.triggerRing, ringAnimatedStyle]}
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
      </Animated.View>
    </TouchableOpacity>
  );
}

interface AnimatedSwatchOptionProps {
  testID: string;
  accessibilityLabel: string;
  isSelected: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

function AnimatedSwatchOption({
  testID,
  accessibilityLabel,
  isSelected,
  onPress,
  style,
  children,
}: AnimatedSwatchOptionProps) {
  const pressScale = useSharedValue(1);
  const selectionProgress = useSharedValue(isSelected ? 1 : 0);

  useEffect(() => {
    selectionProgress.value = withSpring(
      isSelected ? 1 : 0,
      SWATCH_SELECTION_SPRING
    );
  }, [isSelected, selectionProgress]);

  const handlePressIn = useCallback(() => {
    pressScale.value = withSpring(SWATCH_PRESS_SCALE, SWATCH_PRESS_SPRING);
  }, [pressScale]);

  const handlePressOut = useCallback(() => {
    pressScale.value = withSpring(1, SWATCH_RELEASE_SPRING);
  }, [pressScale]);

  const animatedStyle = useAnimatedStyle(() => {
    const clamped = Math.max(0, Math.min(1, selectionProgress.value));
    const selectedScale = 1 + (SWATCH_SELECTED_SCALE - 1) * clamped;
    return {
      transform: [{ scale: pressScale.value * selectedScale }],
    };
  });

  return (
    <AnimatedTouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, animatedStyle]}
      hitSlop={SWATCH_HIT_SLOP}
      activeOpacity={0.85}
    >
      {children}
    </AnimatedTouchableOpacity>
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
  const [shouldRender, setShouldRender] = useState(isOpen);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const isMountedRef = useRef(isOpen);
  const trayProgress = useSharedValue(isOpen ? 1 : 0);

  const handleCloseComplete = useCallback(() => {
    if (!isOpenRef.current) {
      isMountedRef.current = false;
      setShouldRender(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      isMountedRef.current = true;
      setShouldRender(true);
      trayProgress.value = withTiming(1, {
        duration: TRAY_OPEN_DURATION_MS,
      });
    } else if (isMountedRef.current) {
      trayProgress.value = withTiming(
        0,
        { duration: TRAY_CLOSE_DURATION_MS },
        (finished) => {
          "worklet";
          if (finished) {
            runOnJS(handleCloseComplete)();
          }
        }
      );
    }
  }, [isOpen, trayProgress, handleCloseComplete]);

  const trayAnimatedStyle = useAnimatedStyle(() => {
    const clamped = Math.max(0, Math.min(1, trayProgress.value));
    const translateY =
      clamped >= 1 ? 0 : (1 - clamped) * TRAY_COLLAPSED_TRANSLATE_Y;
    return {
      maxHeight: TRAY_EXPANDED_MAX_HEIGHT * clamped,
      opacity: clamped,
      marginTop: Spacing.sm * clamped,
      transform: [{ translateY }],
    };
  });

  if (!isOpen && !shouldRender) {
    return null;
  }

  const normalizedColor = normalizeWorkoutColor(color);
  const isNoneSelected = normalizedColor === undefined;

  return (
    <Animated.View
      testID={testID}
      pointerEvents={isOpen ? "auto" : "none"}
      style={[styles.trayAnimatedContainer, trayAnimatedStyle, style]}
    >
      <View style={styles.tray}>
        <View style={styles.swatchRow}>
          <AnimatedSwatchOption
            testID="workout-color-option-none"
            accessibilityLabel={t("accessibility.workoutColorNoneOption")}
            isSelected={isNoneSelected}
            onPress={() => onSelect(undefined)}
            style={[
              styles.noneSwatchOption,
              isNoneSelected && styles.noneSwatchOptionSelected,
            ]}
          >
            <View
              style={[
                styles.optionNoneSlash,
                isNoneSelected && styles.optionNoneSlashSelected,
              ]}
            />
          </AnimatedSwatchOption>

          {INTERVAL_COLOR_PALETTE.map((paletteColor) => {
            const isSelected = normalizedColor === paletteColor;
            return (
              <AnimatedSwatchOption
                key={paletteColor}
                testID={`workout-color-option-${paletteColor}`}
                accessibilityLabel={t("accessibility.workoutColorOption", {
                  color: paletteColor,
                })}
                isSelected={isSelected}
                onPress={() => onSelect(paletteColor)}
                style={[
                  styles.colorSwatchOption,
                  { backgroundColor: paletteColor },
                ]}
              >
                {isSelected && (
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={Colors.white}
                    testID="icon-checkmark"
                  />
                )}
              </AnimatedSwatchOption>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: TRIGGER_RING_SIZE,
    height: TRIGGER_RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  triggerRing: {
    width: TRIGGER_RING_SIZE,
    height: TRIGGER_RING_SIZE,
    borderRadius: RADIUS.full,
    borderWidth: TRIGGER_RING_BORDER,
    borderColor: Colors.transparent,
    padding: TRIGGER_RING_GAP,
    alignItems: "center",
    justifyContent: "center",
  },
  triggerSwatch: {
    width: TRIGGER_SWATCH_SIZE,
    height: TRIGGER_SWATCH_SIZE,
    borderRadius: RADIUS.full,
  },
  triggerNoneCircle: {
    width: TRIGGER_SWATCH_SIZE,
    height: TRIGGER_SWATCH_SIZE,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: Colors.textScale.muted,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  triggerNoneSlash: {
    width: 26,
    height: 1.5,
    backgroundColor: Colors.textScale.muted,
    transform: [{ rotate: "-45deg" }],
  },
  trayAnimatedContainer: {
    overflow: "hidden",
  },
  tray: {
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
    borderRadius: RADIUS.full,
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
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
