import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { DeloadPromptModal } from "../DeloadPromptModal";

describe("DeloadPromptModal", () => {
  it("renders nothing when visible is false", () => {
    const { queryByTestId } = render(
      <DeloadPromptModal
        visible={false}
        mode="inactivity"
        daysInactive={9}
        weightUnit="lbs"
        onApply={jest.fn()}
        onDismiss={jest.fn()}
      />
    );

    expect(queryByTestId("deload-prompt-modal")).toBeNull();
  });

  it("highlights 10% by default in inactivity mode, shows days inactive & lbs rounding hint, and applies selected percent", () => {
    const onApply = jest.fn();
    const onDismiss = jest.fn();

    const { getByTestId, getByText } = render(
      <DeloadPromptModal
        visible={true}
        mode="inactivity"
        daysInactive={9}
        weightUnit="lbs"
        onApply={onApply}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Welcome Back! Time to Deload?")).toBeTruthy();
    expect(getByText(/9 days/)).toBeTruthy();
    expect(getByText(/5 lbs/)).toBeTruthy();
    expect(
      getByTestId("deload-option-10").props.accessibilityState.selected
    ).toBe(true);
    expect(
      getByTestId("deload-option-5").props.accessibilityState.selected
    ).toBe(false);

    // Apply default 10%
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(10);

    // Switch to 15% and apply
    fireEvent.press(getByTestId("deload-option-15"));
    expect(
      getByTestId("deload-option-15").props.accessibilityState.selected
    ).toBe(true);
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(15);

    // Dismiss via No thanks
    fireEvent.press(getByTestId("deload-dismiss-btn"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("shows manual mode copy and 2.5 kg rounding hint when kg is active", () => {
    const onApply = jest.fn();
    const onDismiss = jest.fn();

    const { getByTestId, getByText } = render(
      <DeloadPromptModal
        visible={true}
        mode="manual"
        weightUnit="kg"
        onApply={onApply}
        onDismiss={onDismiss}
      />
    );

    expect(getByText("Deload Workout")).toBeTruthy();
    expect(getByText(/2\.5 kg/)).toBeTruthy();
    expect(getByText("Cancel")).toBeTruthy();

    fireEvent.press(getByTestId("deload-option-5"));
    fireEvent.press(getByTestId("deload-apply-btn"));
    expect(onApply).toHaveBeenCalledWith(5);

    fireEvent.press(getByTestId("deload-dismiss-btn"));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("emits deload_prompt_dismissed with matching source for inactivity and manual modes", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const { getByTestId, rerender } = render(
        <DeloadPromptModal
          visible={true}
          mode="inactivity"
          daysInactive={10}
          weightUnit="lbs"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

      fireEvent.press(getByTestId("deload-dismiss-btn"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_prompt_dismissed",
          { source: "inactivity_prompt" }
        );
      });

      rerender(
        <DeloadPromptModal
          visible={true}
          mode="manual"
          weightUnit="kg"
          onApply={jest.fn()}
          onDismiss={jest.fn()}
        />
      );

      fireEvent.press(getByTestId("deload-dismiss-btn"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "deload_prompt_dismissed",
          { source: "manual" }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });
});
