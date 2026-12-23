import React from "react";
import { Dimensions, StyleSheet } from "react-native";
import { render, fireEvent, waitFor, within } from "@testing-library/react-native";
import { ExerciseDetailModal } from "../ExerciseDetailModal";
import { Exercise } from "../../model/Exercise";
import Spacing from "../../constants/Spacing";

describe("ExerciseDetailModal Component", () => {
  const mockExercise: Exercise = {
    id: "tibialis_raises",
    name: "Tibialis Raises",
    category: "corrective",
    difficulty: "beginner",
    bodyParts: ["ankle_feet", "knees"],
    targetMuscles: ["Tibialis Anterior", "Ankle Dorsiflexors"],
    description: "Strengthens shin muscles to absorb ground impact.",
    instructions: [
      "Stand with back flat against a wall.",
      "Pull toes and balls of feet up toward shins.",
      "Lower smoothly and repeat.",
    ],
  };

  it("returns null when exercise is null", () => {
    const { queryByText } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={null}
        onClose={jest.fn()}
      />
    );
    expect(queryByText("Tibialis Raises")).toBeNull();
  });

  it("renders exercise details in picker mode and handles select action", async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();

    const { getByText } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={mockExercise}
        mode="picker"
        onClose={onClose}
        onSelectExercise={onSelect}
      />
    );

    expect(getByText("Tibialis Raises")).toBeTruthy();
    expect(getByText("Physical Therapy")).toBeTruthy();
    expect(getByText("Ankle & Feet")).toBeTruthy();
    expect(getByText("Tibialis Anterior")).toBeTruthy();
    expect(getByText("Strengthens shin muscles to absorb ground impact.")).toBeTruthy();
    expect(getByText("1. Stand with back flat against a wall.")).toBeTruthy();

    const addBtn = getByText("Add to Timer");
    fireEvent.press(addBtn);

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(mockExercise);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("renders 'Add to Workout' when pickerContext is 'workout' and invokes select/close", async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();

    const { getByText, queryByText } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={mockExercise}
        mode="picker"
        pickerContext="workout"
        onClose={onClose}
        onSelectExercise={onSelect}
      />
    );

    expect(getByText("Add to Workout")).toBeTruthy();
    expect(queryByText("Add to Timer")).toBeNull();

    fireEvent.press(getByText("Add to Workout"));

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(mockExercise);
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("renders in library mode and handles Start Quick Timer, Custom Timer, and Custom Lifting Workout actions", async () => {
    const onQuickRoutine = jest.fn();
    const onCustomTimer = jest.fn();
    const onCustomLiftingWorkout = jest.fn();
    const onClose = jest.fn();

    const { getByText, getByTestId } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={mockExercise}
        mode="library"
        onClose={onClose}
        onStartQuickRoutine={onQuickRoutine}
        onCreateCustomTimer={onCustomTimer}
        onCreateCustomLiftingWorkout={onCustomLiftingWorkout}
      />
    );

    const quickBtn = getByText("Start Quick Timer");
    fireEvent.press(quickBtn);
    await waitFor(() => {
      expect(onQuickRoutine).toHaveBeenCalledWith(mockExercise);
      expect(onClose).toHaveBeenCalled();
    });

    const customTimerBtn = getByText("Custom Timer");
    fireEvent.press(customTimerBtn);
    await waitFor(() => {
      expect(onCustomTimer).toHaveBeenCalledWith(mockExercise);
    });

    const customLiftingBtn = getByText("Custom Lifting Workout");
    fireEvent.press(customLiftingBtn);
    await waitFor(() => {
      expect(onCustomLiftingWorkout).toHaveBeenCalledWith(mockExercise);
    });

    const backBtn = getByTestId("exercise-detail-back-btn");
    const backBtnStyle = backBtn.props.style;
    expect(backBtnStyle.backgroundColor).toBe("transparent");
    expect(backBtnStyle.marginLeft).toBe(-10);
    fireEvent.press(backBtn);
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
  });

  it("renders header with back button on the left, exercise name adjacent, and badges beneath", () => {
    const { getByTestId, getByText } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={mockExercise}
        mode="picker"
        onClose={jest.fn()}
      />
    );

    const header = getByTestId("exercise-detail-header");
    expect(header).toBeTruthy();

    const backBtn = getByTestId("exercise-detail-back-btn");
    expect(backBtn).toBeTruthy();

    const title = getByTestId("exercise-detail-title");
    expect(title.props.children).toBe("Tibialis Raises");

    const tagsRow = getByTestId("exercise-detail-tags-row");
    expect(tagsRow).toBeTruthy();
    expect(getByText("Physical Therapy")).toBeTruthy();
    expect(getByText("BEGINNER")).toBeTruthy();
  });

  it("formats section headings as canonical Input Labels and renders instructions as clean numbered text", () => {
    const { getByText, queryByText } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={mockExercise}
        mode="picker"
        onClose={jest.fn()}
      />
    );

    const bodyPartHeading = getByText("Body Part Focus");
    const headingStyle = StyleSheet.flatten(bodyPartHeading.props.style);
    expect(headingStyle.fontFamily).toBe("Poppins-Bold");
    expect(headingStyle.fontSize).toBe(12);
    expect(headingStyle.marginBottom).toBe(Spacing.inputLabelGap);
    expect(headingStyle.textTransform).toBeUndefined();

    // Plain numbered instructions
    expect(getByText("1. Stand with back flat against a wall.")).toBeTruthy();
    expect(getByText("2. Pull toes and balls of feet up toward shins.")).toBeTruthy();
    expect(getByText("3. Lower smoothly and repeat.")).toBeTruthy();

    // Circular badge numbers are removed
    expect(queryByText("1")).toBeNull();
  });

  it("sizes dynamically up to 90% with sticky header, native scrollable body, and single bottom padding matching horizontal padding", () => {
    const { getByTestId } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={mockExercise}
        mode="library"
        onClose={jest.fn()}
      />
    );

    const expectedMaxHeight = Dimensions.get("window").height * 0.9;
    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
    expect(modal.props.sheetProps.maxDynamicContentSize).toBeCloseTo(expectedMaxHeight);
    expect(modal.props.sheetProps.snapPoints).toBeUndefined();

    const frameContentStyle = StyleSheet.flatten(
      getByTestId("bottom-sheet-content").props.style
    );
    expect(frameContentStyle.maxHeight).toBeCloseTo(expectedMaxHeight);
    expect(frameContentStyle.paddingHorizontal).toBe(Spacing.md);
    // Single safe-area bottom inset (34 mocked) + 16px matching horizontal padding
    expect(frameContentStyle.paddingBottom).toBe(34 + Spacing.md);

    const sheetContainer = getByTestId("exercise-detail-sheet-container");
    const sheetContainerStyle = StyleSheet.flatten(sheetContainer.props.style);
    expect(sheetContainerStyle.flexShrink).toBe(1);
    expect(sheetContainerStyle.flex).toBeUndefined();
    expect(sheetContainerStyle.paddingTop).toBeUndefined();
    expect(sheetContainerStyle.paddingHorizontal).toBeUndefined();

    const scrollView = getByTestId("exercise-detail-scroll");
    expect(scrollView.type).toBe("RCTScrollView");
    expect(StyleSheet.flatten(scrollView.props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(scrollView.props.style).flex).toBeUndefined();
    expect(scrollView.props.scrollEnabled).not.toBe(false);

    // No duplicate bottom padding inside ScrollView contentContainerStyle
    const scrollContentStyle = StyleSheet.flatten(scrollView.props.contentContainerStyle);
    expect(scrollContentStyle.paddingBottom ?? 0).toBe(0);

    // Header is outside scrollView (sticky at top of sheetContainer), while footerActions is inside scrollView
    expect(within(scrollView).queryByTestId("exercise-detail-header")).toBeNull();
    expect(within(scrollView).getByText("1. Stand with back flat against a wall.")).toBeTruthy();
    expect(within(scrollView).getByText("Start Quick Timer")).toBeTruthy();
    expect(within(scrollView).getByText("Custom Timer")).toBeTruthy();
    expect(within(scrollView).getByText("Custom Lifting Workout")).toBeTruthy();
  });

  it("caps long exercises at 90% height while keeping all instructions and bottom actions scrollable", () => {
    const longExercise: Exercise = {
      ...mockExercise,
      id: "long_exercise",
      name: "Full Mobility Flow",
      instructions: Array.from({ length: 20 }, (_, i) => `Detailed step ${i + 1} with form cues.`),
    };

    const { getByTestId } = render(
      <ExerciseDetailModal
        visible={true}
        exercise={longExercise}
        mode="library"
        onClose={jest.fn()}
      />
    );

    const expectedMaxHeight = Dimensions.get("window").height * 0.9;
    const modal = getByTestId("bottom-sheet-modal");
    expect(modal.props.sheetProps.enableDynamicSizing).toBe(true);
    expect(modal.props.sheetProps.maxDynamicContentSize).toBeCloseTo(expectedMaxHeight);
    expect(modal.props.sheetProps.snapPoints).toBeUndefined();

    const scrollView = getByTestId("exercise-detail-scroll");
    expect(scrollView.props.scrollEnabled).not.toBe(false);
    expect(within(scrollView).getByText("20. Detailed step 20 with form cues.")).toBeTruthy();
    expect(within(scrollView).getByText("Custom Timer")).toBeTruthy();
    expect(within(scrollView).getByText("Custom Lifting Workout")).toBeTruthy();
  });
});
