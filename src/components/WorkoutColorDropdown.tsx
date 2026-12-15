import React, { useCallback, useEffect, useRef } from "react";
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import {
  INTERVAL_COLOR_PALETTE,
  normalizeWorkoutColor,
} from "../model/Interval";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";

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
const ROW_SWATCH_SIZE = 28;
const ROW_NONE_SLASH_WIDTH = 24;
const ROW_CHECKMARK_SIZE = 16;
const GRID_SWATCH_SIZE = 22;
const GRID_NONE_SLASH_WIDTH = 20;
const GRID_CHECKMARK_SIZE = 14;
const GRID_SWATCH_HIT_SLOP_INSET = (TOUCH_TARGET.icon - GRID_SWATCH_SIZE) / 2;
const GRID_SWATCH_HIT_SLOP = {
  top: GRID_SWATCH_HIT_SLOP_INSET,
  bottom: GRID_SWATCH_HIT_SLOP_INSET,
  left: GRID_SWATCH_HIT_SLOP_INSET,
  right: GRID_SWATCH_HIT_SLOP_INSET,
};

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

interface SpringConfig {
  damping: number;
  stiffness: number;
  mass: number;
}

interface UseSpringPressStateOptions {
  active: boolean;
  pressScaleTarget: number;
  pressSpring: SpringConfig;
  releaseSpring: SpringConfig;
  stateSpring: SpringConfig;
}

function useSpringPressState({
  active,
  pressScaleTarget,
  pressSpring,
  releaseSpring,
  stateSpring,
}: UseSpringPressStateOptions) {
  const pressScale = useSharedValue(1);
  const stateProgress = useSharedValue(active ? 1 : 0);
  const lastStateTargetRef = useRef<0 | 1>(active ? 1 : 0);

  const animateState = useCallback(
    (target: 0 | 1) => {
      if (lastStateTargetRef.current !== target) {
        lastStateTargetRef.current = target;
        stateProgress.value = withSpring(target, stateSpring);
      }
    },
    [stateProgress, stateSpring]
  );

  useEffect(() => {
    animateState(active ? 1 : 0);
  }, [active, animateState]);

  const handlePressIn = useCallback(() => {
    pressScale.value = withSpring(pressScaleTarget, pressSpring);
  }, [pressScale, pressScaleTarget, pressSpring]);

  const handlePressOut = useCallback(() => {
    pressScale.value = withSpring(1, releaseSpring);
  }, [pressScale, releaseSpring]);

  return {
    pressScale,
    stateProgress,
    handlePressIn,
    handlePressOut,
  };
}

export function getWorkoutColorAccentStyle(
  color?: string
): ViewStyle | undefined {
  return color ? { borderLeftWidth: 6, borderLeftColor: color } : undefined;
}

export interface CollapsedWorkoutColorDotProps {
  color?: string;
  testID?: string;
}

export function CollapsedWorkoutColorDot({
  color,
  testID,
}: CollapsedWorkoutColorDotProps) {
  const normalizedColor = normalizeWorkoutColor(color);
  if (!normalizedColor) {
    return null;
  }
  return (
    <View
      testID={testID}
      accessibilityLabel={t("accessibility.workoutColorTriggerSelected", {
        color: normalizedColor,
      })}
      style={[styles.collapsedColorDot, { backgroundColor: normalizedColor }]}
    />
  );
}

interface AnimatedSwatchOptionProps {
  testID: string;
  accessibilityLabel: string;
  isSelected: boolean;
  onPress: () => void;
  hitSlop?: { top: number; bottom: number; left: number; right: number };
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

function AnimatedSwatchOption({
  testID,
  accessibilityLabel,
  isSelected,
  onPress,
  hitSlop = SWATCH_HIT_SLOP,
  style,
  children,
}: AnimatedSwatchOptionProps) {
  const {
    pressScale,
    stateProgress: selectionProgress,
    handlePressIn,
    handlePressOut,
  } = useSpringPressState({
    active: isSelected,
    pressScaleTarget: SWATCH_PRESS_SCALE,
    pressSpring: SWATCH_PRESS_SPRING,
    releaseSpring: SWATCH_RELEASE_SPRING,
    stateSpring: SWATCH_SELECTION_SPRING,
  });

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
      hitSlop={hitSlop}
      activeOpacity={0.85}
    >
      {children}
    </AnimatedTouchableOpacity>
  );
}

export type WorkoutColorPaletteLayout = "row" | "grid";

export interface WorkoutColorPaletteProps {
  color?: string;
  onSelect: (color: string | undefined) => void;
  layout?: WorkoutColorPaletteLayout;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function WorkoutColorPalette({
  color,
  onSelect,
  layout = "row",
  testID = "workout-color-palette",
  style,
}: WorkoutColorPaletteProps) {
  const normalizedColor = normalizeWorkoutColor(color);
  const isNoneSelected = normalizedColor === undefined;
  const isGrid = layout === "grid";

  const hitSlop = isGrid ? GRID_SWATCH_HIT_SLOP : SWATCH_HIT_SLOP;
  const swatchSizeStyle = isGrid ? styles.gridSwatchSize : styles.rowSwatchSize;
  const noneSlashSizeStyle = isGrid
    ? styles.gridNoneSlash
    : styles.rowNoneSlash;
  const checkmarkSize = isGrid ? GRID_CHECKMARK_SIZE : ROW_CHECKMARK_SIZE;

  const renderNoneOption = () => (
    <AnimatedSwatchOption
      key="none"
      testID="workout-color-option-none"
      accessibilityLabel={t("accessibility.workoutColorNoneOption")}
      isSelected={isNoneSelected}
      onPress={() => onSelect(undefined)}
      hitSlop={hitSlop}
      style={[
        styles.inlineNoneSwatch,
        swatchSizeStyle,
        isNoneSelected && styles.noneSwatchOptionSelected,
      ]}
    >
      <View
        style={[
          styles.inlineNoneSlash,
          noneSlashSizeStyle,
          isNoneSelected && styles.optionNoneSlashSelected,
        ]}
      />
    </AnimatedSwatchOption>
  );

  const renderColorOption = (paletteColor: string) => {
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
        hitSlop={hitSlop}
        style={[
          styles.inlineColorSwatch,
          swatchSizeStyle,
          { backgroundColor: paletteColor },
        ]}
      >
        {isSelected && (
          <Ionicons
            name="checkmark"
            size={checkmarkSize}
            color={Colors.white}
            testID="icon-checkmark"
          />
        )}
      </AnimatedSwatchOption>
    );
  };

  if (isGrid) {
    const firstRowColors = INTERVAL_COLOR_PALETTE.slice(0, 3);
    const secondRowColors = INTERVAL_COLOR_PALETTE.slice(3);
    return (
      <View testID={testID} style={[styles.paletteGrid, style]}>
        <View
          testID="workout-color-palette-row-0"
          style={styles.paletteGridRow}
        >
          {renderNoneOption()}
          {firstRowColors.map(renderColorOption)}
        </View>
        <View
          testID="workout-color-palette-row-1"
          style={styles.paletteGridRow}
        >
          {secondRowColors.map(renderColorOption)}
        </View>
      </View>
    );
  }

  return (
    <View testID={testID} style={[styles.paletteRow, style]}>
      {renderNoneOption()}
      {INTERVAL_COLOR_PALETTE.map(renderColorOption)}
    </View>
  );
}

const styles = StyleSheet.create({
  collapsedColorDot: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.full,
  },
  noneSwatchOptionSelected: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  optionNoneSlashSelected: {
    backgroundColor: Colors.primary,
  },
  paletteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  paletteGrid: {
    gap: Spacing.xs,
  },
  paletteGridRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowSwatchSize: {
    width: ROW_SWATCH_SIZE,
    height: ROW_SWATCH_SIZE,
  },
  gridSwatchSize: {
    width: GRID_SWATCH_SIZE,
    height: GRID_SWATCH_SIZE,
  },
  inlineNoneSwatch: {
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: Colors.textScale.muted,
    backgroundColor: Colors.surface.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  inlineNoneSlash: {
    height: 1.5,
    backgroundColor: Colors.textScale.muted,
    transform: [{ rotate: "-45deg" }],
  },
  rowNoneSlash: {
    width: ROW_NONE_SLASH_WIDTH,
  },
  gridNoneSlash: {
    width: GRID_NONE_SLASH_WIDTH,
  },
  inlineColorSwatch: {
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
