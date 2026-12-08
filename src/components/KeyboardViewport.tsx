import React, { createContext, useContext, useMemo } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import {
  KeyboardScrollTarget,
  KeyboardViewportMode,
  useKeyboardViewport,
} from "../hooks/useKeyboardViewport";

export interface KeyboardViewportContextValue {
  keyboardHeight: number;
  keyboardTopY: number;
  isKeyboardVisible: boolean;
  bottomPadding: number;
  scrollToFocusedInput: (overrideKeyboardTopY?: number) => void;
}

const DEFAULT_CONTEXT: KeyboardViewportContextValue = {
  keyboardHeight: 0,
  keyboardTopY: 0,
  isKeyboardVisible: false,
  bottomPadding: 0,
  scrollToFocusedInput: () => {},
};

const KeyboardViewportContext =
  createContext<KeyboardViewportContextValue>(DEFAULT_CONTEXT);

export function useKeyboardViewportContext(): KeyboardViewportContextValue {
  return useContext(KeyboardViewportContext);
}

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

  const contextValue = useMemo<KeyboardViewportContextValue>(
    () => ({
      keyboardHeight: state.keyboardHeight,
      keyboardTopY: state.keyboardTopY,
      isKeyboardVisible: state.isKeyboardVisible,
      bottomPadding: state.bottomPadding,
      scrollToFocusedInput: state.scrollToFocusedInput,
    }),
    [
      state.keyboardHeight,
      state.keyboardTopY,
      state.isKeyboardVisible,
      state.bottomPadding,
      state.scrollToFocusedInput,
    ]
  );

  return (
    <KeyboardViewportContext.Provider value={contextValue}>
      <View testID={testID} style={[styles.container, style, adjustedStyle]}>
        {children}
      </View>
    </KeyboardViewportContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default KeyboardViewport;
