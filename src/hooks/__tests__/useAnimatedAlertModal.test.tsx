import React from "react";
import { Animated, Text, View } from "react-native";
import { render, act } from "@testing-library/react-native";
import {
  useAnimatedAlertModal,
  useRetainedModalData,
  ALERT_MODAL_ANIMATION,
} from "../useAnimatedAlertModal";

function TestHarness({ visible }: { visible: boolean }) {
  const { shouldRender, backdropAnimatedStyle, cardAnimatedStyle } =
    useAnimatedAlertModal(visible);

  if (!shouldRender) {
    return null;
  }

  return (
    <View testID="modal-root">
      <Animated.View testID="modal-backdrop" style={backdropAnimatedStyle} />
      <Animated.View testID="modal-card" style={cardAnimatedStyle}>
        <Text>Alert Content</Text>
      </Animated.View>
    </View>
  );
}

describe("useAnimatedAlertModal", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("does not render when initially hidden and starts snappy native-driver entrance when shown", () => {
    const springSpy = jest.spyOn(Animated, "spring");
    const timingSpy = jest.spyOn(Animated, "timing");

    const { queryByTestId, getByTestId, rerender } = render(
      <TestHarness visible={false} />
    );

    expect(queryByTestId("modal-root")).toBeNull();
    expect(springSpy).not.toHaveBeenCalled();
    expect(timingSpy).not.toHaveBeenCalled();

    rerender(<TestHarness visible={true} />);

    expect(getByTestId("modal-root")).toBeTruthy();

    expect(springSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: ALERT_MODAL_ANIMATION.ENTER_TARGET_SCALE,
        stiffness: ALERT_MODAL_ANIMATION.ENTER_SPRING_STIFFNESS,
        damping: ALERT_MODAL_ANIMATION.ENTER_SPRING_DAMPING,
        mass: ALERT_MODAL_ANIMATION.ENTER_SPRING_MASS,
        overshootClamping: true,
        useNativeDriver: true,
      })
    );

    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      })
    );
  });

  it("keeps the modal mounted during the 100ms exit transition and unmounts once exit completes", () => {
    const timingSpy = jest.spyOn(Animated, "timing");

    const { queryByTestId, getByTestId, rerender } = render(
      <TestHarness visible={true} />
    );

    expect(getByTestId("modal-root")).toBeTruthy();

    act(() => {
      jest.advanceTimersByTime(200);
    });

    timingSpy.mockClear();

    rerender(<TestHarness visible={false} />);

    // Still mounted while exit animation runs
    expect(getByTestId("modal-root")).toBeTruthy();

    // Exit animates both opacity -> 0 and scale -> 0.96 over 100ms with native driver
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      })
    );
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 0.96,
        duration: 100,
        useNativeDriver: true,
      })
    );

    // Mid-exit (before exit completes) it stays mounted
    act(() => {
      jest.advanceTimersByTime(5);
    });
    expect(getByTestId("modal-root")).toBeTruthy();

    // After 100ms exit completes, it unmounts
    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(queryByTestId("modal-root")).toBeNull();
  });

  it("cancels an in-flight exit animation when re-shown before exit finishes and never prematurely unmounts", () => {
    const { getByTestId, rerender } = render(<TestHarness visible={true} />);

    act(() => {
      jest.advanceTimersByTime(200);
    });

    // Begin exit
    rerender(<TestHarness visible={false} />);
    expect(getByTestId("modal-root")).toBeTruthy();

    // Advance partway before exit finishes
    act(() => {
      jest.advanceTimersByTime(5);
    });
    expect(getByTestId("modal-root")).toBeTruthy();

    // Re-show before exit completes
    rerender(<TestHarness visible={true} />);
    expect(getByTestId("modal-root")).toBeTruthy();

    // Advance well past the original exit duration
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(getByTestId("modal-root")).toBeTruthy();
  });

  it("supports repeated show -> dismiss -> show cycles cleanly", () => {
    const { queryByTestId, getByTestId, rerender } = render(
      <TestHarness visible={false} />
    );

    expect(queryByTestId("modal-root")).toBeNull();

    // Cycle 1: show -> dismiss
    rerender(<TestHarness visible={true} />);
    expect(getByTestId("modal-root")).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(200);
    });

    rerender(<TestHarness visible={false} />);
    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(queryByTestId("modal-root")).toBeNull();

    // Cycle 2: show again -> dismiss again
    rerender(<TestHarness visible={true} />);
    expect(getByTestId("modal-root")).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(getByTestId("modal-root")).toBeTruthy();

    rerender(<TestHarness visible={false} />);
    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(queryByTestId("modal-root")).toBeNull();
  });

  it("retains last non-null modal data during exit and clears it after unmount", () => {
    function RetainedHarness({ label }: { label: string | null }) {
      const { shouldRender } = useAnimatedAlertModal(Boolean(label));
      const retained = useRetainedModalData(label, shouldRender);

      if (!shouldRender || !retained) {
        return null;
      }

      return <Text testID="retained-label">{retained}</Text>;
    }

    const { queryByTestId, getByTestId, rerender } = render(
      <RetainedHarness label={null} />
    );
    expect(queryByTestId("retained-label")).toBeNull();

    rerender(<RetainedHarness label="Badge Unlocked" />);
    expect(getByTestId("retained-label").props.children).toBe("Badge Unlocked");
    act(() => {
      jest.advanceTimersByTime(200);
    });

    // Clear label to trigger exit: retained value stays visible while animating out
    rerender(<RetainedHarness label={null} />);
    expect(getByTestId("retained-label").props.children).toBe("Badge Unlocked");

    // Once exit finishes, unmounts cleanly
    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(queryByTestId("retained-label")).toBeNull();
  });
});
