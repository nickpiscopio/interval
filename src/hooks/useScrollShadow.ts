import { useCallback, useMemo, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from "react-native";

export interface UseScrollShadowOptions {
  /** Minimum scroll offset (px) to show the top shadow. Default: 0 (strictly > 0). */
  topThreshold?: number;
  /** Minimum remaining scrollable content below viewport (px) to show the bottom shadow. Default: 1. */
  bottomThreshold?: number;
}

export interface ScrollShadowMetrics {
  offsetY: number;
  contentHeight: number;
  viewportHeight: number;
}

export interface ScrollShadowController {
  showTopShadow: boolean;
  showBottomShadow: boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange: (width: number, height: number) => void;
  onLayout: (event: LayoutChangeEvent) => void;
  onScrollStateChange: (state: ScrollShadowMetrics) => void;
  updateFromOffset: (offsetY: number) => void;
  setTopShadowVisible: (visible: boolean) => void;
  reset: () => void;
  scrollProps: {
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    onContentSizeChange: (width: number, height: number) => void;
    onLayout: (event: LayoutChangeEvent) => void;
    scrollEventThrottle: 16;
  };
}

export function useScrollShadow(
  options: UseScrollShadowOptions = {}
): ScrollShadowController {
  const { topThreshold = 0, bottomThreshold = 1 } = options;

  const [showTopShadow, setShowTopShadow] = useState(false);
  const [showBottomShadow, setShowBottomShadow] = useState(false);

  const offsetYRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);

  const recompute = useCallback(() => {
    const offsetY = offsetYRef.current;
    const contentHeight = contentHeightRef.current;
    const viewportHeight = viewportHeightRef.current;

    const nextTop = offsetY > topThreshold;
    const remaining = contentHeight - (offsetY + viewportHeight);
    const nextBottom = viewportHeight > 0 && remaining > bottomThreshold;

    setShowTopShadow((prev) => (prev !== nextTop ? nextTop : prev));
    setShowBottomShadow((prev) => (prev !== nextBottom ? nextBottom : prev));
  }, [topThreshold, bottomThreshold]);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;
      offsetYRef.current = contentOffset.y;
      if (contentSize && typeof contentSize.height === "number") {
        contentHeightRef.current = contentSize.height;
      }
      if (layoutMeasurement && typeof layoutMeasurement.height === "number") {
        viewportHeightRef.current = layoutMeasurement.height;
      }
      recompute();
    },
    [recompute]
  );

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = height;
      recompute();
    },
    [recompute]
  );

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = event.nativeEvent.layout.height;
      recompute();
    },
    [recompute]
  );

  const onScrollStateChange = useCallback(
    (state: ScrollShadowMetrics) => {
      offsetYRef.current = state.offsetY;
      contentHeightRef.current = state.contentHeight;
      viewportHeightRef.current = state.viewportHeight;
      recompute();
    },
    [recompute]
  );

  const updateFromOffset = useCallback(
    (offsetY: number) => {
      offsetYRef.current = offsetY;
      recompute();
    },
    [recompute]
  );

  const setTopShadowVisible = useCallback((visible: boolean) => {
    setShowTopShadow((prev) => (prev !== visible ? visible : prev));
  }, []);

  const reset = useCallback(() => {
    offsetYRef.current = 0;
    contentHeightRef.current = 0;
    viewportHeightRef.current = 0;
    setShowTopShadow(false);
    setShowBottomShadow(false);
  }, []);

  const scrollProps = useMemo(
    () => ({
      onScroll,
      onContentSizeChange,
      onLayout,
      scrollEventThrottle: 16 as const,
    }),
    [onScroll, onContentSizeChange, onLayout]
  );

  return {
    showTopShadow,
    showBottomShadow,
    onScroll,
    onContentSizeChange,
    onLayout,
    onScrollStateChange,
    updateFromOffset,
    setTopShadowVisible,
    reset,
    scrollProps,
  };
}

export default useScrollShadow;
