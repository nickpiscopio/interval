import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  TextInput,
} from "react-native";
import {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

export const PRIMARY_FAB_SIZE = 56;
export const UNDO_FAB_SIZE = 44;
export const FAB_ROW_GAP = 12;
export const HEADER_COLLAPSE_SCROLL_DELTA = 8;
export const HEADER_ANIMATION_DURATION_MS = 220;
export const HEADER_TRANSITION_LOCKOUT_MS = HEADER_ANIMATION_DURATION_MS + 100;
export const DEFAULT_HEADER_HEIGHT_DELTA = 80;
export const DEFAULT_BOTTOM_ROW_HEIGHT = 88;
export const DEFAULT_COLLAPSED_META_HEIGHT = 36;
/**
 * Large finite numeric ceiling used at animated rest instead of `undefined`,
 * so Reanimated always overwrites a prior numeric `maxHeight: 0` constraint
 * in native Yoga layout when re-expanding or re-collapsing.
 */
export const UNCLAMPED_HEADER_MAX_HEIGHT = 9999;
export const EDITOR_NAME_MAX_LINES = 2;
export const DEFAULT_TITLE_INPUT_HEIGHT =
  FontSize.lineHeight.md + Spacing.sm * 2;
export const DEFAULT_COLLAPSED_TITLE_HEIGHT = FontSize.lineHeight.lg;
export const EDITOR_NAME_INPUT_MAX_HEIGHT =
  FontSize.lineHeight.md * EDITOR_NAME_MAX_LINES + Spacing.sm * 2;
export const EDITOR_HEADER_BACK_BUTTON_MARGIN_LEFT = -10;
export const EDITOR_HEADER_CONTENT_INDENT =
  Spacing.screen +
  TOUCH_TARGET.icon +
  EDITOR_HEADER_BACK_BUTTON_MARGIN_LEFT +
  Spacing.sm;

export interface EditorHeaderMetrics {
  expandedTopPadding: number;
  collapsedTopPadding: number;
  expandedBottomPadding: number;
  collapsedBottomPadding: number;
  fabBottomOffset: number;
  listBottomPadding: number;
}

export function getEditorHeaderMetrics(insets: {
  top: number;
  bottom: number;
}): EditorHeaderMetrics {
  const expandedTopPadding = Math.max(insets.top, Spacing.md) + Spacing.sm;
  const collapsedTopPadding = Math.max(insets.top, Spacing.sm) + Spacing.xs;
  const expandedBottomPadding = Spacing.md;
  const collapsedBottomPadding = Spacing.sm;
  const fabBottomOffset = Math.max(insets.bottom, Spacing.md) + Spacing.sm;
  const listBottomPadding = fabBottomOffset + PRIMARY_FAB_SIZE + Spacing.md;

  return {
    expandedTopPadding,
    collapsedTopPadding,
    expandedBottomPadding,
    collapsedBottomPadding,
    fabBottomOffset,
    listBottomPadding,
  };
}

/**
 * Strips newline characters from a 2-line wrapping header name input so the Done
 * key never introduces manual line breaks.
 */
export function sanitizeEditorNameInput(text: string): string {
  return text.replace(/[\r\n]+/g, " ");
}

export interface UseCollapsibleEditorHeaderOptions {
  onCollapse?: () => void;
  paused?: boolean;
  defaultBottomRowHeight?: number;
  defaultCollapsedMetaHeight?: number;
}

export function useCollapsibleEditorHeader(
  options?: UseCollapsibleEditorHeaderOptions
) {
  const insets = useSafeAreaInsets();
  const metrics = useMemo(
    () => getEditorHeaderMetrics({ top: insets.top, bottom: insets.bottom }),
    [insets.bottom, insets.top]
  );

  const onCollapseRef = useRef(options?.onCollapse);
  onCollapseRef.current = options?.onCollapse;

  const pausedRef = useRef(Boolean(options?.paused));
  pausedRef.current = Boolean(options?.paused);

  const headerHeightsRef = useRef<{
    expanded: number | null;
    collapsed: number | null;
  }>({
    expanded: null,
    collapsed: null,
  });

  const getHeaderHeightDelta = useCallback(() => {
    const { expanded, collapsed } = headerHeightsRef.current;
    if (expanded !== null && collapsed !== null && expanded > collapsed) {
      return expanded - collapsed;
    }
    return DEFAULT_HEADER_HEIGHT_DELTA;
  }, []);

  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false);
  const [isEditingHeaderTitle, setIsEditingHeaderTitle] = useState(false);
  const isTitleFocusedRef = useRef(false);
  const isKeyboardVisibleRef = useRef(false);
  const scrollCollapseRef = useRef<{
    isCollapsed: boolean;
    lastY: number;
    anchorY: number;
    direction: "down" | "up" | null;
  }>({
    isCollapsed: false,
    lastY: 0,
    anchorY: 0,
    direction: null,
  });

  const isHeaderEditing = useCallback(
    () => isTitleFocusedRef.current || isKeyboardVisibleRef.current,
    []
  );

  const resetScrollAnchor = useCallback((y?: number) => {
    const state = scrollCollapseRef.current;
    if (y !== undefined) {
      state.lastY = y;
    }
    state.anchorY = state.lastY;
    state.direction = null;
  }, []);

  const syncEditingState = useCallback(() => {
    const nextEditing = isHeaderEditing();
    setIsEditingHeaderTitle((prev) => (prev === nextEditing ? prev : nextEditing));
  }, [isHeaderEditing]);

  const collapseProgress = useSharedValue(0);
  const bottomRowHeight = useSharedValue(0);
  const collapsedMetaHeight = useSharedValue(0);
  const inputTitleHeight = useSharedValue(0);
  const collapsedTitleHeight = useSharedValue(0);
  const nameInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const transitionLockUntilRef = useRef(0);
  const lockoutReconcileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const clearLockoutReconcileTimer = useCallback(() => {
    if (lockoutReconcileTimerRef.current !== null) {
      clearTimeout(lockoutReconcileTimerRef.current);
      lockoutReconcileTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearLockoutReconcileTimer();
    };
  }, [clearLockoutReconcileTimer]);

  const defaultBottomRowHeight =
    options?.defaultBottomRowHeight ?? DEFAULT_BOTTOM_ROW_HEIGHT;
  const defaultCollapsedMetaHeight =
    options?.defaultCollapsedMetaHeight ?? DEFAULT_COLLAPSED_META_HEIGHT;

  const blurTitleInput = useCallback(() => {
    isTitleFocusedRef.current = false;
    nameInputRef.current?.blur();
  }, []);

  const setHeaderCollapsed = useCallback(
    (collapsed: boolean) => {
      if (collapsed && isKeyboardVisibleRef.current) {
        return;
      }
      if (scrollCollapseRef.current.isCollapsed === collapsed) return;
      clearLockoutReconcileTimer();
      scrollCollapseRef.current.isCollapsed = collapsed;
      transitionLockUntilRef.current =
        Date.now() + HEADER_TRANSITION_LOCKOUT_MS;
      setIsHeaderCollapsed(collapsed);
      collapseProgress.value = withTiming(collapsed ? 1 : 0, {
        duration: HEADER_ANIMATION_DURATION_MS,
      });
      if (collapsed) {
        if (isTitleFocusedRef.current) {
          blurTitleInput();
          syncEditingState();
        }
        onCollapseRef.current?.();
      }
    },
    [
      blurTitleInput,
      clearLockoutReconcileTimer,
      collapseProgress,
      syncEditingState,
    ]
  );

  useEffect(() => {
    const handleKeyboardShow = () => {
      isKeyboardVisibleRef.current = true;
      resetScrollAnchor();
      syncEditingState();
    };
    const handleKeyboardHide = () => {
      isKeyboardVisibleRef.current = false;
      blurTitleInput();
      resetScrollAnchor();
      syncEditingState();
    };

    const willShowSub = Keyboard.addListener(
      "keyboardWillShow",
      handleKeyboardShow
    );
    const didShowSub = Keyboard.addListener(
      "keyboardDidShow",
      handleKeyboardShow
    );
    const willHideSub = Keyboard.addListener(
      "keyboardWillHide",
      handleKeyboardHide
    );
    const didHideSub = Keyboard.addListener(
      "keyboardDidHide",
      handleKeyboardHide
    );

    return () => {
      willShowSub.remove();
      didShowSub.remove();
      willHideSub.remove();
      didHideSub.remove();
    };
  }, [blurTitleInput, resetScrollAnchor, syncEditingState]);

  const handleTitleFocus = useCallback(() => {
    isTitleFocusedRef.current = true;
    resetScrollAnchor();
    syncEditingState();
    if (scrollCollapseRef.current.isCollapsed) {
      setHeaderCollapsed(false);
    }
  }, [resetScrollAnchor, setHeaderCollapsed, syncEditingState]);

  const handleTitleBlur = useCallback(() => {
    isTitleFocusedRef.current = false;
    resetScrollAnchor();
    syncEditingState();
  }, [resetScrollAnchor, syncEditingState]);

  const handleHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent?.layout?.height;
    if (!Number.isFinite(height) || height <= 0) return;
    if (scrollCollapseRef.current.isCollapsed) {
      headerHeightsRef.current.collapsed = height;
    } else {
      headerHeightsRef.current.expanded = height;
    }
  }, []);

  const handleBottomRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent?.layout?.height;
      if (!Number.isFinite(height) || height <= 0) return;
      if (
        !scrollCollapseRef.current.isCollapsed &&
        collapseProgress.value <= 0.01 &&
        Date.now() >= transitionLockUntilRef.current
      ) {
        bottomRowHeight.value = height;
      }
    },
    [bottomRowHeight, collapseProgress]
  );

  const handleCollapsedMetaLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent?.layout?.height;
      if (!Number.isFinite(height) || height <= 0) return;
      const p = collapseProgress.value;
      const isAtRest =
        (p <= 0.01 || p >= 0.99) &&
        Date.now() >= transitionLockUntilRef.current;
      if (isAtRest) {
        collapsedMetaHeight.value = height;
      }
    },
    [collapsedMetaHeight, collapseProgress]
  );

  const handleTitleInputLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent?.layout?.height;
      if (!Number.isFinite(height) || height <= 0) return;
      inputTitleHeight.value = height;
    },
    [inputTitleHeight]
  );

  const handleCollapsedTitleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent?.layout?.height;
      if (!Number.isFinite(height) || height <= 0) return;
      collapsedTitleHeight.value = height;
    },
    [collapsedTitleHeight]
  );

  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;
      const rawOffsetY = contentOffset.y;
      const maxScrollY =
        contentSize?.height && layoutMeasurement?.height
          ? Math.max(0, contentSize.height - layoutMeasurement.height)
          : null;
      if (maxScrollY !== null && maxScrollY > 0 && rawOffsetY > maxScrollY) {
        return;
      }

      const state = scrollCollapseRef.current;
      const clampedY = Math.max(0, rawOffsetY);
      if (pausedRef.current || isKeyboardVisibleRef.current) {
        resetScrollAnchor(clampedY);
        return;
      }

      if (Date.now() < transitionLockUntilRef.current) {
        resetScrollAnchor(clampedY);
        if (state.isCollapsed && clampedY <= 0) {
          clearLockoutReconcileTimer();
          const remainingMs = Math.max(
            0,
            transitionLockUntilRef.current - Date.now()
          );
          lockoutReconcileTimerRef.current = setTimeout(() => {
            lockoutReconcileTimerRef.current = null;
            if (
              !pausedRef.current &&
              scrollCollapseRef.current.isCollapsed &&
              scrollCollapseRef.current.lastY <= 0
            ) {
              setHeaderCollapsed(false);
            }
          }, remainingMs);
        } else if (clampedY > 0) {
          clearLockoutReconcileTimer();
        }
        return;
      }

      if (clampedY <= 0) {
        resetScrollAnchor(0);
        setHeaderCollapsed(false);
        return;
      }

      const stepDelta = clampedY - state.lastY;
      if (stepDelta !== 0) {
        const nextDirection: "down" | "up" = stepDelta > 0 ? "down" : "up";
        const targetCollapsed = nextDirection === "down";
        if (state.direction !== nextDirection) {
          state.anchorY = state.lastY;
          state.direction = nextDirection;
        }
        const travel = Math.abs(clampedY - state.anchorY);
        const requiredOverflow =
          getHeaderHeightDelta() + HEADER_COLLAPSE_SCROLL_DELTA;
        const canCollapse =
          !targetCollapsed ||
          (maxScrollY !== null && maxScrollY > requiredOverflow);
        if (
          state.isCollapsed !== targetCollapsed &&
          travel > HEADER_COLLAPSE_SCROLL_DELTA &&
          canCollapse
        ) {
          setHeaderCollapsed(targetCollapsed);
          state.anchorY = clampedY;
        }
      }

      state.lastY = clampedY;
    },
    [
      clearLockoutReconcileTimer,
      getHeaderHeightDelta,
      resetScrollAnchor,
      setHeaderCollapsed,
    ]
  );

  const handleHeaderPress = useCallback(() => {
    const state = scrollCollapseRef.current;
    if (state.isCollapsed) {
      resetScrollAnchor();
      setHeaderCollapsed(false);
      return;
    }
    if (isHeaderEditing()) {
      Keyboard.dismiss();
    }
  }, [isHeaderEditing, resetScrollAnchor, setHeaderCollapsed]);

  const {
    expandedTopPadding,
    collapsedTopPadding,
    expandedBottomPadding,
    collapsedBottomPadding,
  } = metrics;

  const topCardAnimatedStyle = useAnimatedStyle(() => {
    const p = collapseProgress.value;
    return {
      paddingTop:
        expandedTopPadding + (collapsedTopPadding - expandedTopPadding) * p,
      paddingBottom:
        expandedBottomPadding +
        (collapsedBottomPadding - expandedBottomPadding) * p,
    };
  }, [
    expandedTopPadding,
    collapsedTopPadding,
    expandedBottomPadding,
    collapsedBottomPadding,
  ]);

  const nameFieldAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const expandedRatio = 1 - p;
    return {
      minHeight: TOUCH_TARGET.min + (TOUCH_TARGET.icon - TOUCH_TARGET.min) * p,
      borderWidth: expandedRatio,
      borderColor: interpolateColor(
        p,
        [0, 1],
        [Colors.borderInput, Colors.transparent]
      ),
      backgroundColor: interpolateColor(
        p,
        [0, 1],
        [Colors.surface.card, Colors.transparent]
      ),
      borderRadius: RADIUS.md * expandedRatio,
      paddingHorizontal: Spacing.md + (Spacing.xs - Spacing.md) * p,
    };
  });

  const bottomRowAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const expandedRatio = 1 - p;
    const measuredHeight = bottomRowHeight.value;
    const targetHeight =
      measuredHeight > 0 ? measuredHeight : defaultBottomRowHeight;
    return {
      opacity: expandedRatio,
      marginTop: Spacing.md * expandedRatio,
      overflow: "hidden" as const,
      maxHeight:
        p > 0 ? targetHeight * expandedRatio : UNCLAMPED_HEADER_MAX_HEIGHT,
    };
  }, [bottomRowHeight, defaultBottomRowHeight]);

  const titleContainerAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const expandedHeight =
      inputTitleHeight.value > 0
        ? inputTitleHeight.value
        : DEFAULT_TITLE_INPUT_HEIGHT;
    const collapsedHeight =
      collapsedTitleHeight.value > 0
        ? collapsedTitleHeight.value
        : DEFAULT_COLLAPSED_TITLE_HEIGHT;
    return {
      height: expandedHeight + (collapsedHeight - expandedHeight) * p,
    };
  }, [collapsedTitleHeight, inputTitleHeight]);

  const titleInputAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const expandedRatio = 1 - p;
    return {
      opacity: expandedRatio,
      transform: [
        { translateY: p === 0 ? 0 : -Spacing.xs * p },
        { scale: 1 - 0.02 * p },
      ],
    };
  });

  const collapsedTitleAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    return {
      opacity: p,
      transform: [
        { translateY: Spacing.xs * (1 - p) },
        { scale: 0.96 + 0.04 * p },
      ],
    };
  });

  const collapsedMetaAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const measuredHeight = collapsedMetaHeight.value;
    const targetHeight =
      measuredHeight > 0 ? measuredHeight : defaultCollapsedMetaHeight;
    return {
      opacity: p,
      marginTop: Spacing.xs * p,
      overflow: "hidden" as const,
      transform: [{ translateY: p === 1 ? 0 : -Spacing.xs * (1 - p) }],
      maxHeight: p < 1 ? targetHeight * p : UNCLAMPED_HEADER_MAX_HEIGHT,
    };
  }, [collapsedMetaHeight, defaultCollapsedMetaHeight]);

  return {
    isHeaderCollapsed,
    isEditingHeaderTitle,
    collapseProgress,
    bottomRowHeight,
    nameInputRef,
    metrics,
    setHeaderCollapsed,
    handleHeaderLayout,
    handleBottomRowLayout,
    handleCollapsedMetaLayout,
    handleTitleInputLayout,
    handleCollapsedTitleLayout,
    handleListScroll,
    handleHeaderPress,
    handleTitleFocus,
    handleTitleBlur,
    topCardAnimatedStyle,
    nameFieldAnimatedStyle,
    bottomRowAnimatedStyle,
    titleContainerAnimatedStyle,
    titleInputAnimatedStyle,
    collapsedTitleAnimatedStyle,
    collapsedMetaAnimatedStyle,
  };
}

export const editorHeaderStyles = StyleSheet.create({
  topCard: {
    backgroundColor: Colors.surface.card,
    borderBottomLeftRadius: RADIUS.md,
    borderBottomRightRadius: RADIUS.md,
    zIndex: 10,
    ...SHADOWS.card,
  },
  topCardRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.screen,
    gap: Spacing.sm,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: EDITOR_HEADER_BACK_BUTTON_MARGIN_LEFT,
    backgroundColor: Colors.transparent,
  },
  nameFieldContainer: {
    flex: 1,
    justifyContent: "center",
  },
  titleTransitionContainer: {
    position: "relative",
    justifyContent: "center",
  },
  titleInputOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    justifyContent: "center",
  },
  collapsedTitleOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    justifyContent: "center",
  },
  collapsedNameText: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  collapsedNamePlaceholder: {
    color: Colors.textScale.muted,
    fontFamily: FontSize.fontFamily.medium,
  },
  headerTextInput: {
    backgroundColor: Colors.transparent,
    borderWidth: 0,
    borderColor: Colors.transparent,
    paddingHorizontal: 0,
    paddingVertical: Spacing.sm,
    maxHeight: EDITOR_NAME_INPUT_MAX_HEIGHT,
    fontSize: FontSize.base,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  expandedIndentedRow: {
    paddingLeft: EDITOR_HEADER_CONTENT_INDENT,
    paddingRight: Spacing.screen,
    marginTop: Spacing.md,
  },
  headerSectionLabel: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  collapsedSubheadRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: Spacing.xs,
    gap: Spacing.sm,
  },
  collapsedSubheadContent: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
});
