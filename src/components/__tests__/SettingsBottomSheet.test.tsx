import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { SettingsBottomSheet } from "../SettingsBottomSheet";
import Colors from "../../constants/Colors";
import { RADIUS } from "../../constants/Spacing";

describe("SettingsBottomSheet", () => {
  it("renders weight unit toggle with active selection and toggles between lbs and kg", () => {
    const onChangeWeightUnit = jest.fn();
    const onOpenLegalReview = jest.fn();
    const onClose = jest.fn();

    const { getByTestId, getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate="Aug 27, 2026"
        onChangeWeightUnit={onChangeWeightUnit}
        onOpenLegalReview={onOpenLegalReview}
        onClose={onClose}
      />
    );

    expect(getByText("Settings")).toBeTruthy();
    expect(getByText("Weight Unit")).toBeTruthy();

    const lbsBtn = getByTestId("settings-unit-lbs");
    const kgBtn = getByTestId("settings-unit-kg");

    expect(lbsBtn.props.accessibilityState).toEqual({ selected: true });
    expect(kgBtn.props.accessibilityState).toEqual({ selected: false });

    // Tapping already-selected unit does not trigger redundant write
    fireEvent.press(lbsBtn);
    expect(onChangeWeightUnit).not.toHaveBeenCalled();

    // Tapping kg triggers callback with "kg"
    fireEvent.press(kgBtn);
    expect(onChangeWeightUnit).toHaveBeenCalledWith("kg");
  });

  it("displays accepted legal date when present and opens legal disclaimer review on press", () => {
    const onOpenLegalReview = jest.fn();
    const onClose = jest.fn();

    const { getByTestId, getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="kg"
        acceptedDate="Aug 27, 2026"
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={onOpenLegalReview}
        onClose={onClose}
      />
    );

    expect(getByTestId("settings-unit-kg").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(getByText("Legal & Medical Disclaimer")).toBeTruthy();
    expect(getByText("Agreed on Aug 27, 2026")).toBeTruthy();

    fireEvent.press(getByTestId("settings-legal-row"));
    expect(onOpenLegalReview).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId("settings-modal-close-btn"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows fallback subtitle when legal acceptedDate is null", () => {
    const { getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByText("Review terms and medical disclaimer")).toBeTruthy();
  });

  it("styles weight unit segmented control with neutral gray deselected surface, primary blue selected surface, and RADIUS.md corners on outer and inner elements", () => {
    const { getByTestId } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    const outerStyle = StyleSheet.flatten(
      getByTestId("settings-unit-toggle").props.style
    );
    const activeStyle = StyleSheet.flatten(
      getByTestId("settings-unit-lbs").props.style
    );
    const inactiveStyle = StyleSheet.flatten(
      getByTestId("settings-unit-kg").props.style
    );

    expect(outerStyle.borderRadius).toBe(RADIUS.md);
    expect(activeStyle.borderRadius).toBe(RADIUS.md);
    expect(activeStyle.backgroundColor).toBe(Colors.primary);
    expect(inactiveStyle.borderRadius).toBe(RADIUS.md);
    expect(inactiveStyle.backgroundColor).toBe(Colors.neutralAction.surface);
  });

  it("renders Workout View segmented control (Compact | Expanded) with standardized styling and toggles selection", () => {
    const onChangeWorkoutLayout = jest.fn();

    const { getByTestId, getByText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        workoutLayout="compact"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onChangeWorkoutLayout={onChangeWorkoutLayout}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByText("Workout View")).toBeTruthy();
    expect(getByText("Compact")).toBeTruthy();
    expect(getByText("Expanded")).toBeTruthy();

    const toggleOuter = getByTestId("settings-workout-layout-toggle");
    const compactBtn = getByTestId("settings-layout-compact");
    const expandedBtn = getByTestId("settings-layout-expanded");

    expect(compactBtn.props.accessibilityState).toEqual({ selected: true });
    expect(expandedBtn.props.accessibilityState).toEqual({ selected: false });

    const outerStyle = StyleSheet.flatten(toggleOuter.props.style);
    const activeStyle = StyleSheet.flatten(compactBtn.props.style);
    const inactiveStyle = StyleSheet.flatten(expandedBtn.props.style);

    expect(outerStyle.borderRadius).toBe(RADIUS.md);
    expect(activeStyle.borderRadius).toBe(RADIUS.md);
    expect(activeStyle.backgroundColor).toBe(Colors.primary);
    expect(inactiveStyle.borderRadius).toBe(RADIUS.md);
    expect(inactiveStyle.backgroundColor).toBe(Colors.neutralAction.surface);

    // Tapping already-selected option does not trigger redundant callback
    fireEvent.press(compactBtn);
    expect(onChangeWorkoutLayout).not.toHaveBeenCalled();

    // Tapping Expanded triggers callback with "expanded"
    fireEvent.press(expandedBtn);
    expect(onChangeWorkoutLayout).toHaveBeenCalledWith("expanded");
  });

  it("exposes header role, close button role, radio labels, and legal row button semantics", () => {
    const { getByRole, getByTestId, getByLabelText } = render(
      <SettingsBottomSheet
        visible={true}
        weightUnit="lbs"
        workoutLayout="compact"
        acceptedDate={null}
        onChangeWeightUnit={jest.fn()}
        onChangeWorkoutLayout={jest.fn()}
        onOpenLegalReview={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(getByRole("header").props.children).toBe("Settings");
    expect(getByTestId("settings-modal-close-btn").props.accessibilityRole).toBe(
      "button"
    );
    expect(getByLabelText("lbs").props.accessibilityRole).toBe("radio");
    expect(getByLabelText("kg").props.accessibilityRole).toBe("radio");
    expect(getByTestId("settings-legal-row").props.accessibilityRole).toBe(
      "button"
    );
  });

  it("emits weight_unit_changed and workout_layout_changed analytics events only when values actually change", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const { getByTestId } = render(
        <SettingsBottomSheet
          visible={true}
          weightUnit="lbs"
          workoutLayout="compact"
          acceptedDate={null}
          onChangeWeightUnit={jest.fn()}
          onChangeWorkoutLayout={jest.fn()}
          onOpenLegalReview={jest.fn()}
          onClose={jest.fn()}
        />
      );

      // No-op presses should not emit
      fireEvent.press(getByTestId("settings-unit-lbs"));
      fireEvent.press(getByTestId("settings-layout-compact"));
      expect(firebaseLogEvent).not.toHaveBeenCalled();

      // Changing unit & layout emits GA4 events
      fireEvent.press(getByTestId("settings-unit-kg"));
      fireEvent.press(getByTestId("settings-layout-expanded"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "weight_unit_changed",
          { unit: "kg" }
        );
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "workout_layout_changed",
          { layout: "expanded" }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });
});
