import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Keyboard,
  KeyboardEvent,
  Platform,
  TextInput,
} from "react-native";

export type KeyboardViewportMode = "screen" | "modal";

export interface KeyboardScrollTarget {
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
  getScrollOffset: () => number;
}

export interface KeyboardScrollOffsetParams {
  currentScrollOffset: number;
  inputBottomY: number;
  visibleBottomY: number;
  extraPadding?: number;
}

export interface UseKeyboardViewportOptions {
  /**
   * "screen" (default) relies on Android adjustResize so screens never double-adjust,
   * while iOS receives bottom padding equal to the keyboard height.
   * "modal" applies bottom padding on both iOS and Android so centered modals remain
   * visible above the soft keyboard.
   */
  mode?: KeyboardViewportMode;
  /** Optional vertical offset subtracted from keyboardHeight when computing padding. */
  verticalOffset?: number;
  /** Extra breathing room (px) kept below a focused input when scrolling it into view. */
  extraScrollHeight?: number;
  /** Whether keyboard listeners are active. Defaults to true. */
  enabled?: boolean;
  /** Optional scrollable container ref scrolled when a focused input is covered by the keyboard. */
  scrollTargetRef?: React.RefObject<KeyboardScrollTarget | null>;
}

export interface KeyboardViewportState {
  keyboardHeight: number;
  keyboardTopY: number;
  isKeyboardVisible: boolean;
  bottomPadding: number;
  scrollToFocusedInput: (overrideKeyboardTopY?: number) => void;
}

export const DEFAULT_EXTRA_SCROLL_PADDING = 24;

export function resolveKeyboardBottomPadding({
  platform,
  mode,
  keyboardHeight,
  verticalOffset = 0,
}: {
  platform: typeof Platform.OS;
  mode: KeyboardViewportMode;
  keyboardHeight: number;
  verticalOffset?: number;
}): number {
  if (keyboardHeight <= 0) {
    return 0;
  }
  if (platform === "android" && mode === "screen") {
    return 0;
  }
  return Math.max(0, keyboardHeight - verticalOffset);
}

export function computeKeyboardScrollOffset({
  currentScrollOffset,
  inputBottomY,
  visibleBottomY,
  extraPadding = DEFAULT_EXTRA_SCROLL_PADDING,
}: KeyboardScrollOffsetParams): number | null {
  if (visibleBottomY <= 0) {
    return null;
  }
  const desiredBottomY = inputBottomY + extraPadding;
  if (desiredBottomY <= visibleBottomY) {
    return null;
  }
  const overlap = desiredBottomY - visibleBottomY;
  return Math.max(0, currentScrollOffset + overlap);
}

interface MeasurableInput {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void
  ) => void;
}

export function useKeyboardViewport(
  options: UseKeyboardViewportOptions = {}
): KeyboardViewportState {
  const {
    mode = "screen",
    verticalOffset = 0,
    extraScrollHeight = DEFAULT_EXTRA_SCROLL_PADDING,
    enabled = true,
    scrollTargetRef,
  } = options;

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [keyboardTopY, setKeyboardTopY] = useState(0);
  const keyboardTopYRef = useRef(0);

  const scrollToFocusedInput = useCallback(
    (overrideKeyboardTopY?: number) => {
      const target = scrollTargetRef?.current;
      const activeTopY = overrideKeyboardTopY ?? keyboardTopYRef.current;
      if (!target || activeTopY <= 0) {
        return;
      }

      const focusedInput = TextInput.State?.currentlyFocusedInput?.() as
        | MeasurableInput
        | null
        | undefined;
      if (!focusedInput || typeof focusedInput.measureInWindow !== "function") {
        return;
      }

      focusedInput.measureInWindow((_x, y, _width, height) => {
        const currentTarget = scrollTargetRef?.current;
        if (!currentTarget) {
          return;
        }
        const nextOffset = computeKeyboardScrollOffset({
          currentScrollOffset: currentTarget.getScrollOffset(),
          inputBottomY: y + height,
          visibleBottomY: activeTopY,
          extraPadding: extraScrollHeight,
        });
        if (nextOffset !== null) {
          currentTarget.scrollToOffset({ offset: nextOffset, animated: true });
        }
      });
    },
    [scrollTargetRef, extraScrollHeight]
  );

  useEffect(() => {
    if (!enabled) {
      keyboardTopYRef.current = 0;
      setKeyboardHeight(0);
      setKeyboardTopY(0);
      return;
    }

    const handleShow = (event: KeyboardEvent) => {
      const nextHeight = Math.max(0, event.endCoordinates?.height ?? 0);
      const windowHeight = Dimensions.get("window").height;
      const screenY = event.endCoordinates?.screenY;
      const nextTopY =
        typeof screenY === "number" && screenY > 0
          ? screenY
          : Math.max(0, windowHeight - nextHeight);

      keyboardTopYRef.current = nextTopY;
      setKeyboardHeight((prev) => (prev !== nextHeight ? nextHeight : prev));
      setKeyboardTopY((prev) => (prev !== nextTopY ? nextTopY : prev));
      scrollToFocusedInput(nextTopY);
    };

    const handleHide = () => {
      keyboardTopYRef.current = 0;
      setKeyboardHeight((prev) => (prev !== 0 ? 0 : prev));
      setKeyboardTopY((prev) => (prev !== 0 ? 0 : prev));
    };

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, handleShow);
    const hideSub = Keyboard.addListener(hideEvent, handleHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [enabled, scrollToFocusedInput]);

  const bottomPadding = resolveKeyboardBottomPadding({
    platform: Platform.OS,
    mode,
    keyboardHeight,
    verticalOffset,
  });

  return {
    keyboardHeight,
    keyboardTopY,
    isKeyboardVisible: keyboardHeight > 0,
    bottomPadding,
    scrollToFocusedInput,
  };
}

export default useKeyboardViewport;
