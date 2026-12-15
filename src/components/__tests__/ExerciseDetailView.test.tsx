import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { ExerciseDetailView } from "../ExerciseDetailView";
import { Exercise } from "../../model/Exercise";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("ExerciseDetailView Component", () => {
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

  it("renders exercise details in picker mode without mounting a bottom sheet modal", async () => {
    const onSelect = jest.fn();
    const onBack = jest.fn();

    const { getByText, queryByTestId } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        onBack={onBack}
        onSelectExercise={onSelect}
      />
    );

    expect(queryByTestId("bottom-sheet-modal")).toBeNull();
    expect(getByText("Tibialis Raises")).toBeTruthy();
    expect(getByText("Physical Therapy")).toBeTruthy();
    expect(getByText("BEGINNER")).toBeTruthy();
    expect(getByText("Ankle & Feet")).toBeTruthy();
    expect(getByText("Tibialis Anterior")).toBeTruthy();
    expect(getByText("Strengthens shin muscles to absorb ground impact.")).toBeTruthy();
    expect(getByText("1. Stand with back flat against a wall.")).toBeTruthy();

    fireEvent.press(getByText("Add to Timer"));

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalled();
    });
  });

  it("renders library mode actions and invokes callbacks with back navigation", async () => {
    const onQuickRoutine = jest.fn();
    const onCustomTimer = jest.fn();
    const onBack = jest.fn();

    const { getByText, getByTestId } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={onBack}
        onStartQuickRoutine={onQuickRoutine}
        onCreateCustomTimer={onCustomTimer}
      />
    );

    fireEvent.press(getByText("Start Quick Routine"));
    await waitFor(() => {
      expect(onQuickRoutine).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    fireEvent.press(getByText("Create Custom Workout"));
    await waitFor(() => {
      expect(onCustomTimer).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalledTimes(2);
    });

    const backBtn = getByTestId("exercise-detail-back-btn");
    expect(backBtn.props.style.backgroundColor).toBe("transparent");
    expect(backBtn.props.style.marginLeft).toBe(-10);

    fireEvent.press(backBtn);
    await waitFor(() => {
      expect(onBack).toHaveBeenCalledTimes(3);
    });
  });

  it("uses flexShrink by default for dynamic sizing, applies 16px padding and flex: 1 when inSheetPadding is true, and avoids duplicate scroll bottom padding", () => {
    const { getByTestId, rerender } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        onBack={jest.fn()}
      />
    );

    const defaultStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-sheet-container").props.style
    );
    expect(defaultStyle.flexShrink).toBe(1);
    expect(defaultStyle.flex).toBeUndefined();
    expect(defaultStyle.paddingTop).toBeUndefined();
    expect(defaultStyle.paddingHorizontal).toBeUndefined();

    const scrollContentStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-scroll").props.contentContainerStyle
    );
    expect(scrollContentStyle.paddingBottom ?? 0).toBe(0);

    rerender(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        onBack={jest.fn()}
        inSheetPadding={true}
      />
    );

    const paddedStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-sheet-container").props.style
    );
    expect(paddedStyle.flex).toBe(1);
    expect(paddedStyle.paddingTop).toBe(Spacing.md);
    expect(paddedStyle.paddingHorizontal).toBe(Spacing.md);
    expect(paddedStyle.paddingTop).toBe(16);
    expect(paddedStyle.paddingHorizontal).toBe(16);
  });

  it("renders text-only Body Part Focus chips without the generic body-outline icon", () => {
    const { getByText, queryByTestId } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={jest.fn()}
      />
    );

    expect(getByText("Ankle & Feet")).toBeTruthy();
    expect(getByText("Knees")).toBeTruthy();
    expect(queryByTestId("icon-body-outline")).toBeNull();
  });

  it("renders text-only neutral category badge with no icons in both library and picker modes across categories", () => {
    const cardioExercise: Exercise = {
      ...mockExercise,
      id: "jumping_jacks",
      name: "Jumping Jacks",
      category: "cardio",
    };

    const { getByTestId, queryByTestId, rerender } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={jest.fn()}
      />
    );

    const assertNeutralIconFreeBadge = () => {
      const tagsRow = getByTestId("exercise-detail-tags-row");
      const iconsInTagsRow = tagsRow.findAll(
        (node) =>
          typeof node.props?.testID === "string" &&
          node.props.testID.startsWith("icon-")
      );
      expect(iconsInTagsRow).toHaveLength(0);
      expect(queryByTestId("icon-medical")).toBeNull();
      expect(queryByTestId("icon-fitness")).toBeNull();

      const badge = getByTestId("exercise-detail-category-badge");
      const badgeStyle = StyleSheet.flatten(badge.props.style);
      expect(badgeStyle.backgroundColor).toBe(Colors.surface.card);
      expect(badgeStyle.borderColor).toBe(Colors.borderDefault);

      const badgeText = getByTestId("exercise-detail-category-badge-text");
      const badgeTextStyle = StyleSheet.flatten(badgeText.props.style);
      expect(badgeTextStyle.color).toBe(Colors.textScale.secondary);
    };

    // 1. Library mode - corrective category
    assertNeutralIconFreeBadge();

    // 2. Picker mode (in-sheet) - corrective category
    rerender(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        inSheetPadding={true}
        onBack={jest.fn()}
      />
    );
    assertNeutralIconFreeBadge();

    // 3. Picker mode - non-corrective category (cardio)
    rerender(
      <ExerciseDetailView
        exercise={cardioExercise}
        mode="picker"
        inSheetPadding={true}
        onBack={jest.fn()}
      />
    );
    assertNeutralIconFreeBadge();
  });

  it("standardizes action button heights to 48px, corner radius to 16px, and library actions gap to 8px", () => {
    const { getByTestId, rerender } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={jest.fn()}
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    const actionsRowStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-library-actions").props.style
    );
    expect(actionsRowStyle.gap).toBe(Spacing.sm);
    expect(actionsRowStyle.gap).toBe(8);

    expect(getByTestId("exercise-detail-quick-start-btn")).toBeTruthy();
    const quickStartStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    expect(quickStartStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(quickStartStyle.minHeight).toBe(48);
    expect(quickStartStyle.borderRadius).toBe(RADIUS.md);
    expect(quickStartStyle.borderRadius).toBe(16);

    const createCustomStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-create-custom-btn").props.style
    );
    expect(createCustomStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(createCustomStyle.minHeight).toBe(48);
    expect(createCustomStyle.borderRadius).toBe(RADIUS.md);
    expect(createCustomStyle.borderRadius).toBe(16);

    rerender(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        onBack={jest.fn()}
        onSelectExercise={jest.fn()}
      />
    );

    expect(getByTestId("exercise-detail-add-to-timer-btn")).toBeTruthy();
    const selectBtnStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    expect(selectBtnStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(selectBtnStyle.minHeight).toBe(48);
    expect(selectBtnStyle.borderRadius).toBe(RADIUS.md);
    expect(selectBtnStyle.borderRadius).toBe(16);
  });

  it("matches Start Quick Routine, Create Custom Workout, and Add to Timer CTA typography (14px bold), 48px height, 16px radius, and 8px icon gap", () => {
    const { getByTestId, getByText, rerender } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={jest.fn()}
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
      />
    );

    expect(getByTestId("exercise-detail-quick-start-btn")).toBeTruthy();
    const quickStartStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    const createCustomBtn = getByTestId("exercise-detail-create-custom-btn");
    const createCustomStyle = StyleSheet.flatten(createCustomBtn.props.style);

    for (const btnStyle of [quickStartStyle, createCustomStyle]) {
      expect(btnStyle.minHeight).toBe(TOUCH_TARGET.cta);
      expect(btnStyle.minHeight).toBe(48);
      expect(btnStyle.borderRadius).toBe(RADIUS.md);
      expect(btnStyle.borderRadius).toBe(16);
      expect(btnStyle.gap).toBe(Spacing.sm);
    }

    const quickStartTextStyle = StyleSheet.flatten(
      getByText("Start Quick Routine").props.style
    );
    const createCustomTextStyle = StyleSheet.flatten(
      getByText("Create Custom Workout").props.style
    );

    for (const textStyle of [quickStartTextStyle, createCustomTextStyle]) {
      expect(textStyle.fontSize).toBe(FontSize.button.title);
      expect(textStyle.fontSize).toBe(14);
      expect(textStyle.fontFamily).toBe("Poppins-Bold");
    }

    rerender(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        onBack={jest.fn()}
        onSelectExercise={jest.fn()}
      />
    );

    expect(getByTestId("exercise-detail-add-to-timer-btn")).toBeTruthy();
    const selectBtnStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    expect(selectBtnStyle.minHeight).toBe(TOUCH_TARGET.cta);
    expect(selectBtnStyle.minHeight).toBe(48);
    expect(selectBtnStyle.borderRadius).toBe(RADIUS.md);
    expect(selectBtnStyle.borderRadius).toBe(16);
    expect(selectBtnStyle.gap).toBe(Spacing.sm);

    const selectTextStyle = StyleSheet.flatten(
      getByText("Add to Timer").props.style
    );
    expect(selectTextStyle.fontSize).toBe(FontSize.button.title);
    expect(selectTextStyle.fontSize).toBe(14);
    expect(selectTextStyle.fontFamily).toBe("Poppins-Bold");
    expect(selectTextStyle.fontWeight).toBe("700");
  });

  it("styles Body Part Focus tags with Colors.textScale.secondary and FontSize.xs (12px) matching Target Muscle Groups font size", () => {
    const { getByText } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={jest.fn()}
      />
    );

    const bodyPartTagText = getByText("Ankle & Feet");
    const bodyPartTagStyle = StyleSheet.flatten(bodyPartTagText.props.style);
    expect(bodyPartTagStyle.color).toBe(Colors.textScale.secondary);
    expect(bodyPartTagStyle.fontSize).toBe(FontSize.xs);
    expect(bodyPartTagStyle.fontSize).toBe(12);

    const muscleTagText = getByText("Tibialis Anterior");
    const muscleTagStyle = StyleSheet.flatten(muscleTagText.props.style);
    expect(bodyPartTagStyle.fontSize).toBe(muscleTagStyle.fontSize);
  });
});
