import React from "react";
import { Text, TouchableOpacity } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

import {
  DEFAULT_TOAST_DURATION_MS,
  ToastProvider,
  useToast,
} from "../ToastContext";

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

  it("renders a non-blocking 2-line toast when showToast is called and auto-dismisses cleanly", () => {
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

    const text = getByText("Upper Lower Full Body Split saved.");
    expect(text.props.numberOfLines).toBe(2);
    expect(text.props.ellipsizeMode).toBe("tail");

    act(() => {
      jest.advanceTimersByTime(DEFAULT_TOAST_DURATION_MS - 1);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(queryByTestId("toast-banner")).toBeNull();
  });

  it("replaces an active toast message and resets the auto-dismiss timer", () => {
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

    rerender(
      <ToastProvider>
        <ToastTrigger message="Second saved." durationMs={2000} />
      </ToastProvider>
    );
    fireEvent.press(getByTestId("trigger-show-toast"));
    expect(getByText("Second saved.")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(1500);
    });
    expect(getByTestId("toast-banner")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(queryByTestId("toast-banner")).toBeNull();
  });

  it("supports explicit hideToast and returns a safe no-op when useToast is called outside ToastProvider", () => {
    const { getByTestId, queryByTestId } = render(
      <ToastProvider>
        <ToastTrigger message="Saved." />
      </ToastProvider>
    );

    fireEvent.press(getByTestId("trigger-show-toast"));
    expect(getByTestId("toast-banner")).toBeTruthy();

    fireEvent.press(getByTestId("trigger-hide-toast"));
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
});
