import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { BodyWeightModal } from "../BodyWeightModal";

describe("BodyWeightModal", () => {
  const baseProps = {
    visible: true,
    mode: "create" as const,
    weightUnit: "lbs" as const,
    weightInput: "180",
    dateInput: "06-10-2026",
    error: null,
    isSaving: false,
    onChangeWeight: jest.fn(),
    onChangeDate: jest.fn(),
    onPressToday: jest.fn(),
    onSave: jest.fn(),
    onClose: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders nothing when visible is false", () => {
    const { queryByTestId } = render(
      <BodyWeightModal {...baseProps} visible={false} />
    );
    expect(queryByTestId("body-weight-modal")).toBeNull();
  });

  it("renders create mode with upper-right close button, MM-DD-YYYY placeholder, Today shortcut, single full-width Save CTA, and no Cancel button", () => {
    const { getByTestId, getByText, queryByText, queryByTestId, getByRole } =
      render(<BodyWeightModal {...baseProps} />);

    expect(getByTestId("body-weight-modal")).toBeTruthy();
    expect(getByRole("header").props.children).toBe("Log Body Weight");

    const closeBtn = getByTestId("body-weight-modal-close-btn");
    expect(closeBtn.props.accessibilityRole).toBe("button");
    expect(closeBtn.props.accessibilityLabel).toBe("Close");
    expect(StyleSheet.flatten(closeBtn.props.style).width).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(closeBtn.props.style).height).toBeGreaterThanOrEqual(44);

    // No Cancel button
    expect(queryByText("Cancel")).toBeNull();
    expect(queryByTestId("btn-cancel-body-weight")).toBeNull();

    // Inputs and placeholder
    const dateInput = getByTestId("input-body-weight-date");
    expect(dateInput.props.placeholder).toBe("MM-DD-YYYY");
    expect(dateInput.props.value).toBe("06-10-2026");

    fireEvent.changeText(getByTestId("input-body-weight"), "182.5");
    expect(baseProps.onChangeWeight).toHaveBeenCalledWith("182.5");

    fireEvent.changeText(dateInput, "06-12-2026");
    expect(baseProps.onChangeDate).toHaveBeenCalledWith("06-12-2026");

    fireEvent.press(getByTestId("btn-body-weight-today"));
    expect(baseProps.onPressToday).toHaveBeenCalledTimes(1);

    // Full-width Save CTA
    const saveContainer = getByTestId("body-weight-save-container");
    expect(StyleSheet.flatten(saveContainer.props.style).width).toBe("100%");
    const saveBtn = getByTestId("btn-save-body-weight");
    expect(getByText("Save Weight")).toBeTruthy();
    fireEvent.press(saveBtn);
    expect(baseProps.onSave).toHaveBeenCalledTimes(1);

    // Dismiss via upper-right X
    fireEvent.press(closeBtn);
    expect(baseProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("renders edit mode with pre-filled values, Update CTA, and displays validation error when provided", () => {
    const { getByRole, getByText, getByTestId } = render(
      <BodyWeightModal
        {...baseProps}
        mode="edit"
        error="Enter a valid date in MM-DD-YYYY format."
      />
    );

    expect(getByRole("header").props.children).toBe("Edit Body Weight");
    expect(getByText("Update Weight")).toBeTruthy();
    expect(getByTestId("body-weight-form-error").props.children).toBe(
      "Enter a valid date in MM-DD-YYYY format."
    );
  });
});
