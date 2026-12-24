import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import Colors from "../constants/Colors";
import { RADIUS } from "../constants/Spacing";

export const RETURN_HIGHLIGHT_DURATION_MS = 1600;

export interface CardHighlightOverlayProps {
  token?: number;
  testID?: string;
}

export function CardHighlightOverlay({
  token = 0,
  testID = "card-highlight-overlay",
}: CardHighlightOverlayProps) {
  const pulseOpacity = useSharedValue(0);

  useEffect(() => {
    pulseOpacity.value = 0;
    pulseOpacity.value = withTiming(1, { duration: 220 });
    const dimTimer = setTimeout(() => {
      pulseOpacity.value = withTiming(0.45, { duration: 240 });
    }, 260);
    const peakTimer = setTimeout(() => {
      pulseOpacity.value = withTiming(1, { duration: 220 });
    }, 520);
    const fadeOutTimer = setTimeout(() => {
      pulseOpacity.value = withTiming(0, { duration: 620 });
    }, 820);

    return () => {
      clearTimeout(dimTimer);
      clearTimeout(peakTimer);
      clearTimeout(fadeOutTimer);
      cancelAnimation(pulseOpacity);
    };
  }, [pulseOpacity, token]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
  }));

  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      style={[styles.overlay, animatedStyle]}
    >
      <View style={styles.tintFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: Colors.primary,
    zIndex: 2,
    overflow: "hidden",
  },
  tintFill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.primary,
    opacity: 0.08,
  },
});
