import React from "react";
import { Keyboard, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

import {
  DEFAULT_HEADER_HEIGHT_DELTA,
  EDITOR_NAME_INPUT_MAX_HEIGHT,
  HEADER_COLLAPSE_SCROLL_DELTA,
  HEADER_TRANSITION_LOCKOUT_MS,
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
    handleListScroll,
    handleHeaderLayout,
    handleExpandAndFocus,
  } = useCollapsibleEditorHeader({ onCollapse, paused });

  return (
    <View>
      <View testID="header" onLayout={handleHeaderLayout}>
        <Text testID="collapsed-state">{String(isHeaderCollapsed)}</Text>
        <TouchableOpacity
          testID="expand-trigger"
          onPress={handleExpandAndFocus}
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

    // Immediately after collapse, viewport grows and layout clamps scroll offset upward and even to 0
    jest.advanceTimersByTime(50);
    fireEvent.scroll(list, makeScrollEvent(15, 900, 480));
    expect(getByTestId("collapsed-state").props.children).toBe("true");
    fireEvent.scroll(list, makeScrollEvent(0, 900, 480));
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

      // Intentional downward scroll past threshold collapses normally once unpaused
      fireEvent.scroll(list, makeScrollEvent(150, 900, 400));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
      expect(onCollapse).toHaveBeenCalledTimes(1);
      expect(dismissSpy).toHaveBeenCalledTimes(1);

      // Pause again while collapsed: layout shift to y=0 does not expand while paused
      jest.advanceTimersByTime(HEADER_TRANSITION_LOCKOUT_MS + 10);
      rerender(<HeaderHarness onCollapse={onCollapse} paused={true} />);
      fireEvent.scroll(list, makeScrollEvent(0, 900, 300));
      expect(getByTestId("collapsed-state").props.children).toBe("true");
    } finally {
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
});
