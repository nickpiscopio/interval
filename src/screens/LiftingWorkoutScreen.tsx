import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import {
  BandColor,
  DeloadState,
  LiftingSessionLog,
  LiftingWorkout,
  LoggedLiftingExercise,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { Badge } from "../model/Badge";
import { getLocalizedBadge } from "../constants/badges";
import {
  completeLiftingSession,
  upsertLiftingWorkout,
} from "../services/liftingService";
import {
  recordDeloadRecovery,
  recordLiftingWorkoutCompletion,
  recordShare,
} from "../services/badgeService";
import {
  DeloadPercent,
  applyManualDeloadToWorkout,
  computeStepUpWorkout,
  getNextStepPercent,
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
  formatWeight,
  formatWeightValue,
  toCanonicalLbs,
  WeightUnit,
} from "../utils/weightUnits";
import { buildBadgeShareMessage } from "../utils/timerSharing";
import BadgeMedal from "../components/BadgeMedal";
import { BandColorPicker } from "../components/BandColorPicker";
import { DeloadPromptModal } from "../components/DeloadPromptModal";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

interface ActiveSet {
  id: string;
  weightText: string;
  repsText: string;
  completed: boolean;
}

interface ActiveExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes: string;
  usedBand: boolean;
  bandColor: BandColor;
  sets: ActiveSet[];
}

function parseWeightInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function parseRepsInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, "");
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function buildInitialActiveExercises(
  workout: LiftingWorkout,
  unit: WeightUnit
): ActiveExercise[] {
  return workout.exercises.map((ex) => ({
    id: ex.id,
    exerciseId: ex.exerciseId,
    name: ex.name,
    notes: ex.notes ?? "",
    usedBand: Boolean(ex.usedBand),
    bandColor: ex.bandColor ?? "red",
    sets:
      ex.sets.length > 0
        ? ex.sets.map((s) => ({
            id: s.id,
            weightText:
              s.weightLbs > 0 ? formatWeightValue(s.weightLbs, unit, 1) : "",
            repsText: s.reps > 0 ? String(s.reps) : "",
            completed: false,
          }))
        : [
            {
              id: generateLiftingId("set"),
              weightText: "",
              repsText: "10",
              completed: false,
            },
          ],
  }));
}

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

  const startedAtRef = useRef<number>(Date.now());
  const [exercises, setExercises] = useState<ActiveExercise[]>(() =>
    buildInitialActiveExercises(workout, weightUnit)
  );
  const [completedSession, setCompletedSession] =
    useState<LiftingSessionLog | null>(null);
  const [unlockedBadges, setUnlockedBadges] = useState<Badge[]>([]);
  const [activeModalBadge, setActiveModalBadge] = useState<Badge | null>(null);
  const [currentStreak, setCurrentStreak] = useState<number | undefined>(
    undefined
  );
  const [isSaving, setIsSaving] = useState(false);
  const [activeDeloadState, setActiveDeloadState] = useState<
    DeloadState | undefined
  >(workout.deloadState);
  const [showManualDeloadModal, setShowManualDeloadModal] = useState(false);
  const hasSteppedUpThisSessionRef = useRef(false);

  // Sync displayed weights if weightUnit hydrates asynchronously before user edits
  const hydratedUnitRef = useRef<WeightUnit>(weightUnit);
  const hasUserEditedRef = useRef(false);
  useEffect(() => {
    if (!hasUserEditedRef.current && hydratedUnitRef.current !== weightUnit) {
      hydratedUnitRef.current = weightUnit;
      setExercises(buildInitialActiveExercises(workout, weightUnit));
    }
  }, [workout, weightUnit]);

  const { completedSetCount, totalSetCount } = useMemo(() => {
    let completed = 0;
    let total = 0;
    for (const ex of exercises) {
      for (const s of ex.sets) {
        total += 1;
        if (s.completed) completed += 1;
      }
    }
    return { completedSetCount: completed, totalSetCount: total };
  }, [exercises]);

  function updateExercise(
    exIndex: number,
    updater: (ex: ActiveExercise) => ActiveExercise
  ) {
    hasUserEditedRef.current = true;
    setExercises((prev) =>
      prev.map((ex, idx) => (idx === exIndex ? updater(ex) : ex))
    );
  }

  function handleUpdateSetField(
    exIndex: number,
    setIndex: number,
    field: "weightText" | "repsText",
    value: string
  ) {
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: ex.sets.map((s, idx) =>
        idx === setIndex ? { ...s, [field]: value } : s
      ),
    }));
  }

  function handleToggleSetComplete(exIndex: number, setIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: ex.sets.map((s, idx) =>
        idx === setIndex ? { ...s, completed: !s.completed } : s
      ),
    }));
  }

  function handleAddSet(exIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateExercise(exIndex, (ex) => {
      const lastSet = ex.sets[ex.sets.length - 1];
      return {
        ...ex,
        sets: [
          ...ex.sets,
          {
            id: generateLiftingId("set"),
            weightText: lastSet?.weightText ?? "",
            repsText: lastSet?.repsText ?? "10",
            completed: false,
          },
        ],
      };
    });
  }

  function handleRemoveSet(exIndex: number, setIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateExercise(exIndex, (ex) => {
      if (ex.sets.length <= 1) return ex;
      return {
        ...ex,
        sets: ex.sets.filter((_, idx) => idx !== setIndex),
      };
    });
  }

  function handleBackPress() {
    if (completedSession || completedSetCount === 0) {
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
          onPress: () => navigation.goBack(),
        },
      ],
    });
  }

  function buildLiveWorkoutSnapshot(): LiftingWorkout {
    return {
      ...workout,
      deloadState: activeDeloadState,
      exercises: exercises.map((ex) => ({
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.name,
        notes: ex.notes.trim() || undefined,
        usedBand: ex.usedBand,
        bandColor: ex.usedBand ? ex.bandColor : undefined,
        sets: ex.sets.map((s) => ({
          id: s.id,
          reps: parseRepsInput(s.repsText),
          weightLbs: toCanonicalLbs(parseWeightInput(s.weightText), weightUnit),
        })),
      })),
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
            if (!updatedSet) return s;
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

  async function handleApplyManualDeload(percent: DeloadPercent) {
    setShowManualDeloadModal(false);
    const snapshot = buildLiveWorkoutSnapshot();
    const deloaded = await applyManualDeloadToWorkout(
      snapshot,
      percent,
      weightUnit
    );
    hasSteppedUpThisSessionRef.current = false;
    setActiveDeloadState(deloaded.deloadState);
    applyUpdatedWeightsToLiveExercises(deloaded);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  async function handleStepUpDeload() {
    if (!activeDeloadState) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const snapshot = buildLiveWorkoutSnapshot();
    const stepped = computeStepUpWorkout(snapshot, weightUnit);
    await upsertLiftingWorkout(stepped);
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
  }

  async function finalizeSession() {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const completedAt = Date.now();
      const durationSeconds = Math.max(
        1,
        Math.round((completedAt - startedAtRef.current) / 1000)
      );

      const loggedExercises: LoggedLiftingExercise[] = exercises.map((ex) => ({
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.name,
        notes: ex.notes.trim() || undefined,
        usedBand: ex.usedBand,
        bandColor: ex.usedBand ? ex.bandColor : undefined,
        sets: ex.sets.map((s) => ({
          id: s.id,
          weightLbs: toCanonicalLbs(parseWeightInput(s.weightText), weightUnit),
          reps: parseRepsInput(s.repsText),
          completed: s.completed,
        })),
      }));

      const { session } = await completeLiftingSession({
        workoutId: workout.id,
        workoutName: workout.name,
        routineId,
        routineSlotId,
        completedAt,
        durationSeconds,
        exercises: loggedExercises,
      });

      let newlyUnlocked: Badge[] = [];
      let comebackUnlocked: Badge[] = [];

      if (completedSetCount > 0) {
        const completionResult = await recordLiftingWorkoutCompletion({
          durationSeconds,
          completedAt,
        });
        newlyUnlocked = completionResult.newlyUnlocked;
        setCurrentStreak(completionResult.stats.currentStreak);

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
            setActiveDeloadState(undefined);
          } else if (resolution.updatedWorkout?.deloadState) {
            setActiveDeloadState(resolution.updatedWorkout.deloadState);
          }
        }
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
      setUnlockedBadges(mergedBadges);
      if (mergedBadges.length > 0) {
        setActiveModalBadge(mergedBadges[0]);
      }
      setCompletedSession(session);

      void logEvent("lifting_session_completed", {
        workout_id: workout.id,
        exercise_count: loggedExercises.length,
        completed_sets: completedSetCount,
        total_volume_lbs: session.totalVolumeLbs,
        duration_seconds: durationSeconds,
        from_routine: Boolean(routineId),
      });

      onComplete?.(session);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleShareBadge(badge: Badge) {
    try {
      const message = buildBadgeShareMessage({
        name: badge.name,
        description: badge.description,
        currentStreak,
      });

      const result = await Share.share({
        message,
        title: badge.name,
      });

      if (result.action === Share.sharedAction) {
        void logEvent("badge_shared", {
          badge_id: badge.id,
          category: badge.category,
        });
        const { newlyUnlocked, stats } = await recordShare(
          result.activityType,
          {
            suppressImmediateAlert: true,
          }
        );
        setCurrentStreak(stats.currentStreak);
        if (newlyUnlocked.length > 0) {
          const localizedList = newlyUnlocked.map(getLocalizedBadge);
          setUnlockedBadges((prev) => {
            const seen = new Set(prev.map((b) => b.id));
            const next = [...prev];
            for (const item of localizedList) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                next.push(item);
              }
            }
            return next;
          });
          setActiveModalBadge(localizedList[0]);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    } catch {
      // Ignore share cancellation or platform errors
    }
  }

  function handleFinishPress() {
    if (completedSetCount === 0) {
      showAlert({
        title: t("lifting.noCompletedSetsTitle"),
        message: t("lifting.noCompletedSetsMessage"),
        icon: "info",
        buttons: [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("lifting.finishAnyway"),
            onPress: () => {
              void finalizeSession();
            },
          },
        ],
      });
      return;
    }

    void finalizeSession();
  }

  if (completedSession) {
    return (
      <View style={styles.screen}>
        <StatusBar style="dark" />
        <ScrollView
          contentContainerStyle={[
            styles.completionScroll,
            {
              paddingTop: Math.max(insets.top, 24) + Spacing.lg,
              paddingBottom: Math.max(insets.bottom, Spacing.md) + Spacing.xl,
            },
          ]}
        >
          <View style={styles.completionIconCircle}>
            <Ionicons name="checkmark-sharp" size={40} color={Colors.white} />
          </View>

          <Text style={styles.completionTitle}>
            {t("lifting.completedTitle")}
          </Text>
          <Text style={styles.completionSubtitle}>
            {t("lifting.completedSubtitle")}
          </Text>

          <View style={styles.statsCard}>
            <View style={styles.statColumn}>
              <Text style={styles.statValue}>
                {formatWeight(completedSession.totalVolumeLbs, weightUnit, 0)}
              </Text>
              <Text style={styles.statLabel}>
                {t("lifting.totalVolumeLabel")}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statColumn}>
              <Text style={styles.statValue}>{completedSetCount}</Text>
              <Text style={styles.statLabel}>
                {t("lifting.completedSetsLabel")}
              </Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statColumn}>
              <Text style={styles.statValue}>
                {completedSession.exercises.length}
              </Text>
              <Text style={styles.statLabel}>
                {t("lifting.exercisesLoggedLabel")}
              </Text>
            </View>
          </View>

          {unlockedBadges.length > 0 && (
            <View style={styles.badgesCard} testID="lifting-unlocked-badges">
              <Text style={styles.badgesHeading}>
                {t("lifting.newlyUnlockedTitle")}
              </Text>
              <View style={styles.badgesList}>
                {unlockedBadges.map((badge) => (
                  <TouchableOpacity
                    key={badge.id}
                    testID={`lifting-unlocked-badge-${badge.id}`}
                    accessibilityRole="button"
                    activeOpacity={0.8}
                    style={styles.badgeItem}
                    onPress={() => {
                      void logEvent("completion_badge_inspected", {
                        badge_id: badge.id,
                        category: badge.category,
                      });
                      setActiveModalBadge(badge);
                    }}
                  >
                    <BadgeMedal badge={badge} size={56} locked={false} />
                    <View style={styles.badgeMeta}>
                      <Text style={styles.badgeName}>{badge.name}</Text>
                      <Text style={styles.badgeTagline}>{badge.tagline}</Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={Colors.textScale.muted}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <Pressable
            testID="lifting-completion-done-btn"
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
              },
            ]}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.primaryButtonText}>
              {t("lifting.doneButton")}
            </Text>
          </Pressable>
        </ScrollView>

        {activeModalBadge && (
          <Modal
            visible={Boolean(activeModalBadge)}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => setActiveModalBadge(null)}
          >
            <Pressable
              testID="lifting-badge-modal-overlay"
              style={[
                styles.modalOverlay,
                {
                  paddingTop: insets.top + Spacing.lg,
                  paddingBottom: insets.bottom + Spacing.lg,
                  paddingLeft: insets.left + Spacing.lg,
                  paddingRight: insets.right + Spacing.lg,
                },
              ]}
              onPress={() => setActiveModalBadge(null)}
            >
              <Pressable
                testID="lifting-badge-modal-content"
                style={styles.modalContent}
                onPress={(e) => e.stopPropagation()}
              >
                <View style={styles.modalBadgeHeaderPill}>
                  <Ionicons name="sparkles" size={14} color={Colors.primary} />
                  <Text style={styles.modalBadgeHeaderText}>
                    {t("completion.newAchievementUnlocked").toUpperCase()}
                  </Text>
                </View>

                <View style={styles.modalMedalWrap}>
                  <BadgeMedal
                    badge={activeModalBadge}
                    size={96}
                    locked={false}
                    testID={`lifting-modal-badge-medal-${activeModalBadge.id}`}
                  />
                </View>

                <Text style={styles.modalBadgeName}>
                  {activeModalBadge.name}
                </Text>
                <Text style={styles.modalBadgeTagline}>
                  {activeModalBadge.tagline}
                </Text>
                <Text
                  testID="lifting-badge-modal-desc"
                  style={styles.modalBadgeDesc}
                >
                  {activeModalBadge.description}
                </Text>

                <Pressable
                  testID="lifting-badge-modal-share-btn"
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.modalShareBtn,
                    {
                      backgroundColor: pressed
                        ? Colors.primaryDark
                        : Colors.primary,
                    },
                  ]}
                  onPress={() => {
                    void handleShareBadge(activeModalBadge);
                  }}
                >
                  <Ionicons name="share-social" size={20} color={Colors.white} />
                  <Text style={styles.modalShareText}>
                    {t("completion.shareBadge")}
                  </Text>
                </Pressable>

                <TouchableOpacity
                  testID="lifting-badge-modal-close-btn"
                  accessibilityRole="button"
                  style={styles.modalContinueBtn}
                  activeOpacity={0.8}
                  onPress={() => setActiveModalBadge(null)}
                >
                  <Text style={styles.modalContinueText}>{t("common.ok")}</Text>
                </TouchableOpacity>
              </Pressable>
            </Pressable>
          </Modal>
        )}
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
          onPress={handleBackPress}
          style={styles.backButton}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={Colors.textScale.primary}
          />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text
            style={styles.headerTitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {workout.name}
          </Text>
          <Text style={styles.headerProgress}>
            {t("lifting.sessionProgress", {
              completed: completedSetCount,
              total: totalSetCount,
            })}
          </Text>
        </View>
        <TouchableOpacity
          testID="lifting-manual-deload-btn"
          accessibilityRole="button"
          accessibilityLabel={t("deload.manualButton")}
          activeOpacity={0.7}
          style={styles.deloadHeaderBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowManualDeloadModal(true);
          }}
        >
          <Ionicons name="trending-down" size={16} color={Colors.primary} />
          <Text style={styles.deloadHeaderBtnText}>
            {t("deload.manualButton")}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) + 100 },
          ]}
          keyboardShouldPersistTaps="handled"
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

          {exercises.map((exercise, exIndex) => (
            <View
              key={exercise.id}
              testID={`session-exercise-card-${exIndex}`}
              style={styles.card}
            >
              <Text style={styles.exerciseTitle}>{exercise.name}</Text>

              {/* Set Header */}
              <View style={styles.setHeaderRow}>
                <Text style={[styles.setHeaderText, styles.setColIndex]}>
                  {t("lifting.setHeader")}
                </Text>
                <Text style={[styles.setHeaderText, styles.setColInput]}>
                  {t("lifting.weightHeader", { unit: weightUnit })}
                </Text>
                <Text style={[styles.setHeaderText, styles.setColInput]}>
                  {t("lifting.repsHeader")}
                </Text>
                <Text style={[styles.setHeaderText, styles.setColDone]}>
                  {t("lifting.doneHeader")}
                </Text>
              </View>

              {exercise.sets.map((set, setIndex) => {
                const baselineWeightLbs =
                  activeDeloadState?.baselineWeightsLbs[exercise.id]?.[
                    setIndex
                  ];
                const showBaselineHint =
                  typeof baselineWeightLbs === "number" &&
                  baselineWeightLbs > 0;

                return (
                  <View key={set.id} style={styles.setRowWrapper}>
                    <View
                      style={[
                        styles.setRow,
                        set.completed && styles.setRowCompleted,
                      ]}
                    >
                      <View style={styles.setColIndex}>
                        <Text style={styles.setNumber}>{setIndex + 1}</Text>
                      </View>

                      <TextInput
                        testID={`session-weight-input-${exIndex}-${setIndex}`}
                        style={[styles.setInput, styles.setColInput]}
                        keyboardType="decimal-pad"
                        placeholder="0"
                        placeholderTextColor={Colors.textScale.muted}
                        value={set.weightText}
                        onChangeText={(text) =>
                          handleUpdateSetField(
                            exIndex,
                            setIndex,
                            "weightText",
                            text
                          )
                        }
                      />

                      <TextInput
                        testID={`session-reps-input-${exIndex}-${setIndex}`}
                        style={[styles.setInput, styles.setColInput]}
                        keyboardType="number-pad"
                        placeholder="0"
                        placeholderTextColor={Colors.textScale.muted}
                        value={set.repsText}
                        onChangeText={(text) =>
                          handleUpdateSetField(
                            exIndex,
                            setIndex,
                            "repsText",
                            text
                          )
                        }
                      />

                      <View style={styles.setColDone}>
                        <TouchableOpacity
                          testID={`toggle-set-complete-${exIndex}-${setIndex}`}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: set.completed }}
                          style={[
                            styles.checkButton,
                            set.completed && styles.checkButtonCompleted,
                          ]}
                          onPress={() =>
                            handleToggleSetComplete(exIndex, setIndex)
                          }
                        >
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color={
                              set.completed
                                ? Colors.white
                                : Colors.textScale.muted
                            }
                          />
                        </TouchableOpacity>
                      </View>

                      {exercise.sets.length > 1 && (
                        <TouchableOpacity
                          testID={`session-remove-set-${exIndex}-${setIndex}`}
                          accessibilityLabel={t("lifting.removeSet")}
                          style={styles.removeSetBtn}
                          onPress={() => handleRemoveSet(exIndex, setIndex)}
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={18}
                            color={Colors.textScale.muted}
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                    {showBaselineHint && (
                      <Text
                        testID={`session-baseline-hint-${exIndex}-${setIndex}`}
                        style={styles.baselineHintText}
                      >
                        {t("deload.baselineHint", {
                          weight: formatWeight(
                            baselineWeightLbs,
                            weightUnit,
                            1
                          ),
                        })}
                      </Text>
                    )}
                  </View>
                );
              })}

              <TouchableOpacity
                testID={`session-add-set-${exIndex}`}
                style={styles.addSetBtn}
                onPress={() => handleAddSet(exIndex)}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={18}
                  color={Colors.primary}
                />
                <Text style={styles.addSetText}>{t("lifting.addSet")}</Text>
              </TouchableOpacity>

              {/* Live Exercise Notes */}
              <View style={styles.notesBlock}>
                <Text style={styles.inputLabel}>{t("lifting.notesLabel")}</Text>
                <TextInput
                  testID={`session-notes-input-${exIndex}`}
                  style={styles.notesInput}
                  placeholder={t("lifting.notesPlaceholder")}
                  placeholderTextColor={Colors.textScale.muted}
                  multiline
                  value={exercise.notes}
                  onChangeText={(text) =>
                    updateExercise(exIndex, (ex) => ({ ...ex, notes: text }))
                  }
                />
              </View>

              {/* Live Fitness Band Toggle & Colors */}
              <BandColorPicker
                usedBand={exercise.usedBand}
                bandColor={exercise.bandColor}
                onToggleBand={() =>
                  updateExercise(exIndex, (ex) => ({
                    ...ex,
                    usedBand: !ex.usedBand,
                  }))
                }
                onSelectColor={(color) =>
                  updateExercise(exIndex, (ex) => ({
                    ...ex,
                    bandColor: color,
                  }))
                }
                toggleTestID={`session-band-toggle-${exIndex}`}
                colorTestIDPrefix={`session-band-color-${exIndex}`}
              />
            </View>
          ))}
        </ScrollView>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) },
          ]}
        >
          <Pressable
            testID="finish-lifting-workout-btn"
            accessibilityRole="button"
            disabled={isSaving}
            style={({ pressed }) => [
              styles.primaryButton,
              {
                backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
              },
            ]}
            onPress={handleFinishPress}
          >
            <Text style={styles.primaryButtonText}>
              {t("lifting.finishWorkout")}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <DeloadPromptModal
        visible={showManualDeloadModal}
        mode="manual"
        weightUnit={weightUnit}
        onApply={(percent) => {
          void handleApplyManualDeload(percent);
        }}
        onDismiss={() => setShowManualDeloadModal(false)}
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
  headerCenter: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
  },
  headerProgress: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
  },
  deloadHeaderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: TOUCH_TARGET.icon,
    paddingHorizontal: Spacing.sm,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
  },
  deloadHeaderBtnText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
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
  },
  setRowWrapper: {
    marginBottom: Spacing.xs,
  },
  baselineHintText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
    marginLeft: 36,
    marginTop: 2,
  },
  scrollContent: {
    paddingTop: Spacing.sm,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.md,
    ...SHADOWS.card,
  },
  exerciseTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginBottom: Spacing.md,
  },
  setHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  setHeaderText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    borderRadius: RADIUS.sm,
    marginBottom: Spacing.xs,
  },
  setRowCompleted: {
    backgroundColor: Colors.surface.tintActive,
  },
  setColIndex: {
    width: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  setColInput: {
    flex: 1,
  },
  setColDone: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  setNumber: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
  },
  setInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.card,
    textAlign: "center",
    minHeight: 40,
  },
  checkButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface.card,
    alignItems: "center",
    justifyContent: "center",
  },
  checkButtonCompleted: {
    borderColor: Colors.accentDark,
    backgroundColor: Colors.accentDark,
  },
  removeSetBtn: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: Colors.surface.tintActive,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  addSetText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
  },
  notesBlock: {
    marginBottom: Spacing.md,
  },
  inputLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  notesInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.card,
    minHeight: TOUCH_TARGET.min,
    textAlignVertical: "top",
  },
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  primaryButton: {
    width: "100%",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    ...SHADOWS.card,
  },
  primaryButtonText: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
  },
  completionScroll: {
    paddingHorizontal: Spacing.screen,
    alignItems: "center",
  },
  completionIconCircle: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.accentDark,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
    ...SHADOWS.card,
  },
  completionTitle: {
    fontSize: FontSize["2xl"],
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  completionSubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textScale.secondary,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  statsCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...SHADOWS.card,
  },
  statColumn: {
    flex: 1,
    alignItems: "center",
  },
  statValue: {
    fontSize: FontSize.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  statLabel: {
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    marginTop: 2,
    textAlign: "center",
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: Colors.borderDefault,
  },
  badgesCard: {
    width: "100%",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    ...SHADOWS.card,
  },
  badgesHeading: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    marginBottom: Spacing.md,
  },
  badgesList: {
    gap: Spacing.md,
  },
  badgeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  badgeMeta: {
    flex: 1,
  },
  badgeName: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  badgeTagline: {
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.surface.overlay,
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
  },
  modalBadgeHeaderPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.surface.tintActive,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.sm,
    marginBottom: Spacing.md,
  },
  modalBadgeHeaderText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    letterSpacing: 1,
  },
  modalMedalWrap: {
    marginBottom: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBadgeName: {
    fontSize: FontSize.xl,
    lineHeight: FontSize.lineHeight.xl,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
  },
  modalBadgeTagline: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  modalBadgeDesc: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  modalShareBtn: {
    width: "100%",
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    minHeight: TOUCH_TARGET.min,
    marginBottom: Spacing.sm,
    ...SHADOWS.card,
  },
  modalShareText: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
  },
  modalContinueBtn: {
    width: "100%",
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.md,
    backgroundColor: Colors.neutralAction.surface,
  },
  modalContinueText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
});
