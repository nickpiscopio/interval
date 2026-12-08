import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import {
  KeyboardScrollTarget,
  KeyboardViewportMode,
  useKeyboardViewport,
} from "../hooks/useKeyboardViewport";

export interface KeyboardViewportProps {
  children: React.ReactNode;
  /** "screen" (default) avoids Android double-adjustment; "modal" pads on both iOS and Android. */
  mode?: KeyboardViewportMode;
  /** Optional vertical offset subtracted from keyboardHeight when computing padding. */
  verticalOffset?: number;
  /** Extra breathing room (px) kept below a focused input when scrolling it into view. */
  extraScrollHeight?: number;
  /** Whether keyboard avoidance is enabled. Defaults to true. */
  enabled?: boolean;
  /** Optional scroll target scrolled automatically when the focused input sits behind the keyboard. */
  scrollTargetRef?: React.RefObject<KeyboardScrollTarget | null>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function KeyboardViewport({
  children,
  mode = "screen",
  verticalOffset = 0,
  extraScrollHeight,
  enabled = true,
  scrollTargetRef,
  style,
  testID,
}: KeyboardViewportProps) {
  const state = useKeyboardViewport({
    mode,
    verticalOffset,
    extraScrollHeight,
    enabled,
    scrollTargetRef,
  });

  const flattenedStyle = StyleSheet.flatten(style);
  const basePaddingBottom =
    typeof flattenedStyle?.paddingBottom === "number"
      ? flattenedStyle.paddingBottom
      : 0;

  const adjustedStyle: ViewStyle | null =
    state.bottomPadding > 0
      ? { paddingBottom: basePaddingBottom + state.bottomPadding }
      : null;

  return (
    <View testID={testID} style={[styles.container, style, adjustedStyle]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default KeyboardViewport;
