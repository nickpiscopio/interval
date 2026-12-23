import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CommonActions } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import { EquipmentType } from "../model/Exercise";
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
import { recordNonFatalError } from "../services/crashlyticsService";
import { useAlert } from "../context/AlertContext";
import { useToast } from "../context/ToastContext";
import { usePreferences } from "../context/PreferencesContext";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import { SelectableChip } from "../components/SelectableChip";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing from "../constants/Spacing";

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
  const { showToast } = useToast();
  const { selectedEquipment, setSelectedEquipment } = usePreferences();
  const isMountedRef = useRef(true);
  const minDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [focus, setFocus] = useState<LiftingFocus>("full_body");
  const [experience, setExperience] = useState<LiftingExperience>("beginner");
  const [workoutLength, setWorkoutLength] =
    useState<LiftingWorkoutLength>("standard");
  const [generating, setGenerating] = useState(false);
  const questionnaireScrollShadow = useScrollShadow();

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

    try {
      await upsertLiftingWorkout(workout);
      if (!isMountedRef.current) {
        return;
      }
      const totalSets = workout.exercises.reduce(
        (sum, ex) => sum + ex.sets.length,
        0
      );
      void logEvent("lifting_workout_created", {
        mode: "create",
        is_ai_generated: true,
        exercise_count: workout.exercises.length,
        total_sets: totalSets,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(t("common.savedToast", { name: workout.name }));
      setGenerating(false);
      navigation.dispatch(
        CommonActions.reset({
          index: 1,
          routes: [
            { name: "Root" },
            {
              name: "CreateLiftingWorkout",
              params: { workout, doneMode: true },
            },
          ],
        })
      );
    } catch (error) {
      recordNonFatalError(error, "storage.generateLiftingWorkout");
      if (!isMountedRef.current) {
        return;
      }
      setGenerating(false);
      showAlert({
        title: t("generateLifting.saveErrorTitle"),
        message: t("generateLifting.saveErrorMessage"),
        icon: "error",
        buttons: [{ text: t("common.ok") }],
      });
    }
  }

  function handleBack() {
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
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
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
