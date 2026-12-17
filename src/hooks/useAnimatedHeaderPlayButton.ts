import { useCallback } from "react";
import { LayoutChangeEvent, StyleSheet } from "react-native";
import {
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

import Colors from "../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";

export const COMPACT_PLAY_BUTTON_SIZE = 36;
export const COMPACT_PLAY_SCALE = COMPACT_PLAY_BUTTON_SIZE / TOUCH_TARGET.icon;
export const KEBAB_OPTICAL_BLEED = Spacing.sm + Spacing.xxs;
export const KEBAB_OCCUPIED_WIDTH = TOUCH_TARGET.icon - KEBAB_OPTICAL_BLEED;

export interface UseAnimatedHeaderPlayButtonOptions {
  collapseProgress: SharedValue<number>;
  bottomRowHeight: SharedValue<number>;
  isHeaderCollapsed: boolean;
  isEditMode: boolean;
  defaultBottomRowHeight: number;
  expandedTopPadding: number;
  collapsedTopPadding: number;
}

export function useAnimatedHeaderPlayButton({
  collapseProgress,
  bottomRowHeight,
  isHeaderCollapsed,
  isEditMode,
  defaultBottomRowHeight,
  expandedTopPadding,
  collapsedTopPadding,
}: UseAnimatedHeaderPlayButtonOptions) {
  const expandedRow1Height = useSharedValue<number>(TOUCH_TARGET.min);
  const collapsedRow1Height = useSharedValue<number>(TOUCH_TARGET.icon);

  const handleHeaderRow1Layout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent?.layout?.height;
      if (!Number.isFinite(height) || height <= 0) return;
      if (isHeaderCollapsed) {
        collapsedRow1Height.value = height;
      } else {
        expandedRow1Height.value = height;
      }
    },
    [collapsedRow1Height, expandedRow1Height, isHeaderCollapsed]
  );

  const compactPlaySlotAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    return {
      width: COMPACT_PLAY_BUTTON_SIZE * p,
      marginLeft: -Spacing.sm * (1 - p),
    };
  });

  const playButtonAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const scale = 1 + (COMPACT_PLAY_SCALE - 1) * p;
    const halfSizeDiff = (TOUCH_TARGET.icon - COMPACT_PLAY_BUTTON_SIZE) / 2;
    const collapsedTranslateX = isEditMode
      ? -(KEBAB_OCCUPIED_WIDTH + Spacing.sm) + halfSizeDiff
      : halfSizeDiff;
    const translateX = p === 0 ? 0 : collapsedTranslateX * p;

    const row2Height =
      bottomRowHeight.value > 0
        ? bottomRowHeight.value
        : defaultBottomRowHeight;
    const expandedCenterY =
      expandedTopPadding +
      expandedRow1Height.value +
      Spacing.md +
      row2Height / 2;
    const collapsedCenterY =
      collapsedTopPadding + collapsedRow1Height.value / 2;
    const expandedTranslateY = expandedCenterY - TOUCH_TARGET.icon / 2;
    const collapsedTranslateY = collapsedCenterY - TOUCH_TARGET.icon / 2;
    const translateY =
      expandedTranslateY + (collapsedTranslateY - expandedTranslateY) * p;

    return {
      transform: [{ translateX }, { translateY }, { scale }],
    };
  }, [
    bottomRowHeight,
    collapsedRow1Height,
    collapsedTopPadding,
    defaultBottomRowHeight,
    expandedRow1Height,
    expandedTopPadding,
    isEditMode,
  ]);

  return {
    handleHeaderRow1Layout,
    compactPlaySlotAnimatedStyle,
    playButtonAnimatedStyle,
  };
}

export const animatedHeaderPlayButtonStyles = StyleSheet.create({
  expandedHeaderSecondRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  expandedHeaderSecondRowContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "stretch",
    gap: Spacing.sm,
  },
  headerPlayDivider: {
    width: 1,
    alignSelf: "stretch",
    backgroundColor: Colors.borderDefault,
  },
  expandedPlaySlot: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignSelf: "center",
  },
  compactPlaySlot: {
    height: COMPACT_PLAY_BUTTON_SIZE,
  },
  floatingPlayButtonContainer: {
    position: "absolute",
    top: 0,
    right: Spacing.screen,
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    zIndex: 2,
  },
  startIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
});
