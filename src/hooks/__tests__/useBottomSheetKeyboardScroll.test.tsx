import React from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
} from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useBottomSheetKeyboardScroll } from "../useBottomSheetKeyboardScroll";
import { RootKeyboardViewport } from "../../components/RootKeyboardViewport";

type KeyboardListener = (event: {
  endCoordinates: { height: number; screenY: number };
}) => void;

function TestScrollableSheet({
  enabled = true,
  extraScrollHeight,
}: {
  enabled?: boolean;
  extraScrollHeight?: number;
}) {
  const keyboardScroll = useBottomSheetKeyboardScroll({
    enabled,
    extraScrollHeight,
  });

  return (
    <BottomSheetScrollView
      testID="test-sheet-scroll"
      ref={keyboardScroll.scrollViewRef}
      onScroll={keyboardScroll.onScroll}
      onTouchEnd={keyboardScroll.onTouchEnd}
    >
      <TextInput
        testID="field-top"
        onFocus={keyboardScroll.onInputFocus}
      />
      <TextInput
        testID="field-bottom"
        onFocus={keyboardScroll.onInputFocus}
      />
    </BottomSheetScrollView>
  );
}

describe("useBottomSheetKeyboardScroll", () => {
  const originalOS = Platform.OS;
  let listeners: Record<string, KeyboardListener[]>;
  let addListenerSpy: jest.SpyInstance;
  let scrollToSpy: jest.SpyInstance;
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
    addListenerSpy = jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((eventName: string, cb: KeyboardListener) => {
        listeners[eventName] = listeners[eventName] ?? [];
        listeners[eventName].push(cb);
        return {
          remove: jest.fn(() => {
            listeners[eventName] = (listeners[eventName] ?? []).filter(
              (fn) => fn !== cb
            );
          }),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    scrollToSpy = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(jest.fn());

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
    Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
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
    scrollToSpy.mockRestore();
    jest.restoreAllMocks();
  });

  it("tracks current scroll offset and auto-scrolls an obscured focused input above keyboardTopY when the keyboard opens", () => {
    const measureInWindow = jest.fn(
      (cb: (x: number, y: number, w: number, h: number) => void) => {
        // Input bottom = 600 + 48 = 648; keyboardTopY = 544; extraPadding = 24
        // overlap = (648 + 24) - 544 = 128; currentOffset = 40 -> nextOffset = 168
        cb(16, 600, 358, 48);
      }
    );
    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow,
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId } = render(<TestScrollableSheet />);

    fireEvent.scroll(getByTestId("test-sheet-scroll"), {
      nativeEvent: { contentOffset: { x: 0, y: 40 } },
    });

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    expect(scrollToSpy).not.toHaveBeenCalled();

    flushAnimationFrames();

    expect(scrollToSpy).toHaveBeenCalledWith({ y: 168, animated: true });
  });

  it("auto-scrolls when focus transitions to an obscured input while the keyboard is already open", () => {
    const firstInput = {
      measureInWindow: jest.fn(
        (cb: (x: number, y: number, w: number, h: number) => void) => {
          // Visible above keyboardTopY (544): bottom = 300 + 44 = 344
          cb(16, 300, 358, 44);
        }
      ),
    };
    const secondInput = {
      measureInWindow: jest.fn(
        (cb: (x: number, y: number, w: number, h: number) => void) => {
          // Obscured below keyboardTopY (544): bottom = 580 + 44 = 624
          // overlap = (624 + 24) - 544 = 104
          cb(16, 580, 358, 44);
        }
      ),
    };

    let activeInput = firstInput;
    TextInput.State.currentlyFocusedInput = jest.fn(
      () => activeInput
    ) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId } = render(<TestScrollableSheet />);

    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    flushAnimationFrames();
    expect(scrollToSpy).not.toHaveBeenCalled();

    // User focuses bottom input while keyboard remains open
    activeInput = secondInput;
    fireEvent(getByTestId("field-bottom"), "focus");
    flushAnimationFrames();

    expect(scrollToSpy).toHaveBeenCalledWith({ y: 104, animated: true });
  });

  it("uses RootKeyboardViewport keyboardTopY when sheet mounts while keyboard is already visible", () => {
    const measureInWindow = jest.fn(
      (cb: (x: number, y: number, w: number, h: number) => void) => {
        // bottom = 600 + 40 = 640; keyboardTopY = 544; extra = 24 -> 120
        cb(16, 600, 358, 40);
      }
    );
    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow,
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId, rerender } = render(
      <RootKeyboardViewport>
        <TestScrollableSheet enabled={false} />
      </RootKeyboardViewport>
    );

    // Keyboard opens while sheet is disabled/closed
    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });

    // Sheet opens while keyboard is already open
    rerender(
      <RootKeyboardViewport>
        <TestScrollableSheet enabled={true} />
      </RootKeyboardViewport>
    );

    fireEvent(getByTestId("field-bottom"), "focus");
    flushAnimationFrames();

    expect(scrollToSpy).toHaveBeenCalledWith({ y: 120, animated: true });
  });

  it("does not scroll when disabled and resets tracked scroll offset when re-enabled", () => {
    const measureInWindow = jest.fn(
      (cb: (x: number, y: number, w: number, h: number) => void) => {
        // bottom = 580 + 40 = 620; keyboardTopY = 544; extra = 24 -> overlap = 100
        cb(16, 580, 358, 40);
      }
    );
    TextInput.State.currentlyFocusedInput = jest.fn(() => ({
      measureInWindow,
    })) as unknown as typeof TextInput.State.currentlyFocusedInput;

    const { getByTestId, rerender } = render(<TestScrollableSheet enabled={true} />);

    fireEvent.scroll(getByTestId("test-sheet-scroll"), {
      nativeEvent: { contentOffset: { x: 0, y: 150 } },
    });

    // Disable (e.g., sheet closed or switched to library)
    rerender(<TestScrollableSheet enabled={false} />);
    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    flushAnimationFrames();
    expect(scrollToSpy).not.toHaveBeenCalled();

    // Re-enable: offset should have reset to 0, not 150
    rerender(<TestScrollableSheet enabled={true} />);
    emitKeyboardEvent("keyboardWillShow", { height: 300, screenY: 544 });
    flushAnimationFrames();
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 100, animated: true });
  });
});
