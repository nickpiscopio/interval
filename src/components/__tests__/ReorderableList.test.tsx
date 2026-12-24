import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import * as Reanimated from "react-native-reanimated";
import { GestureHandlerRootView, State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";
import { render, fireEvent, act } from "@testing-library/react-native";

import ReorderableList, {
  ReorderableListRef,
  computeTargetIndex,
  computeItemShift,
  computeDropTranslateY,
  reorderArray,
  ItemLayout,
} from "../ReorderableList";

describe("ReorderableList pure geometry & reorder helpers", () => {
  const uniformLayouts: ItemLayout[] = [
    { y: 0, height: 60 },
    { y: 68, height: 60 },
    { y: 136, height: 60 },
    { y: 204, height: 60 },
  ];

  const variableLayouts: ItemLayout[] = [
    { y: 0, height: 80 },
    { y: 88, height: 50 },
    { y: 146, height: 60 },
  ];

  describe("computeTargetIndex", () => {
    it("returns the same index when drag translation stays within the current slot", () => {
      expect(computeTargetIndex(1, 0, uniformLayouts)).toBe(1);
      expect(computeTargetIndex(1, 20, uniformLayouts)).toBe(1);
      expect(computeTargetIndex(1, -20, uniformLayouts)).toBe(1);
    });

    it("computes the new index when dragging down past neighbor midpoints", () => {
      // Item 0 center is at 30. Item 1 midpoint is 98 (delta > 68), Item 2 midpoint is 166 (delta > 136)
      expect(computeTargetIndex(0, 75, uniformLayouts)).toBe(1);
      expect(computeTargetIndex(0, 145, uniformLayouts)).toBe(2);
      expect(computeTargetIndex(0, 220, uniformLayouts)).toBe(3);
    });

    it("computes the new index when dragging up past neighbor midpoints", () => {
      // Item 3 center is at 234. Item 2 midpoint is 166 (delta < -68), Item 1 midpoint is 98 (delta < -136)
      expect(computeTargetIndex(3, -75, uniformLayouts)).toBe(2);
      expect(computeTargetIndex(3, -145, uniformLayouts)).toBe(1);
      expect(computeTargetIndex(3, -220, uniformLayouts)).toBe(0);
    });

    it("clamps out-of-bounds drag translations and invalid fromIndex values", () => {
      expect(computeTargetIndex(0, 1000, uniformLayouts)).toBe(3);
      expect(computeTargetIndex(3, -1000, uniformLayouts)).toBe(0);
      expect(computeTargetIndex(-5, 0, uniformLayouts)).toBe(0);
      expect(computeTargetIndex(99, 0, uniformLayouts)).toBe(3);
      expect(computeTargetIndex(0, 50, [])).toBe(0);
    });
  });

  describe("computeItemShift", () => {
    it("shifts intervening rows up when dragging an item down", () => {
      // Dragging item 0 (stride 68) to index 2: items 1 and 2 shift up by -68, item 3 stays at 0
      expect(computeItemShift(1, 0, 2, uniformLayouts)).toBe(-68);
      expect(computeItemShift(2, 0, 2, uniformLayouts)).toBe(-68);
      expect(computeItemShift(3, 0, 2, uniformLayouts)).toBe(0);
    });

    it("shifts intervening rows down when dragging an item up", () => {
      // Dragging item 3 (stride 68) to index 1: items 1 and 2 shift down by +68, item 0 stays at 0
      expect(computeItemShift(0, 3, 1, uniformLayouts)).toBe(0);
      expect(computeItemShift(1, 3, 1, uniformLayouts)).toBe(68);
      expect(computeItemShift(2, 3, 1, uniformLayouts)).toBe(68);
    });

    it("returns 0 when target equals fromIndex or for the active item itself", () => {
      expect(computeItemShift(1, 1, 1, uniformLayouts)).toBe(0);
      expect(computeItemShift(2, 1, 1, uniformLayouts)).toBe(0);
      expect(computeItemShift(0, 0, 2, uniformLayouts)).toBe(0);
    });

    it("computes exact shift for variable-height rows including the last item", () => {
      // Dragging item 0 (height 80 + gap 8 = 88) to index 2
      expect(computeItemShift(1, 0, 2, variableLayouts)).toBe(-88);
      expect(computeItemShift(2, 0, 2, variableLayouts)).toBe(-88);
      // Dragging last item 2 (height 60 + gap 8 = 68) to index 0
      expect(computeItemShift(0, 2, 0, variableLayouts)).toBe(68);
      expect(computeItemShift(1, 2, 0, variableLayouts)).toBe(68);
    });
  });

  describe("computeDropTranslateY", () => {
    it("returns 0 when dropping back in the original position", () => {
      expect(computeDropTranslateY(1, 1, uniformLayouts)).toBe(0);
    });

    it("returns exact target slot translation when moving down or up", () => {
      expect(computeDropTranslateY(0, 2, uniformLayouts)).toBe(136);
      expect(computeDropTranslateY(3, 1, uniformLayouts)).toBe(-136);
      // Variable height: item 0 (y=0, h=80) to index 2 (y=146, h=60) -> lands at 146 + 60 - 80 - 0 = 126
      expect(computeDropTranslateY(0, 2, variableLayouts)).toBe(126);
      // Variable height: item 2 (y=146, h=60) to index 0 (y=0, h=80) -> lands at 0 - 146 = -146
      expect(computeDropTranslateY(2, 0, variableLayouts)).toBe(-146);
    });
  });

  describe("reorderArray", () => {
    const items = ["a", "b", "c", "d"];

    it("moves an item down immutably", () => {
      const result = reorderArray(items, 0, 2);
      expect(result).toEqual(["b", "c", "a", "d"]);
      expect(items).toEqual(["a", "b", "c", "d"]);
    });

    it("moves an item up immutably", () => {
      const result = reorderArray(items, 3, 1);
      expect(result).toEqual(["a", "d", "b", "c"]);
    });

    it("returns an unchanged copy when from === to or when indices are out of bounds", () => {
      expect(reorderArray(items, 1, 1)).toEqual(["a", "b", "c", "d"]);
      expect(reorderArray(items, -2, 10)).toEqual(["b", "c", "d", "a"]);
      expect(reorderArray([], 0, 0)).toEqual([]);
    });
  });
});

interface TestItem {
  id: string;
  label: string;
}

describe("ReorderableList component", () => {
  const sampleItems: TestItem[] = [
    { id: "1", label: "Warmup" },
    { id: "2", label: "Sprint" },
    { id: "3", label: "Rest" },
  ];

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const renderWithRoot = (ui: React.ReactElement) =>
    render(<GestureHandlerRootView>{ui}</GestureHandlerRootView>);

  it("renders all items along with optional ListHeaderComponent and ListFooterComponent", () => {
    const Header = () => <Text testID="list-header">Header</Text>;
    const { getByText, getByTestId } = renderWithRoot(
      <ReorderableList
        testID="reorder-list"
        data={sampleItems}
        keyExtractor={(item) => item.id}
        onDragEnd={jest.fn()}
        ListHeaderComponent={Header}
        ListFooterComponent={<Text testID="list-footer">Footer</Text>}
        renderItem={({ item, index, getIndex, isActive }) => (
          <View testID={`row-${item.id}`}>
            <Text>{`${item.label}-${index}-${getIndex()}-${isActive}`}</Text>
          </View>
        )}
      />
    );

    expect(getByTestId("list-header")).toBeTruthy();
    expect(getByTestId("list-footer")).toBeTruthy();
    expect(getByText("Warmup-0-0-false")).toBeTruthy();
    expect(getByText("Sprint-1-1-false")).toBeTruthy();
    expect(getByText("Rest-2-2-false")).toBeTruthy();
  });

  it("reports scroll offset via onScrollOffsetChange and forwards onScroll and onContentSizeChange", () => {
    const onScrollOffsetChange = jest.fn();
    const onScroll = jest.fn();
    const onContentSizeChange = jest.fn();

    const { getByTestId } = renderWithRoot(
      <ReorderableList
        testID="reorder-list"
        data={sampleItems}
        keyExtractor={(item) => item.id}
        onDragEnd={jest.fn()}
        onScrollOffsetChange={onScrollOffsetChange}
        onScroll={onScroll}
        onContentSizeChange={onContentSizeChange}
        renderItem={({ item }) => <Text>{item.label}</Text>}
      />
    );

    const scrollView = getByTestId("reorder-list");
    const scrollEvent = {
      nativeEvent: {
        contentOffset: { x: 0, y: 42 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 600 },
      },
    };

    fireEvent.scroll(scrollView, scrollEvent);
    expect(onScrollOffsetChange).toHaveBeenCalledWith(42);
    expect(onScroll).toHaveBeenCalledTimes(1);

    fireEvent(scrollView, "contentSizeChange", 375, 800);
    expect(onContentSizeChange).toHaveBeenCalledWith(375, 800);
  });

  it("reports scroll offset and bottom-reach state via onScrollStateChange across layout, content resize, and scroll", () => {
    const onScrollStateChange = jest.fn();

    const { getByTestId } = renderWithRoot(
      <ReorderableList
        testID="reorder-list"
        data={sampleItems}
        keyExtractor={(item) => item.id}
        onDragEnd={jest.fn()}
        onScrollStateChange={onScrollStateChange}
        renderItem={({ item }) => <Text>{item.label}</Text>}
      />
    );

    const scrollView = getByTestId("reorder-list");

    // Measure viewport (400px) and overflowing content (800px) before any scroll
    fireEvent(scrollView, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 400 } },
    });
    fireEvent(scrollView, "contentSizeChange", 375, 800);

    expect(onScrollStateChange).toHaveBeenLastCalledWith({
      offsetY: 0,
      contentHeight: 800,
      viewportHeight: 400,
      isScrolled: false,
      hasMoreBelow: true,
    });

    // Scroll mid-list
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 120 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 400 },
      },
    });
    expect(onScrollStateChange).toHaveBeenLastCalledWith({
      offsetY: 120,
      contentHeight: 800,
      viewportHeight: 400,
      isScrolled: true,
      hasMoreBelow: true,
    });

    // Scroll to bottom (within sub-pixel threshold)
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 398 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 400 },
      },
    });
    expect(onScrollStateChange).toHaveBeenLastCalledWith({
      offsetY: 398,
      contentHeight: 800,
      viewportHeight: 400,
      isScrolled: true,
      hasMoreBelow: false,
    });

    // Scroll back to top
    fireEvent.scroll(scrollView, {
      nativeEvent: {
        contentOffset: { x: 0, y: 0 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 400 },
      },
    });
    expect(onScrollStateChange).toHaveBeenLastCalledWith({
      offsetY: 0,
      contentHeight: 800,
      viewportHeight: 400,
      isScrolled: false,
      hasMoreBelow: true,
    });

    // Content shrinks to fit inside viewport -> hasMoreBelow becomes false
    fireEvent(scrollView, "contentSizeChange", 375, 300);
    expect(onScrollStateChange).toHaveBeenLastCalledWith({
      offsetY: 0,
      contentHeight: 300,
      viewportHeight: 400,
      isScrolled: false,
      hasMoreBelow: false,
    });
  });

  it("exposes imperative scrollToEnd, scrollToOffset, and scrollToIndex via ref", () => {
    const scrollToEndSpy = jest
      .spyOn(ScrollView.prototype, "scrollToEnd")
      .mockImplementation(() => {});
    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => {});

    const listRef = React.createRef<ReorderableListRef>();

    const { getByTestId } = renderWithRoot(
      <ReorderableList
        ref={listRef}
        testID="reorder-list"
        data={sampleItems}
        keyExtractor={(item) => item.id}
        onDragEnd={jest.fn()}
        renderItem={({ item }) => <Text>{item.label}</Text>}
      />
    );

    // Measure item layouts
    fireEvent(getByTestId("reorderable-item-0"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 343, height: 60 } },
    });
    fireEvent(getByTestId("reorderable-item-1"), "layout", {
      nativeEvent: { layout: { x: 0, y: 68, width: 343, height: 60 } },
    });
    fireEvent(getByTestId("reorderable-item-2"), "layout", {
      nativeEvent: { layout: { x: 0, y: 136, width: 343, height: 60 } },
    });

    listRef.current?.scrollToEnd({ animated: true });
    expect(scrollToEndSpy).toHaveBeenCalledWith({ animated: true });

    listRef.current?.scrollToOffset({ offset: 50, animated: false });
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 50, animated: false });

    listRef.current?.scrollToIndex({ index: 2, animated: true });
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 136, animated: true });

    // Unmeasured index past measured items falls back to scrollToEnd
    listRef.current?.scrollToIndex({ index: 5, animated: true });
    expect(scrollToEndSpy).toHaveBeenCalledTimes(2);

    // getScrollOffset tracks the latest scroll offset
    expect(listRef.current?.getScrollOffset()).toBe(0);
    fireEvent.scroll(getByTestId("reorder-list"), {
      nativeEvent: {
        contentOffset: { x: 0, y: 84 },
        contentSize: { width: 375, height: 800 },
        layoutMeasurement: { width: 375, height: 400 },
      },
    });
    expect(listRef.current?.getScrollOffset()).toBe(84);
  });

  it("defers scrollToIndex until an unmeasured in-bounds target reports onLayout and scrolls to its exact y offset", () => {
    jest.useFakeTimers();
    const scrollToEndSpy = jest
      .spyOn(ScrollView.prototype, "scrollToEnd")
      .mockImplementation(() => {});
    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => {});
    scrollToEndSpy.mockClear();
    scrollToSpy.mockClear();

    try {
      const listRef = React.createRef<ReorderableListRef>();

      const { getByTestId } = renderWithRoot(
        <ReorderableList
          ref={listRef}
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragEnd={jest.fn()}
          renderItem={({ item }) => <Text>{item.label}</Text>}
        />
      );

      // Item 2 has not measured yet
      listRef.current?.scrollToIndex({ index: 2, animated: true, viewOffset: 16 });
      expect(scrollToSpy).not.toHaveBeenCalled();
      expect(scrollToEndSpy).not.toHaveBeenCalled();

      // Measuring an unrelated item does not trigger the scroll
      fireEvent(getByTestId("reorderable-item-0"), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 343, height: 60 } },
      });
      expect(scrollToSpy).not.toHaveBeenCalled();
      expect(scrollToEndSpy).not.toHaveBeenCalled();

      // Measuring item 2 immediately scrolls to its exact y offset minus viewOffset
      fireEvent(getByTestId("reorderable-item-2"), "layout", {
        nativeEvent: { layout: { x: 0, y: 220, width: 343, height: 60 } },
      });
      expect(scrollToSpy).toHaveBeenCalledTimes(1);
      expect(scrollToSpy).toHaveBeenCalledWith({ y: 204, animated: true });
      expect(scrollToEndSpy).not.toHaveBeenCalled();

      // Advancing timers does not trigger a spurious fallback scrollToEnd
      act(() => {
        jest.advanceTimersByTime(500);
      });
      expect(scrollToEndSpy).not.toHaveBeenCalled();
    } finally {
      scrollToEndSpy.mockRestore();
      scrollToSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("supersedes stale pending scrollToIndex requests and falls back to scrollToEnd if layout never arrives", () => {
    jest.useFakeTimers();
    const scrollToEndSpy = jest
      .spyOn(ScrollView.prototype, "scrollToEnd")
      .mockImplementation(() => {});
    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => {});
    scrollToEndSpy.mockClear();
    scrollToSpy.mockClear();

    try {
      const listRef = React.createRef<ReorderableListRef>();

      const { getByTestId } = renderWithRoot(
        <ReorderableList
          ref={listRef}
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragEnd={jest.fn()}
          renderItem={({ item }) => <Text>{item.label}</Text>}
        />
      );

      // Queue index 1, then supersede with index 2
      listRef.current?.scrollToIndex({ index: 1, animated: false });
      listRef.current?.scrollToIndex({ index: 2, animated: true });

      // Layout for stale index 1 must NOT trigger scroll
      fireEvent(getByTestId("reorderable-item-1"), "layout", {
        nativeEvent: { layout: { x: 0, y: 68, width: 343, height: 60 } },
      });
      expect(scrollToSpy).not.toHaveBeenCalled();
      expect(scrollToEndSpy).not.toHaveBeenCalled();

      // If index 2 never measures, safe fallback timer triggers scrollToEnd
      act(() => {
        jest.advanceTimersByTime(300);
      });
      expect(scrollToEndSpy).toHaveBeenCalledTimes(1);
      expect(scrollToEndSpy).toHaveBeenCalledWith({ animated: true });
    } finally {
      scrollToEndSpy.mockRestore();
      scrollToSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it("bounds the inner ScrollView to its container height with flex: 1", () => {
    const { getByTestId } = renderWithRoot(
      <ReorderableList
        testID="reorder-list"
        data={sampleItems}
        keyExtractor={(item) => item.id}
        onDragEnd={jest.fn()}
        renderItem={({ item }) => <Text>{item.label}</Text>}
      />
    );

    const scrollViewStyle = StyleSheet.flatten(getByTestId("reorder-list").props.style);
    expect(scrollViewStyle?.flex).toBe(1);
  });

  describe("drag lifecycle", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    function measureRows(getByTestId: (id: string) => any, count: number) {
      for (let i = 0; i < count; i++) {
        fireEvent(getByTestId(`reorderable-item-${i}`), "layout", {
          nativeEvent: { layout: { x: 0, y: i * 68, width: 343, height: 60 } },
        });
      }
    }

    it("activates drag on handle pressIn, triggers haptics, calls onDragBegin, and commits moving an item down", () => {
      const onDragBegin = jest.fn();
      const onDragEnd = jest.fn();

      function ControlledList() {
        const [items, setItems] = useState(sampleItems);
        return (
          <ReorderableList
            testID="reorder-list"
            data={items}
            keyExtractor={(item) => item.id}
            onDragBegin={onDragBegin}
            onDragEnd={(params) => {
              onDragEnd(params);
              setItems(params.data);
            }}
            renderItem={({ item, drag, isActive }) => (
              <View testID={`row-${item.id}`}>
                <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                  <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
                </TouchableOpacity>
              </View>
            )}
          />
        );
      }

      const { getByTestId, getByText } = renderWithRoot(<ControlledList />);
      measureRows(getByTestId, sampleItems.length);

      // Start drag on first item (index 0) via handle pressIn
      fireEvent(getByTestId("handle-1"), "pressIn");

      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
      expect(onDragBegin).toHaveBeenCalledWith(0);
      expect(getByText("Warmup:active")).toBeTruthy();
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(false);

      // Active row gets elevated zIndex, floating shadow, and active scale
      const activeRowStyle = StyleSheet.flatten(
        getByTestId("reorderable-item-0").props.style
      );
      expect(activeRowStyle.zIndex).toBe(100);
      expect(activeRowStyle.elevation).toBe(6);
      expect(activeRowStyle.shadowOpacity).toBe(0.1);

      // Drag down past index 1 and 2 (stride 68 * 2 = 136, use 150)
      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 150 },
          { state: State.END, translationY: 150 },
        ]);
      });

      expect(onDragEnd).toHaveBeenCalledTimes(1);
      expect(onDragEnd).toHaveBeenCalledWith({
        data: [sampleItems[1], sampleItems[2], sampleItems[0]],
        from: 0,
        to: 2,
      });

      // After commit, isActive resets cleanly and scrolling is re-enabled
      expect(getByText("Warmup:idle")).toBeTruthy();
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(true);

      // Immediately after drop commit, every reordered row must have zeroed
      // transforms and resting elevation (no stale-index active or shift pass)
      for (let i = 0; i < sampleItems.length; i++) {
        const committedRowStyle = StyleSheet.flatten(
          getByTestId(`reorderable-item-${i}`).props.style
        );
        expect(committedRowStyle.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
        expect(committedRowStyle.zIndex).toBe(0);
        expect(committedRowStyle.elevation).toBe(0);
        expect(committedRowStyle.shadowOpacity).toBe(0);
      }

      // A subsequent drag starts immediately without being blocked, confirming
      // useLayoutEffect synchronously reset the UI-thread drag shared values
      fireEvent(getByTestId("handle-2"), "pressIn");
      expect(onDragBegin).toHaveBeenCalledTimes(2);
      expect(onDragBegin).toHaveBeenLastCalledWith(0);

      // Dropping back in place resets transforms cleanly to 0
      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 0 },
          { state: State.END, translationY: 0 },
        ]);
      });

      const settledRowStyle = StyleSheet.flatten(
        getByTestId("reorderable-item-0").props.style
      );
      expect(settledRowStyle.zIndex).toBe(0);
      expect(settledRowStyle.elevation).toBe(0);
      expect(settledRowStyle.shadowOpacity).toBe(0);
      expect(settledRowStyle.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
    });

    it("activates drag on row longPress and commits moving an item up", () => {
      const onDragBegin = jest.fn();
      const onDragEnd = jest.fn();

      function ControlledList() {
        const [items, setItems] = useState(sampleItems);
        return (
          <ReorderableList
            testID="reorder-list"
            data={items}
            keyExtractor={(item) => item.id}
            onDragBegin={onDragBegin}
            onDragEnd={(params) => {
              onDragEnd(params);
              setItems(params.data);
            }}
            renderItem={({ item, drag, isActive }) => (
              <TouchableOpacity
                testID={`row-${item.id}`}
                onLongPress={drag}
                delayLongPress={250}
              >
                <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
              </TouchableOpacity>
            )}
          />
        );
      }

      const { getByTestId, getByText } = renderWithRoot(<ControlledList />);
      measureRows(getByTestId, sampleItems.length);

      // Long-press third item (index 2)
      fireEvent(getByTestId("row-3"), "longPress");
      expect(onDragBegin).toHaveBeenCalledWith(2);
      expect(getByText("Rest:active")).toBeTruthy();

      // Drag up past index 1 and 0
      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: -150 },
          { state: State.END, translationY: -150 },
        ]);
      });

      expect(onDragEnd).toHaveBeenCalledWith({
        data: [sampleItems[2], sampleItems[0], sampleItems[1]],
        from: 2,
        to: 0,
      });
      expect(getByText("Rest:idle")).toBeTruthy();

      for (let i = 0; i < sampleItems.length; i++) {
        const committedRowStyle = StyleSheet.flatten(
          getByTestId(`reorderable-item-${i}`).props.style
        );
        expect(committedRowStyle.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
        expect(committedRowStyle.zIndex).toBe(0);
        expect(committedRowStyle.elevation).toBe(0);
        expect(committedRowStyle.shadowOpacity).toBe(0);
      }
    });

    it("handles dropping back in the original position smoothly without changing order", () => {
      const onDragEnd = jest.fn();

      const { getByTestId, getByText } = renderWithRoot(
        <ReorderableList
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragEnd={onDragEnd}
          renderItem={({ item, drag, isActive }) => (
            <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
              <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
            </TouchableOpacity>
          )}
        />
      );
      measureRows(getByTestId, sampleItems.length);

      fireEvent(getByTestId("handle-2"), "pressIn");
      expect(getByText("Sprint:active")).toBeTruthy();

      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 10 },
          { state: State.END, translationY: 10 },
        ]);
      });

      expect(onDragEnd).toHaveBeenCalledWith({
        data: sampleItems,
        from: 1,
        to: 1,
      });
      expect(getByText("Sprint:idle")).toBeTruthy();
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(true);
    });

    it("does not start dragging on a single-item list and respects hapticsEnabled={false}", () => {
      const onDragBegin = jest.fn();

      const { getByTestId, rerender } = renderWithRoot(
        <ReorderableList
          testID="reorder-list"
          data={[sampleItems[0]]}
          keyExtractor={(item) => item.id}
          onDragBegin={onDragBegin}
          onDragEnd={jest.fn()}
          renderItem={({ item, drag }) => (
            <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
              <Text>{item.label}</Text>
            </TouchableOpacity>
          )}
        />
      );

      fireEvent(getByTestId("handle-1"), "pressIn");
      expect(onDragBegin).not.toHaveBeenCalled();
      expect(Haptics.impactAsync).not.toHaveBeenCalled();

      // Now render 2 items with hapticsEnabled={false}
      rerender(
        <GestureHandlerRootView>
          <ReorderableList
            testID="reorder-list"
            data={sampleItems.slice(0, 2)}
            keyExtractor={(item) => item.id}
            hapticsEnabled={false}
            onDragBegin={onDragBegin}
            onDragEnd={jest.fn()}
            renderItem={({ item, drag }) => (
              <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                <Text>{item.label}</Text>
              </TouchableOpacity>
            )}
          />
        </GestureHandlerRootView>
      );

      fireEvent(getByTestId("handle-1"), "pressIn");
      expect(onDragBegin).toHaveBeenCalledWith(0);
      expect(Haptics.impactAsync).not.toHaveBeenCalled();
    });

    it("resets transforms via safety fallback if parent does not update data in onDragEnd", () => {
      jest.useFakeTimers();
      const onDragEnd = jest.fn();
      const onDragBegin = jest.fn();

      const { getByTestId } = renderWithRoot(
        <ReorderableList
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragBegin={onDragBegin}
          onDragEnd={onDragEnd}
          renderItem={({ item, drag }) => (
            <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
              <Text>{item.label}</Text>
            </TouchableOpacity>
          )}
        />
      );
      measureRows(getByTestId, sampleItems.length);

      fireEvent(getByTestId("handle-1"), "pressIn");
      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 150 },
          { state: State.END, translationY: 150 },
        ]);
      });

      expect(onDragEnd).toHaveBeenCalledTimes(1);

      // Flush requestAnimationFrame safety fallback
      act(() => {
        jest.runAllTimers();
      });

      // A subsequent drag should be allowed cleanly
      fireEvent(getByTestId("handle-2"), "pressIn");
      expect(onDragBegin).toHaveBeenCalledWith(1);

      jest.useRealTimers();
    });

    it("guards transforms against stale indices and resets drag state if data reorders mid-drag", () => {
      const onDragBegin = jest.fn();
      const onDragEnd = jest.fn();

      const { getByTestId, getByText, rerender } = renderWithRoot(
        <ReorderableList
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragBegin={onDragBegin}
          onDragEnd={onDragEnd}
          renderItem={({ item, drag, isActive }) => (
            <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
              <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
            </TouchableOpacity>
          )}
        />
      );
      measureRows(getByTestId, sampleItems.length);

      // Start dragging item 0 ("Warmup")
      fireEvent(getByTestId("handle-1"), "pressIn");
      expect(onDragBegin).toHaveBeenCalledWith(0);
      expect(getByText("Warmup:active")).toBeTruthy();

      // Reorder data externally before drop completes
      rerender(
        <GestureHandlerRootView>
          <ReorderableList
            testID="reorder-list"
            data={[sampleItems[1], sampleItems[2], sampleItems[0]]}
            keyExtractor={(item) => item.id}
            onDragBegin={onDragBegin}
            onDragEnd={onDragEnd}
            renderItem={({ item, drag, isActive }) => (
              <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
              </TouchableOpacity>
            )}
          />
        </GestureHandlerRootView>
      );

      // Every row immediately resets to neutral transforms with no stale-index match
      for (let i = 0; i < sampleItems.length; i++) {
        const rowStyle = StyleSheet.flatten(
          getByTestId(`reorderable-item-${i}`).props.style
        );
        expect(rowStyle.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
        expect(rowStyle.zIndex).toBe(0);
        expect(rowStyle.elevation).toBe(0);
        expect(rowStyle.shadowOpacity).toBe(0);
      }

      // Active state and scrollEnabled reset cleanly and a new drag is allowed
      expect(getByText("Warmup:idle")).toBeTruthy();
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(true);

      fireEvent(getByTestId("handle-2"), "pressIn");
      expect(onDragBegin).toHaveBeenCalledTimes(2);
      expect(onDragBegin).toHaveBeenLastCalledWith(0);
    });

    it("waits for both drop translation and shadow/scale progress springs to settle before calling onDragEnd", () => {
      const Reanimated = require("react-native-reanimated");
      const pendingCallbacks: Array<{ toValue: number; cb: (finished?: boolean) => void }> = [];
      const withSpringSpy = jest
        .spyOn(Reanimated, "withSpring")
        .mockImplementation((toValue: number, _config: unknown, callback?: (finished?: boolean) => void) => {
          if (typeof callback === "function") {
            pendingCallbacks.push({ toValue, cb: callback });
          }
          return toValue;
        });

      const onDragEnd = jest.fn();

      function ControlledList() {
        const [items, setItems] = useState(sampleItems);
        return (
          <ReorderableList
            testID="reorder-list"
            data={items}
            keyExtractor={(item) => item.id}
            onDragEnd={(params) => {
              onDragEnd(params);
              setItems(params.data);
            }}
            renderItem={({ item, drag, isActive }) => (
              <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
              </TouchableOpacity>
            )}
          />
        );
      }

      const { getByTestId } = renderWithRoot(<ControlledList />);
      measureRows(getByTestId, sampleItems.length);

      fireEvent(getByTestId("handle-1"), "pressIn");
      pendingCallbacks.length = 0;

      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 150 },
          { state: State.END, translationY: 150 },
        ]);
      });

      // Both translation (dropY=136) and progress (0) springs should register settlement callbacks
      expect(pendingCallbacks.length).toBe(2);
      expect(onDragEnd).not.toHaveBeenCalled();

      // Translation settles first (e.g. user released right on target slot) — must NOT commit yet
      act(() => {
        pendingCallbacks[0].cb(true);
      });
      expect(onDragEnd).not.toHaveBeenCalled();

      // Once shadow/scale progress spring also settles, onDragEnd commits once
      act(() => {
        pendingCallbacks[1].cb(true);
      });
      expect(onDragEnd).toHaveBeenCalledTimes(1);
      expect(onDragEnd).toHaveBeenCalledWith({
        data: [sampleItems[1], sampleItems[2], sampleItems[0]],
        from: 0,
        to: 2,
      });

      withSpringSpy.mockRestore();
    });

    it("holds settled drop transforms until reordered data commits instead of resetting prematurely on the first frame", () => {
      jest.useFakeTimers();
      let pendingNextData: TestItem[] | null = null;
      const onDragBegin = jest.fn();
      const onDragEnd = jest.fn(({ data }: { data: TestItem[] }) => {
        pendingNextData = data;
      });

      const { getByTestId, getByText, rerender } = renderWithRoot(
        <ReorderableList
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragBegin={onDragBegin}
          onDragEnd={onDragEnd}
          renderItem={({ item, drag, isActive }) => (
            <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
              <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
            </TouchableOpacity>
          )}
        />
      );
      measureRows(getByTestId, sampleItems.length);

      fireEvent(getByTestId("handle-1"), "pressIn");
      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 150 },
          { state: State.END, translationY: 150 },
        ]);
      });

      expect(onDragEnd).toHaveBeenCalledTimes(1);
      expect(pendingNextData).toEqual([sampleItems[1], sampleItems[2], sampleItems[0]]);

      // Before parent commits the new data, advancing 1 frame must NOT trigger the
      // safety fallback — settled transform and scroll lock hold steady
      act(() => {
        jest.advanceTimersToNextTimer(1);
      });
      rerender(
        <GestureHandlerRootView>
          <ReorderableList
            testID="reorder-list"
            data={sampleItems}
            keyExtractor={(item) => item.id}
            onDragBegin={onDragBegin}
            onDragEnd={onDragEnd}
            renderItem={({ item, drag, isActive }) => (
              <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
              </TouchableOpacity>
            )}
          />
        </GestureHandlerRootView>
      );
      const heldRowStyle = StyleSheet.flatten(
        getByTestId("reorderable-item-0").props.style
      );
      expect(heldRowStyle.transform).toEqual([{ translateY: 136 }, { scale: 1 }]);
      expect(getByText("Warmup:active")).toBeTruthy();
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(false);

      // Once parent commits the reordered data, all rows immediately render neutral transforms
      rerender(
        <GestureHandlerRootView>
          <ReorderableList
            testID="reorder-list"
            data={pendingNextData!}
            keyExtractor={(item) => item.id}
            onDragBegin={onDragBegin}
            onDragEnd={onDragEnd}
            renderItem={({ item, drag, isActive }) => (
              <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
              </TouchableOpacity>
            )}
          />
        </GestureHandlerRootView>
      );

      for (let i = 0; i < sampleItems.length; i++) {
        const committedRowStyle = StyleSheet.flatten(
          getByTestId(`reorderable-item-${i}`).props.style
        );
        expect(committedRowStyle.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
        expect(committedRowStyle.zIndex).toBe(0);
        expect(committedRowStyle.elevation).toBe(0);
        expect(committedRowStyle.shadowOpacity).toBe(0);
      }
      expect(getByText("Warmup:idle")).toBeTruthy();
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(true);

      // Even before post-commit cleanup frame runs, a new drag can begin immediately
      fireEvent(getByTestId("handle-2"), "pressIn");
      expect(onDragBegin).toHaveBeenCalledTimes(2);
      expect(onDragBegin).toHaveBeenLastCalledWith(0);

      jest.useRealTimers();
    });

    it("commits reordered data in a single render pass with isActive already false and zeroed transforms (no double-render)", () => {
      const renderSnapshots: Array<{ order: string; activeFlags: boolean[] }> = [];

      function ControlledList() {
        const [items, setItems] = useState(sampleItems);
        const currentRenderActiveFlags: boolean[] = [];
        const currentOrder = items.map((i) => i.id).join(",");

        return (
          <ReorderableList
            testID="reorder-list"
            data={items}
            keyExtractor={(item) => item.id}
            onDragEnd={({ data }) => setItems(data)}
            renderItem={({ item, index, drag, isActive }) => {
              currentRenderActiveFlags.push(isActive);
              if (index === items.length - 1) {
                renderSnapshots.push({
                  order: currentOrder,
                  activeFlags: [...currentRenderActiveFlags],
                });
              }
              return (
                <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                  <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
                </TouchableOpacity>
              );
            }}
          />
        );
      }

      const { getByTestId } = renderWithRoot(<ControlledList />);
      measureRows(getByTestId, sampleItems.length);

      fireEvent(getByTestId("handle-1"), "pressIn");
      renderSnapshots.length = 0;

      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 150 },
          { state: State.END, translationY: 150 },
        ]);
      });

      // The reordered order ("2,3,1") must render exactly ONCE with all rows idle (no synchronous setActiveKey(null) double-render)
      const reorderedRenders = renderSnapshots.filter((s) => s.order === "2,3,1");
      expect(reorderedRenders).toHaveLength(1);
      expect(reorderedRenders[0].activeFlags).toEqual([false, false, false]);

      // Every row has neutral transforms immediately on commit
      for (let i = 0; i < sampleItems.length; i++) {
        const style = StyleSheet.flatten(
          getByTestId(`reorderable-item-${i}`).props.style
        );
        expect(style.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
        expect(style.zIndex).toBe(0);
        expect(style.elevation).toBe(0);
        expect(style.shadowOpacity).toBe(0);
      }
      expect(getByTestId("reorder-list").props.scrollEnabled).toBe(true);
    });

    it("provides stable drag callbacks so memoized sibling rows do not re-render when dragging another item", () => {
      const renderCounts: Record<string, number> = { "1": 0, "2": 0, "3": 0 };

      const MemoRow = React.memo(function MemoRow({
        item,
        drag,
        isActive,
      }: {
        item: TestItem;
        drag: () => void;
        isActive: boolean;
      }) {
        renderCounts[item.id] += 1;
        return (
          <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
            <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
          </TouchableOpacity>
        );
      });

      const renderItem = ({
        item,
        drag,
        isActive,
      }: {
        item: TestItem;
        drag: () => void;
        isActive: boolean;
      }) => <MemoRow item={item} drag={drag} isActive={isActive} />;

      const { getByTestId } = renderWithRoot(
        <ReorderableList
          testID="reorder-list"
          data={sampleItems}
          keyExtractor={(item) => item.id}
          onDragEnd={jest.fn()}
          renderItem={renderItem}
        />
      );
      measureRows(getByTestId, sampleItems.length);

      expect(renderCounts).toEqual({ "1": 1, "2": 1, "3": 1 });

      // Start drag on item 1 -> only item 1's isActive changes; siblings 2 and 3 must not re-render
      fireEvent(getByTestId("handle-1"), "pressIn");
      expect(renderCounts["1"]).toBe(2);
      expect(renderCounts["2"]).toBe(1);
      expect(renderCounts["3"]).toBe(1);
    });

    it("keeps each row's Reanimated animatedStyle continuously attached across idle, drag, and post-drop states", () => {
      const animatedStyleObjects = new WeakSet<object>();
      const originalUseAnimatedStyle = Reanimated.useAnimatedStyle;
      jest
        .spyOn(Reanimated, "useAnimatedStyle")
        .mockImplementation(((updater: Parameters<typeof Reanimated.useAnimatedStyle>[0], deps?: Parameters<typeof Reanimated.useAnimatedStyle>[1]) => {
          const result = originalUseAnimatedStyle(updater, deps);
          if (result && typeof result === "object") {
            animatedStyleObjects.add(result);
          }
          return result;
        }) as typeof Reanimated.useAnimatedStyle);

      function hasAttachedAnimatedStyle(styleProp: unknown): boolean {
        const entries = Array.isArray(styleProp) ? styleProp : [styleProp];
        return entries.some(
          (entry) => Boolean(entry) && typeof entry === "object" && animatedStyleObjects.has(entry)
        );
      }

      function ControlledList() {
        const [items, setItems] = useState(sampleItems);
        return (
          <ReorderableList
            testID="reorder-list"
            data={items}
            keyExtractor={(item) => item.id}
            onDragEnd={({ data }) => setItems(data)}
            renderItem={({ item, drag, isActive }) => (
              <TouchableOpacity testID={`handle-${item.id}`} onPressIn={drag}>
                <Text>{`${item.label}:${isActive ? "active" : "idle"}`}</Text>
              </TouchableOpacity>
            )}
          />
        );
      }

      const { getByTestId } = renderWithRoot(<ControlledList />);
      measureRows(getByTestId, sampleItems.length);

      // 1. Initial idle state: every row has its animatedStyle continuously attached
      for (let i = 0; i < sampleItems.length; i++) {
        expect(hasAttachedAnimatedStyle(getByTestId(`reorderable-item-${i}`).props.style)).toBe(true);
      }

      // 2. Active drag start
      fireEvent(getByTestId("handle-1"), "pressIn");
      for (let i = 0; i < sampleItems.length; i++) {
        expect(hasAttachedAnimatedStyle(getByTestId(`reorderable-item-${i}`).props.style)).toBe(true);
      }

      // 3. Drag update and drop commit
      act(() => {
        fireGestureHandler(getByGestureTestId("reorder-list-pan"), [
          { state: State.BEGAN, translationY: 0 },
          { state: State.ACTIVE, translationY: 0 },
          { translationY: 150 },
          { state: State.END, translationY: 150 },
        ]);
      });

      // 4. Post-drop idle state: every row still keeps its animatedStyle attached with neutral transforms
      for (let i = 0; i < sampleItems.length; i++) {
        const row = getByTestId(`reorderable-item-${i}`);
        expect(hasAttachedAnimatedStyle(row.props.style)).toBe(true);
        const flat = StyleSheet.flatten(row.props.style);
        expect(flat.transform).toEqual([{ translateY: 0 }, { scale: 1 }]);
      }
    });
  });
});
