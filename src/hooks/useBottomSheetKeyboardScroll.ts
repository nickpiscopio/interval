import React, { useCallback, useEffect, useRef } from "react";
import { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import type { BottomSheetScrollViewMethods } from "@gorhom/bottom-sheet";
import {
  DEFAULT_EXTRA_SCROLL_PADDING,
  KeyboardScrollTarget,
  useKeyboardViewport,
} from "./useKeyboardViewport";
import { useRootKeyboardViewport } from "../components/RootKeyboardViewport";

export interface UseBottomSheetKeyboardScrollOptions {
  /** Whether keyboard listeners and focus auto-scroll are active (e.g. sheet visible & scrollable). */
  enabled?: boolean;
  /** Extra breathing room (px) kept below a focused input when scrolling it into view. */
  extraScrollHeight?: number;
}

export interface BottomSheetKeyboardScrollHandlers {
  /** Ref to pass to `BottomSheetScrollView`. */
  scrollViewRef: React.RefObject<BottomSheetScrollViewMethods | null>;
  /** Scroll listener to pass to `BottomSheetScrollView`'s `onScroll` prop. */
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Touch-end handler to pass to `BottomSheetScrollView`'s `onTouchEnd` prop. */
  onTouchEnd: () => void;
  /** Focus handler to wire into `TextInput` `onFocus` or `KeyboardViewportFocusProvider`. */
  onInputFocus: () => void;
}

/**
 * Shared scrollable bottom sheet keyboard focus helper.
 * Tracks vertical scroll offset on a `BottomSheetScrollView` and reuses
 * `useKeyboardViewport`'s `computeKeyboardScrollOffset` + `measureInWindow`
 * logic to automatically scroll the currently focused `TextInput` into view
 * above `keyboardTopY` whenever the keyboard opens or focus transitions.
 */
export function useBottomSheetKeyboardScroll(
  options: UseBottomSheetKeyboardScrollOptions = {}
): BottomSheetKeyboardScrollHandlers {
  const {
    enabled = true,
    extraScrollHeight = DEFAULT_EXTRA_SCROLL_PADDING,
  } = options;

  const scrollViewRef = useRef<BottomSheetScrollViewMethods | null>(null);
  const scrollOffsetRef = useRef(0);
  const pendingFallbackFrameRef = useRef<number | null>(null);
  const scrollTargetRef = useRef<KeyboardScrollTarget | null>(null);

  if (!scrollTargetRef.current) {
    scrollTargetRef.current = {
      scrollToOffset: ({ offset, animated = true }) => {
        scrollViewRef.current?.scrollTo?.({ y: offset, animated });
      },
      getScrollOffset: () => scrollOffsetRef.current,
    };
  }

  const cancelFallbackFrame = useCallback(() => {
    if (pendingFallbackFrameRef.current !== null) {
      if (typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(pendingFallbackFrameRef.current);
      }
      pendingFallbackFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      scrollOffsetRef.current = 0;
      cancelFallbackFrame();
    }
  }, [enabled, cancelFallbackFrame]);

  useEffect(() => cancelFallbackFrame, [cancelFallbackFrame]);

  const { keyboardTopY: rootKeyboardTopY } = useRootKeyboardViewport();
  const rootKeyboardTopYRef = useRef(rootKeyboardTopY);
  rootKeyboardTopYRef.current = rootKeyboardTopY;

  const {
    keyboardTopY: localKeyboardTopY,
    scrollToFocusedInput,
    notifyInputFocus,
    checkFocusTransition,
  } = useKeyboardViewport({
    mode: "screen",
    enabled,
    extraScrollHeight,
    scrollTargetRef,
  });

  const localKeyboardTopYRef = useRef(localKeyboardTopY);
  localKeyboardTopYRef.current = localKeyboardTopY;

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event?.nativeEvent?.contentOffset?.y;
      if (typeof y === "number" && Number.isFinite(y)) {
        scrollOffsetRef.current = Math.max(0, y);
      }
    },
    []
  );

  const scheduleFallbackScroll = useCallback(
    (fallbackTopY: number) => {
      cancelFallbackFrame();
      const run = () => {
        pendingFallbackFrameRef.current = null;
        scrollToFocusedInput(fallbackTopY);
      };
      if (typeof requestAnimationFrame === "function") {
        pendingFallbackFrameRef.current = requestAnimationFrame(run);
      } else {
        run();
      }
    },
    [cancelFallbackFrame, scrollToFocusedInput]
  );

  const onInputFocus = useCallback(() => {
    if (!enabled) {
      return;
    }
    if (localKeyboardTopYRef.current > 0) {
      notifyInputFocus();
    } else if (rootKeyboardTopYRef.current > 0) {
      scheduleFallbackScroll(rootKeyboardTopYRef.current);
    }
  }, [enabled, notifyInputFocus, scheduleFallbackScroll]);

  const onTouchEnd = useCallback(() => {
    if (!enabled) {
      return;
    }
    if (localKeyboardTopYRef.current > 0) {
      checkFocusTransition();
    } else if (rootKeyboardTopYRef.current > 0) {
      scheduleFallbackScroll(rootKeyboardTopYRef.current);
    }
  }, [enabled, checkFocusTransition, scheduleFallbackScroll]);

  return {
    scrollViewRef,
    onScroll,
    onTouchEnd,
    onInputFocus,
  };
}

export default useBottomSheetKeyboardScroll;
