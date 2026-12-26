import React from "react";
import { BackHandler, Dimensions, Keyboard, Platform, ScrollView, StyleSheet, Text } from "react-native";
import { BottomSheetScrollView, BottomSheetView } from "@gorhom/bottom-sheet";
import { act, render, fireEvent } from "@testing-library/react-native";
// eslint-disable-next-line @typescript-eslint/no-var-requires
const SafeAreaContext = require("react-native-safe-area-context");
import {
  BottomSheetFrame,
  getBottomSheetFrameScrollPadding,
  useBottomSheetFrameScrollPadding,
} from "../BottomSheetFrame";
import { RootKeyboardViewport } from "../RootKeyboardViewport";
import Spacing from "../../constants/Spacing";

type BackListener = () => boolean | null | undefined;

describe("BottomSheetFrame", () => {
  let listeners: BackListener[];

  beforeEach(() => {
    listeners = [];
    jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
      listeners.push(handler as BackListener);
      return {
        remove: () => {
          listeners = listeners.filter((l) => l !== handler);
        },
      } as ReturnType<typeof BackHandler.addEventListener>;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // Mimics RN: handlers run most-recently-registered first until one consumes.
  function pressBack(): boolean {
    for (let i = listeners.length - 1; i >= 0; i--) {
      if (listeners[i]()) return true;
    }
    return false;
  }

  function sheetProps(utils: ReturnType<typeof render>) {
    return utils.getByTestId("bottom-sheet-modal").props.sheetProps;
  }

  it("renders its children", () => {
    const { getByText } = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>Sheet body</Text>
      </BottomSheetFrame>
    );
    expect(getByText("Sheet body")).toBeTruthy();
  });

  it("renders no drag handle", () => {
    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    expect(sheetProps(utils).handleComponent).toBeNull();
    expect(sheetProps(utils).handleIndicatorStyle).toBeUndefined();
  });

  it("disables swipe and pan dismissal", () => {
    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    const props = sheetProps(utils);
    expect(props.enablePanDownToClose).toBe(false);
    expect(props.enableHandlePanningGesture).toBe(false);
    expect(props.enableContentPanningGesture).toBe(false);
  });

  it("sizes dynamically capped at 90% of screen height with no snap points and bounds scrollable content height", () => {
    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <ScrollView testID="sheet-scroll" style={{ flexShrink: 1 }}>
          <Text>x</Text>
        </ScrollView>
      </BottomSheetFrame>
    );
    const expectedMaxHeight = Dimensions.get("window").height * 0.9;
    const props = sheetProps(utils);
    expect(props.enableDynamicSizing).toBe(true);
    expect(props.maxDynamicContentSize).toBeCloseTo(expectedMaxHeight);
    expect(props.snapPoints).toBeUndefined();

    const contentStyle = StyleSheet.flatten(
      utils.getByTestId("bottom-sheet-content").props.style
    );
    expect(contentStyle.maxHeight).toBeCloseTo(expectedMaxHeight);
    expect(contentStyle.flex).toBeUndefined();
    expect(utils.UNSAFE_queryAllByType(BottomSheetView)).toHaveLength(1);
  });

  it("mounts a direct scrollable dynamic-sizing child without BottomSheetView or outer wrapper when scrollable is true", () => {
    function ScrollableBody() {
      const scrollPadding = useBottomSheetFrameScrollPadding();
      return (
        <BottomSheetScrollView
          testID="sheet-scroll"
          contentContainerStyle={scrollPadding}
        >
          <Text>scrollable body</Text>
        </BottomSheetScrollView>
      );
    }

    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()} scrollable>
        <ScrollableBody />
      </BottomSheetFrame>
    );
    const expectedMaxHeight = Dimensions.get("window").height * 0.9;
    const props = sheetProps(utils);
    expect(props.enableDynamicSizing).toBe(true);
    expect(props.maxDynamicContentSize).toBeCloseTo(expectedMaxHeight);
    expect(props.snapPoints).toBeUndefined();

    // Does not wrap scrollable children inside BottomSheetView or an outer padding View
    expect(utils.UNSAFE_queryAllByType(BottomSheetView)).toHaveLength(0);
    expect(utils.queryByTestId("bottom-sheet-content")).toBeNull();

    // Scrollable child receives the exact frame clearance tokens via useBottomSheetFrameScrollPadding
    const scrollContentStyle = StyleSheet.flatten(
      utils.getByTestId("sheet-scroll").props.contentContainerStyle
    );
    expect(scrollContentStyle).toMatchObject({
      paddingTop: Spacing.md,
      paddingHorizontal: Spacing.md,
      paddingBottom: 34 + Spacing.md,
    });
    expect(getBottomSheetFrameScrollPadding(0)).toEqual({
      paddingTop: Spacing.md,
      paddingHorizontal: Spacing.md,
      paddingBottom: Spacing.md,
    });
    expect(getBottomSheetFrameScrollPadding(34, true)).toEqual({
      paddingTop: 0,
      paddingHorizontal: 0,
      paddingBottom: 34,
    });
  });

  it("pads 16px on top and sides, and bottom matches 16px plus the safe-area inset once", () => {
    const { getByTestId } = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    const style = StyleSheet.flatten(getByTestId("bottom-sheet-content").props.style);
    expect(style.paddingTop).toBe(Spacing.md);
    expect(style.paddingHorizontal).toBe(Spacing.md);
    // Mocked safe-area bottom inset is 34; bottom padding = 16px horizontal parity + 34px inset.
    expect(style.paddingBottom).toBe(34 + Spacing.md);
  });

  it("pads bottom to 16px matching horizontal padding when safe-area bottom inset is 0", () => {
    jest.spyOn(SafeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
    const { getByTestId } = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    const style = StyleSheet.flatten(getByTestId("bottom-sheet-content").props.style);
    expect(style.paddingBottom).toBe(Spacing.md);
    expect(style.paddingBottom).toBe(style.paddingHorizontal);
  });

  it("calls onClose when the backdrop is tapped", () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <BottomSheetFrame visible onClose={onClose}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    fireEvent.press(getByTestId("bottom-sheet-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes and consumes the Android back press while visible", () => {
    const onClose = jest.fn();
    render(
      <BottomSheetFrame visible onClose={onClose}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    expect(pressBack()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("enforces single-overlay presentation with stackBehavior='replace'", () => {
    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    expect(sheetProps(utils).stackBehavior).toBe("replace");
  });

  it("does not intercept back when not visible", () => {
    const onClose = jest.fn();
    render(
      <BottomSheetFrame visible={false} onClose={onClose}>
        <Text>x</Text>
      </BottomSheetFrame>
    );
    expect(pressBack()).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("supports explicit snapPoints and disables dynamic sizing", () => {
    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()} snapPoints={["90%"]}>
        <Text>custom snap points</Text>
      </BottomSheetFrame>
    );
    const props = sheetProps(utils);
    expect(props.enableDynamicSizing).toBe(false);
    expect(props.snapPoints).toEqual(["90%"]);
    expect(props.maxDynamicContentSize).toBeUndefined();
  });

  it("does not call onClose when dismissed programmatically via visible change", () => {
    const onClose = jest.fn();
    const { rerender, getByTestId } = render(
      <BottomSheetFrame visible onClose={onClose}>
        <Text>sheet</Text>
      </BottomSheetFrame>
    );

    // Programmatically dismiss by setting visible to false
    rerender(
      <BottomSheetFrame visible={false} onClose={onClose}>
        <Text>sheet</Text>
      </BottomSheetFrame>
    );

    // Trigger onDismiss handler that bottom sheet fires when dismiss completes
    const modal = getByTestId("bottom-sheet-modal");
    modal.props.sheetProps.onDismiss();

    expect(onClose).not.toHaveBeenCalled();
  });

  it("applies noPadding style and only insets.bottom padding when noPadding prop is true", () => {
    const { getByTestId } = render(
      <BottomSheetFrame visible onClose={jest.fn()} noPadding={true}>
        <Text>no padding content</Text>
      </BottomSheetFrame>
    );
    const content = getByTestId("bottom-sheet-content");
    const style = StyleSheet.flatten(content.props.style);
    expect(style.paddingTop).toBe(0);
    expect(style.paddingHorizontal).toBe(0);
    expect(style.paddingBottom).toBe(34);
    expect(style.overflow).toBe("hidden");
    expect(style.borderTopLeftRadius).toBeDefined();
    expect(style.borderTopRightRadius).toBeDefined();
  });

  it("applies 0 bottom padding when noPadding is true and safe-area bottom inset is 0", () => {
    jest.spyOn(SafeAreaContext, "useSafeAreaInsets").mockReturnValue({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
    const { getByTestId } = render(
      <BottomSheetFrame visible onClose={jest.fn()} noPadding={true}>
        <Text>no padding zero inset</Text>
      </BottomSheetFrame>
    );
    const style = StyleSheet.flatten(getByTestId("bottom-sheet-content").props.style);
    expect(style.paddingTop).toBe(0);
    expect(style.paddingHorizontal).toBe(0);
    expect(style.paddingBottom).toBe(0);
  });

  it("applies 16px top corner radius and overflow hidden to preserve rounded corners", () => {
    const { getByTestId } = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>content</Text>
      </BottomSheetFrame>
    );
    const content = getByTestId("bottom-sheet-content");
    const style = StyleSheet.flatten(content.props.style);
    expect(style.overflow).toBe("hidden");
    expect(style.borderTopLeftRadius).toBe(Spacing.radius.md);
    expect(style.borderTopRightRadius).toBe(Spacing.radius.md);
  });

  it("does not report dismiss when initially mounted with visible=false", () => {
    const onClose = jest.fn();
    render(
      <BottomSheetFrame visible={false} onClose={onClose}>
        <Text>hidden</Text>
      </BottomSheetFrame>
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("delegates keyboard clearance to RootKeyboardViewport without interactive double-offsetting or Android adjustResize", () => {
    const utils = render(
      <BottomSheetFrame visible onClose={jest.fn()}>
        <Text>keyboard sheet</Text>
      </BottomSheetFrame>
    );
    const props = sheetProps(utils);
    expect(props.keyboardBehavior).toBe("extend");
    expect(props.keyboardBlurBehavior).toBe("none");
    expect(props.android_keyboardInputMode).toBeUndefined();
  });

  it("caps dynamic max height against the shortened RootKeyboardViewport height on iOS and Android and restores on hide", () => {
    const originalOS = Platform.OS;
    const keyboardListeners: Record<string, ((e: any) => void)[]> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: (e: any) => void) => {
        keyboardListeners[eventName] = keyboardListeners[eventName] ?? [];
        keyboardListeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            keyboardListeners[eventName] = (
              keyboardListeners[eventName] ?? []
            ).filter((fn) => fn !== cb);
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1,
    });

    try {
      // iOS: full keyboardHeight (300) shortens available viewport to 544 -> 90% = 489.6
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      const iosUtils = render(
        <RootKeyboardViewport>
          <BottomSheetFrame visible onClose={jest.fn()}>
            <Text>ios dynamic sheet</Text>
          </BottomSheetFrame>
        </RootKeyboardViewport>
      );

      expect(sheetProps(iosUtils).maxDynamicContentSize).toBeCloseTo(844 * 0.9);

      act(() => {
        (keyboardListeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });

      expect(sheetProps(iosUtils).maxDynamicContentSize).toBeCloseTo(544 * 0.9);
      expect(
        StyleSheet.flatten(
          iosUtils.getByTestId("bottom-sheet-content").props.style
        ).maxHeight
      ).toBeCloseTo(544 * 0.9);

      act(() => {
        (keyboardListeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });

      expect(sheetProps(iosUtils).maxDynamicContentSize).toBeCloseTo(844 * 0.9);
      expect(
        StyleSheet.flatten(
          iosUtils.getByTestId("bottom-sheet-content").props.style
        ).maxHeight
      ).toBeCloseTo(844 * 0.9);
      iosUtils.unmount();

      // Android: full keyboardHeight (280) without subtracting insets.bottom -> available 564 -> 90% = 507.6
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: "android",
      });
      const androidUtils = render(
        <RootKeyboardViewport>
          <BottomSheetFrame visible onClose={jest.fn()} scrollable>
            <BottomSheetScrollView testID="sheet-scroll">
              <Text>android scrollable sheet</Text>
            </BottomSheetScrollView>
          </BottomSheetFrame>
        </RootKeyboardViewport>
      );

      act(() => {
        (keyboardListeners.keyboardDidShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 280, screenY: 564 } })
        );
      });

      expect(sheetProps(androidUtils).maxDynamicContentSize).toBeCloseTo(
        564 * 0.9
      );

      act(() => {
        (keyboardListeners.keyboardDidHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });

      expect(sheetProps(androidUtils).maxDynamicContentSize).toBeCloseTo(
        844 * 0.9
      );
      androidUtils.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });

  it("omits insets.bottom in BottomSheetFrame and useBottomSheetFrameScrollPadding while keyboard is visible and restores on hide", () => {
    const originalOS = Platform.OS;
    const keyboardListeners: Record<string, ((e: any) => void)[]> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: (e: any) => void) => {
        keyboardListeners[eventName] = keyboardListeners[eventName] ?? [];
        keyboardListeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            keyboardListeners[eventName] = (
              keyboardListeners[eventName] ?? []
            ).filter((fn) => fn !== cb);
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    function ScrollableBody({ noPadding = false }: { noPadding?: boolean }) {
      const scrollPadding = useBottomSheetFrameScrollPadding(noPadding);
      return (
        <BottomSheetScrollView
          testID="sheet-scroll"
          contentContainerStyle={scrollPadding}
        >
          <Text>scrollable keyboard body</Text>
        </BottomSheetScrollView>
      );
    }

    try {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });

      // 1. Default padded BottomSheetFrame
      const paddedUtils = render(
        <RootKeyboardViewport>
          <BottomSheetFrame visible onClose={jest.fn()}>
            <Text>padded sheet</Text>
          </BottomSheetFrame>
        </RootKeyboardViewport>
      );
      expect(
        StyleSheet.flatten(paddedUtils.getByTestId("bottom-sheet-content").props.style)
          .paddingBottom
      ).toBe(34 + Spacing.md);

      act(() => {
        (keyboardListeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(paddedUtils.getByTestId("bottom-sheet-content").props.style)
          .paddingBottom
      ).toBe(Spacing.md);

      act(() => {
        (keyboardListeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(paddedUtils.getByTestId("bottom-sheet-content").props.style)
          .paddingBottom
      ).toBe(34 + Spacing.md);
      paddedUtils.unmount();

      // 2. noPadding BottomSheetFrame
      const noPaddingUtils = render(
        <RootKeyboardViewport>
          <BottomSheetFrame visible onClose={jest.fn()} noPadding>
            <Text>no padding sheet</Text>
          </BottomSheetFrame>
        </RootKeyboardViewport>
      );
      expect(
        StyleSheet.flatten(noPaddingUtils.getByTestId("bottom-sheet-content").props.style)
          .paddingBottom
      ).toBe(34);

      act(() => {
        (keyboardListeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(noPaddingUtils.getByTestId("bottom-sheet-content").props.style)
          .paddingBottom
      ).toBe(0);

      act(() => {
        (keyboardListeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(noPaddingUtils.getByTestId("bottom-sheet-content").props.style)
          .paddingBottom
      ).toBe(34);
      noPaddingUtils.unmount();

      // 3. Scrollable sheet using useBottomSheetFrameScrollPadding (padded and noPadding)
      const scrollableUtils = render(
        <RootKeyboardViewport>
          <BottomSheetFrame visible onClose={jest.fn()} scrollable>
            <ScrollableBody />
          </BottomSheetFrame>
        </RootKeyboardViewport>
      );
      expect(
        StyleSheet.flatten(scrollableUtils.getByTestId("sheet-scroll").props.contentContainerStyle)
          .paddingBottom
      ).toBe(34 + Spacing.md);

      act(() => {
        (keyboardListeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(scrollableUtils.getByTestId("sheet-scroll").props.contentContainerStyle)
          .paddingBottom
      ).toBe(Spacing.md);

      act(() => {
        (keyboardListeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(scrollableUtils.getByTestId("sheet-scroll").props.contentContainerStyle)
          .paddingBottom
      ).toBe(34 + Spacing.md);
      scrollableUtils.unmount();

      const scrollableNoPadUtils = render(
        <RootKeyboardViewport>
          <BottomSheetFrame visible onClose={jest.fn()} scrollable>
            <ScrollableBody noPadding />
          </BottomSheetFrame>
        </RootKeyboardViewport>
      );
      expect(
        StyleSheet.flatten(
          scrollableNoPadUtils.getByTestId("sheet-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34);

      act(() => {
        (keyboardListeners.keyboardWillShow ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 300, screenY: 544 } })
        );
      });
      expect(
        StyleSheet.flatten(
          scrollableNoPadUtils.getByTestId("sheet-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(0);

      act(() => {
        (keyboardListeners.keyboardWillHide ?? []).forEach((cb) =>
          cb({ endCoordinates: { height: 0, screenY: 844 } })
        );
      });
      expect(
        StyleSheet.flatten(
          scrollableNoPadUtils.getByTestId("sheet-scroll").props.contentContainerStyle
        ).paddingBottom
      ).toBe(34);
      scrollableNoPadUtils.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", {
        configurable: true,
        value: originalOS,
      });
      addListenerSpy.mockRestore();
    }
  });
});

