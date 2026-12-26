import React, { createContext, forwardRef, useCallback, useContext } from "react";
import {
  Platform,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import {
  KeyboardScrollTarget,
  KeyboardViewportMode,
  useKeyboardViewport,
} from "../hooks/useKeyboardViewport";
import { useRootKeyboardViewport } from "./RootKeyboardViewport";

const noop = () => {};

const KeyboardViewportFocusContext = createContext<() => void>(noop);

export function useKeyboardViewportFocus(): () => void {
  return useContext(KeyboardViewportFocusContext);
}

export const KeyboardViewportTextInput = forwardRef<
  React.ComponentRef<typeof TextInput>,
  TextInputProps
>(
  function KeyboardViewportTextInput({ onFocus, style, ...props }, ref) {
    const notifyInputFocus = useKeyboardViewportFocus();
    const handleFocus = useCallback(
      (event: Parameters<NonNullable<TextInputProps["onFocus"]>>[0]) => {
        notifyInputFocus();
        onFocus?.(event);
      },
      [notifyInputFocus, onFocus]
    );

    return (
      <TextInput
        ref={ref}
        {...props}
        style={[VERTICAL_CENTER_TEXT_STYLE, style]}
        onFocus={handleFocus}
      />
    );
  }
);

export interface KeyboardViewportProps {
  children: React.ReactNode;
  /** "screen" (default) applies keyboard clearance on iOS and Android; "modal" pads centered modals. */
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
  const insets = useSafeAreaInsets();
  const { isRootManaged } = useRootKeyboardViewport();
  const effectiveVerticalOffset =
    Platform.OS === "android" && mode === "screen" && verticalOffset <= 0
      ? insets.bottom
      : verticalOffset;

  const state = useKeyboardViewport({
    mode,
    verticalOffset: effectiveVerticalOffset,
    extraScrollHeight,
    enabled,
    scrollTargetRef,
  });

  const flattenedStyle = StyleSheet.flatten(style);
  const basePaddingBottom =
    typeof flattenedStyle?.paddingBottom === "number"
      ? flattenedStyle.paddingBottom
      : 0;

  // When RootKeyboardViewport already shortens the root display port, screen-mode
  // wrappers omit duplicate bottom padding while preserving auto-scroll-to-focused-input.
  // Modal-mode wrappers keep their own padding because native <Modal> renders outside the root view.
  const appliedBottomPadding =
    mode === "screen" && isRootManaged ? 0 : state.bottomPadding;

  const adjustedStyle: ViewStyle | null =
    appliedBottomPadding > 0
      ? { paddingBottom: basePaddingBottom + appliedBottomPadding }
      : null;

  return (
    <KeyboardViewportFocusContext.Provider value={state.notifyInputFocus}>
      <View
        testID={testID}
        style={[styles.container, style, adjustedStyle]}
        onTouchEnd={state.checkFocusTransition}
      >
        {children}
      </View>
    </KeyboardViewportFocusContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default KeyboardViewport;
