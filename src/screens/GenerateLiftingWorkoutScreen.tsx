import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import { EquipmentType } from "../model/Exercise";
import { BAND_COLOR_HEX, LiftingWorkout } from "../model/LiftingWorkout";
import {
  EQUIPMENT_CATALOG,
  getLocalizedEquipmentName,
} from "../constants/exerciseCatalog";
import {
  generateLiftingWorkoutWithWhimsicalName,
  getEligibleLiftingExercises,
  LiftingExperience,
  LiftingFocus,
  LiftingWorkoutLength,
} from "../services/liftingGenerator";
import { upsertLiftingWorkout } from "../services/liftingService";
import { logEvent } from "../services/analyticsService";
import { useAlert } from "../context/AlertContext";
import { usePreferences } from "../context/PreferencesContext";
import { formatWeight } from "../utils/weightUnits";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import { SelectableChip } from "../components/SelectableChip";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

const FOCUS_OPTIONS: Array<{ id: LiftingFocus; labelKey: string }> = [
  { id: "full_body", labelKey: "generateLifting.focusFullBody" },
  { id: "upper_body", labelKey: "generateLifting.focusUpperBody" },
  { id: "lower_body", labelKey: "generateLifting.focusLowerBody" },
  { id: "push", labelKey: "generateLifting.focusPush" },
  { id: "pull", labelKey: "generateLifting.focusPull" },
  { id: "core", labelKey: "generateLifting.focusCore" },
];

const EXPERIENCE_OPTIONS: Array<{ id: LiftingExperience; labelKey: string }> = [
  { id: "beginner", labelKey: "generateLifting.experienceBeginner" },
  { id: "intermediate", labelKey: "generateLifting.experienceIntermediate" },
  { id: "advanced", labelKey: "generateLifting.experienceAdvanced" },
];

const LENGTH_OPTIONS: Array<{ id: LiftingWorkoutLength; labelKey: string }> = [
  { id: "short", labelKey: "generateLifting.lengthShort" },
  { id: "standard", labelKey: "generateLifting.lengthStandard" },
  { id: "extended", labelKey: "generateLifting.lengthExtended" },
];

const MIN_LOADING_DURATION_MS = 2000;

export default function GenerateLiftingWorkoutScreen({
  navigation,
}: RootStackScreenProps<"GenerateLiftingWorkout">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { weightUnit, selectedEquipment, setSelectedEquipment } =
    usePreferences();
  const isMountedRef = useRef(true);
  const minDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [focus, setFocus] = useState<LiftingFocus>("full_body");
  const [experience, setExperience] = useState<LiftingExperience>("beginner");
  const [workoutLength, setWorkoutLength] =
    useState<LiftingWorkoutLength>("standard");
  const [previewWorkout, setPreviewWorkout] = useState<LiftingWorkout | null>(
    null
  );
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const questionnaireScrollShadow = useScrollShadow();
  const previewScrollShadow = useScrollShadow();

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (minDelayTimerRef.current !== null) {
        clearTimeout(minDelayTimerRef.current);
        minDelayTimerRef.current = null;
      }
    };
  }, []);

  function toggleEquipment(eq: EquipmentType) {
    Haptics.selectionAsync();
    const next = selectedEquipment.includes(eq)
      ? selectedEquipment.filter((item) => item !== eq)
      : [...selectedEquipment, eq];
    void setSelectedEquipment(next);
  }

  async function handleGenerate() {
    if (generating) {
      return;
    }

    const eligible = getEligibleLiftingExercises(selectedEquipment);
    if (eligible.length === 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showAlert({
        title: t("generateLifting.noEquipmentTitle"),
        message: t("generateLifting.noEquipmentMessage"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setGenerating(true);

    const minDelayPromise = new Promise<void>((resolve) => {
      minDelayTimerRef.current = setTimeout(() => {
        minDelayTimerRef.current = null;
        resolve();
      }, MIN_LOADING_DURATION_MS);
    });

    const [workout] = await Promise.all([
      generateLiftingWorkoutWithWhimsicalName({
        equipment: selectedEquipment,
        focus,
        experience,
        workoutLength,
      }),
      minDelayPromise,
    ]);

    if (!isMountedRef.current) {
      return;
    }

    void logEvent("lifting_workout_generated", {
      focus,
      experience,
      workout_length: workoutLength,
      equipment_count: selectedEquipment.length,
      exercise_count: workout.exercises.length,
    });

    previewScrollShadow.reset();
    setGenerating(false);
    setPreviewWorkout(workout);
  }

  async function handleSaveWorkout() {
    if (!previewWorkout || saving) {
      return;
    }
    setSaving(true);
    try {
      await upsertLiftingWorkout(previewWorkout);
      const totalSets = previewWorkout.exercises.reduce(
        (sum, ex) => sum + ex.sets.length,
        0
      );
      void logEvent("lifting_workout_created", {
        mode: "create",
        is_ai_generated: true,
        exercise_count: previewWorkout.exercises.length,
        total_sets: totalSets,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      navigation.popToTop();
    } catch {
      showAlert({
        title: t("generateLifting.saveErrorTitle"),
        message: t("generateLifting.saveErrorMessage"),
        icon: "error",
        buttons: [{ text: t("common.ok") }],
      });
    } finally {
      setSaving(false);
    }
  }

  function handleCustomizeWorkout() {
    if (!previewWorkout) {
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("CreateLiftingWorkout", { workout: previewWorkout });
  }

  function handleBack() {
    if (previewWorkout) {
      previewScrollShadow.reset();
      setPreviewWorkout(null);
      return;
    }
    navigation.goBack();
  }

  if (generating) {
    return (
      <View
        testID="generate-lifting-loading"
        style={styles.loadingContainer}
      >
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={Colors.accentDark} />
        <Text style={styles.loadingTitle}>
          {t("generateLifting.loadingTitle")}
        </Text>
        <Text style={styles.loadingSubtitle}>
          {t("generateLifting.loadingSubtitle")}
        </Text>
      </View>
    );
  }

  if (previewWorkout) {
    const totalSets = previewWorkout.exercises.reduce(
      (sum, ex) => sum + ex.sets.length,
      0
    );

    return (
      <View style={styles.screen}>
        <StatusBar style="dark" />

        <ScreenHeader
          title={t("generateLifting.previewTitle")}
          onBack={handleBack}
        />

        <View style={styles.scrollWrapper}>
          <ScrollView
            testID="generate-lifting-preview-scroll"
            style={styles.container}
            contentContainerStyle={[
              styles.previewContent,
              { paddingBottom: Spacing.xl },
            ]}
            {...previewScrollShadow.scrollProps}
          >
          <View style={styles.summaryCard}>
            <View style={styles.aiBadgeRow}>
              <LinearGradient
                colors={Colors.aiGradient}
                start={Colors.aiGradientCoordinates.start}
                end={Colors.aiGradientCoordinates.end}
                style={styles.aiBadge}
              >
                <Ionicons name="sparkles" size={12} color={Colors.white} />
                <Text style={styles.aiBadgeText}>
                  {t("generateLifting.aiBadge")}
                </Text>
              </LinearGradient>
            </View>
            <Text style={styles.previewWorkoutName}>{previewWorkout.name}</Text>
            <Text style={styles.previewMeta}>
              {t("generateLifting.summaryMeta", {
                exercises: previewWorkout.exercises.length,
                sets: totalSets,
              })}
            </Text>
          </View>

          {previewWorkout.exercises.map((exercise, index) => {
            const firstSet = exercise.sets[0];
            const setCount = exercise.sets.length;
            const reps = firstSet?.reps ?? 0;
            const weightLbs = firstSet?.weightLbs ?? 0;

            return (
              <View
                key={exercise.id}
                testID={`preview-exercise-${index}`}
                style={styles.exerciseCard}
              >
                <View style={styles.exerciseIndexBadge}>
                  <Text maxFontSizeMultiplier={1.3} style={styles.exerciseIndexText}>
                    {index + 1}
                  </Text>
                </View>
                <View style={styles.exerciseBody}>
                  <Text style={styles.exerciseName}>{exercise.name}</Text>
                  <View style={styles.exerciseMetaRow}>
                    <Text style={styles.exerciseMetaText}>
                      {t("generateLifting.setsRepsFormat", {
                        sets: setCount,
                        reps,
                      })}
                    </Text>
                    <Text style={styles.exerciseMetaDot}>•</Text>
                    {weightLbs > 0 ? (
                      <Text style={styles.exerciseWeightText}>
                        {formatWeight(weightLbs, weightUnit)}
                      </Text>
                    ) : exercise.usedBand && exercise.bandColor ? (
                      <View style={styles.bandPill}>
                        <View
                          style={[
                            styles.bandSwatch,
                            {
                              backgroundColor:
                                BAND_COLOR_HEX[exercise.bandColor],
                            },
                          ]}
                        />
                        <Text style={styles.exerciseMetaText}>
                          {t("generateLifting.bandFormat", {
                            color: t(
                              `lifting.bandColors.${exercise.bandColor}`
                            ),
                          })}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.exerciseMetaText}>
                        {t("generateLifting.bodyweightLabel")}
                      </Text>
                    )}
                  </View>
                </View>
              </View>
            );
          })}
          </ScrollView>
          <ScrollShadow
            edge="top"
            visible={previewScrollShadow.showTopShadow}
            testID="generate-lifting-preview-header-shadow"
          />
          <ScrollShadow
            edge="bottom"
            visible={previewScrollShadow.showBottomShadow}
            testID="generate-lifting-preview-footer-shadow"
          />
        </View>

        <View
          testID="generate-lifting-preview-footer"
          style={[
            styles.footer,
            styles.previewFooter,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) },
          ]}
        >
          <PrimaryButton
            testID="save-generated-lifting-button"
            title={t("generateLifting.saveButton")}
            icon={
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color={Colors.white}
              />
            }
            onPress={handleSaveWorkout}
            disabled={saving}
          />

          <TouchableOpacity
            testID="customize-generated-lifting-button"
            accessibilityRole="button"
            accessibilityLabel={t("generateLifting.customizeButton")}
            style={styles.customizeButton}
            activeOpacity={0.85}
            onPress={handleCustomizeWorkout}
          >
            <MaterialCommunityIcons
              name="pencil-outline"
              size={18}
              color={Colors.neutralAction.text}
              style={styles.buttonIcon}
            />
            <Text style={styles.customizeButtonText}>
              {t("generateLifting.customizeButton")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <ScreenHeader
        title={t("generateLifting.title")}
        onBack={handleBack}
      />

      <View style={styles.scrollWrapper}>
        <ScrollView
          testID="generate-lifting-scroll"
          style={styles.container}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Spacing.xl },
          ]}
          {...questionnaireScrollShadow.scrollProps}
        >
        <Text style={styles.description}>
          {t("generateLifting.description")}
        </Text>

        {/* Available Equipment (Multi-Select) */}
        <Text style={styles.sectionHeader}>
          {t("generateLifting.equipmentQuestion")}
        </Text>
        <Text style={styles.sectionHint}>
          {t("generateLifting.equipmentHint")}
        </Text>
        <View style={styles.chipRow}>
          {EQUIPMENT_CATALOG.map((item) => {
            const isSelected = selectedEquipment.includes(item.id);
            return (
              <SelectableChip
                key={item.id}
                testID={`equipment-chip-${item.id}`}
                accessibilityRole="checkbox"
                label={getLocalizedEquipmentName(item.id)}
                selected={isSelected}
                onPress={() => toggleEquipment(item.id)}
              />
            );
          })}
        </View>

        {/* Target Focus */}
        <Text style={styles.sectionHeader}>
          {t("generateLifting.focusQuestion")}
        </Text>
        <View style={styles.chipRow}>
          {FOCUS_OPTIONS.map((option) => {
            const isSelected = focus === option.id;
            return (
              <SelectableChip
                key={option.id}
                testID={`focus-chip-${option.id}`}
                label={t(option.labelKey)}
                selected={isSelected}
                onPress={() => {
                  Haptics.selectionAsync();
                  setFocus(option.id);
                }}
              />
            );
          })}
        </View>

        {/* Experience Level */}
        <Text style={styles.sectionHeader}>
          {t("generateLifting.experienceQuestion")}
        </Text>
        <View style={styles.chipRow}>
          {EXPERIENCE_OPTIONS.map((option) => {
            const isSelected = experience === option.id;
            return (
              <SelectableChip
                key={option.id}
                testID={`experience-chip-${option.id}`}
                label={t(option.labelKey)}
                selected={isSelected}
                onPress={() => {
                  Haptics.selectionAsync();
                  setExperience(option.id);
                }}
              />
            );
          })}
        </View>

        {/* Workout Length / Exercise Count */}
        <Text style={styles.sectionHeader}>
          {t("generateLifting.lengthQuestion")}
        </Text>
        <View style={styles.chipRow}>
          {LENGTH_OPTIONS.map((option) => {
            const isSelected = workoutLength === option.id;
            return (
              <SelectableChip
                key={option.id}
                testID={`length-chip-${option.id}`}
                label={t(option.labelKey)}
                selected={isSelected}
                onPress={() => {
                  Haptics.selectionAsync();
                  setWorkoutLength(option.id);
                }}
              />
            );
          })}
        </View>
        </ScrollView>
        <ScrollShadow
          edge="top"
          visible={questionnaireScrollShadow.showTopShadow}
          testID="generate-lifting-header-shadow"
        />
        <ScrollShadow
          edge="bottom"
          visible={questionnaireScrollShadow.showBottomShadow}
          testID="generate-lifting-footer-shadow"
        />
      </View>

      {/* Bottom-Anchored Generate CTA Footer */}
      <View
        testID="generate-lifting-footer"
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
      >
        <PrimaryButton
          testID="generate-lifting-button"
          variant="ai"
          title={t("generateLifting.generateButton")}
          icon={<Ionicons name="sparkles" size={18} color={Colors.white} />}
          onPress={handleGenerate}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  scrollWrapper: {
    flex: 1,
    position: "relative",
  },
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  content: {
    padding: Spacing.md,
  },
  previewContent: {
    paddingTop: Spacing.sm,
  },
  description: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginBottom: Spacing.xs,
    marginTop: Spacing.sm,
  },
  sectionHint: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  buttonIcon: {
    marginRight: Spacing.sm,
  },
  summaryCard: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.md,
    ...SHADOWS.card,
  },
  aiBadgeRow: {
    flexDirection: "row",
    marginBottom: Spacing.xs,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.full,
  },
  aiBadgeText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
  },
  previewWorkoutName: {
    fontSize: FontSize.xl,
    lineHeight: FontSize.lineHeight.xl,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginBottom: Spacing.xs,
  },
  previewMeta: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
  },
  exerciseCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
    ...SHADOWS.card,
  },
  exerciseIndexBadge: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
  },
  exerciseIndexText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
  },
  exerciseBody: {
    flex: 1,
  },
  exerciseName: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginBottom: 2,
  },
  exerciseMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  exerciseMetaText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
  },
  exerciseMetaDot: {
    fontSize: FontSize.sm,
    color: Colors.textScale.muted,
  },
  exerciseWeightText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
  },
  bandPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  bandSwatch: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.full,
  },
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  previewFooter: {
    gap: Spacing.sm,
  },
  customizeButton: {
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.neutralAction.surface,
    borderWidth: 1.5,
    borderColor: Colors.neutralAction.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  customizeButtonText: {
    fontSize: FontSize.md,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.neutralAction.text,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  loadingTitle: {
    fontSize: FontSize.xl,
    lineHeight: FontSize.lineHeight.xl,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
    textAlign: "center",
  },
  loadingSubtitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
});
