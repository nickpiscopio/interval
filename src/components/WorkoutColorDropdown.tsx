import React, { useCallback } from "react";
import {
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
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
const SWATCH_PRESS_SPRING = { damping: 18, stiffness: 340, mass: 0.55 };
const SWATCH_RELEASE_SPRING = { damping: 14, stiffness: 260, mass: 0.65 };
const SWATCH_HIT_SLOP = {
  top: Spacing.sm,
  bottom: Spacing.sm,
  left: Spacing.sm,
  right: Spacing.sm,
};
function createSwatchHitSlop(swatchSize: number) {
  const inset = (TOUCH_TARGET.icon - swatchSize) / 2;
  return {
    top: inset,
    bottom: inset,
    left: inset,
    right: inset,
  };
}

const ROW_SWATCH_SIZE = 28;
const ROW_NONE_SLASH_WIDTH = 24;
const ROW_CHECKMARK_SIZE = 16;
const COMPACT_ROW_NARROW_BREAKPOINT = 360;
const COMPACT_ROW_SWATCH_SIZE = 24;
const COMPACT_ROW_NONE_SLASH_WIDTH = 20;
const COMPACT_ROW_CHECKMARK_SIZE = 14;
const COMPACT_ROW_SWATCH_HIT_SLOP = createSwatchHitSlop(COMPACT_ROW_SWATCH_SIZE);
const COMPACT_ROW_NARROW_SWATCH_SIZE = 22;
const COMPACT_ROW_NARROW_NONE_SLASH_WIDTH = 19;
const COMPACT_ROW_NARROW_CHECKMARK_SIZE = 13;
const COMPACT_ROW_NARROW_SWATCH_HIT_SLOP = createSwatchHitSlop(
  COMPACT_ROW_NARROW_SWATCH_SIZE
);
const GRID_SWATCH_SIZE = 22;
const GRID_NONE_SLASH_WIDTH = 20;
const GRID_CHECKMARK_SIZE = 14;
const GRID_SWATCH_HIT_SLOP = createSwatchHitSlop(GRID_SWATCH_SIZE);

const AnimatedTouchableOpacity =
  Animated.createAnimatedComponent(TouchableOpacity);

export const WORKOUT_COLOR_ACCENT_WIDTH = 6;

export function getWorkoutColorAccentStyle(
  color?: string
): ViewStyle | undefined {
  return color
    ? { borderLeftWidth: WORKOUT_COLOR_ACCENT_WIDTH, borderLeftColor: color }
    : undefined;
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
  const pressScale = useSharedValue(1);

  const handlePressIn = useCallback(() => {
    pressScale.value = withSpring(SWATCH_PRESS_SCALE, SWATCH_PRESS_SPRING);
  }, [pressScale]);

  const handlePressOut = useCallback(() => {
    pressScale.value = withSpring(1, SWATCH_RELEASE_SPRING);
  }, [pressScale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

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

export type WorkoutColorPaletteLayout = "row" | "compactRow" | "grid";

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
  const { width: windowWidth } = useWindowDimensions();
  const normalizedColor = normalizeWorkoutColor(color);
  const isNoneSelected = normalizedColor === undefined;
  const isNarrowCompactRow =
    layout === "compactRow" && windowWidth < COMPACT_ROW_NARROW_BREAKPOINT;
  const { hitSlop, swatchSizeStyle, noneSlashSizeStyle, checkmarkSize } =
    isNarrowCompactRow
      ? COMPACT_ROW_NARROW_LAYOUT_CONFIG
      : PALETTE_LAYOUT_CONFIG[layout];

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

  if (layout === "grid") {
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
    minHeight: TOUCH_TARGET.min,
    justifyContent: "space-between",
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
  compactRowSwatchSize: {
    width: COMPACT_ROW_SWATCH_SIZE,
    height: COMPACT_ROW_SWATCH_SIZE,
  },
  compactRowNarrowSwatchSize: {
    width: COMPACT_ROW_NARROW_SWATCH_SIZE,
    height: COMPACT_ROW_NARROW_SWATCH_SIZE,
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
  compactRowNoneSlash: {
    width: COMPACT_ROW_NONE_SLASH_WIDTH,
  },
  compactRowNarrowNoneSlash: {
    width: COMPACT_ROW_NARROW_NONE_SLASH_WIDTH,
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

interface PaletteLayoutConfig {
  hitSlop: { top: number; bottom: number; left: number; right: number };
  swatchSizeStyle: ViewStyle;
  noneSlashSizeStyle: ViewStyle;
  checkmarkSize: number;
}

const COMPACT_ROW_NARROW_LAYOUT_CONFIG: PaletteLayoutConfig = {
  hitSlop: COMPACT_ROW_NARROW_SWATCH_HIT_SLOP,
  swatchSizeStyle: styles.compactRowNarrowSwatchSize,
  noneSlashSizeStyle: styles.compactRowNarrowNoneSlash,
  checkmarkSize: COMPACT_ROW_NARROW_CHECKMARK_SIZE,
};

const PALETTE_LAYOUT_CONFIG: Record<
  WorkoutColorPaletteLayout,
  PaletteLayoutConfig
> = {
  row: {
    hitSlop: SWATCH_HIT_SLOP,
    swatchSizeStyle: styles.rowSwatchSize,
    noneSlashSizeStyle: styles.rowNoneSlash,
    checkmarkSize: ROW_CHECKMARK_SIZE,
  },
  compactRow: {
    hitSlop: COMPACT_ROW_SWATCH_HIT_SLOP,
    swatchSizeStyle: styles.compactRowSwatchSize,
    noneSlashSizeStyle: styles.compactRowNoneSlash,
    checkmarkSize: COMPACT_ROW_CHECKMARK_SIZE,
  },
  grid: {
    hitSlop: GRID_SWATCH_HIT_SLOP,
    swatchSizeStyle: styles.gridSwatchSize,
    noneSlashSizeStyle: styles.gridNoneSlash,
    checkmarkSize: GRID_CHECKMARK_SIZE,
  },
};
