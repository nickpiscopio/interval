import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { ScrollShadow } from "../ScrollShadow";
import { useScrollShadow } from "../../hooks/useScrollShadow";
import Colors from "../../constants/Colors";
import { SCROLL_SHADOW_HEIGHT } from "../../constants/Spacing";

describe("ScrollShadow", () => {
  it("renders nothing when visible is false for top or bottom edges", () => {
    const { queryByTestId } = render(
      <>
        <ScrollShadow edge="top" visible={false} testID="top-shadow" />
        <ScrollShadow edge="bottom" visible={false} testID="bottom-shadow" />
      </>
    );

    expect(queryByTestId("top-shadow")).toBeNull();
    expect(queryByTestId("bottom-shadow")).toBeNull();
  });

  it("renders a standardized 12px top gradient overlay with pointer-events pass-through", () => {
    const { getByTestId } = render(
      <ScrollShadow edge="top" visible={true} testID="top-shadow" />
    );

    const shadow = getByTestId("top-shadow");
    expect(shadow.props.pointerEvents).toBe("none");
    expect(shadow.props.colors).toEqual([
      "rgba(0, 0, 0, 0.15)",
      "rgba(0, 0, 0, 0.05)",
      "transparent",
    ]);
    expect(Colors.scrollShadowTop).toEqual([
      "rgba(0, 0, 0, 0.15)",
      "rgba(0, 0, 0, 0.05)",
      "transparent",
    ]);
    expect(SCROLL_SHADOW_HEIGHT).toBe(12);
    expect(StyleSheet.flatten(shadow.props.style)).toEqual(
      expect.objectContaining({
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 12,
        zIndex: 9,
      })
    );
  });

  it("renders a 1px horizontal divider for edge='bottom' with pointer-events pass-through", () => {
    const { getByTestId } = render(
      <ScrollShadow edge="bottom" visible={true} testID="bottom-shadow" />
    );

    const divider = getByTestId("bottom-shadow");
    expect(divider.props.pointerEvents).toBe("none");
    expect(divider.props.colors).toBeUndefined();
    expect("scrollShadowBottom" in Colors).toBe(false);
    expect(StyleSheet.flatten(divider.props.style)).toEqual(
      expect.objectContaining({
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 1,
        backgroundColor: Colors.borderDefault,
        zIndex: 9,
      })
    );
  });

  it("applies custom edge offset and style overrides on top and bottom indicators", () => {
    const { getByTestId } = render(
      <>
        <ScrollShadow
          edge="top"
          visible={true}
          offset={64}
          style={{ left: -16, right: -16 }}
          testID="offset-top-shadow"
        />
        <ScrollShadow
          edge="bottom"
          visible={true}
          offset={24}
          style={{ left: -12, right: -12 }}
          testID="offset-bottom-divider"
        />
      </>
    );

    const topStyle = StyleSheet.flatten(getByTestId("offset-top-shadow").props.style);
    expect(topStyle).toEqual(
      expect.objectContaining({
        top: 64,
        left: -16,
        right: -16,
        height: 12,
      })
    );

    const bottomStyle = StyleSheet.flatten(
      getByTestId("offset-bottom-divider").props.style
    );
    expect(bottomStyle).toEqual(
      expect.objectContaining({
        bottom: 24,
        left: -12,
        right: -12,
        height: 1,
        backgroundColor: Colors.borderDefault,
      })
    );
  });
});

function ScrollShadowHarness({
  onExpose,
}: {
  onExpose?: (api: ReturnType<typeof useScrollShadow>) => void;
}) {
  const shadow = useScrollShadow();
  onExpose?.(shadow);

  return (
    <View style={{ flex: 1 }}>
      <ScrollShadow
        edge="top"
        visible={shadow.showTopShadow}
        testID="harness-top-shadow"
      />
      <ScrollView testID="harness-scroll" {...shadow.scrollProps} />
      <ScrollShadow
        edge="bottom"
        visible={shadow.showBottomShadow}
        testID="harness-bottom-shadow"
      />
    </View>
  );
}

describe("useScrollShadow", () => {
  it("shows the top shadow strictly when scroll offset is greater than zero and hides at top or negative bounce", () => {
    const { getByTestId, queryByTestId } = render(<ScrollShadowHarness />);
    const scrollView = getByTestId("harness-scroll");

    expect(scrollView.props.scrollEventThrottle).toBe(16);
    expect(queryByTestId("harness-top-shadow")).toBeNull();

    // Negative iOS overscroll bounce should NOT show top shadow
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: -12 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("harness-top-shadow")).toBeNull();

    // Positive offset shows top shadow
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 1 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(getByTestId("harness-top-shadow")).toBeTruthy();

    // Returning to offset 0 hides top shadow
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("harness-top-shadow")).toBeNull();
  });

  it("shows the bottom shadow strictly when content extends below the viewport and hides at the bottom", () => {
    const { getByTestId, queryByTestId } = render(<ScrollShadowHarness />);
    const scrollView = getByTestId("harness-scroll");

    expect(queryByTestId("harness-bottom-shadow")).toBeNull();

    // Initial mount layout + content size where content overflows viewport -> bottom shadow appears before scrolling
    fireEvent(scrollView, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 500 } },
    });
    fireEvent(scrollView, "contentSizeChange", 375, 1200);
    expect(getByTestId("harness-bottom-shadow")).toBeTruthy();

    // Mid-scroll still has content below -> bottom shadow stays visible
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 300 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(getByTestId("harness-bottom-shadow")).toBeTruthy();

    // Scrolled all the way to bottom (offset 700 + viewport 500 === content 1200) -> hides bottom shadow
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 700 },
        contentSize: { width: 375, height: 1200 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("harness-bottom-shadow")).toBeNull();

    // Content shrinking to fit within viewport keeps bottom shadow hidden even at top
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 400 },
        layoutMeasurement: { width: 375, height: 500 },
      },
    });
    expect(queryByTestId("harness-bottom-shadow")).toBeNull();
  });

  it("supports ReorderableList scroll state updates, offset updates, manual top control, and reset", () => {
    let api!: ReturnType<typeof useScrollShadow>;
    const { getByTestId, queryByTestId } = render(
      <ScrollShadowHarness onExpose={(next) => { api = next; }} />
    );

    const { act } = require("@testing-library/react-native");

    act(() => {
      api.onScrollStateChange({
        offsetY: 24,
        contentHeight: 1000,
        viewportHeight: 500,
      });
    });
    expect(getByTestId("harness-top-shadow")).toBeTruthy();
    expect(getByTestId("harness-bottom-shadow")).toBeTruthy();

    act(() => {
      api.onScrollStateChange({
        offsetY: 500,
        contentHeight: 1000,
        viewportHeight: 500,
      });
    });
    expect(getByTestId("harness-top-shadow")).toBeTruthy();
    expect(queryByTestId("harness-bottom-shadow")).toBeNull();

    act(() => {
      api.reset();
    });
    expect(queryByTestId("harness-top-shadow")).toBeNull();
    expect(queryByTestId("harness-bottom-shadow")).toBeNull();

    act(() => {
      api.updateFromOffset(15);
    });
    expect(getByTestId("harness-top-shadow")).toBeTruthy();

    act(() => {
      api.setTopShadowVisible(false);
    });
    expect(queryByTestId("harness-top-shadow")).toBeNull();
  });
});
