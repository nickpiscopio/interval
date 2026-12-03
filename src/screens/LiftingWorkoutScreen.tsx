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
  DEFAULT_BAND_COLOR,
  DeloadState,
  LiftingSessionLog,
  LiftingWorkout,
  LoggedLiftingExercise,
  SetResistanceType,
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
import { WorkoutLayout } from "../services/preferencesService";
import { logEvent } from "../services/analyticsService";
import {
  formatWeight,
  formatWeightValue,
  toCanonicalLbs,
  WeightUnit,
} from "../utils/weightUnits";
import { buildBadgeShareMessage } from "../utils/timerSharing";
import BadgeMedal from "../components/BadgeMedal";
import { DeloadPromptModal } from "../components/DeloadPromptModal";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { SetResistanceRow } from "../components/SetResistanceRow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

interface ActiveSet {
  id: string;
  resistanceType: SetResistanceType;
  weightText: string;
  bandColor: BandColor;
  repsText: string;
}

interface ActiveExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes: string;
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
  return workout.exercises.map((ex) => {
    const legacyBandColor = ex.bandColor ?? DEFAULT_BAND_COLOR;
    return {
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.name,
      notes: ex.notes ?? "",
      sets:
        ex.sets.length > 0
          ? ex.sets.map((s) => {
              const isBand =
                s.resistanceType === "band" ||
                (!s.resistanceType && Boolean(ex.usedBand) && s.weightLbs === 0);
              return {
                id: s.id,
                resistanceType: isBand ? "band" : "weight",
                weightText:
                  !isBand && s.weightLbs > 0
                    ? formatWeightValue(s.weightLbs, unit, 1)
                    : "",
                bandColor: s.bandColor ?? legacyBandColor,
                repsText: s.reps > 0 ? String(s.reps) : "",
              };
            })
          : [
              {
                id: generateLiftingId("set"),
                resistanceType: "weight",
                weightText: "",
                bandColor: legacyBandColor,
                repsText: "10",
              },
            ],
    };
  });
}

function buildInitialExpandedMap(
  workout: LiftingWorkout,
  layout: WorkoutLayout
): Record<string, boolean> {
  if (layout !== "expanded") {
    return {};
  }
  const map: Record<string, boolean> = {};
  for (const ex of workout.exercises) {
    map[ex.id] = true;
  }
  return map;
}

function formatCompactExerciseSummary(
  sets: ActiveSet[],
  weightUnit: WeightUnit
): string {
  const parsed = sets.map((s) => ({
    resistanceType: s.resistanceType,
    bandColor: s.bandColor,
    reps: parseRepsInput(s.repsText),
    weightLbs:
      s.resistanceType === "band"
        ? 0
        : toCanonicalLbs(parseWeightInput(s.weightText), weightUnit),
  }));

  const count = parsed.length;
  const setsLabel =
    count === 1
      ? t("lifting.compactSetSingular")
      : t("lifting.compactSetsCount", { count });

  if (count === 0) {
    return setsLabel;
  }

  const allWeight = parsed.every((s) => s.resistanceType === "weight");
  const allBand = parsed.every((s) => s.resistanceType === "band");
  const sameReps = parsed.every((s) => s.reps === parsed[0].reps);

  if (allWeight && sameReps) {
    const sameWeight = parsed.every(
      (s) => Math.abs(s.weightLbs - parsed[0].weightLbs) < 0.01
    );
    if (sameWeight) {
      const weightLabel =
        parsed[0].weightLbs > 0
          ? formatWeight(parsed[0].weightLbs, weightUnit, 1)
          : t("lifting.bodyweightLabel");
      return `${count} × ${parsed[0].reps} • ${weightLabel}`;
    }
  }

  if (allBand && sameReps) {
    const sameColor = parsed.every((s) => s.bandColor === parsed[0].bandColor);
    if (sameColor) {
      const colorName = t(`lifting.bandColors.${parsed[0].bandColor}`);
      return `${count} × ${parsed[0].reps} • ${t("lifting.bandSummary", {
        color: colorName,
      })}`;
    }
  }

  const weightedSets = parsed.filter((s) => s.resistanceType === "weight");
  const positiveWeights = weightedSets
    .filter((s) => s.weightLbs > 0)
    .map((s) => s.weightLbs);

  let weightPart: string | null = null;
  if (positiveWeights.length > 0) {
    const minW = Math.min(...positiveWeights);
    const maxW = Math.max(...positiveWeights);
    weightPart =
      Math.abs(minW - maxW) < 0.01
        ? formatWeight(minW, weightUnit, 1)
        : `${formatWeightValue(minW, weightUnit, 1)}–${formatWeight(
            maxW,
            weightUnit,
            1
          )}`;
  } else if (weightedSets.length > 0) {
    weightPart = t("lifting.bodyweightLabel");
  }

  const bandSets = parsed.filter((s) => s.resistanceType === "band");
  let bandPart: string | null = null;
  if (bandSets.length > 0) {
    const uniqueColors: BandColor[] = [];
    for (const s of bandSets) {
      if (!uniqueColors.includes(s.bandColor)) {
        uniqueColors.push(s.bandColor);
      }
    }
    if (uniqueColors.length === 1) {
      const colorName = t(`lifting.bandColors.${uniqueColors[0]}`);
      bandPart = t("lifting.bandSummary", { color: colorName });
    } else {
      bandPart = t("lifting.bandsSummary");
    }
  }

  if (weightPart && bandPart) {
    return `${setsLabel} • ${weightPart} + ${bandPart}`;
  }
  if (weightPart) {
    return `${setsLabel} • ${weightPart}`;
  }
  if (bandPart) {
    return `${setsLabel} • ${bandPart}`;
  }
  return setsLabel;
}

function formatClockTime(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatElapsedDuration(durationSeconds: number): string {
  const safeSeconds = Math.max(1, Math.round(durationSeconds));
  if (safeSeconds < 60) {
    return t("lifting.durationSecondsShort", { seconds: safeSeconds });
  }
  if (safeSeconds < 3600) {
    return t("lifting.durationMinutesShort", {
      minutes: Math.round(safeSeconds / 60),
    });
  }
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.round((safeSeconds % 3600) / 60);
  return t("lifting.durationHoursMinutesShort", { hours, minutes });
}

export default function LiftingWorkoutScreen({
  route,
  navigation,
}: RootStackScreenProps<"LiftingWorkout">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { weightUnit, workoutLayout } = usePreferences();

  const { workout, routineId, routineSlotId, onComplete } = route.params;

  const [isSessionActive, setIsSessionActive] = useState(true);
  useWorkoutSessionGuard(isSessionActive);

  const startedAtRef = useRef<number>(Date.now());
  const [exercises, setExercises] = useState<ActiveExercise[]>(() =>
    buildInitialActiveExercises(workout, weightUnit)
  );
  const [expandedExerciseIds, setExpandedExerciseIds] = useState<
    Record<string, boolean>
  >(() => buildInitialExpandedMap(workout, workoutLayout));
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

  useEffect(() => {
    void logEvent("lifting_session_started", {
      is_ai_generated: Boolean(workout.isAiGenerated),
      exercise_count: workout.exercises.length,
      total_sets: workout.exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
      from_routine: Boolean(routineId),
      layout: workoutLayout,
    });
    // Emit once per mounted session with initial workout & layout snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync displayed weights if weightUnit hydrates asynchronously before user edits
  const hydratedUnitRef = useRef<WeightUnit>(weightUnit);
  const hasUserEditedRef = useRef(false);
  useEffect(() => {
    if (!hasUserEditedRef.current && hydratedUnitRef.current !== weightUnit) {
      hydratedUnitRef.current = weightUnit;
      setExercises(buildInitialActiveExercises(workout, weightUnit));
    }
  }, [workout, weightUnit]);

  // Sync accordion expanded state if workoutLayout hydrates asynchronously before user toggles
  const hasToggledAccordionRef = useRef(false);
  useEffect(() => {
    if (!hasToggledAccordionRef.current) {
      setExpandedExerciseIds(buildInitialExpandedMap(workout, workoutLayout));
    }
  }, [workout, workoutLayout]);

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

  function updateExercise(
    exIndex: number,
    updater: (ex: ActiveExercise) => ActiveExercise
  ) {
    hasUserEditedRef.current = true;
    setExercises((prev) =>
      prev.map((ex, idx) => (idx === exIndex ? updater(ex) : ex))
    );
  }

  function handleToggleExerciseExpanded(exerciseId: string) {
    hasToggledAccordionRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExpandedExerciseIds((prev) => ({
      ...prev,
      [exerciseId]: !prev[exerciseId],
    }));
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

  function handleToggleSetResistanceType(exIndex: number, setIndex: number) {
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: ex.sets.map((s, idx) => {
        if (idx !== setIndex) return s;
        const nextType: SetResistanceType =
          s.resistanceType === "band" ? "weight" : "band";
        return {
          ...s,
          resistanceType: nextType,
          weightText: nextType === "band" ? "" : s.weightText,
        };
      }),
    }));
  }

  function handleSelectSetBandColor(
    exIndex: number,
    setIndex: number,
    color: BandColor
  ) {
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: ex.sets.map((s, idx) =>
        idx === setIndex ? { ...s, bandColor: color } : s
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
            resistanceType: lastSet?.resistanceType ?? "weight",
            weightText:
              lastSet?.resistanceType === "band"
                ? ""
                : (lastSet?.weightText ?? ""),
            bandColor: lastSet?.bandColor ?? DEFAULT_BAND_COLOR,
            repsText: lastSet?.repsText ?? "10",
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
    if (completedSession || !hasUserEditedRef.current) {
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
      exercises: exercises.map((ex) => {
        const sets = ex.sets.map((s) =>
          s.resistanceType === "band"
            ? {
                id: s.id,
                reps: parseRepsInput(s.repsText),
                weightLbs: 0,
                resistanceType: "band" as const,
                bandColor: s.bandColor,
              }
            : {
                id: s.id,
                reps: parseRepsInput(s.repsText),
                weightLbs: toCanonicalLbs(
                  parseWeightInput(s.weightText),
                  weightUnit
                ),
                resistanceType: "weight" as const,
              }
        );
        const firstBandSet = sets.find((s) => s.resistanceType === "band");
        return {
          id: ex.id,
          exerciseId: ex.exerciseId,
          name: ex.name,
          notes: ex.notes.trim() || undefined,
          usedBand: Boolean(firstBandSet),
          bandColor: firstBandSet?.bandColor,
          sets,
        };
      }),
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
        const sets = ex.sets.map((s) => {
          const reps = parseRepsInput(s.repsText);
          const completed = reps > 0;
          if (completed) {
            loggedSetCount += 1;
          }
          if (s.resistanceType === "band") {
            return {
              id: s.id,
              weightLbs: 0,
              reps,
              resistanceType: "band" as const,
              bandColor: s.bandColor,
              completed,
            };
          }
          return {
            id: s.id,
            weightLbs: toCanonicalLbs(
              parseWeightInput(s.weightText),
              weightUnit
            ),
            reps,
            resistanceType: "weight" as const,
            completed,
          };
        });
        const firstBandSet = sets.find((s) => s.resistanceType === "band");
        return {
          id: ex.id,
          exerciseId: ex.exerciseId,
          name: ex.name,
          notes: ex.notes.trim() || undefined,
          usedBand: Boolean(firstBandSet),
          bandColor: firstBandSet?.bandColor,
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

      if (loggedSetCount > 0) {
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
        completed_sets: loggedSetCount,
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
    void finalizeSession();
  }

  if (completedSession) {
    const completedSetsCount = completedSession.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
      0
    );
    const sessionStartedAt =
      completedSession.startedAt ??
      completedSession.completedAt - completedSession.durationSeconds * 1000;
    const timeRangeSummary = t("lifting.sessionTimeSummary", {
      start: formatClockTime(sessionStartedAt),
      end: formatClockTime(completedSession.completedAt),
      duration: formatElapsedDuration(completedSession.durationSeconds),
    });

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

          <Text accessibilityRole="header" style={styles.completionTitle}>
            {t("lifting.completedTitle")}
          </Text>
          <Text style={styles.completionSubtitle}>
            {t("lifting.completedSubtitle")}
          </Text>

          <View style={styles.timeRangePill}>
            <Ionicons
              name="time-outline"
              size={16}
              color={Colors.textScale.secondary}
            />
            <Text
              testID="lifting-completion-time-summary"
              style={styles.timeRangeText}
            >
              {timeRangeSummary}
            </Text>
          </View>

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
              <Text style={styles.statValue}>{completedSetsCount}</Text>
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
                    accessibilityLabel={badge.name}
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

          <PrimaryButton
            testID="lifting-completion-done-btn"
            title={t("lifting.doneButton")}
            style={styles.completionDoneWrap}
            onPress={() => navigation.goBack()}
          />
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

                <Text accessibilityRole="header" style={styles.modalBadgeName}>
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

                <PrimaryButton
                  testID="lifting-badge-modal-share-btn"
                  title={t("completion.shareBadge")}
                  icon={<Ionicons name="share-social" size={20} color={Colors.white} />}
                  onPress={() => {
                    void handleShareBadge(activeModalBadge);
                  }}
                  style={styles.modalShareBtnWrap}
                />

                <TouchableOpacity
                  testID="lifting-badge-modal-close-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.ok")}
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
              setShowManualDeloadModal(true);
            }}
          >
            <Ionicons name="trending-down" size={16} color={Colors.primary} />
            <Text style={styles.deloadHeaderBtnText}>
              {t("deload.manualButton")}
            </Text>
          </TouchableOpacity>
        }
      />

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
            const isExpanded = Boolean(expandedExerciseIds[exercise.id]);
            const compactSummary = formatCompactExerciseSummary(
              exercise.sets,
              weightUnit
            );

            return (
              <View
                key={exercise.id}
                testID={`session-exercise-card-${exIndex}`}
                style={[styles.card, !isExpanded && styles.cardCompact]}
              >
                <TouchableOpacity
                  testID={`session-exercise-row-${exIndex}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${exercise.name}, ${compactSummary}`}
                  accessibilityHint={
                    isExpanded
                      ? t("lifting.collapseExerciseHint")
                      : t("lifting.expandExerciseHint")
                  }
                  accessibilityState={{ expanded: isExpanded }}
                  activeOpacity={0.7}
                  style={styles.accordionHeader}
                  onPress={() => handleToggleExerciseExpanded(exercise.id)}
                >
                  <View style={styles.accordionHeaderText}>
                    <Text style={styles.exerciseTitle} numberOfLines={1}>
                      {exercise.name}
                    </Text>
                    <Text
                      testID={`session-exercise-summary-${exIndex}`}
                      style={styles.compactSummaryText}
                      numberOfLines={1}
                    >
                      {compactSummary}
                    </Text>
                  </View>
                  <Ionicons
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    size={20}
                    color={Colors.textScale.secondary}
                  />
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.accordionBody}>
                    {/* Set Header */}
                    <View style={styles.setHeaderRow}>
                      <Text style={[styles.setHeaderText, styles.setColIndex]}>
                        {t("lifting.setHeader")}
                      </Text>
                      <View style={styles.setColModeSpacer} />
                      <Text style={[styles.setHeaderText, styles.setColWeight]}>
                        {t("lifting.weightHeader", { unit: weightUnit })}
                      </Text>
                      <Text style={[styles.setHeaderText, styles.setColReps]}>
                        {t("lifting.repsHeader")}
                      </Text>
                      <View style={styles.setColActionSpacer} />
                    </View>

                    {exercise.sets.map((set, setIndex) => {
                      const baselineWeightLbs =
                        activeDeloadState?.baselineWeightsLbs[exercise.id]?.[
                          setIndex
                        ];
                      const showBaselineHint =
                        set.resistanceType !== "band" &&
                        typeof baselineWeightLbs === "number" &&
                        baselineWeightLbs > 0;

                      return (
                        <View key={set.id} style={styles.setRowWrapper}>
                          <SetResistanceRow
                            setNumber={setIndex + 1}
                            resistanceType={set.resistanceType}
                            weightText={set.weightText}
                            bandColor={set.bandColor}
                            repsText={set.repsText}
                            weightUnit={weightUnit}
                            canRemove={exercise.sets.length > 1}
                            onToggleResistanceType={() =>
                              handleToggleSetResistanceType(exIndex, setIndex)
                            }
                            onChangeWeight={(text) =>
                              handleUpdateSetField(
                                exIndex,
                                setIndex,
                                "weightText",
                                text
                              )
                            }
                            onSelectBandColor={(color) =>
                              handleSelectSetBandColor(exIndex, setIndex, color)
                            }
                            onChangeReps={(text) =>
                              handleUpdateSetField(
                                exIndex,
                                setIndex,
                                "repsText",
                                text
                              )
                            }
                            onRemove={() => handleRemoveSet(exIndex, setIndex)}
                            weightInputTestID={`session-weight-input-${exIndex}-${setIndex}`}
                            repsInputTestID={`session-reps-input-${exIndex}-${setIndex}`}
                            modeToggleTestID={`session-resistance-toggle-${exIndex}-${setIndex}`}
                            bandPillTestID={`session-band-pill-${exIndex}-${setIndex}`}
                            bandPickerTestID={`session-band-picker-${exIndex}-${setIndex}`}
                            bandColorTestIDPrefix={`session-band-color-${exIndex}-${setIndex}`}
                            removeButtonTestID={`session-remove-set-${exIndex}-${setIndex}`}
                          />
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
                      accessibilityRole="button"
                      accessibilityLabel={t("lifting.addSet")}
                      style={styles.addSetBtn}
                      onPress={() => handleAddSet(exIndex)}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={18}
                        color={Colors.primary}
                      />
                      <Text style={styles.addSetText}>
                        {t("lifting.addSet")}
                      </Text>
                    </TouchableOpacity>

                    {/* Live Exercise Notes */}
                    <View style={styles.notesBlock}>
                      <Text style={styles.inputLabel}>
                        {t("lifting.notesLabel")}
                      </Text>
                      <TextInput
                        testID={`session-notes-input-${exIndex}`}
                        accessibilityLabel={t("lifting.notesLabel")}
                        style={styles.notesInput}
                        placeholder={t("lifting.notesPlaceholder")}
                        placeholderTextColor={Colors.textScale.muted}
                        multiline
                        value={exercise.notes}
                        onChangeText={(text) =>
                          updateExercise(exIndex, (ex) => ({
                            ...ex,
                            notes: text,
                          }))
                        }
                      />
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>

        <View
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
  scrollContent: {
    paddingTop: Spacing.sm,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.sm,
    ...SHADOWS.card,
  },
  cardCompact: {
    paddingVertical: Spacing.sm,
  },
  accordionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: TOUCH_TARGET.min,
    gap: Spacing.sm,
  },
  accordionHeaderText: {
    flex: 1,
    gap: 2,
  },
  exerciseTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  compactSummaryText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
  },
  accordionBody: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderDefault,
  },
  setHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  setHeaderText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
  setColIndex: {
    width: 24,
  },
  setColModeSpacer: {
    width: 38,
  },
  setColWeight: {
    flex: 1.25,
  },
  setColReps: {
    flex: 0.85,
  },
  setColActionSpacer: {
    width: 32,
  },
  setRowWrapper: {
    marginBottom: Spacing.xs,
  },
  baselineHintText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
    marginLeft: 66,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.xs,
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    minHeight: TOUCH_TARGET.icon,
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
    marginBottom: Spacing.xs,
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
    marginBottom: Spacing.md,
  },
  timeRangePill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
    ...SHADOWS.card,
  },
  timeRangeText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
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
  completionDoneWrap: {
    width: "100%",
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
  modalShareBtnWrap: {
    width: "100%",
    marginBottom: Spacing.sm,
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
