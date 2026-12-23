import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "../constants/Colors";
import FontSize, {
  FONT_FAMILY,
  VERTICAL_CENTER_TEXT_STYLE,
} from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import { WeightUnit } from "../utils/weightUnits";
import {
  DEFAULT_DELOAD_PERCENT,
  DELOAD_PERCENT_OPTIONS,
  DeloadPercent,
} from "../services/deloadService";
import { logEvent } from "../services/analyticsService";
import { MetadataPill } from "./MetadataPill";
import { PrimaryButton } from "./PrimaryButton";
import { ScrollShadow } from "./ScrollShadow";
import { t } from "../i18n";
import { useAnimatedAlertModal } from "../hooks/useAnimatedAlertModal";
import { useScrollShadow } from "../hooks/useScrollShadow";

export interface DeloadSelectableExercise {
  id: string;
  name: string;
  isStale?: boolean;
}

export interface DeloadPromptModalProps {
  visible: boolean;
  mode?: "staleness" | "inactivity" | "manual";
  daysInactive?: number;
  weightUnit: WeightUnit;
  exercises?: DeloadSelectableExercise[];
  onApply: (percent: DeloadPercent, selectedExerciseIds?: string[]) => void;
  onDismiss: () => void;
}

function getDefaultSelectedIds(
  mode: "staleness" | "inactivity" | "manual",
  exercises?: DeloadSelectableExercise[]
): string[] {
  if (!exercises || exercises.length === 0) {
    return [];
  }
  if (mode === "staleness") {
    const staleIds = exercises.filter((ex) => ex.isStale).map((ex) => ex.id);
    return staleIds.length > 0 ? staleIds : exercises.map((ex) => ex.id);
  }
  return exercises.map((ex) => ex.id);
}

export function DeloadPromptModal({
  visible,
  mode = "staleness",
  daysInactive = 7,
  weightUnit,
  exercises,
  onApply,
  onDismiss,
}: DeloadPromptModalProps) {
  const { shouldRender, backdropAnimatedStyle, cardAnimatedStyle } =
    useAnimatedAlertModal(visible);
  const [selectedPercent, setSelectedPercent] = useState<DeloadPercent>(
    DEFAULT_DELOAD_PERCENT
  );
  const [selectedExerciseIds, setSelectedExerciseIds] = useState<string[]>(() =>
    getDefaultSelectedIds(mode, exercises)
  );
  const {
    showTopShadow,
    showBottomShadow,
    scrollProps: exerciseScrollProps,
    reset: resetExerciseScrollShadow,
  } = useScrollShadow();

  const hasExerciseSelection = Boolean(exercises && exercises.length > 0);
  const staleExerciseIds = useMemo(
    () => (exercises ?? []).filter((ex) => ex.isStale).map((ex) => ex.id),
    [exercises]
  );

  useEffect(() => {
    if (visible) {
      setSelectedPercent(DEFAULT_DELOAD_PERCENT);
      setSelectedExerciseIds(getDefaultSelectedIds(mode, exercises));
    } else {
      resetExerciseScrollShadow();
    }
  }, [visible, mode, exercises, resetExerciseScrollShadow]);

  if (!shouldRender) {
    return null;
  }

  const isStaleness = mode === "staleness";
  const isInactivity = mode === "inactivity";
  const title = isStaleness
    ? t("deload.stalenessTitle")
    : isInactivity
      ? t("deload.promptTitle")
      : t("deload.manualTitle");
  const message = isStaleness
    ? t("deload.stalenessMessage")
    : isInactivity
      ? t("deload.promptMessage", { days: daysInactive })
      : t("deload.manualMessage");
  const roundingHint =
    weightUnit === "kg"
      ? t("deload.roundingHintKg")
      : t("deload.roundingHintLbs");

  const allExercisesSelected =
    hasExerciseSelection &&
    selectedExerciseIds.length === (exercises?.length ?? 0);
  const hasStaleSubset =
    isStaleness &&
    staleExerciseIds.length > 0 &&
    staleExerciseIds.length < (exercises?.length ?? 0);
  const isApplyDisabled =
    hasExerciseSelection && selectedExerciseIds.length === 0;

  function handleSelectPercent(percent: DeloadPercent) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedPercent(percent);
  }

  function handleToggleExercise(exerciseId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedExerciseIds((prev) =>
      prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [...prev, exerciseId]
    );
  }

  function handleToggleSelectAll() {
    if (!exercises) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (allExercisesSelected && hasStaleSubset) {
      setSelectedExerciseIds(staleExerciseIds);
    } else {
      setSelectedExerciseIds(exercises.map((ex) => ex.id));
    }
  }

  function handleApply() {
    if (isApplyDisabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (hasExerciseSelection) {
      // Preserve workout order of selected IDs
      const orderedIds = (exercises ?? [])
        .filter((ex) => selectedExerciseIds.includes(ex.id))
        .map((ex) => ex.id);
      onApply(selectedPercent, orderedIds);
    } else {
      onApply(selectedPercent);
    }
  }

  function handleDismiss() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void logEvent("deload_prompt_dismissed", {
      source:
        mode === "manual"
          ? "manual"
          : mode === "staleness"
            ? "staleness_prompt"
            : "inactivity_prompt",
    });
    onDismiss();
  }

  function handleRequestClose() {
    if (!visible) return;
    handleDismiss();
  }

  return (
    <Modal
      visible={shouldRender}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <View
        style={styles.overlay}
        testID="deload-prompt-modal"
        pointerEvents={visible ? "auto" : "none"}
      >
        <Animated.View style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}>
          <Pressable
            testID="deload-prompt-backdrop"
            style={[StyleSheet.absoluteFill, styles.backdrop]}
            onPress={handleDismiss}
          />
        </Animated.View>

        <Animated.View
          testID="deload-prompt-card"
          style={[styles.card, cardAnimatedStyle]}
        >
          <TouchableOpacity
            testID="deload-close-btn"
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            style={styles.closeButton}
            activeOpacity={0.7}
            onPress={handleDismiss}
          >
            <Ionicons
              name="close"
              size={24}
              color={Colors.textScale.secondary}
            />
          </TouchableOpacity>

          <View style={styles.iconCircle}>
            <Ionicons name="barbell" size={28} color={Colors.primary} />
          </View>

          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>

          {hasExerciseSelection && exercises && (
            <View
              testID="deload-exercise-section"
              style={styles.exerciseSection}
            >
              <View style={styles.exerciseSectionHeader}>
                <Text style={styles.exerciseSectionLabel}>
                  {t("deload.exercisesSectionLabel")}
                </Text>
                {(!allExercisesSelected || hasStaleSubset) && (
                  <TouchableOpacity
                    testID="deload-select-all-btn"
                    accessibilityRole="button"
                    accessibilityLabel={
                      allExercisesSelected && hasStaleSubset
                        ? t("deload.staleOnlyButton")
                        : t("deload.selectAllExercises")
                    }
                    activeOpacity={0.7}
                    style={styles.selectAllButton}
                    hitSlop={{
                      top: Spacing.sm,
                      bottom: Spacing.sm,
                      left: Spacing.sm,
                      right: Spacing.sm,
                    }}
                    onPress={handleToggleSelectAll}
                  >
                    <Text style={styles.selectAllText}>
                      {allExercisesSelected && hasStaleSubset
                        ? t("deload.staleOnlyButton")
                        : t("deload.selectAllExercises")}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.exerciseListContainer}>
                <ScrollView
                  testID="deload-exercise-scroll"
                  style={styles.exerciseList}
                  contentContainerStyle={styles.exerciseListContent}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={exercises.length > 3}
                  {...exerciseScrollProps}
                >
                  {exercises.map((exercise) => {
                    const isChecked = selectedExerciseIds.includes(exercise.id);
                    return (
                      <TouchableOpacity
                        key={exercise.id}
                        testID={`deload-exercise-option-${exercise.id}`}
                        accessibilityRole="checkbox"
                        accessibilityLabel={exercise.name}
                        accessibilityState={{ checked: isChecked }}
                        activeOpacity={0.75}
                        style={[
                          styles.exerciseRow,
                          isChecked && styles.exerciseRowSelected,
                        ]}
                        onPress={() => handleToggleExercise(exercise.id)}
                      >
                        <Ionicons
                          name={isChecked ? "checkbox" : "square-outline"}
                          size={20}
                          color={
                            isChecked ? Colors.primary : Colors.textScale.muted
                          }
                        />
                        <Text
                          style={[
                            styles.exerciseNameText,
                            isChecked && styles.exerciseNameTextSelected,
                          ]}
                          numberOfLines={1}
                        >
                          {exercise.name}
                        </Text>
                        {exercise.isStale && (
                          <MetadataPill
                            testID={`deload-stale-pill-${exercise.id}`}
                            label={t("deload.staleTag")}
                            variant="primary"
                            style={styles.stalePill}
                          />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <ScrollShadow
                  testID="deload-exercise-scroll-shadow-top"
                  edge="top"
                  visible={showTopShadow}
                />
                <ScrollShadow
                  testID="deload-exercise-scroll-shadow-bottom"
                  edge="bottom"
                  visible={showBottomShadow}
                />
              </View>
            </View>
          )}

          <View
            style={styles.optionsList}
            accessibilityRole="radiogroup"
            accessibilityLabel={title}
            testID="deload-percent-options"
          >
            {DELOAD_PERCENT_OPTIONS.map((percent) => {
              const isSelected = selectedPercent === percent;
              const isDefault = percent === DEFAULT_DELOAD_PERCENT;

              return (
                <TouchableOpacity
                  key={percent}
                  testID={`deload-option-${percent}`}
                  accessibilityRole="radio"
                  accessibilityLabel={
                    isDefault
                      ? `-${percent}%, ${t("deload.recommendedBadge")}`
                      : `-${percent}%`
                  }
                  accessibilityState={{ selected: isSelected }}
                  style={[
                    styles.optionRow,
                    isSelected && styles.optionRowSelected,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectPercent(percent)}
                >
                  <Text
                    style={[
                      styles.optionPercentText,
                      isSelected && styles.optionPercentTextSelected,
                    ]}
                  >
                    -{percent}%
                  </Text>
                  {isDefault && (
                    <Ionicons
                      testID="deload-recommended-star"
                      name="star"
                      size={14}
                      color={
                        isSelected
                          ? Colors.primary
                          : Colors.textScale.primary
                      }
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.roundingHint}>{roundingHint}</Text>

          <PrimaryButton
            testID="deload-apply-btn"
            title={t("deload.applyButton", { percent: selectedPercent })}
            disabled={isApplyDisabled}
            onPress={handleApply}
            style={styles.primaryButtonWrap}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: Colors.surface.overlay,
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
  },
  card: {
    position: "relative",
    width: "100%",
    maxWidth: 360,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
  },
  closeButton: {
    position: "absolute",
    top: Spacing.sm,
    right: Spacing.sm,
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.lg,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  message: {
    fontSize: FontSize.sm,
    fontFamily: FONT_FAMILY.regular,
    color: Colors.textScale.secondary,
    textAlign: "center",
    lineHeight: FontSize.lineHeight.sm,
    marginBottom: Spacing.md,
  },
  exerciseSection: {
    width: "100%",
    marginBottom: Spacing.md,
  },
  exerciseSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  exerciseSectionLabel: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
  },
  selectAllButton: {
    minHeight: TOUCH_TARGET.icon,
    justifyContent: "center",
  },
  selectAllText: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: "700",
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  exerciseListContainer: {
    position: "relative",
    width: "100%",
  },
  exerciseList: {
    width: "100%",
    maxHeight: 156,
  },
  exerciseListContent: {
    gap: Spacing.xs,
  },
  exerciseRow: {
    width: "100%",
    minHeight: TOUCH_TARGET.icon,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: Colors.surface.screen,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
  },
  exerciseRowSelected: {
    backgroundColor: Colors.surface.tintActive,
    borderColor: Colors.primary,
  },
  exerciseNameText: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: "700",
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  exerciseNameTextSelected: {
    color: Colors.primaryDark,
  },
  stalePill: {
    flexShrink: 0,
    alignSelf: "center",
  },
  optionsList: {
    width: "100%",
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  optionRow: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.screen,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderWidth: 1.5,
    borderColor: Colors.borderDefault,
  },
  optionRowSelected: {
    backgroundColor: Colors.surface.tintActive,
    borderColor: Colors.primary,
  },
  optionPercentText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FONT_FAMILY.bold,
    fontWeight: "700",
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  optionPercentTextSelected: {
    color: Colors.primary,
  },
  roundingHint: {
    fontSize: FontSize.xs,
    fontFamily: FONT_FAMILY.regular,
    color: Colors.textScale.muted,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  primaryButtonWrap: {
    width: "100%",
  },
});
