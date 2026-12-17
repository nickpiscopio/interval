import React from "react";
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Reanimated from "react-native-reanimated";
import { act, fireEvent, render } from "@testing-library/react-native";

import {
  DEFAULT_HEADER_HEIGHT_DELTA,
  EDITOR_NAME_INPUT_MAX_HEIGHT,
  HEADER_ANIMATION_DURATION_MS,
  HEADER_COLLAPSE_SCROLL_DELTA,
  HEADER_TRANSITION_LOCKOUT_MS,
  UNCLAMPED_HEADER_MAX_HEIGHT,
  editorHeaderStyles,
  useCollapsibleEditorHeader,
} from "../useCollapsibleEditorHeader";
import Spacing from "../../constants/Spacing";

function HeaderHarness({
  onCollapse,
  paused = false,
}: {
  onCollapse?: () => void;
  paused?: boolean;
}) {
  const {
    isHeaderCollapsed,
    isEditingHeaderTitle,
    nameInputRef,
    handleListScroll,
    handleHeaderLayout,
    handleBottomRowLayout,
    handleCollapsedMetaLayout,
    handleTitleInputLayout,
    handleCollapsedTitleLayout,
    handleHeaderPress,
    handleTitleFocus,
    handleTitleBlur,
    bottomRowAnimatedStyle,
    titleContainerAnimatedStyle,
    titleInputAnimatedStyle,
    collapsedTitleAnimatedStyle,
    collapsedMetaAnimatedStyle,
  } = useCollapsibleEditorHeader({ onCollapse, paused });

  return (
    <View>
      <View testID="header" onLayout={handleHeaderLayout}>
        <Text testID="collapsed-state">{String(isHeaderCollapsed)}</Text>
        <Text testID="editing-state">{String(isEditingHeaderTitle)}</Text>
        <TouchableOpacity
          testID="expand-trigger"
          disabled={!isHeaderCollapsed && !isEditingHeaderTitle}
          onPress={handleHeaderPress}
        />
        <TextInput
          ref={nameInputRef}
          testID="title-input"
          onFocus={handleTitleFocus}
          onBlur={handleTitleBlur}
        />
        <View testID="title-container" style={titleContainerAnimatedStyle}>
          <View
            testID="title-input-layer"
            onLayout={handleTitleInputLayout}
            style={titleInputAnimatedStyle}
          />
          <View
            testID="collapsed-title-layer"
            onLayout={handleCollapsedTitleLayout}
            style={collapsedTitleAnimatedStyle}
          />
        </View>
        <View
          testID="collapsed-meta-layer"
          onLayout={handleCollapsedMetaLayout}
          style={collapsedMetaAnimatedStyle}
        />
        <View
          testID="bottom-row-layer"
          onLayout={handleBottomRowLayout}
          style={bottomRowAnimatedStyle}
        />
      </View>
      <ScrollView testID="list" onScroll={handleListScroll} />
    </View>
  );
}

function makeScrollEvent(
  y: number,
  contentHeight: number,
  viewportHeight: number
) {
  return {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 375, height: contentHeight },
      layoutMeasurement: { width: 375, height: viewportHeight },
    },
  };
}

function mockKeyboardListeners() {
  const listeners: Record<string, Array<(e?: any) => void>> = {};
  const spy = jest
    .spyOn(Keyboard, "addListener")
    .mockImplementation((eventName: string, cb: any) => {
      listeners[eventName] = listeners[eventName] ?? [];
      listeners[eventName].push(cb);
      return {
        remove: () => {
          listeners[eventName] = (listeners[eventName] ?? []).filter(
            (fn) => fn !== cb
          );
        },
      } as any;
    });

  return {
    emit(eventName: string, event?: any) {
      act(() => {
        (listeners[eventName] ?? []).forEach((cb) => cb(event));
      });
    },
    restore() {
      spy.mockRestore();
    },
  };
}

describe("useCollapsibleEditorHeader", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps the header expanded when scrollable overflow does not exceed the header height delta plus scroll threshold", () => {
    const onCollapse = jest.fn();
    const { getByTestId } = render(<HeaderHarness onCollapse={onCollapse} />);
    const list = getByTestId("list");

    // Overflow is 60px, which is <= DEFAULT_HEADER_HEIGHT_DELTA (80) + HEADER_COLLAPSE_SCROLL_DELTA (8)
    fireEvent.scroll(list, makeScrollEvent(30, 460, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("false");
    expect(onCollapse).not.toHaveBeenCalled();

    // Boundary check: overflow === DEFAULT_HEADER_HEIGHT_DELTA + HEADER_COLLAPSE_SCROLL_DELTA
    const exactBoundaryContent =
      400 + DEFAULT_HEADER_HEIGHT_DELTA + HEADER_COLLAPSE_SCROLL_DELTA;
    fireEvent.scroll(list, makeScrollEvent(60, exactBoundaryContent, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("false");
    expect(onCollapse).not.toHaveBeenCalled();

    // Once overflow exceeds delta + threshold, scrolling down collapses the header
    fireEvent.scroll(
      list,
      makeScrollEvent(90, exactBoundaryContent + 40, 400)
    );
    expect(getByTestId("collapsed-state").props.children).toBe("true");
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });

  it("ignores layout-induced scroll bounce during collapse and expand transitions and resumes normal scrolling afterward", () => {
    const { getByTestId } = render(<HeaderHarness />);
    const list = getByTestId("list");

    // Scroll down on a tall list -> collapses once
    fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("true");

    // Immediately after collapse, viewport grows and layout clamps scroll offset upward (> 0)
    jest.advanceTimersByTime(50);
    fireEvent.scroll(list, makeScrollEvent(15, 900, 480));
    expect(getByTestId("collapsed-state").props.children).toBe("true");

    // After the transition lockout window expires, scrolling up expands smoothly once
    jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
    fireEvent.scroll(list, makeScrollEvent(60, 900, 480));
    expect(getByTestId("collapsed-state").props.children).toBe("true");
    fireEvent.scroll(list, makeScrollEvent(30, 900, 480));
    expect(getByTestId("collapsed-state").props.children).toBe("false");

    // Immediately after expand, viewport shrinks and emits a downward offset shift -> stays expanded
    jest.advanceTimersByTime(50);
    fireEvent.scroll(list, makeScrollEvent(75, 900, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("false");

    // After lockout expires, another intentional downward scroll collapses cleanly
    jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
    fireEvent.scroll(list, makeScrollEvent(110, 900, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("true");
  });

  it("reconciles a scroll-to-top clamp (y <= 0) arriving during collapse lockout once the lockout expires so the header never gets stuck collapsed", () => {
    const { getByTestId } = render(<HeaderHarness />);
    const list = getByTestId("list");

    // Scroll down -> collapses header and starts transition lockout
    fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("true");

    // During lockout, scroll clamps to y = 0 -> stays collapsed during lockout
    jest.advanceTimersByTime(50);
    fireEvent.scroll(list, makeScrollEvent(0, 900, 480));
    expect(getByTestId("collapsed-state").props.children).toBe("true");

    // Once lockout expires without any further scroll events, header reconciles and re-expands
    act(() => {
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
    });
    expect(getByTestId("collapsed-state").props.children).toBe("false");

    // Collapse again, clamp to y = 0 during lockout, then scroll back down to y = 50 before lockout ends -> stays collapsed
    act(() => {
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
    });
    fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("true");
    jest.advanceTimersByTime(50);
    fireEvent.scroll(list, makeScrollEvent(0, 900, 480));
    fireEvent.scroll(list, makeScrollEvent(50, 900, 480));
    act(() => {
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS);
    });
    expect(getByTestId("collapsed-state").props.children).toBe("true");

    // A y <= 0 scroll arriving immediately after lockout expires expands cleanly
    fireEvent.scroll(list, makeScrollEvent(0, 900, 480));
    expect(getByTestId("collapsed-state").props.children).toBe("false");
  });

  it("uses measured expanded vs collapsed header height delta once both states have laid out", () => {
    const { getByTestId } = render(<HeaderHarness />);
    const header = getByTestId("header");
    const list = getByTestId("list");

    // Measure expanded height = 200
    fireEvent(header, "layout", { nativeEvent: { layout: { height: 200 } } });

    // Collapse on tall list, then measure collapsed height = 80 (measured delta = 120)
    fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("true");
    fireEvent(header, "layout", { nativeEvent: { layout: { height: 80 } } });

    // Expand via tap, wait past lockout
    fireEvent.press(getByTestId("expand-trigger"));
    expect(getByTestId("collapsed-state").props.children).toBe("false");
    jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);

    // Overflow of 110px would have passed default 80px delta, but is <= measured 120px + 8px -> stays expanded
    fireEvent.scroll(list, makeScrollEvent(80, 510, 400));
    expect(getByTestId("collapsed-state").props.children).toBe("false");
  });

  it("suppresses scroll reactions and keyboard dismissal while paused, then resumes cleanly when unpaused", () => {
    const onCollapse = jest.fn();
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");

    try {
      const { getByTestId, rerender } = render(
        <HeaderHarness onCollapse={onCollapse} paused={true} />
      );
      const list = getByTestId("list");

      // Keyboard-driven layout shift with large downward offset and overflow while paused
      fireEvent.scroll(list, makeScrollEvent(120, 900, 300));
      expect(getByTestId("collapsed-state").props.children).toBe("false");
      expect(onCollapse).not.toHaveBeenCalled();
      expect(dismissSpy).not.toHaveBeenCalled();

      // Unpause: anchor/lastY were synced to 120, so a tiny 2px jitter does not spuriously collapse
      rerender(<HeaderHarness onCollapse={onCollapse} paused={false} />);
      fireEvent.scroll(list, makeScrollEvent(122, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("false");
      expect(dismissSpy).not.toHaveBeenCalled();

      // Intentional downward scroll past threshold collapses normally once unpaused without dismissing keyboard
      fireEvent.scroll(list, makeScrollEvent(150, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
      expect(onCollapse).toHaveBeenCalledTimes(1);
      expect(dismissSpy).not.toHaveBeenCalled();

      // Pause again while collapsed: layout shift to y=0 does not expand while paused
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      rerender(<HeaderHarness onCollapse={onCollapse} paused={true} />);
      fireEvent.scroll(list, makeScrollEvent(0, 900, 300));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
    } finally {
      dismissSpy.mockRestore();
    }
  });

  it("locks header expanded while title is focused or keyboard is open, never dismisses keyboard on scroll, and dismisses keyboard cleanly on outside header tap", () => {
    const keyboard = mockKeyboardListeners();
    const dismissSpy = jest.spyOn(Keyboard, "dismiss");
    const onCollapse = jest.fn();

    try {
      const { getByTestId } = render(<HeaderHarness onCollapse={onCollapse} />);
      const list = getByTestId("list");
      const titleInput = getByTestId("title-input");

      // Focus title input and open keyboard
      fireEvent(titleInput, "focus");
      keyboard.emit("keyboardDidShow");
      expect(getByTestId("editing-state").props.children).toBe("true");

      // Scrolling down and up while keyboard is open neither collapses header nor dismisses keyboard
      fireEvent.scroll(list, makeScrollEvent(120, 900, 400));
      fireEvent.scroll(list, makeScrollEvent(240, 900, 400));
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("false");
      expect(onCollapse).not.toHaveBeenCalled();
      expect(dismissSpy).not.toHaveBeenCalled();

      // Tapping outside title input on header dismisses keyboard and keeps header expanded
      fireEvent.press(getByTestId("expand-trigger"));
      expect(dismissSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("collapsed-state").props.children).toBe("false");

      // Simulate blur + keyboard hide -> header remains expanded even if scroll clamps to 0
      fireEvent(titleInput, "blur");
      keyboard.emit("keyboardDidHide");
      expect(getByTestId("editing-state").props.children).toBe("false");
      fireEvent.scroll(list, makeScrollEvent(0, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("false");

      // After keyboard is dismissed, intentional downward scroll collapses header normally without calling Keyboard.dismiss
      fireEvent.scroll(list, makeScrollEvent(80, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
      expect(onCollapse).toHaveBeenCalledTimes(1);
      expect(dismissSpy).toHaveBeenCalledTimes(1);
    } finally {
      keyboard.restore();
      dismissSpy.mockRestore();
    }
  });

  it("vertically centers 1-line and 2-line editor name input text on both iOS and Android", () => {
    const containerStyle = StyleSheet.flatten(
      editorHeaderStyles.nameFieldContainer
    );
    expect(containerStyle.justifyContent).toBe("center");

    const inputStyle = StyleSheet.flatten(editorHeaderStyles.headerTextInput);
    expect(inputStyle.textAlignVertical).toBe("center");
    expect(inputStyle.includeFontPadding).toBe(false);
    expect(inputStyle.minHeight).toBeUndefined();
    expect(inputStyle.maxHeight).toBe(EDITOR_NAME_INPUT_MAX_HEIGHT);
  });

  it("uses Spacing.md (16px) top margin on the shared expanded second-row style", () => {
    const expandedRowStyle = StyleSheet.flatten(
      editorHeaderStyles.expandedIndentedRow
    );
    expect(expandedRowStyle.marginTop).toBe(Spacing.md);
    expect(expandedRowStyle.marginTop).toBe(16);
  });

  it("drives bottom row, title cross-fade, and collapsed metadata animated styles continuously from collapseProgress on a 220ms timing transition", () => {
    expect(HEADER_ANIMATION_DURATION_MS).toBe(220);

    const withTimingSpy = jest.spyOn(Reanimated, "withTiming");
    try {
      const { getByTestId } = render(<HeaderHarness />);
      const list = getByTestId("list");
      const bottomRow = getByTestId("bottom-row-layer");

      // Expanded (p = 0): bottom row visible at full margin, input visible, collapsed title & meta hidden
      const expandedBottom = StyleSheet.flatten(bottomRow.props.style);
      expect(expandedBottom.opacity).toBe(1);
      expect(expandedBottom.marginTop).toBe(Spacing.md);
      expect(expandedBottom.overflow).toBe("hidden");

      const expandedInput = StyleSheet.flatten(
        getByTestId("title-input-layer").props.style
      );
      expect(expandedInput.opacity).toBe(1);

      const expandedCollapsedTitle = StyleSheet.flatten(
        getByTestId("collapsed-title-layer").props.style
      );
      expect(expandedCollapsedTitle.opacity).toBe(0);

      const expandedMeta = StyleSheet.flatten(
        getByTestId("collapsed-meta-layer").props.style
      );
      expect(expandedMeta.opacity).toBe(0);
      expect(expandedMeta.marginTop).toBe(0);
      expect(expandedMeta.maxHeight).toBe(0);

      // Measure expanded bottom row natural height = 84px
      fireEvent(bottomRow, "layout", {
        nativeEvent: { layout: { height: 84 } },
      });

      // Mid-transition (p = 0.5): all animated styles interpolate smoothly between 0 and 1
      withTimingSpy.mockImplementationOnce(() => 0.5);
      fireEvent.scroll(list, makeScrollEvent(40, 900, 400));

      expect(withTimingSpy).toHaveBeenCalledWith(1, {
        duration: HEADER_ANIMATION_DURATION_MS,
      });

      const midBottom = StyleSheet.flatten(
        getByTestId("bottom-row-layer").props.style
      );
      expect(midBottom.opacity).toBeCloseTo(0.5, 5);
      expect(midBottom.marginTop).toBeCloseTo(Spacing.md / 2, 5);
      expect(midBottom.maxHeight).toBeCloseTo(42, 5);

      const midInput = StyleSheet.flatten(
        getByTestId("title-input-layer").props.style
      );
      expect(midInput.opacity).toBeCloseTo(0.5, 5);

      const midCollapsedTitle = StyleSheet.flatten(
        getByTestId("collapsed-title-layer").props.style
      );
      expect(midCollapsedTitle.opacity).toBeCloseTo(0.5, 5);

      const midMeta = StyleSheet.flatten(
        getByTestId("collapsed-meta-layer").props.style
      );
      expect(midMeta.opacity).toBeCloseTo(0.5, 5);
      expect(midMeta.marginTop).toBeCloseTo(Spacing.xs / 2, 5);
      expect(midMeta.maxHeight).toBeGreaterThan(0);

      // Expand and collapse cleanly to full collapsed (p = 1)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.press(getByTestId("expand-trigger"));
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(80, 900, 400));

      const collapsedBottom = StyleSheet.flatten(
        getByTestId("bottom-row-layer").props.style
      );
      expect(collapsedBottom.opacity).toBe(0);
      expect(collapsedBottom.marginTop).toBe(0);
      expect(collapsedBottom.maxHeight).toBe(0);

      const collapsedInput = StyleSheet.flatten(
        getByTestId("title-input-layer").props.style
      );
      expect(collapsedInput.opacity).toBe(0);

      const collapsedTitle = StyleSheet.flatten(
        getByTestId("collapsed-title-layer").props.style
      );
      expect(collapsedTitle.opacity).toBe(1);

      const collapsedMeta = StyleSheet.flatten(
        getByTestId("collapsed-meta-layer").props.style
      );
      expect(collapsedMeta.opacity).toBe(1);
      expect(collapsedMeta.marginTop).toBe(Spacing.xs);
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("recovers full natural height across repeated collapse → expand → collapse cycles without mid-animation onLayout locking either row near zero", () => {
    const withTimingSpy = jest.spyOn(Reanimated, "withTiming");
    try {
      const { getByTestId } = render(<HeaderHarness />);
      const list = getByTestId("list");
      const bottomRow = getByTestId("bottom-row-layer");
      const collapsedMeta = getByTestId("collapsed-meta-layer");

      // Initial expanded rest: measure natural bottomRow height = 84px, and confirm maxHeight uses numeric unclamped ceiling (never undefined)
      fireEvent(bottomRow, "layout", {
        nativeEvent: { layout: { height: 84 } },
      });
      const initialExpandedMaxHeight = StyleSheet.flatten(
        getByTestId("bottom-row-layer").props.style
      ).maxHeight;
      expect(typeof initialExpandedMaxHeight).toBe("number");
      expect(initialExpandedMaxHeight).toBe(UNCLAMPED_HEADER_MAX_HEIGHT);

      // Cycle 1: Collapse (scroll down)
      // Simulate mid-animation onLayout on collapsedMeta with tiny height (3px) during transition lockout
      withTimingSpy.mockImplementationOnce(() => 0.25);
      fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
      fireEvent(collapsedMeta, "layout", {
        nativeEvent: { layout: { height: 3 } },
      });
      // Mid-animation tiny measurement must NOT shrink collapsedMeta target height
      // Let transition complete to p = 1 and advance past lockout
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      // Force settle to p = 1 via a clean expand + collapse or settle check:
      // Expand first, simulating mid-animation tiny onLayout (4px) on bottomRow while re-expanding!
      withTimingSpy.mockImplementationOnce(() => 0.95);
      fireEvent.scroll(list, makeScrollEvent(10, 900, 400));
      fireEvent(bottomRow, "layout", {
        nativeEvent: { layout: { height: 4 } },
      });

      // Even after the mid-animation 4px layout event, bottomRow must still target 84px (not 4px)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      // Collapse again to p = 0.5 -> bottomRow maxHeight must be 84 * 0.5 = 42 (not 4 * 0.5 = 2)
      withTimingSpy.mockImplementationOnce(() => 0.5);
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      const midBottomAfterReexpand = StyleSheet.flatten(
        getByTestId("bottom-row-layer").props.style
      );
      expect(midBottomAfterReexpand.maxHeight).toBeCloseTo(42, 5);

      // Re-expand to full rest (p = 0) -> bottomRow must have opacity 1 and numeric unclamped maxHeight (clearing any native maxHeight: 0)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(0, 900, 400));
      const fullyExpandedBottom = StyleSheet.flatten(
        getByTestId("bottom-row-layer").props.style
      );
      expect(fullyExpandedBottom.opacity).toBe(1);
      expect(fullyExpandedBottom.maxHeight).toBe(UNCLAMPED_HEADER_MAX_HEIGHT);

      // Collapse to full rest (p = 1) -> collapsedMeta must have opacity 1 and numeric unclamped maxHeight
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(80, 900, 400));
      const fullyCollapsedMeta = StyleSheet.flatten(
        getByTestId("collapsed-meta-layer").props.style
      );
      expect(fullyCollapsedMeta.opacity).toBe(1);
      expect(fullyCollapsedMeta.maxHeight).toBe(UNCLAMPED_HEADER_MAX_HEIGHT);

      // After lockout at full collapsed rest (p = 1), natural collapsedMeta height = 24px IS recorded
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent(collapsedMeta, "layout", {
        nativeEvent: { layout: { height: 24 } },
      });

      // Mid-animation expand (p = 0.5) uses the true 24px collapsedMeta height (24 * 0.5 = 12)
      withTimingSpy.mockImplementationOnce(() => 0.5);
      fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
      const midMetaAfterSettle = StyleSheet.flatten(
        getByTestId("collapsed-meta-layer").props.style
      );
      expect(midMetaAfterSettle.maxHeight).toBeCloseTo(12, 5);
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("records collapsedMeta natural height on initial mount while expanded and ignores mid-animation measurements during transitions", () => {
    const withTimingSpy = jest.spyOn(Reanimated, "withTiming");
    try {
      const { getByTestId } = render(<HeaderHarness />);
      const list = getByTestId("list");
      const collapsedMeta = getByTestId("collapsed-meta-layer");

      // Initial mount while expanded (isCollapsed === false, p === 0):
      // unconstrained inner collapsedSubheadContent fires onLayout with its natural 22px height
      expect(getByTestId("collapsed-state").props.children).toBe("false");
      fireEvent(collapsedMeta, "layout", {
        nativeEvent: { layout: { height: 22 } },
      });

      // Very first collapse to p = 0.5 must use the measured 22px (22 * 0.5 = 11), not the 36px fallback (18)
      withTimingSpy.mockImplementationOnce(() => 0.5);
      fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
      expect(
        StyleSheet.flatten(getByTestId("collapsed-meta-layer").props.style)
          .maxHeight
      ).toBeCloseTo(11, 5);

      // Mid-animation layout event (p = 0.5, inside lockout) must be ignored
      fireEvent(collapsedMeta, "layout", {
        nativeEvent: { layout: { height: 4 } },
      });

      // Settle to full collapse (p = 1) inside lockout -> layout event during lockout must still be ignored
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(0, 900, 400));
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(80, 900, 400));
      fireEvent(collapsedMeta, "layout", {
        nativeEvent: { layout: { height: 5 } },
      });

      // After lockout expires, expanding to p = 0.5 still uses the original 22px (22 * 0.5 = 11)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      withTimingSpy.mockImplementationOnce(() => 0.5);
      fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
      expect(
        StyleSheet.flatten(getByTestId("collapsed-meta-layer").props.style)
          .maxHeight
      ).toBeCloseTo(11, 5);
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("smoothly sizes the title container to the measured 1-line or 2-line collapsed title height and recovers across repeated collapse -> expand -> collapse cycles", () => {
    const withTimingSpy = jest.spyOn(Reanimated, "withTiming");
    try {
      const { getByTestId, rerender } = render(<HeaderHarness />);
      const list = getByTestId("list");
      const titleInputLayer = getByTestId("title-input-layer");
      const collapsedTitleLayer = getByTestId("collapsed-title-layer");

      // Measure natural 1-line expanded input (40px) and 1-line collapsed bold title (28px)
      fireEvent(titleInputLayer, "layout", {
        nativeEvent: { layout: { height: 40 } },
      });
      fireEvent(collapsedTitleLayer, "layout", {
        nativeEvent: { layout: { height: 28 } },
      });

      // Expanded (p = 0): container matches 1-line input height
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBe(40);

      // Mid-transition (p = 0.5): container interpolates cleanly between 40 and 28 -> 34
      withTimingSpy.mockImplementationOnce(() => 0.5);
      fireEvent.scroll(list, makeScrollEvent(40, 900, 400));
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBeCloseTo(34, 5);

      // Expand and collapse cleanly to full collapsed (p = 1)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.press(getByTestId("expand-trigger"));
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(80, 900, 400));

      // Full collapsed (p = 1) with 1-line title: container matches 28px
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBe(28);

      // Compact Play button narrows the title column during collapse lockout,
      // wrapping the collapsed bold title to 2 lines (56px): container must grow to 56px immediately
      fireEvent(collapsedTitleLayer, "layout", {
        nativeEvent: { layout: { height: 56 } },
      });
      rerender(<HeaderHarness />);
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBe(56);

      // Re-expand to p = 0: container recovers full expanded input height (40px)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.press(getByTestId("expand-trigger"));
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBe(40);

      // Input grows to 2 lines while expanded (64px)
      fireEvent(titleInputLayer, "layout", {
        nativeEvent: { layout: { height: 64 } },
      });
      rerender(<HeaderHarness />);
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBe(64);

      // Collapse again to p = 1: container sizes to 2-line collapsed height (56px)
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(120, 900, 400));
      expect(
        StyleSheet.flatten(getByTestId("title-container").props.style).height
      ).toBe(56);
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("expands a collapsed header on tap without auto-focusing the title input", () => {
    const focusSpy = jest
      .spyOn(TextInput.prototype, "focus")
      .mockImplementation(jest.fn());
    try {
      const { getByTestId } = render(<HeaderHarness />);
      const list = getByTestId("list");

      // Scroll down to collapse header legitimately
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");

      // Tap collapsed header -> expands cleanly without focusing title input
      fireEvent.press(getByTestId("expand-trigger"));
      expect(getByTestId("collapsed-state").props.children).toBe("false");
      expect(focusSpy).not.toHaveBeenCalled();
    } finally {
      focusSpy.mockRestore();
    }
  });

  it("blurs title input, clears editing state, and unlocks scroll-to-collapse and expand when keyboardDidHide fires without a preceding blur event", () => {
    const keyboard = mockKeyboardListeners();
    const blurSpy = jest
      .spyOn(TextInput.prototype, "blur")
      .mockClear()
      .mockImplementation(jest.fn());
    const onCollapse = jest.fn();

    try {
      const { getByTestId } = render(<HeaderHarness onCollapse={onCollapse} />);
      const list = getByTestId("list");
      const titleInput = getByTestId("title-input");

      // Focus title input and show soft keyboard
      fireEvent(titleInput, "focus");
      keyboard.emit("keyboardDidShow");
      expect(getByTestId("editing-state").props.children).toBe("true");

      // Dismiss keyboard via OS back button / hide key (keyboardDidHide without blur)
      keyboard.emit("keyboardDidHide");

      expect(blurSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("editing-state").props.children).toBe("false");

      // Downward scroll immediately collapses the header
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
      expect(onCollapse).toHaveBeenCalledTimes(1);

      // Upward scroll after lockout expands the header again
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent.scroll(list, makeScrollEvent(20, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("false");
    } finally {
      keyboard.restore();
      blurSpy.mockRestore();
    }
  });

  it("blurs title input, clears editing state, and unlocks scroll-to-collapse immediately on keyboardWillHide without waiting for keyboardDidHide", () => {
    const keyboard = mockKeyboardListeners();
    const blurSpy = jest
      .spyOn(TextInput.prototype, "blur")
      .mockClear()
      .mockImplementation(jest.fn());
    const onCollapse = jest.fn();

    try {
      const { getByTestId } = render(<HeaderHarness onCollapse={onCollapse} />);
      const list = getByTestId("list");
      const titleInput = getByTestId("title-input");

      // Focus title input and show soft keyboard (iOS willShow)
      fireEvent(titleInput, "focus");
      keyboard.emit("keyboardWillShow");
      expect(getByTestId("editing-state").props.children).toBe("true");

      // Keyboard begins hiding (keyboardWillHide fires before keyboardDidHide)
      keyboard.emit("keyboardWillHide");

      expect(blurSpy).toHaveBeenCalledTimes(1);
      expect(getByTestId("editing-state").props.children).toBe("false");

      // Downward scroll immediately collapses without waiting for keyboardDidHide
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
      expect(onCollapse).toHaveBeenCalledTimes(1);
    } finally {
      keyboard.restore();
      blurSpy.mockRestore();
    }
  });

  it("allows downward scroll to collapse and blurs title input when title is focused without a visible soft keyboard", () => {
    const blurSpy = jest
      .spyOn(TextInput.prototype, "blur")
      .mockClear()
      .mockImplementation(jest.fn());
    const onCollapse = jest.fn();

    try {
      const { getByTestId } = render(<HeaderHarness onCollapse={onCollapse} />);
      const list = getByTestId("list");
      const titleInput = getByTestId("title-input");

      // Focus title input with no soft keyboard shown (e.g., hardware keyboard or missed native blur)
      fireEvent(titleInput, "focus");
      expect(getByTestId("editing-state").props.children).toBe("true");

      // Downward scroll collapses header, blurs title input, and clears editing state
      fireEvent.scroll(list, makeScrollEvent(60, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
      expect(getByTestId("editing-state").props.children).toBe("false");
      expect(blurSpy).toHaveBeenCalledTimes(1);
      expect(onCollapse).toHaveBeenCalledTimes(1);

      // Focusing title input while collapsed still expands the header automatically
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      fireEvent(titleInput, "focus");
      expect(getByTestId("collapsed-state").props.children).toBe("false");
    } finally {
      blurSpy.mockRestore();
    }
  });
});
