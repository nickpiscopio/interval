import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { ExercisePickerView } from "../ExercisePickerView";
import Colors from "../../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("ExercisePickerView", () => {
  it("renders search bar, self-describing category and body part pills without section labels, and functional reset pills", () => {
    const { getByPlaceholderText, getByText, getAllByText, queryByText } = render(
      <ExercisePickerView onSelect={jest.fn()} />
    );

    expect(getByPlaceholderText("Search exercises...")).toBeTruthy();
    expect(queryByText("Category")).toBeNull();
    expect(queryByText("Body Part")).toBeNull();
    expect(getByText("All Categories")).toBeTruthy();
    expect(getByText("All Body Parts")).toBeTruthy();
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Filter by category and restore full catalog via "All Categories"
    fireEvent.press(getAllByText("Cardio")[0]);
    expect(queryByText("Tibialis Raises")).toBeNull();
    fireEvent.press(getByText("All Categories"));
    expect(getByText("Tibialis Raises")).toBeTruthy();

    // Filter by body part and restore full catalog via "All Body Parts"
    fireEvent.press(getAllByText("Lower Back")[0]);
    expect(queryByText("Tibialis Raises")).toBeNull();
    fireEvent.press(getByText("All Body Parts"));
    expect(getByText("Tibialis Raises")).toBeTruthy();
  });

  it("calls onBack when back button in header is pressed and has transparent style", () => {
    const onBack = jest.fn();
    const { getByTestId } = render(
      <ExercisePickerView onBack={onBack} onSelect={jest.fn()} />
    );

    const backBtn = getByTestId("exercise-picker-back-btn");
    const style = StyleSheet.flatten(backBtn.props.style);
    expect(style.backgroundColor).toBe("transparent");
    expect(style.borderRadius).toBeUndefined();
    expect(style.marginLeft).toBe(-10);

    fireEvent.press(backBtn);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("omits the close button when onClose is not provided", () => {
    const { queryByTestId } = render(
      <ExercisePickerView onBack={jest.fn()} onSelect={jest.fn()} />
    );

    expect(queryByTestId("exercise-picker-close-btn")).toBeNull();
  });

  it("calls onClose when close button in header is pressed when onClose is provided", () => {
    const onClose = jest.fn();
    const { getByTestId } = render(
      <ExercisePickerView onClose={onClose} onSelect={jest.fn()} />
    );

    const closeBtn = getByTestId("exercise-picker-close-btn");
    fireEvent.press(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("navigates into exercise detail with transparent back button returning to catalog", () => {
    const { getByText, getByTestId, queryByTestId, getByPlaceholderText } = render(
      <ExercisePickerView onBack={jest.fn()} onSelect={jest.fn()} />
    );

    // Tap on an exercise card to inspect it
    fireEvent.press(getByText("Tibialis Raises"));

    // Verify detail view is rendered with header layout (back button on left, title adjacent, badges beneath)
    expect(getByTestId("exercise-detail-header")).toBeTruthy();
    expect(getByTestId("exercise-detail-title").props.children).toBe("Tibialis Raises");
    expect(getByTestId("exercise-detail-tags-row")).toBeTruthy();
    expect(getByTestId("exercise-detail-add-to-timer-btn")).toBeTruthy();
    expect(queryByTestId("exercise-picker-close-btn")).toBeNull();

    // Verify detail back button is transparent
    const detailBackBtn = getByTestId("exercise-detail-back-btn");
    const style = StyleSheet.flatten(detailBackBtn.props.style);
    expect(style.backgroundColor).toBe("transparent");
    expect(style.marginLeft).toBe(-10);

    // Press detail back button to return to catalog
    fireEvent.press(detailBackBtn);
    expect(getByPlaceholderText("Search exercises...")).toBeTruthy();
  });

  it("renders in-sheet exercise detail view with Input Label section headings and clean numbered instructions", () => {
    const { getByText, queryByText } = render(
      <ExercisePickerView onSelect={jest.fn()} />
    );

    // Tap on an exercise card to inspect it
    fireEvent.press(getByText("Tibialis Raises"));

    const bodyPartHeading = getByText("Body Part Focus");
    const headingStyle = StyleSheet.flatten(bodyPartHeading.props.style);
    expect(headingStyle.fontFamily).toBe("Poppins-Bold");
    expect(headingStyle.fontSize).toBe(12);
    expect(headingStyle.marginBottom).toBe(Spacing.inputLabelGap);
    expect(headingStyle.textTransform).toBeUndefined();

    // Plain numbered instructions
    expect(getByText("1. Stand with back flat against a wall, feet about 1-2 feet out.")).toBeTruthy();
    expect(getByText("2. Keeping knees straight, pull toes and balls of feet up toward shins.")).toBeTruthy();
    expect(getByText("3. Hold the contraction at the top for 1 second.")).toBeTruthy();

    // No circular badge numbers
    expect(queryByText("1")).toBeNull();
  });

  it("renders a flat solid-border search bar and unclipped shadowed cards with marginHorizontal: Spacing.md", () => {
    const { getByTestId } = render(
      <ExercisePickerView onSelect={jest.fn()} />
    );

    const searchBar = getByTestId("exercise-search-bar");
    const searchStyle = StyleSheet.flatten(searchBar.props.style);
    expect(searchStyle.marginHorizontal).toBe(Spacing.md);
    expect(searchStyle.borderWidth).toBe(1);
    expect(searchStyle.borderColor).toBe(Colors.borderInput);
    expect(searchStyle.borderRadius).toBe(RADIUS.md);
    expect(searchStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(searchStyle.shadowOpacity).toBeUndefined();
    expect(searchStyle.elevation).toBeUndefined();

    const card = getByTestId("exercise-card-tibialis_raises");
    const cardStyle = StyleSheet.flatten(card.props.style);
    expect(cardStyle.marginHorizontal).toBe(Spacing.md);
    expect(cardStyle.shadowOpacity ?? cardStyle.elevation).toBeTruthy();
  });

  it("provides edge-to-edge filter carousels with 16px contentContainerStyle padding and no artificial top padding on listContent", () => {
    const { getByTestId } = render(
      <ExercisePickerView onSelect={jest.fn()} />
    );

    const categoriesCarousel = getByTestId("categories-carousel");
    const catStyle = StyleSheet.flatten(categoriesCarousel.props.contentContainerStyle);
    expect(catStyle.paddingHorizontal).toBe(Spacing.md);

    const bodyPartsCarousel = getByTestId("body-parts-carousel");
    const bpStyle = StyleSheet.flatten(bodyPartsCarousel.props.contentContainerStyle);
    expect(bpStyle.paddingHorizontal).toBe(Spacing.md);

    const equipmentCarousel = getByTestId("equipment-carousel");
    const eqStyle = StyleSheet.flatten(equipmentCarousel.props.contentContainerStyle);
    expect(eqStyle.paddingHorizontal).toBe(Spacing.md);
  });

  it("supports filtering by equipment in picker mode and restoring with All Equipment", () => {
    const { getByTestId, getByText, queryByText } = render(
      <ExercisePickerView onSelect={jest.fn()} />
    );

    expect(getByText("All Equipment")).toBeTruthy();
    fireEvent.press(getByTestId("equipment-filter-pill-barbell"));
    expect(getByText("Barbell Bench Press")).toBeTruthy();
    expect(queryByText("Tibialis Raises")).toBeNull();

    fireEvent.press(getByTestId("equipment-filter-pill-all"));
    expect(getByText("Tibialis Raises")).toBeTruthy();
  });

  it("propagates pickerContext='workout' to the Exercise Detail CTA and defaults to 'Add to Timer'", () => {
    const onSelect = jest.fn();
    const { getByText, queryByText, rerender } = render(
      <ExercisePickerView onBack={jest.fn()} onSelect={onSelect} pickerContext="workout" />
    );

    fireEvent.press(getByText("Tibialis Raises"));
    expect(getByText("Add to Workout")).toBeTruthy();
    expect(queryByText("Add to Timer")).toBeNull();

    fireEvent.press(getByText("Add to Workout"));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tibialis_raises", name: "Tibialis Raises" })
    );

    rerender(<ExercisePickerView onBack={jest.fn()} onSelect={onSelect} />);
    fireEvent.press(getByText("Tibialis Raises"));
    expect(getByText("Add to Timer")).toBeTruthy();
    expect(queryByText("Add to Workout")).toBeNull();
  });
});

