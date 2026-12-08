import React, { createRef } from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { act, render } from "@testing-library/react-native";
import {
  KeyboardViewport,
  useKeyboardViewportContext,
} from "../KeyboardViewport";
import {
  KeyboardScrollTarget,
  computeKeyboardScrollOffset,
  resolveKeyboardBottomPadding,
} from "../../hooks/useKeyboardViewport";

type KeyboardListener = (event: {
  endCoordinates: { height: number; screenY: number; width?: number; screenX?: number };
}) => void;

describe("useKeyboardViewport helpers", () => {
  describe("resolveKeyboardBottomPadding", () => {
    it("returns 0 when keyboardHeight is 0 or negative", () => {
      expect(
        resolveKeyboardBottomPadding({
          platform: "ios",
          mode: "screen",
          keyboardHeight: 0,
        })
      ).toBe(0);
      expect(
        resolveKeyboardBottomPadding({
          platform: "ios",
          mode: "modal",
          keyboardHeight: -20,
        })
      ).toBe(0);
    });

    it("applies keyboardHeight minus verticalOffset on iOS screens and modals", () => {
      expect(
        resolveKeyboardBottomPadding({
          platform: "ios",
          mode: "screen",
          keyboardHeight: 320,
        })
      ).toBe(320);
      expect(
        resolveKeyboardBottomPadding({
          platform: "ios",
          mode: "screen",
          keyboardHeight: 320,
          verticalOffset: 44,
        })
      ).toBe(276);
      expect(
        resolveKeyboardBottomPadding({
          platform: "ios",
          mode: "modal",
          keyboardHeight: 300,
        })
      ).toBe(300);
    });

    it("returns 0 on Android screens to avoid double-adjusting with adjustResize", () => {
      expect(
        resolveKeyboardBottomPadding({
          platform: "android",
          mode: "screen",
          keyboardHeight: 280,
        })
      ).toBe(0);
    });

    it("applies keyboardHeight on Android modals so modal cards stay above the keyboard", () => {
      expect(
        resolveKeyboardBottomPadding({
          platform: "android",
          mode: "modal",
          keyboardHeight: 280,
        })
      ).toBe(280);
    });
  });

  describe("computeKeyboardScrollOffset", () => {
    it("returns null when focused input is already visible above keyboard", () => {
      expect(
        computeKeyboardScrollOffset({
          currentScrollOffset: 100,
          inputBottomY: 380,
          visibleBottomY: 500,
          extraPadding: 24,
        })
      ).toBeNull();
    });

    it("computes the next scroll offset when focused input is obscured by keyboard", () => {
      expect(
        computeKeyboardScrollOffset({
          currentScrollOffset: 100,
          inputBottomY: 560,
          visibleBottomY: 500,
          extraPadding: 24,
        })
      ).toBe(184);
    });
  });
});

describe("KeyboardViewport", () => {
  const originalOS = Platform.OS;
  let listeners: Record<string, KeyboardListener[]>;
  let removeMocks: jest.Mock[];
  let addListenerSpy: jest.SpyInstance;
  let originalCurrentlyFocusedInput: typeof TextInput.State.currentlyFocusedInput;

  const emitKeyboardEvent = (
    eventName: string,
    payload: { height: number; screenY: number }
  ) => {
    const callbacks = listeners[eventName] ?? [];
    act(() => {
      callbacks.forEach((cb) =>
        cb({
          endCoordinates: {
            height: payload.height,
            screenY: payload.screenY,
          },
        })
      );
    });
  };

  beforeEach(() => {
    listeners = {};
    removeMocks = [];
    addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: KeyboardListener) => {
        if (!listeners[eventName]) {
          listeners[eventName] = [];
        }
        listeners[eventName].push(cb);
        const remove = jest.fn(() => {
          listeners[eventName] = (listeners[eventName] ?? []).filter(
            (fn) => fn !== cb
          );
        });
        removeMocks.push(remove);
        return { remove } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    originalCurrentlyFocusedInput = TextInput.State.currentlyFocusedInput;
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1,
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalOS,
    });
    TextInput.State.currentlyFocusedInput = originalCurrentlyFocusedInput;
    addListenerSpy.mockRestore();
    jest.restoreAllMocks();
  });

  it("reduces viewport height via bottom padding on iOS when keyboard opens and restores it on hide", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });

    const { getByTestId, unmount } = render(
      <KeyboardViewport
        testID="kv-ios"
        style={{ flex: 1, paddingBottom: 16 }}
      >
        <View />
      </KeyboardViewport>
    );

    expect(StyleSheet.flatten(getByTestId("kv-ios").props.style)).toMatchObject({
      flex: 1,
      paddingBottom: 16,
    });

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });

    expect(StyleSheet.flatten(getByTestId("kv-ios").props.style)).toMatchObject({
      flex: 1,
      paddingBottom: 316,
    });

    emitKeyboardEvent("keyboardWillHide", { height: 0, screenY: 844 });

    expect(StyleSheet.flatten(getByTestId("kv-ios").props.style)).toMatchObject({
      flex: 1,
      paddingBottom: 16,
    });

    unmount();
    expect(removeMocks.length).toBeGreaterThan(0);
    removeMocks.forEach((remove) => expect(remove).toHaveBeenCalledTimes(1));
  });

  it("does not add bottom padding on Android screens to prevent double-adjustment with adjustResize", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });

    function StatusProbe() {
      const { isKeyboardVisible, keyboardHeight } =
        useKeyboardViewportContext();
      return (
        <Text testID="kv-probe">
          {`${isKeyboardVisible}:${keyboardHeight}`}
        </Text>
      );
    }

    const { getByTestId } = render(
      <KeyboardViewport testID="kv-android-screen" style={{ flex: 1 }}>
        <StatusProbe />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 564 });

    const flatStyle = StyleSheet.flatten(
      getByTestId("kv-android-screen").props.style
    );
    expect(flatStyle.paddingBottom ?? 0).toBe(0);
    expect(getByTestId("kv-probe").props.children).toBe("true:280");

    emitKeyboardEvent("keyboardDidHide", { height: 0, screenY: 844 });
    expect(getByTestId("kv-probe").props.children).toBe("false:0");
  });

  it("applies bottom padding on Android when mode is modal and restores on hide", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });

    const { getByTestId } = render(
      <KeyboardViewport
        testID="kv-android-modal"
        mode="modal"
        style={{ flex: 1 }}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 564 });
    expect(
      StyleSheet.flatten(getByTestId("kv-android-modal").props.style)
    ).toMatchObject({
      paddingBottom: 280,
    });

    emitKeyboardEvent("keyboardDidHide", { height: 0, screenY: 844 });
    const restoredStyle = StyleSheet.flatten(
      getByTestId("kv-android-modal").props.style
    );
    expect(restoredStyle.paddingBottom ?? 0).toBe(0);
  });

  it("scrolls a focused bottom text input into view above the keyboard on iOS and Android", () => {
    const scrollToOffset = jest.fn();
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => 50,
    };

    const measureInWindow = jest.fn(
      (cb: (x: number, y: number, w: number, h: number) => void) => {
        // Input bottom is at 620 + 48 = 668, below keyboardTopY (544)
        cb(16, 620, 358, 48);
      }
    );
    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow,
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    // Test iOS
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    const iosRender = render(
      <KeyboardViewport
        testID="kv-scroll-ios"
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={24}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });

    // overlap = (668 + 24) - 544 = 148; nextOffset = 50 + 148 = 198
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 198,
      animated: true,
    });
    iosRender.unmount();

    // Test Android
    scrollToOffset.mockClear();
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    render(
      <KeyboardViewport
        testID="kv-scroll-android"
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={24}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 300, screenY: 544 });

    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 198,
      animated: true,
    });
  });

  it("does not scroll when the focused input is already visible above the keyboard", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    const scrollToOffset = jest.fn();
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => 0,
    };

    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        // Input bottom = 200 + 44 = 244, well above keyboardTopY (544)
        cb(16, 200, 358, 44);
      },
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    render(
      <KeyboardViewport
        testID="kv-no-scroll"
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={24}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    expect(scrollToOffset).not.toHaveBeenCalled();
  });

  it("falls back to window height minus keyboard height when screenY is 0 and skips scrolling when no input is focused", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    const scrollToOffset = jest.fn();
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => 0,
    };

    TextInput.State.currentlyFocusedInput = jest.fn(
      () => null
    ) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId } = render(
      <KeyboardViewport
        testID="kv-fallback"
        scrollTargetRef={scrollTargetRef}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 0 });
    expect(
      StyleSheet.flatten(getByTestId("kv-fallback").props.style)
    ).toMatchObject({ paddingBottom: 300 });
    expect(scrollToOffset).not.toHaveBeenCalled();
  });

  it("does not attach keyboard listeners or adjust padding when enabled is false", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    addListenerSpy.mockClear();

    const { getByTestId } = render(
      <KeyboardViewport testID="kv-disabled" enabled={false}>
        <View />
      </KeyboardViewport>
    );

    expect(addListenerSpy).not.toHaveBeenCalled();
    expect(
      StyleSheet.flatten(getByTestId("kv-disabled").props.style).paddingBottom ??
        0
    ).toBe(0);
  });
});
