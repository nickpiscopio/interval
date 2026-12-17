import React from "react";
import { Animated, StyleSheet, Text, TouchableOpacity } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

import Colors from "../../constants/Colors";
import { SHADOWS } from "../../constants/Spacing";
import {
  DEFAULT_TOAST_DURATION_MS,
  TOAST_ENTER_DURATION_MS,
  TOAST_EXIT_DURATION_MS,
  ToastProvider,
  useToast,
} from "../ToastContext";

function getAnimatedStyle(node: { props: { style?: unknown } }) {
  const flat = StyleSheet.flatten(node.props.style as never) as {
    opacity?: number;
    transform?: Array<{ translateY?: number; scale?: number }>;
  };
  const translateYEntry = flat.transform?.find(
    (entry) => typeof entry.translateY === "number"
  );
  const scaleEntry = flat.transform?.find(
    (entry) => typeof entry.scale === "number"
  );
  return {
    opacity: flat.opacity,
    translateY: translateYEntry?.translateY,
    scale: scaleEntry?.scale,
  };
}

function ToastTrigger({
  message,
  durationMs,
}: {
  message: string;
  durationMs?: number;
}) {
  const { showToast, hideToast } = useToast();
  return (
    <>
      <TouchableOpacity
        testID="trigger-show-toast"
        onPress={() => showToast(message, durationMs)}
      >
        <Text>Show</Text>
      </TouchableOpacity>
      <TouchableOpacity testID="trigger-hide-toast" onPress={hideToast}>
        <Text>Hide</Text>
      </TouchableOpacity>
    </>
  );
}

describe("ToastContext", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("animates entrance on showToast and animates exit before unmounting on auto-dismiss", () => {
    const timingSpy = jest.spyOn(Animated, "timing");
    const { getByTestId, queryByTestId, getByText } = render(
      <ToastProvider>
        <ToastTrigger message="Upper Lower Full Body Split saved." />
      </ToastProvider>
    );

    expect(queryByTestId("toast-banner")).toBeNull();

    fireEvent.press(getByTestId("trigger-show-toast"));

    const container = getByTestId("toast-container");
    expect(container.props.pointerEvents).toBe("none");

    const banner = getByTestId("toast-banner");
    expect(banner).toBeTruthy();
    expect(getAnimatedStyle(banner).opacity).toBe(0);
    expect(getAnimatedStyle(banner).translateY).toBe(16);

    const enterConfigs = timingSpy.mock.calls.map(([, config]) => config);
    expect(enterConfigs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        expect.objectContaining({
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ])
    );

    const text = getByText("Upper Lower Full Body Split saved.");
    expect(text.props.numberOfLines).toBe(2);
    expect(text.props.ellipsizeMode).toBe("tail");

    // Still visible just before display duration elapses
    act(() => {
      jest.advanceTimersByTime(DEFAULT_TOAST_DURATION_MS - 1);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    timingSpy.mockClear();

    // Display duration expires -> exit animation begins (still mounted during exit)
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    const exitConfigs = timingSpy.mock.calls.map(([, config]) => config);
    expect(exitConfigs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        expect.objectContaining({
          toValue: 12,
          duration: 150,
          useNativeDriver: true,
        }),
      ])
    );

    // Exit animation finishes (~150ms) -> banner unmounts
    act(() => {
      jest.advanceTimersByTime(TOAST_EXIT_DURATION_MS + 50);
    });
    expect(queryByTestId("toast-banner")).toBeNull();

    timingSpy.mockRestore();
  });

  it("updates an active toast in place with a micro-pulse and resets the auto-dismiss timer", () => {
    const timingSpy = jest.spyOn(Animated, "timing");
    const { getByTestId, queryByTestId, getByText, rerender } = render(
      <ToastProvider>
        <ToastTrigger message="First saved." durationMs={2000} />
      </ToastProvider>
    );

    fireEvent.press(getByTestId("trigger-show-toast"));
    expect(getByText("First saved.")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(1500);
    });

    timingSpy.mockClear();

    rerender(
      <ToastProvider>
        <ToastTrigger message="Second saved." durationMs={2000} />
      </ToastProvider>
    );
    fireEvent.press(getByTestId("trigger-show-toast"));

    const banner = getByTestId("toast-banner");
    expect(banner).toBeTruthy();
    expect(getByText("Second saved.")).toBeTruthy();

    // Subtle micro-pulse starts slightly scaled down and animates back to 1
    const style = getAnimatedStyle(banner);
    expect(style.scale).toBeLessThan(1);
    expect(style.scale).toBeGreaterThanOrEqual(0.95);

    const pulseConfigs = timingSpy.mock.calls.map(([, config]) => config);
    expect(pulseConfigs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          toValue: 1,
          duration: 120,
          useNativeDriver: true,
        }),
        expect.objectContaining({
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }),
        expect.objectContaining({
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }),
      ])
    );
    // Does not replay the full 180ms entrance transition
    expect(
      pulseConfigs.some((config) => config.duration === TOAST_ENTER_DURATION_MS)
    ).toBe(false);

    // Timer was reset: still visible 1500ms after replacement
    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    // At 2000ms after replacement, exit animation begins (still mounted until exit finishes)
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    // Unmounts after exit animation completes
    act(() => {
      jest.advanceTimersByTime(TOAST_EXIT_DURATION_MS + 50);
    });
    expect(queryByTestId("toast-banner")).toBeNull();

    timingSpy.mockRestore();
  });

  it("cancels an in-flight exit transition and keeps the toast mounted when showToast is called mid-exit", () => {
    const { getByTestId, queryByTestId, getByText, rerender } = render(
      <ToastProvider>
        <ToastTrigger message="Undid set deletion." durationMs={1000} />
      </ToastProvider>
    );

    fireEvent.press(getByTestId("trigger-show-toast"));
    expect(getByText("Undid set deletion.")).toBeTruthy();

    // Trigger exit via auto-dismiss
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    // Immediately show another toast while exit is in progress
    rerender(
      <ToastProvider>
        <ToastTrigger message="Undid exercise reorder." durationMs={1000} />
      </ToastProvider>
    );
    fireEvent.press(getByTestId("trigger-show-toast"));
    expect(getByText("Undid exercise reorder.")).toBeTruthy();

    // Advancing past the old exit duration must NOT unmount the replacement toast
    act(() => {
      jest.advanceTimersByTime(TOAST_EXIT_DURATION_MS + 100);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();
    expect(getByText("Undid exercise reorder.")).toBeTruthy();

    // After the new duration + exit animation, it unmounts cleanly
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(queryByTestId("toast-banner")).toBeNull();
  });

  it("animates exit on explicit hideToast and returns a safe no-op when useToast is called outside ToastProvider", () => {
    const { getByTestId, queryByTestId } = render(
      <ToastProvider>
        <ToastTrigger message="Saved." />
      </ToastProvider>
    );

    fireEvent.press(getByTestId("trigger-show-toast"));
    expect(getByTestId("toast-banner")).toBeTruthy();

    // Calling hideToast starts the exit animation rather than unmounting synchronously
    fireEvent.press(getByTestId("trigger-hide-toast"));
    expect(getByTestId("toast-banner")).toBeTruthy();

    // After the exit animation completes, the banner unmounts
    act(() => {
      jest.advanceTimersByTime(TOAST_EXIT_DURATION_MS + 50);
    });
    expect(queryByTestId("toast-banner")).toBeNull();

    // Outside ToastProvider: calling showToast/hideToast should not throw
    const outside = render(<ToastTrigger message="No provider" />);
    expect(() =>
      fireEvent.press(outside.getByTestId("trigger-show-toast"))
    ).not.toThrow();
    expect(() =>
      fireEvent.press(outside.getByTestId("trigger-hide-toast"))
    ).not.toThrow();
  });

  it("plays the full entrance animation again when showing a new toast after dismissal", () => {
    const timingSpy = jest.spyOn(Animated, "timing");
    const { getByTestId, queryByTestId } = render(
      <ToastProvider>
        <ToastTrigger message="Saved." durationMs={500} />
      </ToastProvider>
    );

    fireEvent.press(getByTestId("trigger-show-toast"));
    act(() => {
      jest.advanceTimersByTime(500 + TOAST_EXIT_DURATION_MS + 50);
    });
    expect(queryByTestId("toast-banner")).toBeNull();

    timingSpy.mockClear();

    fireEvent.press(getByTestId("trigger-show-toast"));
    const banner = getByTestId("toast-banner");
    expect(getAnimatedStyle(banner)).toEqual({
      opacity: 0,
      translateY: 16,
      scale: 1,
    });
    expect(
      timingSpy.mock.calls.some(
        ([, config]) => config.duration === TOAST_ENTER_DURATION_MS
      )
    ).toBe(true);

    timingSpy.mockRestore();
  });

  it("renders the toast banner with translucent dark surface token, inverse white text, and non-bleeding shadow styling", () => {
    const { getByTestId } = render(
      <ToastProvider>
        <ToastTrigger message="Workout saved." />
      </ToastProvider>
    );

    fireEvent.press(getByTestId("trigger-show-toast"));

    const bannerStyle = StyleSheet.flatten(
      getByTestId("toast-banner").props.style
    );
    const messageStyle = StyleSheet.flatten(
      getByTestId("toast-message").props.style
    );

    expect(Colors.surface.toast).toBe("rgba(31, 41, 55, 0.85)");
    expect(bannerStyle.backgroundColor).toBe("rgba(31, 41, 55, 0.85)");
    expect(bannerStyle.backgroundColor).toBe(Colors.surface.toast);

    expect(messageStyle.color).toBe("#FFFFFF");
    expect(messageStyle.color).toBe(Colors.textScale.inverse);

    expect(bannerStyle.elevation).toBe(0);
    expect(bannerStyle.shadowColor).toBe(SHADOWS.floating.shadowColor);
    expect(bannerStyle.shadowOffset).toEqual(SHADOWS.floating.shadowOffset);
    expect(bannerStyle.shadowOpacity).toBe(SHADOWS.floating.shadowOpacity);
    expect(bannerStyle.shadowRadius).toBe(SHADOWS.floating.shadowRadius);
  });
});
