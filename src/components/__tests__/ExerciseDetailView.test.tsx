import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { ExerciseDetailView } from "../ExerciseDetailView";
import { Exercise } from "../../model/Exercise";
import Colors from "../../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { getLocale, setLocale } from "../../i18n";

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

  it("renders 'Add to Workout' when pickerContext is 'workout' and keeps 'Add to Timer' when pickerContext is 'timer'", async () => {
    const onSelect = jest.fn();
    const onBack = jest.fn();

    const { getByText, queryByText, rerender } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        pickerContext="workout"
        onBack={onBack}
        onSelectExercise={onSelect}
      />
    );

    expect(getByText("Add to Workout")).toBeTruthy();
    expect(queryByText("Add to Timer")).toBeNull();

    fireEvent.press(getByText("Add to Workout"));

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    rerender(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        pickerContext="timer"
        onBack={onBack}
        onSelectExercise={onSelect}
      />
    );

    expect(getByText("Add to Timer")).toBeTruthy();
    expect(queryByText("Add to Workout")).toBeNull();
  });

  it("renders library mode actions (Start Quick Timer + side-by-side Custom Timer & Custom Lifting Workout) and invokes callbacks with back navigation", async () => {
    const onQuickRoutine = jest.fn();
    const onCustomTimer = jest.fn();
    const onCustomLiftingWorkout = jest.fn();
    const onBack = jest.fn();

    const { getByText, getByTestId, queryByText } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={onBack}
        onStartQuickRoutine={onQuickRoutine}
        onCreateCustomTimer={onCustomTimer}
        onCreateCustomLiftingWorkout={onCustomLiftingWorkout}
      />
    );

    expect(queryByText("Start Quick Routine")).toBeNull();
    expect(queryByText("Create Custom Workout")).toBeNull();

    fireEvent.press(getByText("Start Quick Timer"));
    await waitFor(() => {
      expect(onQuickRoutine).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    fireEvent.press(getByText("Custom Timer"));
    await waitFor(() => {
      expect(onCustomTimer).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalledTimes(2);
    });

    fireEvent.press(getByText("Custom Lifting Workout"));
    await waitFor(() => {
      expect(onCustomLiftingWorkout).toHaveBeenCalledWith(mockExercise);
      expect(onBack).toHaveBeenCalledTimes(3);
    });

    expect(getByTestId("icon-timer")).toBeTruthy();
    expect(getByTestId("icon-barbell")).toBeTruthy();

    const backBtn = getByTestId("exercise-detail-back-btn");
    expect(backBtn.props.style.backgroundColor).toBe("transparent");
    expect(backBtn.props.style.marginLeft).toBe(-10);

    fireEvent.press(backBtn);
    await waitFor(() => {
      expect(onBack).toHaveBeenCalledTimes(4);
    });
  });

  it("renders side-by-side Custom Timer and Custom Lifting Workout buttons for every exercise category", () => {
    const categories: Exercise["category"][] = [
      "corrective",
      "cardio",
      "upper",
      "lower",
      "abs",
      "total",
    ];

    for (const category of categories) {
      const { getByText, getByTestId, unmount } = render(
        <ExerciseDetailView
          exercise={{ ...mockExercise, category }}
          mode="library"
          onBack={jest.fn()}
          onStartQuickRoutine={jest.fn()}
          onCreateCustomTimer={jest.fn()}
          onCreateCustomLiftingWorkout={jest.fn()}
        />
      );

      expect(getByText("Start Quick Timer")).toBeTruthy();
      expect(getByText("Custom Timer")).toBeTruthy();
      expect(getByText("Custom Lifting Workout")).toBeTruthy();
      expect(getByTestId("exercise-detail-custom-timer-btn")).toBeTruthy();
      expect(getByTestId("exercise-detail-custom-lifting-btn")).toBeTruthy();
      unmount();
    }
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

  it("renders borderless blue Category MetadataPill and borderless neutral Difficulty MetadataPill with no icons in both library and picker modes across categories", () => {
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

    const assertSemanticHeaderPills = () => {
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
      expect(badgeStyle.borderRadius).toBe(RADIUS.full);
      expect(badgeStyle.borderWidth).toBe(0);
      expect(badgeStyle.backgroundColor).toBe(Colors.surface.tintActive);

      const badgeText = getByTestId("exercise-detail-category-badge-text");
      const badgeTextStyle = StyleSheet.flatten(badgeText.props.style);
      expect(badgeTextStyle.color).toBe(Colors.primary);
      expect(badgeTextStyle.fontSize).toBe(FontSize.xs);
      expect(badgeTextStyle.fontFamily).toBe(FontSize.fontFamily.bold);

      const difficultyBadge = getByTestId("exercise-detail-difficulty-badge");
      const difficultyStyle = StyleSheet.flatten(difficultyBadge.props.style);
      expect(difficultyStyle.borderRadius).toBe(RADIUS.full);
      expect(difficultyStyle.borderWidth).toBe(0);
      expect(difficultyStyle.backgroundColor).toBe(Colors.neutralAction.surface);

      const difficultyText = getByTestId("exercise-detail-difficulty-badge-text");
      const difficultyTextStyle = StyleSheet.flatten(difficultyText.props.style);
      expect(difficultyTextStyle.color).toBe(Colors.neutralAction.text);
      expect(difficultyTextStyle.fontSize).toBe(FontSize.xs);
    };

    // 1. Library mode - corrective category
    assertSemanticHeaderPills();

    // 2. Picker mode (in-sheet) - corrective category
    rerender(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="picker"
        inSheetPadding={true}
        onBack={jest.fn()}
      />
    );
    assertSemanticHeaderPills();

    // 3. Picker mode - non-corrective category (cardio)
    rerender(
      <ExerciseDetailView
        exercise={cardioExercise}
        mode="picker"
        inSheetPadding={true}
        onBack={jest.fn()}
      />
    );
    assertSemanticHeaderPills();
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

    const customRowStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-custom-actions-row").props.style
    );
    expect(customRowStyle.flexDirection).toBe("row");
    expect(customRowStyle.gap).toBe(Spacing.sm);

    for (const testId of [
      "exercise-detail-custom-timer-btn",
      "exercise-detail-custom-lifting-btn",
    ]) {
      const btnStyle = StyleSheet.flatten(getByTestId(testId).props.style);
      expect(btnStyle.flex).toBe(1);
      expect(btnStyle.minHeight).toBe(TOUCH_TARGET.min);
      expect(btnStyle.minHeight).toBe(48);
      expect(btnStyle.borderRadius).toBe(RADIUS.md);
      expect(btnStyle.borderRadius).toBe(16);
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
    expect(selectBtnStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(selectBtnStyle.minHeight).toBe(48);
    expect(selectBtnStyle.borderRadius).toBe(RADIUS.md);
    expect(selectBtnStyle.borderRadius).toBe(16);
  });

  it("matches Start Quick Timer, Custom Timer, Custom Lifting Workout, and Add to Timer CTA typography (14px bold), 48px height, 16px radius, 8px icon gap, and 2-line wrapping", () => {
    const { getByTestId, getByText, rerender } = render(
      <ExerciseDetailView
        exercise={mockExercise}
        mode="library"
        onBack={jest.fn()}
        onStartQuickRoutine={jest.fn()}
        onCreateCustomTimer={jest.fn()}
        onCreateCustomLiftingWorkout={jest.fn()}
      />
    );

    expect(getByTestId("exercise-detail-quick-start-btn")).toBeTruthy();
    const quickStartStyle = StyleSheet.flatten(
      getByTestId("primary-button-surface").props.style
    );
    const customTimerStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-custom-timer-btn").props.style
    );
    const customLiftingStyle = StyleSheet.flatten(
      getByTestId("exercise-detail-custom-lifting-btn").props.style
    );

    for (const btnStyle of [quickStartStyle, customTimerStyle, customLiftingStyle]) {
      expect(btnStyle.minHeight).toBe(TOUCH_TARGET.cta);
      expect(btnStyle.minHeight).toBe(48);
      expect(btnStyle.borderRadius).toBe(RADIUS.md);
      expect(btnStyle.borderRadius).toBe(16);
      expect(btnStyle.gap).toBe(Spacing.sm);
    }

    const quickStartTextStyle = StyleSheet.flatten(
      getByText("Start Quick Timer").props.style
    );
    const customTimerText = getByText("Custom Timer");
    const customLiftingText = getByText("Custom Lifting Workout");
    const customTimerTextStyle = StyleSheet.flatten(customTimerText.props.style);
    const customLiftingTextStyle = StyleSheet.flatten(customLiftingText.props.style);

    expect(customTimerText.props.numberOfLines).toBe(2);
    expect(customLiftingText.props.numberOfLines).toBe(2);

    for (const textStyle of [
      quickStartTextStyle,
      customTimerTextStyle,
      customLiftingTextStyle,
    ]) {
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

  it("styles Body Part Focus with borderless green MetadataPill and Equipment & Target Muscles with borderless neutral grey MetadataPill (not blue)", () => {
    const exerciseWithEquipment: Exercise = {
      ...mockExercise,
      equipment: ["barbell", "bench"],
    };

    const { getByTestId, getByText } = render(
      <ExerciseDetailView
        exercise={exerciseWithEquipment}
        mode="library"
        onBack={jest.fn()}
      />
    );

    // Body Part Focus -> borderless green (accent)
    const bodyPartPill = getByTestId("exercise-detail-body-part-pill-ankle_feet");
    const bodyPartPillStyle = StyleSheet.flatten(bodyPartPill.props.style);
    expect(bodyPartPillStyle.borderRadius).toBe(RADIUS.full);
    expect(bodyPartPillStyle.borderWidth).toBe(0);
    expect(bodyPartPillStyle.backgroundColor).toBe(Colors.accentTint);

    const bodyPartTagText = getByText("Ankle & Feet");
    const bodyPartTagStyle = StyleSheet.flatten(bodyPartTagText.props.style);
    expect(bodyPartTagStyle.color).toBe(Colors.accentDark);
    expect(bodyPartTagStyle.fontSize).toBe(FontSize.xs);
    expect(bodyPartTagStyle.fontFamily).toBe(FontSize.fontFamily.bold);

    // Equipment -> borderless neutral grey
    const equipmentPill = getByTestId("exercise-detail-equipment-pill-barbell");
    const equipmentPillStyle = StyleSheet.flatten(equipmentPill.props.style);
    expect(equipmentPillStyle.borderRadius).toBe(RADIUS.full);
    expect(equipmentPillStyle.borderWidth).toBe(0);
    expect(equipmentPillStyle.backgroundColor).toBe(Colors.neutralAction.surface);

    const equipmentTagText = getByText("Barbell");
    const equipmentTagStyle = StyleSheet.flatten(equipmentTagText.props.style);
    expect(equipmentTagStyle.color).toBe(Colors.neutralAction.text);
    expect(equipmentTagStyle.fontSize).toBe(FontSize.xs);

    // Target Muscles -> borderless neutral grey (no longer blue)
    const musclePill = getByTestId("exercise-detail-muscle-pill-0");
    const musclePillStyle = StyleSheet.flatten(musclePill.props.style);
    expect(musclePillStyle.borderRadius).toBe(RADIUS.full);
    expect(musclePillStyle.borderWidth).toBe(0);
    expect(musclePillStyle.backgroundColor).toBe(Colors.neutralAction.surface);
    expect(musclePillStyle.backgroundColor).not.toBe(Colors.surface.tintActive);

    const muscleTagText = getByText("Tibialis Anterior");
    const muscleTagStyle = StyleSheet.flatten(muscleTagText.props.style);
    expect(muscleTagStyle.color).toBe(Colors.neutralAction.text);
    expect(muscleTagStyle.color).not.toBe(Colors.primary);
    expect(bodyPartTagStyle.fontSize).toBe(muscleTagStyle.fontSize);
  });

  it("keeps Custom Timer and Custom Lifting Workout icons cleanly paired beside wrapped labels with balanced horizontal padding across EN, ES, and FR", () => {
    const originalLocale = getLocale();
    const localeCases: Array<{
      locale: "en" | "es" | "fr";
      timerLabel: string;
      liftingLabel: string;
    }> = [
      {
        locale: "en",
        timerLabel: "Custom Timer",
        liftingLabel: "Custom Lifting Workout",
      },
      {
        locale: "es",
        timerLabel: "Temporizador Personalizado",
        liftingLabel: "Entrenamiento de Pesas",
      },
      {
        locale: "fr",
        timerLabel: "Minuteur Personnalisé",
        liftingLabel: "Musculation Personnalisée",
      },
    ];

    try {
      for (const { locale, timerLabel, liftingLabel } of localeCases) {
        setLocale(locale);

        const { getByTestId, getByText, unmount } = render(
          <ExerciseDetailView
            exercise={mockExercise}
            mode="library"
            onBack={jest.fn()}
            onStartQuickRoutine={jest.fn()}
            onCreateCustomTimer={jest.fn()}
            onCreateCustomLiftingWorkout={jest.fn()}
          />
        );

        const buttonCases = [
          {
            btnTestId: "exercise-detail-custom-timer-btn",
            iconTestId: "icon-timer",
            label: timerLabel,
          },
          {
            btnTestId: "exercise-detail-custom-lifting-btn",
            iconTestId: "icon-barbell",
            label: liftingLabel,
          },
        ];

        for (const { btnTestId, iconTestId, label } of buttonCases) {
          const btnStyle = StyleSheet.flatten(getByTestId(btnTestId).props.style);
          expect(btnStyle.flexDirection).toBe("row");
          expect(btnStyle.alignItems).toBe("center");
          expect(btnStyle.justifyContent).toBe("center");
          expect(btnStyle.gap).toBe(Spacing.sm);
          expect(btnStyle.paddingHorizontal).toBe(Spacing.md);
          expect(btnStyle.paddingVertical).toBe(Spacing.md);
          expect(btnStyle.minHeight).toBe(TOUCH_TARGET.cta);
          expect(btnStyle.borderRadius).toBe(RADIUS.md);

          const icon = getByTestId(iconTestId);
          expect(icon).toBeTruthy();

          const labelNode = getByText(label);
          expect(labelNode.props.numberOfLines).toBe(2);
          const labelStyle = StyleSheet.flatten(labelNode.props.style);
          expect(labelStyle.flexShrink).toBe(1);
          expect(labelStyle.textAlign).toBe("left");
          expect(labelStyle.lineHeight).toBe(FontSize.lineHeight.sm);
          expect(labelStyle.fontFamily).toBe("Poppins-Bold");
          expect(labelStyle.fontWeight).toBe("700");
          expect(labelStyle.includeFontPadding).toBe(
            VERTICAL_CENTER_TEXT_STYLE.includeFontPadding
          );
          expect(labelStyle.textAlignVertical).toBe(
            VERTICAL_CENTER_TEXT_STYLE.textAlignVertical
          );
        }

        unmount();
      }
    } finally {
      setLocale(originalLocale);
    }
  });
});
