import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  WithSpringConfig,
} from "react-native-reanimated";
import { REORDER_SPRING_CONFIG, SHADOWS } from "../constants/Spacing";

export interface ItemLayout {
  y: number;
  height: number;
}

export interface ReorderableListRenderItemParams<T> {
  item: T;
  index: number;
  getIndex: () => number;
  drag: () => void;
  isActive: boolean;
}

export interface ReorderableListDragEndParams<T> {
  data: T[];
  from: number;
  to: number;
}

export interface ReorderableListScrollState {
  offsetY: number;
  contentHeight: number;
  viewportHeight: number;
  isScrolled: boolean;
  hasMoreBelow: boolean;
}

export interface ReorderableListRef {
  scrollToEnd: (options?: { animated?: boolean }) => void;
  scrollToIndex: (params: { index: number; animated?: boolean; viewOffset?: number }) => void;
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
  getScrollOffset: () => number;
}

export interface ReorderableListProps<T> {
  data: T[];
  keyExtractor: (item: T, index: number) => string;
  renderItem: (params: ReorderableListRenderItemParams<T>) => React.ReactNode;
  onDragBegin?: (index: number) => void;
  onDragEnd: (params: ReorderableListDragEndParams<T>) => void;
  animationConfig?: WithSpringConfig;
  activeScale?: number;
  hapticsEnabled?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  ListHeaderComponent?: React.ReactNode | React.ComponentType<unknown> | null;
  ListFooterComponent?: React.ReactNode | React.ComponentType<unknown> | null;
  onScrollOffsetChange?: (offsetY: number) => void;
  onScrollStateChange?: (state: ReorderableListScrollState) => void;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange?: (width: number, height: number) => void;
  scrollEventThrottle?: number;
  keyboardShouldPersistTaps?: ScrollViewProps["keyboardShouldPersistTaps"];
  keyboardDismissMode?: ScrollViewProps["keyboardDismissMode"];
  showsVerticalScrollIndicator?: boolean;
  scrollEnabled?: boolean;
  testID?: string;
}

const DEFAULT_ACTIVE_SCALE = 1.03;
const SCROLL_TOP_THRESHOLD = 1;
const SCROLL_BOTTOM_THRESHOLD = 4;
const PENDING_SCROLL_FALLBACK_MS = 250;

export function clampIndex(index: number, count: number): number {
  "worklet";
  if (count <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(index, count - 1));
}

export function computeTargetIndex(
  fromIndex: number,
  dragTranslationY: number,
  layouts: ItemLayout[]
): number {
  "worklet";
  const count = layouts.length;
  if (count === 0) {
    return 0;
  }

  const clampedFrom = clampIndex(fromIndex, count);
  const fromLayout = layouts[clampedFrom];
  if (!fromLayout) {
    return clampedFrom;
  }

  const dragCenterY = fromLayout.y + fromLayout.height / 2 + dragTranslationY;
  let target = clampedFrom;

  if (dragTranslationY > 0) {
    for (let i = clampedFrom + 1; i < count; i++) {
      const candidate = layouts[i];
      if (candidate && dragCenterY > candidate.y + candidate.height / 2) {
        target = i;
      } else {
        break;
      }
    }
  } else if (dragTranslationY < 0) {
    for (let i = clampedFrom - 1; i >= 0; i--) {
      const candidate = layouts[i];
      if (candidate && dragCenterY < candidate.y + candidate.height / 2) {
        target = i;
      } else {
        break;
      }
    }
  }

  return clampIndex(target, count);
}

function getSlotStride(fromIndex: number, layouts: ItemLayout[]): number {
  "worklet";
  const count = layouts.length;
  const fromLayout = layouts[fromIndex];
  if (!fromLayout || count <= 1) {
    return fromLayout ? fromLayout.height : 0;
  }

  if (fromIndex < count - 1) {
    const nextLayout = layouts[fromIndex + 1];
    if (nextLayout) {
      return nextLayout.y - fromLayout.y;
    }
  }

  const prevLayout = layouts[fromIndex - 1];
  if (prevLayout) {
    const gap = fromLayout.y - (prevLayout.y + prevLayout.height);
    return fromLayout.height + gap;
  }

  return fromLayout.height;
}

export function computeItemShift(
  index: number,
  fromIndex: number,
  targetIndex: number,
  layouts: ItemLayout[]
): number {
  "worklet";
  if (fromIndex < 0 || targetIndex < 0 || fromIndex === targetIndex || index === fromIndex) {
    return 0;
  }

  const stride = getSlotStride(fromIndex, layouts);
  if (fromIndex < targetIndex && index > fromIndex && index <= targetIndex) {
    return -stride;
  }
  if (fromIndex > targetIndex && index >= targetIndex && index < fromIndex) {
    return stride;
  }
  return 0;
}

export function computeDropTranslateY(
  fromIndex: number,
  targetIndex: number,
  layouts: ItemLayout[]
): number {
  "worklet";
  if (fromIndex === targetIndex || layouts.length === 0) {
    return 0;
  }

  const fromLayout = layouts[fromIndex];
  const targetLayout = layouts[targetIndex];
  if (!fromLayout || !targetLayout) {
    return 0;
  }

  if (targetIndex > fromIndex) {
    return targetLayout.y + targetLayout.height - fromLayout.height - fromLayout.y;
  }

  return targetLayout.y - fromLayout.y;
}

export function reorderArray<T>(data: T[], from: number, to: number): T[] {
  const count = data.length;
  if (count === 0) {
    return [];
  }

  const clampedFrom = clampIndex(from, count);
  const clampedTo = clampIndex(to, count);
  const copy = [...data];

  if (clampedFrom === clampedTo) {
    return copy;
  }

  const [moved] = copy.splice(clampedFrom, 1);
  copy.splice(clampedTo, 0, moved);
  return copy;
}

interface ReorderableRowProps<T> {
  item: T;
  itemKey: string;
  index: number;
  orderSignature: string;
  isActive: boolean;
  renderItem: (params: ReorderableListRenderItemParams<T>) => React.ReactNode;
  onStartDrag: (index: number) => void;
  activeKeySV: SharedValue<string>;
  activeIndexSV: SharedValue<number>;
  targetIndexSV: SharedValue<number>;
  dragOrderSignatureSV: SharedValue<string>;
  dragTranslationYSV: SharedValue<number>;
  activeScaleSV: SharedValue<number>;
  activeProgressSV: SharedValue<number>;
  itemLayoutsSV: SharedValue<ItemLayout[]>;
  springConfig: WithSpringConfig;
  onMeasureLayout: (index: number, layout: ItemLayout) => void;
}

function ReorderableRowInner<T>({
  item,
  itemKey,
  index,
  orderSignature,
  isActive,
  renderItem,
  onStartDrag,
  activeKeySV,
  activeIndexSV,
  targetIndexSV,
  dragOrderSignatureSV,
  dragTranslationYSV,
  activeScaleSV,
  activeProgressSV,
  itemLayoutsSV,
  springConfig,
  onMeasureLayout,
}: ReorderableRowProps<T>) {
  const animatedStyle = useAnimatedStyle(() => {
    const activeKey = activeKeySV.value;
    const activeIdx = activeIndexSV.value;
    if (
      activeKey === "" ||
      activeIdx === -1 ||
      dragOrderSignatureSV.value !== orderSignature
    ) {
      return {
        transform: [{ translateY: 0 }, { scale: 1 }],
        zIndex: 0,
        elevation: 0,
        shadowOpacity: 0,
      };
    }

    if (itemKey === activeKey) {
      const progress = activeProgressSV.value;
      return {
        transform: [
          { translateY: dragTranslationYSV.value },
          { scale: activeScaleSV.value },
        ],
        zIndex: 100,
        elevation: progress * SHADOWS.floating.elevation,
        shadowOpacity: progress * SHADOWS.floating.shadowOpacity,
      };
    }

    const shift = computeItemShift(
      index,
      activeIdx,
      targetIndexSV.value,
      itemLayoutsSV.value
    );
    return {
      transform: [{ translateY: withSpring(shift, springConfig) }, { scale: 1 }],
      zIndex: 0,
      elevation: 0,
      shadowOpacity: 0,
    };
  }, [itemKey, index, orderSignature, springConfig]);

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      onMeasureLayout(index, { y, height });
    },
    [index, onMeasureLayout]
  );

  const getIndex = useCallback(() => index, [index]);
  const drag = useCallback(() => onStartDrag(index), [onStartDrag, index]);

  return (
    <Animated.View
      testID={`reorderable-item-${index}`}
      onLayout={handleLayout}
      style={[styles.row, animatedStyle]}
    >
      {renderItem({ item, index, getIndex, drag, isActive })}
    </Animated.View>
  );
}

const ReorderableRow = React.memo(ReorderableRowInner) as <T>(
  props: ReorderableRowProps<T>
) => React.ReactElement;

function renderOptionalComponent(
  ComponentOrNode?: React.ReactNode | React.ComponentType<unknown> | null
): React.ReactNode {
  if (!ComponentOrNode) {
    return null;
  }
  if (typeof ComponentOrNode === "function") {
    const Component = ComponentOrNode;
    return <Component />;
  }
  return ComponentOrNode;
}

function ReorderableListInner<T>(
  {
    data,
    keyExtractor,
    renderItem,
    onDragBegin,
    onDragEnd,
    animationConfig = REORDER_SPRING_CONFIG,
    activeScale = DEFAULT_ACTIVE_SCALE,
    hapticsEnabled = true,
    contentContainerStyle,
    style,
    ListHeaderComponent,
    ListFooterComponent,
    onScrollOffsetChange,
    onScrollStateChange,
    onScroll,
    onContentSizeChange,
    scrollEventThrottle = 16,
    keyboardShouldPersistTaps,
    keyboardDismissMode,
    showsVerticalScrollIndicator,
    scrollEnabled = true,
    testID,
  }: ReorderableListProps<T>,
  ref: React.ForwardedRef<ReorderableListRef>
) {
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const itemLayoutsRef = useRef<ItemLayout[]>([]);
  const scrollOffsetRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;
  const keyExtractorRef = useRef(keyExtractor);
  keyExtractorRef.current = keyExtractor;
  const onDragBeginRef = useRef(onDragBegin);
  onDragBeginRef.current = onDragBegin;
  const onDragEndRef = useRef(onDragEnd);
  onDragEndRef.current = onDragEnd;
  const pendingCommitRef = useRef(false);
  const fallbackResetFrameRef = useRef<number | null>(null);
  const pendingScrollToIndexRef = useRef<{
    index: number;
    animated: boolean;
    viewOffset: number;
  } | null>(null);
  const pendingScrollFallbackTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const [activeDrag, setActiveDrag] = useState<{
    key: string;
    generation: number;
  } | null>(null);

  const activeKeySV = useSharedValue("");
  const activeIndexSV = useSharedValue(-1);
  const targetIndexSV = useSharedValue(-1);
  const dragOrderSignatureSV = useSharedValue("");
  const dragTranslationYSV = useSharedValue(0);
  const activeScaleSV = useSharedValue(1);
  const activeProgressSV = useSharedValue(0);
  const isDragArmedSV = useSharedValue(false);
  const isDroppingSV = useSharedValue(false);
  const dropSettleCountSV = useSharedValue(0);
  const itemLayoutsSV = useSharedValue<ItemLayout[]>([]);
  const panStartTranslationYSV = useSharedValue(0);
  const scrollOffsetSV = useSharedValue(0);
  const scrollStartOffsetSV = useSharedValue(0);

  const resetSharedValues = useCallback(() => {
    activeKeySV.value = "";
    activeIndexSV.value = -1;
    targetIndexSV.value = -1;
    dragOrderSignatureSV.value = "";
    dragTranslationYSV.value = 0;
    activeScaleSV.value = 1;
    activeProgressSV.value = 0;
    isDragArmedSV.value = false;
    isDroppingSV.value = false;
    dropSettleCountSV.value = 0;
    panStartTranslationYSV.value = 0;
  }, [
    activeKeySV,
    activeIndexSV,
    targetIndexSV,
    dragOrderSignatureSV,
    dragTranslationYSV,
    activeScaleSV,
    activeProgressSV,
    isDragArmedSV,
    isDroppingSV,
    dropSettleCountSV,
    panStartTranslationYSV,
  ]);

  const clearFallbackReset = useCallback(() => {
    if (fallbackResetFrameRef.current !== null) {
      cancelAnimationFrame(fallbackResetFrameRef.current);
      fallbackResetFrameRef.current = null;
    }
  }, []);

  const clearPendingScrollToIndex = useCallback(() => {
    pendingScrollToIndexRef.current = null;
    if (pendingScrollFallbackTimerRef.current !== null) {
      clearTimeout(pendingScrollFallbackTimerRef.current);
      pendingScrollFallbackTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearFallbackReset();
      clearPendingScrollToIndex();
    };
  }, [clearFallbackReset, clearPendingScrollToIndex]);

  const orderSignature = useMemo(
    () => data.map((item, idx) => keyExtractor(item, idx)).join("\u0000"),
    [data, keyExtractor]
  );
  const orderSignatureRef = useRef(orderSignature);
  orderSignatureRef.current = orderSignature;

  // Monotonically increment generation whenever the item order changes so
  // `activeKey` and `isDragging` transition to idle synchronously on the exact
  // commit render that mounts the reordered children (no synchronous setState
  // in useLayoutEffect and no double-render).
  const orderStateRef = useRef({ signature: orderSignature, generation: 0 });
  if (orderStateRef.current.signature !== orderSignature) {
    orderStateRef.current = {
      signature: orderSignature,
      generation: orderStateRef.current.generation + 1,
    };
  }
  const orderGeneration = orderStateRef.current.generation;
  const orderGenerationRef = useRef(orderGeneration);
  orderGenerationRef.current = orderGeneration;

  const prevOrderSignatureRef = useRef(orderSignature);

  // Because `dragOrderSignatureSV.value !== orderSignature` on the commit render
  // when `orderSignature` changes, every ReorderableRow's continuously attached
  // `animatedStyle` immediately evaluates to zeroed transforms alongside the new
  // child layout. Resetting shared values in useLayoutEffect immediately readies
  // the list for the next drag without risking a 1-frame double-offset jump.
  useLayoutEffect(() => {
    const orderChanged = prevOrderSignatureRef.current !== orderSignature;
    prevOrderSignatureRef.current = orderSignature;

    if (
      orderChanged &&
      (pendingCommitRef.current || activeIndexSV.value !== -1 || activeKeySV.value !== "")
    ) {
      pendingCommitRef.current = false;
      clearFallbackReset();
      resetSharedValues();
    }
    if (itemLayoutsRef.current.length > data.length) {
      const trimmed = itemLayoutsRef.current.slice(0, data.length);
      itemLayoutsRef.current = trimmed;
      itemLayoutsSV.value = trimmed;
    }
  }, [
    orderSignature,
    data.length,
    clearFallbackReset,
    resetSharedValues,
    itemLayoutsSV,
    activeIndexSV,
    activeKeySV,
  ]);

  const handleMeasureLayout = useCallback(
    (index: number, layout: ItemLayout) => {
      const next = itemLayoutsRef.current.slice();
      next[index] = layout;
      itemLayoutsRef.current = next;
      itemLayoutsSV.value = next;

      const pending = pendingScrollToIndexRef.current;
      if (pending && pending.index === index) {
        clearPendingScrollToIndex();
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, layout.y - pending.viewOffset),
          animated: pending.animated,
        });
      }
    },
    [itemLayoutsSV, clearPendingScrollToIndex]
  );

  useImperativeHandle(
    ref,
    () => ({
      scrollToEnd: (options) => {
        clearPendingScrollToIndex();
        scrollViewRef.current?.scrollToEnd(options);
      },
      scrollToOffset: ({ offset, animated = true }) => {
        clearPendingScrollToIndex();
        scrollViewRef.current?.scrollTo({ y: Math.max(0, offset), animated });
      },
      getScrollOffset: () => scrollOffsetRef.current,
      scrollToIndex: ({ index, animated = true, viewOffset = 0 }) => {
        clearPendingScrollToIndex();
        const layout = itemLayoutsRef.current[index];
        if (layout) {
          scrollViewRef.current?.scrollTo({
            y: Math.max(0, layout.y - viewOffset),
            animated,
          });
        } else if (index <= 0) {
          scrollViewRef.current?.scrollTo({ y: 0, animated });
        } else if (index >= dataRef.current.length) {
          scrollViewRef.current?.scrollToEnd({ animated });
        } else {
          pendingScrollToIndexRef.current = { index, animated, viewOffset };
          pendingScrollFallbackTimerRef.current = setTimeout(() => {
            const currentPending = pendingScrollToIndexRef.current;
            if (!currentPending || currentPending.index !== index) {
              return;
            }
            clearPendingScrollToIndex();
            const measured = itemLayoutsRef.current[index];
            if (measured) {
              scrollViewRef.current?.scrollTo({
                y: Math.max(0, measured.y - currentPending.viewOffset),
                animated: currentPending.animated,
              });
            } else {
              scrollViewRef.current?.scrollToEnd({
                animated: currentPending.animated,
              });
            }
          }, PENDING_SCROLL_FALLBACK_MS);
        }
      },
    }),
    [clearPendingScrollToIndex]
  );

  const handleDropSettled = useCallback(
    (from: number, to: number) => {
      const currentData = dataRef.current;
      const nextData = reorderArray(currentData, from, to);

      if (from === to) {
        resetSharedValues();
        setActiveDrag(null);
        onDragEndRef.current({ data: nextData, from, to });
        return;
      }

      pendingCommitRef.current = true;
      onDragEndRef.current({ data: nextData, from, to });

      // Safety fallback if the parent ignores onDragEnd and does not update `data`.
      // Wait two frames so batched or deferred parent commits can land without
      // snapping the dropped card back prematurely on frame 1.
      clearFallbackReset();
      fallbackResetFrameRef.current = requestAnimationFrame(() => {
        fallbackResetFrameRef.current = requestAnimationFrame(() => {
          if (pendingCommitRef.current) {
            pendingCommitRef.current = false;
            resetSharedValues();
            setActiveDrag(null);
          }
          fallbackResetFrameRef.current = null;
        });
      });
    },
    [clearFallbackReset, resetSharedValues]
  );

  const startDrag = useCallback(
    (index: number) => {
      const currentData = dataRef.current;
      if (
        dragOrderSignatureSV.value !== "" &&
        dragOrderSignatureSV.value !== orderSignatureRef.current
      ) {
        resetSharedValues();
      }
      if (
        currentData.length <= 1 ||
        index < 0 ||
        index >= currentData.length ||
        isDroppingSV.value ||
        activeIndexSV.value !== -1 ||
        activeKeySV.value !== ""
      ) {
        return;
      }

      const draggedKey = keyExtractorRef.current(currentData[index], index);
      activeKeySV.value = draggedKey;
      activeIndexSV.value = index;
      targetIndexSV.value = index;
      dragOrderSignatureSV.value = orderSignatureRef.current;
      dragTranslationYSV.value = 0;
      panStartTranslationYSV.value = 0;
      scrollStartOffsetSV.value = scrollOffsetSV.value;
      isDragArmedSV.value = true;
      activeScaleSV.value = withSpring(activeScale, animationConfig);
      activeProgressSV.value = withSpring(1, animationConfig);

      setActiveDrag({ key: draggedKey, generation: orderGenerationRef.current });

      if (hapticsEnabled) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }

      onDragBeginRef.current?.(index);
    },
    [
      activeKeySV,
      activeIndexSV,
      targetIndexSV,
      dragOrderSignatureSV,
      dragTranslationYSV,
      panStartTranslationYSV,
      scrollStartOffsetSV,
      scrollOffsetSV,
      isDragArmedSV,
      isDroppingSV,
      activeScaleSV,
      activeProgressSV,
      activeScale,
      animationConfig,
      hapticsEnabled,
      resetSharedValues,
    ]
  );

  const finishDragWorklet = useCallback(() => {
    "worklet";
    if (activeIndexSV.value === -1 || activeKeySV.value === "" || isDroppingSV.value) {
      return;
    }

    isDroppingSV.value = true;
    isDragArmedSV.value = false;
    dropSettleCountSV.value = 0;

    const from = activeIndexSV.value;
    const to = targetIndexSV.value >= 0 ? targetIndexSV.value : from;
    const dropY = computeDropTranslateY(from, to, itemLayoutsSV.value);

    const onSpringSettled = (finished?: boolean) => {
      "worklet";
      if (finished === false) {
        return;
      }
      dropSettleCountSV.value += 1;
      if (dropSettleCountSV.value === 2) {
        runOnJS(handleDropSettled)(from, to);
      }
    };

    activeScaleSV.value = withSpring(1, animationConfig);
    activeProgressSV.value = withSpring(0, animationConfig, onSpringSettled);
    dragTranslationYSV.value = withSpring(dropY, animationConfig, onSpringSettled);
  }, [
    activeKeySV,
    activeIndexSV,
    isDroppingSV,
    isDragArmedSV,
    dropSettleCountSV,
    targetIndexSV,
    itemLayoutsSV,
    activeScaleSV,
    activeProgressSV,
    dragTranslationYSV,
    animationConfig,
    handleDropSettled,
  ]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .withTestId(testID ? `${testID}-pan` : "reorderable-list-pan")
        .manualActivation(true)
        .onTouchesMove((_event, stateManager) => {
          "worklet";
          if (isDragArmedSV.value && !isDroppingSV.value) {
            stateManager.activate();
          }
        })
        .onStart((event) => {
          "worklet";
          panStartTranslationYSV.value = event.translationY;
        })
        .onUpdate((event) => {
          "worklet";
          if (activeIndexSV.value === -1 || isDroppingSV.value) {
            return;
          }
          const deltaY =
            event.translationY -
            panStartTranslationYSV.value +
            (scrollOffsetSV.value - scrollStartOffsetSV.value);
          dragTranslationYSV.value = deltaY;
          const nextTarget = computeTargetIndex(
            activeIndexSV.value,
            deltaY,
            itemLayoutsSV.value
          );
          if (nextTarget !== targetIndexSV.value) {
            targetIndexSV.value = nextTarget;
          }
        })
        .onEnd(() => {
          "worklet";
          finishDragWorklet();
        })
        .onTouchesUp(() => {
          "worklet";
          if (isDragArmedSV.value && activeIndexSV.value !== -1 && !isDroppingSV.value) {
            finishDragWorklet();
          }
        })
        .onTouchesCancelled(() => {
          "worklet";
          if (isDragArmedSV.value && activeIndexSV.value !== -1 && !isDroppingSV.value) {
            finishDragWorklet();
          }
        }),
    [
      testID,
      isDragArmedSV,
      isDroppingSV,
      panStartTranslationYSV,
      activeIndexSV,
      scrollOffsetSV,
      scrollStartOffsetSV,
      dragTranslationYSV,
      itemLayoutsSV,
      targetIndexSV,
      finishDragWorklet,
    ]
  );

  const emitScrollState = useCallback(() => {
    if (!onScrollStateChange) {
      return;
    }
    const offsetY = scrollOffsetRef.current;
    const contentHeight = contentHeightRef.current;
    const viewportHeight = viewportHeightRef.current;
    const remaining = contentHeight - (offsetY + viewportHeight);
    onScrollStateChange({
      offsetY,
      contentHeight,
      viewportHeight,
      isScrolled: offsetY > SCROLL_TOP_THRESHOLD,
      hasMoreBelow: viewportHeight > 0 && remaining > SCROLL_BOTTOM_THRESHOLD,
    });
  }, [onScrollStateChange]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const offsetY = contentOffset.y;
      scrollOffsetSV.value = offsetY;
      scrollOffsetRef.current = offsetY;
      if (contentSize && typeof contentSize.height === "number") {
        contentHeightRef.current = contentSize.height;
      }
      if (layoutMeasurement && typeof layoutMeasurement.height === "number") {
        viewportHeightRef.current = layoutMeasurement.height;
      }
      onScrollOffsetChange?.(offsetY);
      emitScrollState();
      onScroll?.(event);
    },
    [scrollOffsetSV, onScrollOffsetChange, emitScrollState, onScroll]
  );

  const handleContentSizeChange = useCallback(
    (width: number, height: number) => {
      contentHeightRef.current = height;
      onContentSizeChange?.(width, height);
      if (viewportHeightRef.current > 0) {
        emitScrollState();
      }
    },
    [onContentSizeChange, emitScrollState]
  );

  const handleScrollViewLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = event.nativeEvent.layout.height;
      if (contentHeightRef.current > 0) {
        emitScrollState();
      }
    },
    [emitScrollState]
  );

  const activeKey =
    activeDrag && activeDrag.generation === orderGeneration
      ? activeDrag.key
      : null;
  const isDragging = activeKey !== null;

  return (
    <GestureDetector gesture={panGesture}>
      <View style={[styles.container, style]}>
        <ScrollView
          ref={scrollViewRef}
          testID={testID}
          style={styles.scrollView}
          contentContainerStyle={contentContainerStyle}
          onLayout={handleScrollViewLayout}
          onScroll={handleScroll}
          onContentSizeChange={handleContentSizeChange}
          scrollEventThrottle={scrollEventThrottle}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          keyboardDismissMode={keyboardDismissMode}
          showsVerticalScrollIndicator={showsVerticalScrollIndicator}
          scrollEnabled={scrollEnabled && !isDragging}
        >
          {renderOptionalComponent(ListHeaderComponent)}
          <View style={styles.listBody}>
            {data.map((item, index) => {
              const key = keyExtractor(item, index);
              const isActive = activeKey === key;
              return (
                <ReorderableRow
                  key={key}
                  item={item}
                  itemKey={key}
                  index={index}
                  orderSignature={orderSignature}
                  isActive={isActive}
                  renderItem={renderItem}
                  onStartDrag={startDrag}
                  activeKeySV={activeKeySV}
                  activeIndexSV={activeIndexSV}
                  targetIndexSV={targetIndexSV}
                  dragOrderSignatureSV={dragOrderSignatureSV}
                  dragTranslationYSV={dragTranslationYSV}
                  activeScaleSV={activeScaleSV}
                  activeProgressSV={activeProgressSV}
                  itemLayoutsSV={itemLayoutsSV}
                  springConfig={animationConfig}
                  onMeasureLayout={handleMeasureLayout}
                />
              );
            })}
          </View>
          {renderOptionalComponent(ListFooterComponent)}
        </ScrollView>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  listBody: {
    position: "relative",
  },
  row: {
    shadowColor: SHADOWS.floating.shadowColor,
    shadowOffset: SHADOWS.floating.shadowOffset,
    shadowRadius: SHADOWS.floating.shadowRadius,
  },
});

const ReorderableList = React.forwardRef(ReorderableListInner) as <T>(
  props: ReorderableListProps<T> & { ref?: React.Ref<ReorderableListRef> }
) => React.ReactElement;

export default ReorderableList;
