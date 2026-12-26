import React, { createRef } from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import {
  KeyboardViewport,
  KeyboardViewportTextInput,
  useKeyboardViewportFocus,
} from "../KeyboardViewport";
import {
  RootKeyboardViewport,
  resolveRootKeyboardClearance,
} from "../RootKeyboardViewport";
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

    it("applies keyboardHeight minus verticalOffset on Android screens to support edge-to-edge clearance", () => {
      expect(
        resolveKeyboardBottomPadding({
          platform: "android",
          mode: "screen",
          keyboardHeight: 280,
        })
      ).toBe(280);
      expect(
        resolveKeyboardBottomPadding({
          platform: "android",
          mode: "screen",
          keyboardHeight: 280,
          verticalOffset: 48,
        })
      ).toBe(232);
      expect(
        resolveKeyboardBottomPadding({
          platform: "android",
          mode: "screen",
          keyboardHeight: 40,
          verticalOffset: 80,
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
  let originalRequestAnimationFrame: typeof global.requestAnimationFrame;
  let originalCancelAnimationFrame: typeof global.cancelAnimationFrame;
  let nextRafId: number;
  let pendingRafCallbacks: Map<number, FrameRequestCallback>;

  const flushAnimationFrames = () => {
    act(() => {
      const entries = Array.from(pendingRafCallbacks.entries());
      pendingRafCallbacks.clear();
      entries.forEach(([, cb]) => cb(Date.now()));
    });
  };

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
    originalRequestAnimationFrame = global.requestAnimationFrame;
    originalCancelAnimationFrame = global.cancelAnimationFrame;
    nextRafId = 1;
    pendingRafCallbacks = new Map();
    global.requestAnimationFrame = jest.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      pendingRafCallbacks.set(id, cb);
      return id;
    });
    global.cancelAnimationFrame = jest.fn((id: number) => {
      pendingRafCallbacks.delete(id);
    });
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
    global.requestAnimationFrame = originalRequestAnimationFrame;
    global.cancelAnimationFrame = originalCancelAnimationFrame;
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

  it("applies non-zero bottom padding on Android screens (accounting for verticalOffset) and restores on hide", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });

    const { getByTestId } = render(
      <KeyboardViewport
        testID="kv-android-screen"
        style={{ flex: 1 }}
        verticalOffset={34}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 564 });

    const flatStyle = StyleSheet.flatten(
      getByTestId("kv-android-screen").props.style
    );
    expect(flatStyle.paddingBottom).toBe(246);

    emitKeyboardEvent("keyboardDidHide", { height: 0, screenY: 844 });
    const restoredStyle = StyleSheet.flatten(
      getByTestId("kv-android-screen").props.style
    );
    expect(restoredStyle.paddingBottom ?? 0).toBe(0);
  });

  it("uses full keyboardHeight on Android screen mode when verticalOffset is 0 without subtracting bottomInset, while still honoring explicit verticalOffset > 0", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });

    // jest.setup.js provides safe-area insets.bottom = 34; edge-to-edge uses full keyboardHeight
    const defaultOffsetView = render(
      <KeyboardViewport testID="kv-android-default-inset" style={{ flex: 1 }}>
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 564 });
    expect(
      StyleSheet.flatten(
        defaultOffsetView.getByTestId("kv-android-default-inset").props.style
      ).paddingBottom
    ).toBe(280);
    defaultOffsetView.unmount();

    // Explicit verticalOffset > 0 (e.g. measured footer) is subtracted directly
    const explicitOffsetView = render(
      <KeyboardViewport
        testID="kv-android-explicit-offset"
        style={{ flex: 1 }}
        verticalOffset={80}
      >
        <View />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 564 });
    expect(
      StyleSheet.flatten(
        explicitOffsetView.getByTestId("kv-android-explicit-offset").props.style
      ).paddingBottom
    ).toBe(200);
    explicitOffsetView.unmount();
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

  it("defers auto-scroll until after layout frame on iOS and Android, and cancels pending scroll on hide", () => {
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

    // Must not scroll synchronously before layout reflects updated clearance
    expect(scrollToOffset).not.toHaveBeenCalled();

    flushAnimationFrames();

    // overlap = (668 + 24) - 544 = 148; nextOffset = 50 + 148 = 198
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 198,
      animated: true,
    });

    // If keyboard hides before deferred frame runs, pending scroll is cancelled
    scrollToOffset.mockClear();
    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    emitKeyboardEvent("keyboardWillHide", { height: 0, screenY: 844 });
    flushAnimationFrames();
    expect(scrollToOffset).not.toHaveBeenCalled();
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
    expect(scrollToOffset).not.toHaveBeenCalled();

    flushAnimationFrames();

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

  it("automatically re-scrolls when focus moves to another TextInput via touch while the keyboard stays open", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    let currentOffset = 0;
    const scrollToOffset = jest.fn(({ offset }: { offset: number }) => {
      currentOffset = offset;
    });
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => currentOffset,
    };

    const inputA = {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        // Input A is already visible above keyboardTopY (544)
        cb(16, 200, 358, 44);
      },
    };
    const inputB = {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        // Input B is behind keyboard: bottom = 600 + 44 = 644, overlap = (644 + 24) - 544 = 124
        cb(16, 600, 358, 44);
      },
    };

    let activeInput: unknown = inputA;
    TextInput.State.currentlyFocusedInput = jest.fn(
      () => activeInput
    ) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId } = render(
      <KeyboardViewport
        testID="kv-focus-switch"
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={24}
      >
        <View />
      </KeyboardViewport>
    );

    // Keyboard opens while Input A is focused (already visible)
    emitKeyboardEvent("keyboardDidShow", { height: 300, screenY: 544 });
    flushAnimationFrames();
    expect(scrollToOffset).not.toHaveBeenCalled();

    // User taps Input B while keyboard stays open (no new keyboardDidShow)
    activeInput = inputB;
    fireEvent(getByTestId("kv-focus-switch"), "touchEnd");
    expect(scrollToOffset).not.toHaveBeenCalled();

    flushAnimationFrames();
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 124,
      animated: true,
    });
  });

  it("re-scrolls via useKeyboardViewportFocus when a TextInput receives focus while keyboard is open, and ignores focus when closed", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    const scrollToOffset = jest.fn();
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => 20,
    };

    const inputB = {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        // bottom = 580 + 40 = 620; overlap = (620 + 24) - 544 = 100; nextOffset = 20 + 100 = 120
        cb(16, 580, 358, 40);
      },
    };
    TextInput.State.currentlyFocusedInput = jest.fn(
      () => inputB
    ) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const FocusAwareInput = () => {
      const notifyInputFocus = useKeyboardViewportFocus();
      return <TextInput testID="focus-aware-input" onFocus={notifyInputFocus} />;
    };

    const { getByTestId } = render(
      <KeyboardViewport
        testID="kv-context-focus"
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={24}
      >
        <FocusAwareInput />
      </KeyboardViewport>
    );

    // Focusing while keyboard is closed does not scroll
    fireEvent(getByTestId("focus-aware-input"), "focus");
    flushAnimationFrames();
    expect(scrollToOffset).not.toHaveBeenCalled();

    // Open keyboard, clear initial scroll, then focus another input
    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    flushAnimationFrames();
    scrollToOffset.mockClear();

    fireEvent(getByTestId("focus-aware-input"), "focus");
    expect(scrollToOffset).not.toHaveBeenCalled();
    flushAnimationFrames();
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 120,
      animated: true,
    });
  });

  it("KeyboardViewportTextInput notifies keyboard focus and forwards user onFocus", () => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    const scrollToOffset = jest.fn();
    const onFocusSpy = jest.fn();
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => 10,
    };

    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        // bottom = 600 + 44 = 644; overlap = (644 + 24) - 544 = 124; nextOffset = 10 + 124 = 134
        cb(16, 600, 358, 44);
      },
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId } = render(
      <KeyboardViewport
        testID="kv-wrapped-input"
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={24}
      >
        <KeyboardViewportTextInput testID="wrapped-input" onFocus={onFocusSpy} />
      </KeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 300, screenY: 544 });
    flushAnimationFrames();
    scrollToOffset.mockClear();

    fireEvent(getByTestId("wrapped-input"), "focus", { nativeEvent: {} });
    expect(onFocusSpy).toHaveBeenCalledTimes(1);
    flushAnimationFrames();
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 134,
      animated: true,
    });
  });

  it("KeyboardViewportTextInput defaults to vertical text centering while allowing explicit top alignment for multiline notes", () => {
    const { getByTestId } = render(
      <KeyboardViewport testID="kv-vertical-alignment">
        <KeyboardViewportTextInput testID="kv-default-input" />
        <KeyboardViewportTextInput
          testID="kv-notes-input"
          multiline
          style={{ textAlignVertical: "top" }}
        />
      </KeyboardViewport>
    );

    const defaultStyle = StyleSheet.flatten(
      getByTestId("kv-default-input").props.style
    );
    expect(defaultStyle.textAlignVertical).toBe("center");
    expect(defaultStyle.includeFontPadding).toBe(false);

    const notesStyle = StyleSheet.flatten(
      getByTestId("kv-notes-input").props.style
    );
    expect(notesStyle.textAlignVertical).toBe("top");
    expect(notesStyle.includeFontPadding).toBe(false);
  });

  it("omits duplicate bottom padding in screen mode when inside RootKeyboardViewport while preserving auto-scroll to focused input", () => {
    const scrollToOffset = jest.fn();
    const scrollTargetRef = createRef<KeyboardScrollTarget>();
    (scrollTargetRef as { current: KeyboardScrollTarget | null }).current = {
      scrollToOffset,
      getScrollOffset: () => 20,
    };

    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
        // Input bottom = 600 + 44 = 644; overlap = (644 + 24) - 544 = 124; nextOffset = 20 + 124 = 144
        cb(16, 600, 358, 44);
      },
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    // iOS
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
    const iosView = render(
      <RootKeyboardViewport testID="root-kv-ios">
        <KeyboardViewport
          testID="screen-kv-ios"
          mode="screen"
          style={{ flex: 1, paddingBottom: 12 }}
          scrollTargetRef={scrollTargetRef}
          extraScrollHeight={24}
        >
          <KeyboardViewportTextInput testID="screen-input-ios" />
        </KeyboardViewport>
      </RootKeyboardViewport>
    );

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    expect(
      StyleSheet.flatten(iosView.getByTestId("root-kv-ios").props.style)
    ).toMatchObject({ paddingBottom: 300 });
    expect(
      StyleSheet.flatten(iosView.getByTestId("screen-kv-ios").props.style)
    ).toMatchObject({ paddingBottom: 12 });

    flushAnimationFrames();
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 144,
      animated: true,
    });
    iosView.unmount();

    // Android
    scrollToOffset.mockClear();
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const androidView = render(
      <RootKeyboardViewport testID="root-kv-android">
        <KeyboardViewport
          testID="screen-kv-android"
          mode="screen"
          style={{ flex: 1 }}
          scrollTargetRef={scrollTargetRef}
          extraScrollHeight={24}
        >
          <KeyboardViewportTextInput testID="screen-input-android" />
        </KeyboardViewport>
      </RootKeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 544 });
    // Root shortens by full keyboardHeight (280); screen wrapper adds 0 extra padding
    expect(
      StyleSheet.flatten(androidView.getByTestId("root-kv-android").props.style)
    ).toMatchObject({ paddingBottom: 280 });
    expect(
      StyleSheet.flatten(androidView.getByTestId("screen-kv-android").props.style)
        .paddingBottom ?? 0
    ).toBe(0);

    flushAnimationFrames();
    expect(scrollToOffset).toHaveBeenCalledWith({
      offset: 144,
      animated: true,
    });
    androidView.unmount();
  });

  it("keeps modal-mode bottom padding active inside RootKeyboardViewport for native Modal dialogs", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });

    const { getByTestId, unmount } = render(
      <RootKeyboardViewport testID="root-kv-for-modal">
        <KeyboardViewport
          testID="modal-kv-inside-root"
          mode="modal"
          style={{ flex: 1 }}
        >
          <View />
        </KeyboardViewport>
      </RootKeyboardViewport>
    );

    emitKeyboardEvent("keyboardDidShow", { height: 280, screenY: 564 });
    expect(
      StyleSheet.flatten(getByTestId("modal-kv-inside-root").props.style)
    ).toMatchObject({ paddingBottom: 280 });

    emitKeyboardEvent("keyboardDidHide", { height: 0, screenY: 844 });
    expect(
      StyleSheet.flatten(getByTestId("modal-kv-inside-root").props.style)
        .paddingBottom ?? 0
    ).toBe(0);
    unmount();
  });

  it("wraps children in an inner flex:1 overflow:hidden viewport container inside the keyboard-cleared outer container so absolute-fill portals shrink above the keyboard", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "ios",
    });

    const { getByTestId, unmount } = render(
      <RootKeyboardViewport testID="root-kv-inner-box">
        <View testID="portal-host-child" style={StyleSheet.absoluteFill} />
      </RootKeyboardViewport>
    );

    const outer = getByTestId("root-kv-inner-box");
    const inner = getByTestId("root-kv-inner-box-inner");

    expect(StyleSheet.flatten(outer.props.style)).toMatchObject({ flex: 1 });
    expect(StyleSheet.flatten(inner.props.style)).toMatchObject({
      flex: 1,
      overflow: "hidden",
    });
    expect(inner.findByProps({ testID: "portal-host-child" })).toBeTruthy();

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    expect(StyleSheet.flatten(outer.props.style)).toMatchObject({
      flex: 1,
      paddingBottom: 300,
    });
    expect(StyleSheet.flatten(inner.props.style)).toMatchObject({
      flex: 1,
      overflow: "hidden",
    });
    expect(
      StyleSheet.flatten(inner.props.style).paddingBottom ?? 0
    ).toBe(0);

    emitKeyboardEvent("keyboardWillHide", { height: 0, screenY: 844 });
    expect(
      StyleSheet.flatten(outer.props.style).paddingBottom ?? 0
    ).toBe(0);
    unmount();
  });

  it("resolveRootKeyboardClearance handles zero/negative keyboard heights and full keyboardHeight on both iOS and Android without subtracting bottomInset", () => {
    expect(
      resolveRootKeyboardClearance({
        platform: "ios",
        keyboardHeight: 0,
        bottomInset: 34,
      })
    ).toBe(0);
    expect(
      resolveRootKeyboardClearance({
        platform: "ios",
        keyboardHeight: 300,
        bottomInset: 34,
      })
    ).toBe(300);
    expect(
      resolveRootKeyboardClearance({
        platform: "android",
        keyboardHeight: 280,
        bottomInset: 34,
      })
    ).toBe(280);
    expect(
      resolveRootKeyboardClearance({
        platform: "android",
        keyboardHeight: 20,
        bottomInset: 34,
      })
    ).toBe(20);
  });
});
