import React from "react";
import {
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS } from "../constants/Spacing";
import FontSize from "../constants/FontSize";
import { Text } from "./Themed";
import { Exercise, BodyPart, EquipmentType } from "../model/Exercise";
import {
  getLocalizedCategoryName,
  getLocalizedBodyPartName,
  getLocalizedEquipmentName,
} from "../constants/exerciseCatalog";
import { t } from "../i18n";

export interface ExerciseDetailViewProps {
  exercise: Exercise;
  mode?: "picker" | "library";
  onBack: () => void;
  onSelectExercise?: (exercise: Exercise) => void;
  onStartQuickRoutine?: (exercise: Exercise) => void;
  onCreateCustomTimer?: (exercise: Exercise) => void;
  inSheetPadding?: boolean;
}

export function ExerciseDetailView({
  exercise,
  mode = "picker",
  onBack,
  onSelectExercise,
  onStartQuickRoutine,
  onCreateCustomTimer,
  inSheetPadding = false,
}: ExerciseDetailViewProps) {
  function handleBack() {
    onBack();
  }

  function handleSelect() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onSelectExercise) {
      onSelectExercise(exercise);
    }
    handleBack();
  }

  function handleStartQuickRoutine() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (onStartQuickRoutine) {
      onStartQuickRoutine(exercise);
    }
    handleBack();
  }

  function handleCreateCustomTimer() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onCreateCustomTimer) {
      onCreateCustomTimer(exercise);
    }
    handleBack();
  }

  return (
    <View
      testID="exercise-detail-sheet-container"
      style={[styles.sheetContainer, inSheetPadding && styles.inSheetPadding]}
    >
      {/* Detail Header: Back & Title + Tags */}
      <View testID="exercise-detail-header" style={styles.detailHeader}>
        <TouchableOpacity
          testID="exercise-detail-back-btn"
          accessibilityLabel={t("common.back")}
          style={styles.backButton}
          onPress={handleBack}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textScale.primary} />
        </TouchableOpacity>

        <View style={styles.detailHeaderTitleContainer}>
          <Text testID="exercise-detail-title" style={styles.detailTitle}>{exercise.name}</Text>
          <View testID="exercise-detail-tags-row" style={styles.tagsRow}>
            <View
              testID="exercise-detail-category-badge"
              style={styles.categoryBadge}
            >
              <Text
                testID="exercise-detail-category-badge-text"
                style={styles.categoryBadgeText}
              >
                {getLocalizedCategoryName(exercise.category)}
              </Text>
            </View>

            <View style={styles.difficultyBadge}>
              <Text style={styles.difficultyBadgeText}>
                {exercise.difficulty.toUpperCase()}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <BottomSheetScrollView
        testID="exercise-detail-scroll"
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Friendly Body Part Focus Chips */}
        {exercise.bodyParts && exercise.bodyParts.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.bodyPartFocus")}
            </Text>
            <View style={styles.bodyPartsWrap}>
              {exercise.bodyParts.map((bp: BodyPart) => (
                <View key={bp} style={styles.bodyPartChip}>
                  <Text style={styles.bodyPartChipText}>
                    {getLocalizedBodyPartName(bp)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Equipment Chips */}
        {exercise.equipment && exercise.equipment.length > 0 && (
          <View testID="exercise-detail-equipment-section" style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.equipmentHeading")}
            </Text>
            <View style={styles.bodyPartsWrap}>
              {exercise.equipment.map((eq: EquipmentType) => (
                <View key={eq} style={styles.bodyPartChip}>
                  <Text style={styles.bodyPartChipText}>
                    {getLocalizedEquipmentName(eq)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Target Muscles */}
        {exercise.targetMuscles && exercise.targetMuscles.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.targetMuscles")}
            </Text>
            <View style={styles.bodyPartsWrap}>
              {exercise.targetMuscles.map((muscle) => (
                <View key={muscle} style={styles.muscleChip}>
                  <Text style={styles.muscleChipText}>{muscle}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Description / Clinical Benefit */}
        {exercise.description ? (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.aboutAndBenefits")}
            </Text>
            <View style={styles.descriptionCard}>
              <Text style={styles.descriptionText}>{exercise.description}</Text>
            </View>
          </View>
        ) : null}

        {/* Step-by-Step Instructions */}
        {exercise.instructions && exercise.instructions.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.instructionsHeading")}
            </Text>
            {exercise.instructions.map((step, idx) => (
              <View key={idx} style={styles.instructionStepRow}>
                <Text style={styles.stepText}>{`${idx + 1}. ${step}`}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Action Buttons Footer */}
        <View testID="exercise-detail-footer-actions" style={styles.footerActions}>
          {mode === "library" ? (
            <View testID="exercise-detail-library-actions" style={styles.libraryActionsRow}>
              <TouchableOpacity
                testID="exercise-detail-quick-start-btn"
                style={styles.quickStartButton}
                activeOpacity={0.85}
                onPress={handleStartQuickRoutine}
              >
                <Ionicons name="play" size={18} color={Colors.white} />
                <Text style={styles.quickStartButtonText}>
                  {t("exercises.startQuickRoutine")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="exercise-detail-create-custom-btn"
                style={styles.createCustomButton}
                activeOpacity={0.85}
                onPress={handleCreateCustomTimer}
              >
                <Ionicons name="add-circle-outline" size={18} color={Colors.primary} />
                <Text style={styles.createCustomButtonText}>
                  {t("exercises.createCustomWorkout")}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              testID="exercise-detail-add-to-timer-btn"
              style={styles.selectButton}
              activeOpacity={0.85}
              onPress={handleSelect}
            >
              <Ionicons name="checkmark-circle" size={20} color={Colors.white} />
              <Text style={styles.selectButtonText}>
                {t("exercises.addToTimer")}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </BottomSheetScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    flex: 1,
  },
  inSheetPadding: {
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  scroll: {
    flex: 1,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: Spacing.md,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
  },
  detailHeaderTitleContainer: {
    flex: 1,
    marginLeft: Spacing.xs,
  },
  detailTitle: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    marginBottom: Spacing.xs,
  },
  scrollContent: {
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.md,
  },
  tagsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    backgroundColor: Colors.surface.card,
    borderColor: Colors.borderDefault,
  },
  categoryBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: "700",
    color: Colors.textScale.secondary,
  },
  difficultyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.neutralAction.surface,
  },
  difficultyBadgeText: {
    fontSize: FontSize.xs,
    fontWeight: "600",
    color: Colors.textScale.secondary,
  },
  sectionContainer: {
    marginBottom: Spacing.lg,
  },
  sectionHeading: {
    fontSize: FontSize.xs,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  bodyPartsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  bodyPartChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.neutralAction.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  bodyPartChipText: {
    fontSize: FontSize.xs,
    fontWeight: "600",
    color: Colors.textScale.secondary,
  },
  muscleChip: {
    backgroundColor: Colors.surface.tintActive,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: Colors.borderInput,
  },
  muscleChipText: {
    fontSize: FontSize.xs,
    fontWeight: "600",
    color: Colors.primary,
  },
  descriptionCard: {
    backgroundColor: Colors.surface.screen,
    padding: Spacing.md,
    borderRadius: RADIUS.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  descriptionText: {
    fontSize: FontSize.sm,
    color: Colors.textScale.heading,
    lineHeight: 20,
  },
  instructionStepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: Spacing.xs,
  },
  stepText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    lineHeight: 20,
  },
  footerActions: {
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.card,
    borderTopWidth: 1,
    borderTopColor: Colors.borderDefault,
  },
  libraryActionsRow: {
    flexDirection: "column",
    gap: Spacing.sm,
  },
  quickStartButton: {
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    gap: Spacing.sm,
    ...SHADOWS.card,
  },
  quickStartButtonText: {
    color: Colors.white,
    fontSize: FontSize.button.title,
    fontFamily: "Poppins-Bold",
  },
  createCustomButton: {
    backgroundColor: Colors.surface.screen,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    gap: Spacing.sm,
  },
  createCustomButtonText: {
    color: Colors.primary,
    fontSize: FontSize.button.title,
    fontFamily: "Poppins-Bold",
  },
  selectButton: {
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    gap: Spacing.sm,
    ...SHADOWS.card,
  },
  selectButtonText: {
    color: Colors.white,
    fontSize: FontSize.button.title,
    fontFamily: "Poppins-Bold",
  },
});
