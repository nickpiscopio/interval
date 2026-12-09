import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Colors from "../constants/Colors";
import { SCROLL_SHADOW_HEIGHT } from "../constants/Spacing";

export type ScrollShadowEdge = "top" | "bottom";

export interface ScrollShadowProps {
  /** Which edge of the scroll viewport the shadow sits on. */
  edge: ScrollShadowEdge;
  /** Whether the shadow is currently visible. Returns null when false. */
  visible: boolean;
  /** Optional offset in pixels from the specified edge (e.g. headerHeight). */
  offset?: number;
  /** Optional style overrides applied after the default shadow positioning. */
  style?: StyleProp<ViewStyle>;
  /** Optional testID passed through to the indicator overlay. */
  testID?: string;
}

export function ScrollShadow({
  edge,
  visible,
  offset = 0,
  style,
  testID,
}: ScrollShadowProps) {
  if (!visible) {
    return null;
  }

  if (edge === "bottom") {
    return (
      <View
        testID={testID}
        pointerEvents="none"
        style={[styles.bottomDivider, { bottom: offset }, style]}
      />
    );
  }

  return (
    <LinearGradient
      testID={testID}
      colors={Colors.scrollShadowTop}
      style={[styles.shadow, { top: offset }, style]}
      pointerEvents="none"
    />
  );
}

const styles = StyleSheet.create({
  shadow: {
    position: "absolute",
    left: 0,
    right: 0,
    height: SCROLL_SHADOW_HEIGHT,
    zIndex: 9,
  },
  bottomDivider: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: Colors.borderDefault,
    zIndex: 9,
  },
});

export default ScrollShadow;
