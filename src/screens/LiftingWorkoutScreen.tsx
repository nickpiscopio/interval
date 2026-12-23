import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import {
  DeloadState,
  LiftingWorkout,
  LoggedLiftingExercise,
} from "../model/LiftingWorkout";
import { Badge, UserStats } from "../model/Badge";
import { getLocalizedBadge } from "../constants/badges";
import {
  completeLiftingSession,
  upsertLiftingWorkout,
} from "../services/liftingService";
import {
  getUserStats,
  recordDeloadRecovery,
  recordLiftingWorkoutCompletion,
} from "../services/badgeService";
import {
  DeloadPercent,
  applyManualDeloadToWorkout,
  computeStepUpWorkout,
  dismissWorkoutDeloadPromptForToday,
  evaluateWorkoutDeloadStaleness,
  getNextStepPercent,
  isWeightedExercise,
  keepCurrentWeightsAndClearDeload,
  resolveDeloadAfterSession,
  restoreBaselineWeights,
} from "../services/deloadService";
import { consumeDeferredBadgeUnlocks } from "../services/achievementAlertBus";
import { useWorkoutSessionGuard } from "../context/AchievementAlertContext";
import { useAlert } from "../context/AlertContext";
import { usePreferences } from "../context/PreferencesContext";
import { logEvent } from "../services/analyticsService";
import {
  clearActiveWorkoutCheckpoint,
  saveActiveWorkoutCheckpoint,
} from "../services/workoutCheckpointService";
import { formatWeightValue, WeightUnit } from "../utils/weightUnits";
import {
  formatExerciseSummary,
  parseRepsInput,
  serializeDraftExercise,
  workoutToDraftExercises,
} from "../utils/liftingSetHelpers";
import {
  DeloadPromptModal,
  DeloadSelectableExercise,
} from "../components/DeloadPromptModal";
import {
  EditableExerciseDraft,
  ExerciseDetailsBottomSheet,
} from "../components/ExerciseDetailsBottomSheet";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

type ActiveExercise = EditableExerciseDraft;

export default function LiftingWorkoutScreen({
  route,
  navigation,
}: RootStackScreenProps<"LiftingWorkout">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { weightUnit } = usePreferences();

  const { workout, routineId, routineSlotId, onComplete } = route.params;

  const [isSessionActive, setIsSessionActive] = useState(true);
  useWorkoutSessionGuard(isSessionActive);

  const scrollShadow = useScrollShadow();

  const startedAtRef = useRef<number>(Date.now());
  const [exercises, setExercises] = useState<ActiveExercise[]>(() =>
    workoutToDraftExercises(workout, weightUnit)
  );
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);
  const [activeDeloadState, setActiveDeloadState] = useState<
    DeloadState | undefined
  >(workout.deloadState);
  const [deloadModalMode, setDeloadModalMode] = useState<
    "staleness" | "manual" | null
  >(null);
  const [staleExerciseIds, setStaleExerciseIds] = useState<string[]>([]);
  const hasSteppedUpThisSessionRef = useRef(false);
  const sessionEndedRef = useRef(false);
  const checkpointSnapshotRef = useRef({
    exercises,
    weightUnit,
    activeDeloadState,
  });
  checkpointSnapshotRef.current = {
    exercises,
    weightUnit,
    activeDeloadState,
  };

  function persistLiftingCheckpoint(wasBackgrounded: boolean): void {
    if (sessionEndedRef.current) {
      return;
    }
    const snapshot = checkpointSnapshotRef.current;
    void saveActiveWorkoutCheckpoint({
      type: "lifting",
      workout,
      exercises: snapshot.exercises,
      weightUnit: snapshot.weightUnit,
      ...(snapshot.activeDeloadState
        ? { activeDeloadState: snapshot.activeDeloadState }
        : {}),
      hasSteppedUpThisSession: hasSteppedUpThisSessionRef.current,
      ...(routineId ? { routineId } : {}),
      ...(routineSlotId ? { routineSlotId } : {}),
      startedAt: startedAtRef.current,
      lastActiveAt: Date.now(),
      wasBackgrounded,
    });
  }

  useEffect(() => {
    persistLiftingCheckpoint(false);
    // Persist initial snapshot and live edits/deload updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout, exercises, weightUnit, activeDeloadState, routineId, routineSlotId]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "background" || nextState === "inactive") {
        persistLiftingCheckpoint(true);
      } else if (nextState === "active") {
        persistLiftingCheckpoint(false);
      }
    });
    return () => {
      subscription?.remove?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout, routineId, routineSlotId]);

  // Clear active workout checkpoint when leaving the screen via swipe-back,
  // Android hardware back, or any navigation removal.
  useEffect(() => {
    const unsubscribe = navigation?.addListener?.("beforeRemove", () => {
      if (sessionEndedRef.current) {
        return;
      }
      sessionEndedRef.current = true;
      void clearActiveWorkoutCheckpoint();
    });
    return () => {
      unsubscribe?.();
    };
  }, [navigation]);

  useEffect(() => {
    void logEvent("lifting_session_started", {
      is_ai_generated: Boolean(workout.isAiGenerated),
      exercise_count: workout.exercises.length,
      total_sets: workout.exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
      from_routine: Boolean(routineId),
    });
    // Emit once per mounted session with initial workout snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    void evaluateWorkoutDeloadStaleness(workout).then((result) => {
      if (cancelled) return;
      if (result.shouldPrompt) {
        setStaleExerciseIds(result.staleExerciseIds);
        setDeloadModalMode((prev) => prev ?? "staleness");
      }
    });
    return () => {
      cancelled = true;
    };
    // Evaluate staleness once when entering the workout session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync displayed weights if weightUnit hydrates asynchronously before user edits
  const hydratedUnitRef = useRef<WeightUnit>(weightUnit);
  const hasUserEditedRef = useRef(false);
  useEffect(() => {
    if (!hasUserEditedRef.current && hydratedUnitRef.current !== weightUnit) {
      hydratedUnitRef.current = weightUnit;
      setExercises(workoutToDraftExercises(workout, weightUnit));
    }
  }, [workout, weightUnit]);

  const activeSetCount = useMemo(() => {
    let count = 0;
    for (const ex of exercises) {
      for (const s of ex.sets) {
        if (parseRepsInput(s.repsText) > 0) {
          count += 1;
        }
      }
    }
    return count;
  }, [exercises]);

  const headerSubtitle =
    activeSetCount === 1
      ? t("lifting.compactSetSingular")
      : t("lifting.compactSetsCount", { count: activeSetCount });

  const selectedExercise = useMemo(
    () =>
      selectedExerciseId
        ? exercises.find((ex) => ex.id === selectedExerciseId) ?? null
        : null,
    [exercises, selectedExerciseId]
  );

  function handleOpenExerciseSheet(exerciseId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedExerciseId(exerciseId);
  }

  function handleExerciseDraftChange(updated: EditableExerciseDraft) {
    hasUserEditedRef.current = true;
    setExercises((prev) =>
      prev.map((ex) => (ex.id === updated.id ? updated : ex))
    );
  }

  function handleBackPress() {
    if (!hasUserEditedRef.current) {
      sessionEndedRef.current = true;
      void clearActiveWorkoutCheckpoint();
      navigation.goBack();
      return;
    }

    showAlert({
      title: t("lifting.leaveSessionTitle"),
      message: t("lifting.leaveSessionMessage"),
      icon: "warning",
      buttons: [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("lifting.leaveSessionConfirm"),
          style: "destructive",
          onPress: () => {
            sessionEndedRef.current = true;
            void clearActiveWorkoutCheckpoint();
            navigation.goBack();
          },
        },
      ],
    });
  }

  function buildLiveWorkoutSnapshot(): LiftingWorkout {
    return {
      ...workout,
      deloadState: activeDeloadState,
      exercises: exercises.map((ex) => serializeDraftExercise(ex, weightUnit)),
    };
  }

  function applyUpdatedWeightsToLiveExercises(updatedWorkout: LiftingWorkout) {
    hasUserEditedRef.current = true;
    setExercises((prev) =>
      prev.map((ex, exIdx) => {
        const updatedEx = updatedWorkout.exercises[exIdx];
        if (!updatedEx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, setIdx) => {
            const updatedSet = updatedEx.sets[setIdx];
            if (!updatedSet || s.resistanceType === "band") return s;
            return {
              ...s,
              weightText:
                updatedSet.weightLbs > 0
                  ? formatWeightValue(updatedSet.weightLbs, weightUnit, 1)
                  : "",
            };
          }),
        };
      })
    );
  }

  const deloadModalExercises = useMemo<DeloadSelectableExercise[]>(() => {
    const staleSet = new Set(staleExerciseIds);
    return exercises
      .filter((ex) =>
        isWeightedExercise(serializeDraftExercise(ex, weightUnit), false)
      )
      .map((ex) => ({
        id: ex.id,
        name: ex.name,
        isStale: staleSet.has(ex.id),
      }));
  }, [exercises, weightUnit, staleExerciseIds]);

  async function handleApplyDeload(
    percent: DeloadPercent,
    selectedIds?: string[]
  ) {
    const source =
      deloadModalMode === "staleness" ? "staleness_prompt" : "manual";
    setDeloadModalMode(null);
    const snapshot = buildLiveWorkoutSnapshot();
    const deloaded = await applyManualDeloadToWorkout(
      snapshot,
      percent,
      weightUnit,
      Date.now(),
      selectedIds,
      source
    );
    hasSteppedUpThisSessionRef.current = false;
    setActiveDeloadState(deloaded.deloadState);
    applyUpdatedWeightsToLiveExercises(deloaded);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function handleDismissDeloadModal() {
    const wasStaleness = deloadModalMode === "staleness";
    setDeloadModalMode(null);
    if (wasStaleness) {
      void dismissWorkoutDeloadPromptForToday(workout.id);
    }
  }

  async function handleStepUpDeload() {
    if (!activeDeloadState) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const snapshot = buildLiveWorkoutSnapshot();
    const stepped = computeStepUpWorkout(snapshot, weightUnit);
    await upsertLiftingWorkout(stepped);
    void logEvent("deload_step_up", {
      from_percent: activeDeloadState.currentStepPercent,
      to_percent: stepped.deloadState?.currentStepPercent ?? 100,
      unit: weightUnit,
    });
    hasSteppedUpThisSessionRef.current = true;
    setActiveDeloadState(stepped.deloadState);
    applyUpdatedWeightsToLiveExercises(stepped);
  }

  async function handleRestoreOriginalWeights() {
    if (!activeDeloadState) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const snapshot = buildLiveWorkoutSnapshot();
    const restored = restoreBaselineWeights(snapshot);
    await upsertLiftingWorkout(restored);
    void logEvent("deload_restored", {
      from_percent: activeDeloadState.currentStepPercent,
      deload_percent: activeDeloadState.deloadPercent,
    });
    setActiveDeloadState(restored.deloadState);
    applyUpdatedWeightsToLiveExercises(restored);
  }

  async function handleKeepCurrentWeights() {
    if (!activeDeloadState) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const snapshot = buildLiveWorkoutSnapshot();
    const kept = keepCurrentWeightsAndClearDeload(snapshot);
    setActiveDeloadState(undefined);
    await upsertLiftingWorkout(kept);
    void logEvent("deload_kept_current", {
      at_percent: activeDeloadState.currentStepPercent,
      deload_percent: activeDeloadState.deloadPercent,
    });
  }

  async function finalizeSession() {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const startedAt = startedAtRef.current;
      const completedAt = Date.now();
      const durationSeconds = Math.max(
        1,
        Math.round((completedAt - startedAt) / 1000)
      );

      let loggedSetCount = 0;
      const loggedExercises: LoggedLiftingExercise[] = exercises.map((ex) => {
        const serializedExercise = serializeDraftExercise(ex, weightUnit);
        const sets = serializedExercise.sets.map((serialized) => {
          const completed = serialized.reps > 0;
          if (completed) {
            loggedSetCount += 1;
          }
          return {
            ...serialized,
            completed,
          };
        });
        return {
          ...serializedExercise,
          sets,
        };
      });

      const { session } = await completeLiftingSession({
        workoutId: workout.id,
        workoutName: workout.name,
        routineId,
        routineSlotId,
        startedAt,
        completedAt,
        durationSeconds,
        exercises: loggedExercises,
      });

      let newlyUnlocked: Badge[] = [];
      let comebackUnlocked: Badge[] = [];
      let latestStats: UserStats | undefined;

      if (loggedSetCount > 0) {
        const completionResult = await recordLiftingWorkoutCompletion({
          durationSeconds,
          startedAt,
          completedAt,
          routineId,
          routineSlotId,
        });
        newlyUnlocked = completionResult.newlyUnlocked;
        latestStats = completionResult.stats;

        if (activeDeloadState) {
          const resolution = await resolveDeloadAfterSession(
            workout.id,
            loggedExercises,
            activeDeloadState,
            weightUnit,
            completedAt,
            hasSteppedUpThisSessionRef.current
          );
          if (resolution.recovered) {
            const recoveryResult = await recordDeloadRecovery();
            comebackUnlocked = recoveryResult.newlyUnlocked;
            latestStats = recoveryResult.stats;
            setActiveDeloadState(undefined);
          } else if (resolution.updatedWorkout?.deloadState) {
            setActiveDeloadState(resolution.updatedWorkout.deloadState);
          }
        }
      } else {
        latestStats = await getUserStats();
      }

      const deferred = consumeDeferredBadgeUnlocks();
      const mergedMap = new Map<string, Badge>();
      for (const b of [...deferred, ...newlyUnlocked, ...comebackUnlocked]) {
        if (!mergedMap.has(b.id)) {
          mergedMap.set(b.id, getLocalizedBadge(b));
        }
      }
      const mergedBadges = Array.from(mergedMap.values());

      setIsSessionActive(false);
      sessionEndedRef.current = true;
      await clearActiveWorkoutCheckpoint();

      void logEvent("lifting_session_completed", {
        workout_id: workout.id,
        exercise_count: loggedExercises.length,
        completed_sets: loggedSetCount,
        total_volume_lbs: session.totalVolumeLbs,
        duration_seconds: durationSeconds,
        from_routine: Boolean(routineId),
      });

      onComplete?.(session);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      navigation.replace("Completion", {
        mode: "lifting",
        liftingSession: session,
        liftingWorkout: workout,
        unlockedBadges: mergedBadges,
        userStats: latestStats,
        routineId,
        routineSlotId,
      });
    } finally {
      setIsSaving(false);
    }
  }

  function handleFinishPress() {
    void finalizeSession();
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <ScreenHeader
        title={workout.name}
        subtitle={headerSubtitle}
        onBack={handleBackPress}
        rightAction={
          <TouchableOpacity
            testID="lifting-manual-deload-btn"
            accessibilityRole="button"
            accessibilityLabel={t("deload.manualButton")}
            activeOpacity={0.7}
            style={styles.deloadHeaderBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setDeloadModalMode("manual");
            }}
          >
            <Ionicons name="trending-down" size={16} color={Colors.primary} />
            <Text style={styles.deloadHeaderBtnText}>
              {t("deload.manualButton")}
            </Text>
          </TouchableOpacity>
        }
      />

      <View
        testID="lifting-session-scroll-container"
        style={styles.scrollContainer}
      >
        <ScrollView
          testID="lifting-session-scroll-view"
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Spacing.md },
          ]}
          onScroll={scrollShadow.onScroll}
          onContentSizeChange={scrollShadow.onContentSizeChange}
          onLayout={scrollShadow.onLayout}
          scrollEventThrottle={16}
        >
          {activeDeloadState && (
            <View testID="deload-comeback-banner" style={styles.deloadBanner}>
              <View style={styles.deloadBannerHeader}>
                <Ionicons
                  name="shield-checkmark"
                  size={20}
                  color={Colors.primary}
                />
                <Text style={styles.deloadBannerTitle}>
                  {t("deload.bannerTitle", {
                    percent: activeDeloadState.currentStepPercent,
                  })}
                </Text>
              </View>
              <Text style={styles.deloadBannerSubtitle}>
                {activeDeloadState.currentStepPercent < 100
                  ? t("deload.bannerStepSuggestion", {
                      nextPercent: getNextStepPercent(activeDeloadState),
                    })
                  : t("deload.bannerAtBaseline")}
              </Text>
              <View style={styles.deloadBannerActions}>
                {activeDeloadState.currentStepPercent < 100 && (
                  <TouchableOpacity
                    testID="deload-step-up-btn"
                    accessibilityRole="button"
                    accessibilityLabel={t("deload.stepUpButton")}
                    activeOpacity={0.8}
                    style={styles.deloadPrimaryChip}
                    onPress={() => {
                      void handleStepUpDeload();
                    }}
                  >
                    <Text style={styles.deloadPrimaryChipText}>
                      {t("deload.stepUpButton")}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  testID="deload-restore-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("deload.restoreOriginalButton")}
                  activeOpacity={0.8}
                  style={styles.deloadSecondaryChip}
                  onPress={() => {
                    void handleRestoreOriginalWeights();
                  }}
                >
                  <Text style={styles.deloadSecondaryChipText}>
                    {t("deload.restoreOriginalButton")}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="deload-keep-current-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("deload.keepCurrentButton")}
                  activeOpacity={0.8}
                  style={styles.deloadNeutralChip}
                  onPress={() => {
                    void handleKeepCurrentWeights();
                  }}
                >
                  <Text style={styles.deloadNeutralChipText}>
                    {t("deload.keepCurrentButton")}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {exercises.map((exercise, exIndex) => {
            const exerciseSummary = formatExerciseSummary(
              exercise.sets,
              weightUnit
            );

            return (
              <View
                key={exercise.id}
                testID={`session-exercise-card-${exIndex}`}
                style={styles.card}
              >
                <TouchableOpacity
                  testID={`session-exercise-row-${exIndex}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${exercise.name}, ${exerciseSummary}`}
                  accessibilityHint={t("lifting.editExerciseHint")}
                  activeOpacity={0.7}
                  style={styles.cardRow}
                  hitSlop={{
                    top: Spacing.sm,
                    bottom: Spacing.sm,
                    left: Spacing.md,
                    right: Spacing.md,
                  }}
                  onPress={() => handleOpenExerciseSheet(exercise.id)}
                >
                  <View
                    testID={`session-exercise-text-${exIndex}`}
                    style={styles.cardTextGroup}
                  >
                    <Text style={styles.exerciseTitle} numberOfLines={1}>
                      {exercise.name}
                    </Text>
                    <Text
                      testID={`session-exercise-summary-${exIndex}`}
                      style={styles.summaryText}
                      numberOfLines={1}
                    >
                      {exerciseSummary}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
        <ScrollShadow
          edge="top"
          visible={scrollShadow.showTopShadow}
          testID="lifting-session-header-shadow"
        />
        <ScrollShadow
          edge="bottom"
          visible={scrollShadow.showBottomShadow}
          testID="lifting-session-footer-shadow"
        />
      </View>

      <View
        testID="lifting-session-footer"
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
      >
        <PrimaryButton
          testID="finish-lifting-workout-btn"
          title={t("lifting.finishWorkout")}
          disabled={isSaving}
          onPress={handleFinishPress}
        />
      </View>

      <ExerciseDetailsBottomSheet
        visible={selectedExercise !== null}
        mode="perform"
        exercise={selectedExercise}
        weightUnit={weightUnit}
        baselineWeightsLbs={
          selectedExercise
            ? activeDeloadState?.baselineWeightsLbs[selectedExercise.id]
            : undefined
        }
        onChange={handleExerciseDraftChange}
        onClose={() => setSelectedExerciseId(null)}
      />

      <DeloadPromptModal
        visible={deloadModalMode !== null}
        mode={deloadModalMode ?? "manual"}
        weightUnit={weightUnit}
        exercises={
          deloadModalExercises.length > 0 ? deloadModalExercises : undefined
        }
        onApply={(percent, selectedIds) => {
          void handleApplyDeload(percent, selectedIds);
        }}
        onDismiss={handleDismissDeloadModal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  flex: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
  },
  deloadHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: TOUCH_TARGET.icon,
    paddingHorizontal: Spacing.sm,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  deloadHeaderBtnText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  deloadBanner: {
    backgroundColor: Colors.surface.tintActive,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.md,
    ...SHADOWS.card,
  },
  deloadBannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  deloadBannerTitle: {
    flex: 1,
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primaryDark,
  },
  deloadBannerSubtitle: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.sm,
  },
  deloadBannerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  deloadPrimaryChip: {
    backgroundColor: Colors.primary,
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 36,
    justifyContent: "center",
  },
  deloadPrimaryChipText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  deloadSecondaryChip: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 36,
    justifyContent: "center",
  },
  deloadSecondaryChipText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  deloadNeutralChip: {
    backgroundColor: Colors.neutralAction.surface,
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 36,
    justifyContent: "center",
  },
  deloadNeutralChipText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.neutralAction.text,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  scrollContent: {
    paddingTop: Spacing.sm,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.sm,
    ...SHADOWS.card,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardTextGroup: {
    flex: 1,
    gap: Spacing.xxs,
  },
  exerciseTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    includeFontPadding: false,
  },
  summaryText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
    includeFontPadding: false,
  },
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
});
