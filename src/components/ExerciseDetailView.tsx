import React from "react";
import {
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "../constants/Colors";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import { Text } from "./Themed";
import { MetadataPill } from "./MetadataPill";
import { PrimaryButton } from "./PrimaryButton";
import { Exercise, BodyPart, EquipmentType } from "../model/Exercise";
import {
  getLocalizedCategoryName,
  getLocalizedBodyPartName,
  getLocalizedEquipmentName,
} from "../constants/exerciseCatalog";
import { t } from "../i18n";

export type ExercisePickerContext = "timer" | "workout";

export interface ExerciseDetailViewProps {
  exercise: Exercise;
  mode?: "picker" | "library";
  pickerContext?: ExercisePickerContext;
  onBack: () => void;
  onSelectExercise?: (exercise: Exercise) => void;
  onStartQuickRoutine?: (exercise: Exercise) => void;
  onCreateCustomTimer?: (exercise: Exercise) => void;
  onCreateCustomLiftingWorkout?: (exercise: Exercise) => void;
  inSheetPadding?: boolean;
}

export function ExerciseDetailView({
  exercise,
  mode = "picker",
  pickerContext = "timer",
  onBack,
  onSelectExercise,
  onStartQuickRoutine,
  onCreateCustomTimer,
  onCreateCustomLiftingWorkout,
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

  function handleCreateCustomLiftingWorkout() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onCreateCustomLiftingWorkout) {
      onCreateCustomLiftingWorkout(exercise);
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
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          style={styles.backButton}
          onPress={handleBack}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.textScale.primary} />
        </TouchableOpacity>

        <View style={styles.detailHeaderTitleContainer}>
          <Text
            testID="exercise-detail-title"
            accessibilityRole="header"
            style={styles.detailTitle}
          >
            {exercise.name}
          </Text>
          <View testID="exercise-detail-tags-row" style={styles.tagsRow}>
            <MetadataPill
              testID="exercise-detail-category-badge"
              textTestID="exercise-detail-category-badge-text"
              label={getLocalizedCategoryName(exercise.category)}
              variant="primary"
            />
            <MetadataPill
              testID="exercise-detail-difficulty-badge"
              textTestID="exercise-detail-difficulty-badge-text"
              label={exercise.difficulty.toUpperCase()}
              variant="neutral"
            />
          </View>
        </View>
      </View>

      <ScrollView
        testID="exercise-detail-scroll"
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Friendly Body Part Focus Pills */}
        {exercise.bodyParts && exercise.bodyParts.length > 0 && (
          <View style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.bodyPartFocus")}
            </Text>
            <View style={styles.pillsWrap}>
              {exercise.bodyParts.map((bp: BodyPart) => (
                <MetadataPill
                  key={bp}
                  testID={`exercise-detail-body-part-pill-${bp}`}
                  label={getLocalizedBodyPartName(bp)}
                  variant="accent"
                />
              ))}
            </View>
          </View>
        )}

        {/* Equipment Pills */}
        {exercise.equipment && exercise.equipment.length > 0 && (
          <View testID="exercise-detail-equipment-section" style={styles.sectionContainer}>
            <Text style={styles.sectionHeading}>
              {t("exercises.equipmentHeading")}
            </Text>
            <View style={styles.pillsWrap}>
              {exercise.equipment.map((eq: EquipmentType) => (
                <MetadataPill
                  key={eq}
                  testID={`exercise-detail-equipment-pill-${eq}`}
                  label={getLocalizedEquipmentName(eq)}
                  variant="neutral"
                />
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
            <View style={styles.pillsWrap}>
              {exercise.targetMuscles.map((muscle, idx) => (
                <MetadataPill
                  key={muscle}
                  testID={`exercise-detail-muscle-pill-${idx}`}
                  label={muscle}
                  variant="neutral"
                />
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
              <PrimaryButton
                testID="exercise-detail-quick-start-btn"
                title={t("exercises.startQuickTimer")}
                icon={<Ionicons name="play" size={18} color={Colors.white} />}
                onPress={handleStartQuickRoutine}
              />

              <View
                testID="exercise-detail-custom-actions-row"
                style={styles.customActionsRow}
              >
                <TouchableOpacity
                  testID="exercise-detail-custom-timer-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("exercises.customTimer")}
                  style={styles.createCustomButton}
                  activeOpacity={0.85}
                  onPress={handleCreateCustomTimer}
                >
                  <View style={styles.createCustomButtonContent}>
                    <View style={styles.createCustomButtonIcon}>
                      <Ionicons name="timer" size={18} color={Colors.primary} />
                    </View>
                    <Text
                      numberOfLines={2}
                      style={styles.createCustomButtonText}
                    >
                      {t("exercises.customTimer")}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  testID="exercise-detail-custom-lifting-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("exercises.customLiftingWorkout")}
                  style={styles.createCustomButton}
                  activeOpacity={0.85}
                  onPress={handleCreateCustomLiftingWorkout}
                >
                  <View style={styles.createCustomButtonContent}>
                    <View style={styles.createCustomButtonIcon}>
                      <Ionicons name="barbell" size={18} color={Colors.primary} />
                    </View>
                    <Text
                      numberOfLines={2}
                      style={styles.createCustomButtonText}
                    >
                      {t("exercises.customLiftingWorkout")}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <PrimaryButton
              testID="exercise-detail-add-to-timer-btn"
              title={
                pickerContext === "workout"
                  ? t("exercises.addToWorkout")
                  : t("exercises.addToTimer")
              }
              icon={<Ionicons name="checkmark-circle" size={20} color={Colors.white} />}
              onPress={handleSelect}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    flexShrink: 1,
  },
  inSheetPadding: {
    flex: 1,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  scroll: {
    flexShrink: 1,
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
    paddingBottom: 0,
  },
  tagsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.xs,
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
  pillsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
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
    lineHeight: FontSize.lineHeight.sm,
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
    lineHeight: FontSize.lineHeight.sm,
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
  customActionsRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  createCustomButton: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  createCustomButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    maxWidth: "100%",
  },
  createCustomButtonIcon: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  createCustomButtonText: {
    flexShrink: 1,
    color: Colors.primary,
    fontSize: FontSize.button.title,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    fontWeight: "700",
    textAlign: "left",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
