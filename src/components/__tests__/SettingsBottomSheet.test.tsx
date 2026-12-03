import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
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
});
