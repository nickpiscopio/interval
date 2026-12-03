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
import { Ionicons } from "@expo/vector-icons";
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
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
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
      navigation.navigate("Root");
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

        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top, 16) + Spacing.xs },
          ]}
        >
          <TouchableOpacity
            testID="header-back-button"
            accessibilityLabel={t("common.back")}
            activeOpacity={0.6}
            onPress={handleBack}
            style={styles.backButton}
          >
            <Ionicons
              name="arrow-back"
              size={24}
              color={Colors.textScale.primary}
            />
          </TouchableOpacity>
          <Text
            style={styles.headerTitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {t("generateLifting.previewTitle")}
          </Text>
          <View style={styles.headerRightPlaceholder} />
        </View>

        <ScrollView
          testID="generate-lifting-preview-scroll"
          style={styles.container}
          contentContainerStyle={[
            styles.previewContent,
            {
              paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.xl,
            },
          ]}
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
                  <Text style={styles.exerciseIndexText}>{index + 1}</Text>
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

          <View style={styles.previewActions}>
            <TouchableOpacity
              testID="save-generated-lifting-button"
              style={styles.saveButton}
              activeOpacity={0.85}
              onPress={handleSaveWorkout}
              disabled={saving}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color={Colors.white}
                style={styles.buttonIcon}
              />
              <Text style={styles.saveButtonText}>
                {t("generateLifting.saveButton")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="customize-generated-lifting-button"
              style={styles.customizeButton}
              activeOpacity={0.85}
              onPress={handleCustomizeWorkout}
            >
              <Ionicons
                name="create-outline"
                size={18}
                color={Colors.neutralAction.text}
                style={styles.buttonIcon}
              />
              <Text style={styles.customizeButtonText}>
                {t("generateLifting.customizeButton")}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) + Spacing.xs },
        ]}
      >
        <TouchableOpacity
          testID="header-back-button"
          accessibilityLabel={t("common.back")}
          activeOpacity={0.6}
          onPress={handleBack}
          style={styles.backButton}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={Colors.textScale.primary}
          />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
          {t("generateLifting.title")}
        </Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView
        testID="generate-lifting-scroll"
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.xl },
        ]}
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
              <TouchableOpacity
                key={item.id}
                testID={`equipment-chip-${item.id}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                style={[styles.chip, isSelected && styles.chipActive]}
                onPress={() => toggleEquipment(item.id)}
              >
                <Text
                  textBreakStrategy="simple"
                  style={[styles.chipText, isSelected && styles.chipTextActive]}
                >
                  {getLocalizedEquipmentName(item.id)}
                </Text>
              </TouchableOpacity>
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
              <TouchableOpacity
                key={option.id}
                testID={`focus-chip-${option.id}`}
                accessibilityState={{ selected: isSelected }}
                style={[styles.chip, isSelected && styles.chipActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setFocus(option.id);
                }}
              >
                <Text
                  textBreakStrategy="simple"
                  style={[styles.chipText, isSelected && styles.chipTextActive]}
                >
                  {t(option.labelKey)}
                </Text>
              </TouchableOpacity>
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
              <TouchableOpacity
                key={option.id}
                testID={`experience-chip-${option.id}`}
                accessibilityState={{ selected: isSelected }}
                style={[styles.chip, isSelected && styles.chipActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setExperience(option.id);
                }}
              >
                <Text
                  textBreakStrategy="simple"
                  style={[styles.chipText, isSelected && styles.chipTextActive]}
                >
                  {t(option.labelKey)}
                </Text>
              </TouchableOpacity>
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
              <TouchableOpacity
                key={option.id}
                testID={`length-chip-${option.id}`}
                accessibilityState={{ selected: isSelected }}
                style={[styles.chip, isSelected && styles.chipActive]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setWorkoutLength(option.id);
                }}
              >
                <Text
                  textBreakStrategy="simple"
                  style={[styles.chipText, isSelected && styles.chipTextActive]}
                >
                  {t(option.labelKey)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Generate CTA */}
        <TouchableOpacity
          testID="generate-lifting-button"
          style={styles.generateButtonContainer}
          activeOpacity={0.9}
          onPress={handleGenerate}
        >
          <LinearGradient
            testID="generate-lifting-gradient"
            colors={Colors.aiGradient}
            start={Colors.aiGradientCoordinates.start}
            end={Colors.aiGradientCoordinates.end}
            style={styles.generateButton}
          >
            <Ionicons
              name="sparkles"
              size={18}
              color={Colors.white}
              style={styles.buttonIcon}
            />
            <Text style={styles.generateButtonText}>
              {t("generateLifting.generateButton")}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    maxWidth: "70%",
    textAlign: "center",
  },
  headerRightPlaceholder: {
    width: TOUCH_TARGET.icon,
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
  chip: {
    minHeight: TOUCH_TARGET.min,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface.card,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  chipActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  chipText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    flexShrink: 0,
    includeFontPadding: false,
    paddingHorizontal: 2,
  },
  chipTextActive: {
    color: Colors.primary,
  },
  generateButtonContainer: {
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    overflow: "hidden",
    marginTop: Spacing.md,
    ...SHADOWS.fab,
  },
  generateButton: {
    width: "100%",
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  buttonIcon: {
    marginRight: Spacing.sm,
  },
  generateButtonText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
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
  previewActions: {
    marginHorizontal: Spacing.screen,
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  saveButton: {
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    ...SHADOWS.card,
  },
  saveButtonText: {
    fontSize: FontSize.md,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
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
