import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import {
  BandColor,
  DeloadState,
  LiftingWorkout,
  LoggedLiftingExercise,
  normalizeBandColors,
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
import {
  EditableLiftingSet,
  appendEditableSet,
  exerciseSetsToEditableSets,
  parseRepsInput,
  parseWeightInput,
  removeEditableSet,
  serializeEditableSet,
  serializeEditableSets,
  toggleEditableSetBandColor,
  toggleEditableSetResistanceType,
  updateEditableSetField,
} from "../utils/liftingSetHelpers";
import { DeloadPromptModal } from "../components/DeloadPromptModal";
import { KeyboardViewport } from "../components/KeyboardViewport";
import { KeyboardScrollTarget } from "../hooks/useKeyboardViewport";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import {
  SET_ROW_COL_ACTION_WIDTH,
  SET_ROW_COL_INDEX_WIDTH,
  SET_ROW_COL_MODE_WIDTH,
  SetResistanceRow,
} from "../components/SetResistanceRow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

interface ActiveExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes: string;
  sets: EditableLiftingSet[];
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
    sets: exerciseSetsToEditableSets(ex, unit),
  }));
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

function formatBandColorsSummary(colors: BandColor[]): string {
  const normalized = normalizeBandColors(colors);
  if (normalized.length === 1) {
    return t("lifting.bandSummary", {
      color: t(`lifting.bandColors.${normalized[0]}`),
    });
  }
  if (normalized.length === 2) {
    return `${t(`lifting.bandColors.${normalized[0]}`)} + ${t(
      `lifting.bandColors.${normalized[1]}`
    )}`;
  }
  return t("lifting.bandsCountSummary", { count: normalized.length });
}

function areBandColorArraysEqual(a: BandColor[], b: BandColor[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function formatCompactExerciseSummary(
  sets: EditableLiftingSet[],
  weightUnit: WeightUnit
): string {
  const parsed = sets.map((s) => ({
    resistanceType: s.resistanceType,
    bandColors: normalizeBandColors(s.bandColors),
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
    const sameBands = parsed.every((s) =>
      areBandColorArraysEqual(s.bandColors, parsed[0].bandColors)
    );
    if (sameBands) {
      return `${count} × ${parsed[0].reps} • ${formatBandColorsSummary(
        parsed[0].bandColors
      )}`;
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
    const allColors = bandSets.flatMap((s) => s.bandColors);
    const uniqueColors = normalizeBandColors(allColors);
    bandPart = formatBandColorsSummary(uniqueColors);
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

interface ExerciseAccordionCardProps {
  exIndex: number;
  exerciseName: string;
  compactSummary: string;
  isExpanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const ACCORDION_EXPAND_DURATION_MS = 220;
const ACCORDION_COLLAPSE_DURATION_MS = 180;

function ExerciseAccordionCard({
  exIndex,
  exerciseName,
  compactSummary,
  isExpanded,
  onToggle,
  children,
}: ExerciseAccordionCardProps) {
  const [isClosing, setIsClosing] = useState(false);
  const progress = useSharedValue(isExpanded ? 1 : 0);
  const measuredHeight = useSharedValue(0);
  const prevExpandedRef = useRef(isExpanded);

  useEffect(() => {
    const wasExpanded = prevExpandedRef.current;
    prevExpandedRef.current = isExpanded;
    if (wasExpanded === isExpanded) {
      return;
    }

    if (isExpanded) {
      setIsClosing(false);
      progress.value = withTiming(1, {
        duration: ACCORDION_EXPAND_DURATION_MS,
      });
    } else {
      setIsClosing(true);
      progress.value = withTiming(
        0,
        { duration: ACCORDION_COLLAPSE_DURATION_MS },
        (finished) => {
          if (finished) {
            runOnJS(setIsClosing)(false);
          }
        }
      );
    }
  }, [isExpanded, progress]);

  function handleHeaderPress() {
    if (isExpanded) {
      setIsClosing(true);
    }
    onToggle();
  }

  function handleBodyLayout(event: LayoutChangeEvent) {
    const nextHeight = event.nativeEvent.layout.height;
    if (nextHeight > 0 && isExpanded) {
      measuredHeight.value = nextHeight;
    }
  }

  const chevronAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${progress.value * 180}deg` }],
  }));

  const bodyAnimatedStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const h = measuredHeight.value;
    if (h > 0 && p < 1) {
      return {
        maxHeight: h * p,
        opacity: p,
        overflow: "hidden" as const,
        transform: [{ translateY: (1 - p) * -6 }],
      };
    }
    return {
      opacity: p,
      overflow: "visible" as const,
      transform: [{ translateY: (1 - p) * -6 }],
    };
  });

  const isBodyMounted = isExpanded || isClosing;

  return (
    <View
      testID={`session-exercise-card-${exIndex}`}
      style={[styles.card, !isExpanded && styles.cardCompact]}
    >
      <TouchableOpacity
        testID={`session-exercise-row-${exIndex}`}
        accessibilityRole="button"
        accessibilityLabel={`${exerciseName}, ${compactSummary}`}
        accessibilityHint={
          isExpanded
            ? t("lifting.collapseExerciseHint")
            : t("lifting.expandExerciseHint")
        }
        accessibilityState={{ expanded: isExpanded }}
        activeOpacity={0.7}
        style={styles.accordionHeader}
        onPress={handleHeaderPress}
      >
        <View style={styles.accordionHeaderText}>
          <Text style={styles.exerciseTitle} numberOfLines={1}>
            {exerciseName}
          </Text>
          <Text
            testID={`session-exercise-summary-${exIndex}`}
            style={styles.compactSummaryText}
            numberOfLines={1}
          >
            {compactSummary}
          </Text>
        </View>
        <Animated.View
          testID={`session-exercise-chevron-${exIndex}`}
          style={chevronAnimatedStyle}
        >
          <Ionicons
            name="chevron-down"
            size={20}
            color={Colors.textScale.secondary}
          />
        </Animated.View>
      </TouchableOpacity>

      {isBodyMounted && (
        <Animated.View
          testID={`session-exercise-body-${exIndex}`}
          style={[styles.accordionBody, bodyAnimatedStyle]}
          onLayout={handleBodyLayout}
        >
          {children}
        </Animated.View>
      )}
    </View>
  );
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

  const scrollShadow = useScrollShadow();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollOffsetRef = useRef(0);
  const scrollTargetRef = useRef<KeyboardScrollTarget>({
    scrollToOffset: ({ offset, animated = true }) => {
      scrollViewRef.current?.scrollTo({ y: Math.max(0, offset), animated });
    },
    getScrollOffset: () => scrollOffsetRef.current,
  });

  const startedAtRef = useRef<number>(Date.now());
  const [exercises, setExercises] = useState<ActiveExercise[]>(() =>
    buildInitialActiveExercises(workout, weightUnit)
  );
  const [expandedExerciseIds, setExpandedExerciseIds] = useState<
    Record<string, boolean>
  >(() => buildInitialExpandedMap(workout, workoutLayout));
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
      sets: updateEditableSetField(ex.sets, setIndex, field, value),
    }));
  }

  function handleToggleSetResistanceType(exIndex: number, setIndex: number) {
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: toggleEditableSetResistanceType(ex.sets, setIndex),
    }));
  }

  function handleToggleSetBandColor(
    exIndex: number,
    setIndex: number,
    color: BandColor
  ) {
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: toggleEditableSetBandColor(ex.sets, setIndex, color),
    }));
  }

  function handleAddSet(exIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: appendEditableSet(ex.sets),
    }));
  }

  function handleRemoveSet(exIndex: number, setIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateExercise(exIndex, (ex) => ({
      ...ex,
      sets: removeEditableSet(ex.sets, setIndex),
    }));
  }

  function handleBackPress() {
    if (!hasUserEditedRef.current) {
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
        const sets = serializeEditableSets(ex.sets, weightUnit);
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
          const serialized = serializeEditableSet(s, weightUnit);
          const completed = serialized.reps > 0;
          if (completed) {
            loggedSetCount += 1;
          }
          return {
            ...serialized,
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

      <KeyboardViewport
        testID="active-lifting-keyboard-viewport"
        style={styles.flex}
        scrollTargetRef={scrollTargetRef}
        extraScrollHeight={96}
      >
        <View style={styles.scrollContainer}>
          <ScrollView
            testID="lifting-session-scroll-view"
            ref={scrollViewRef}
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom, Spacing.md) + 100 },
            ]}
            onScroll={(event) => {
              scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
              scrollShadow.onScroll(event);
            }}
            onContentSizeChange={scrollShadow.onContentSizeChange}
            onLayout={scrollShadow.onLayout}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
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
              <ExerciseAccordionCard
                key={exercise.id}
                exIndex={exIndex}
                exerciseName={exercise.name}
                compactSummary={compactSummary}
                isExpanded={isExpanded}
                onToggle={() => handleToggleExerciseExpanded(exercise.id)}
              >
                {/* Set Header */}
                <View style={styles.setHeaderRow}>
                  <Text style={[styles.setHeaderText, styles.setColIndex]}>
                    {t("lifting.setHeader")}
                  </Text>
                  <Text style={[styles.setHeaderText, styles.setColReps]}>
                    {t("lifting.repsHeader")}
                  </Text>
                  <Text style={[styles.setHeaderText, styles.setColWeight]}>
                    {t("lifting.weightHeader", { unit: weightUnit })}
                  </Text>
                  <View style={styles.setColModeSpacer} />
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
                        bandColors={set.bandColors}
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
                        onToggleBandColor={(color) =>
                          handleToggleSetBandColor(exIndex, setIndex, color)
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
                    scrollEnabled={false}
                    value={exercise.notes}
                    onChangeText={(text) =>
                      updateExercise(exIndex, (ex) => ({
                        ...ex,
                        notes: text,
                      }))
                    }
                  />
                </View>
              </ExerciseAccordionCard>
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
      </KeyboardViewport>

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
  scrollContainer: {
    flex: 1,
    position: "relative",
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
    gap: Spacing.xs,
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
    width: SET_ROW_COL_INDEX_WIDTH,
  },
  setColModeSpacer: {
    width: SET_ROW_COL_MODE_WIDTH,
  },
  setColWeight: {
    flex: 1.25,
  },
  setColReps: {
    flex: 0.85,
  },
  setColActionSpacer: {
    width: SET_ROW_COL_ACTION_WIDTH,
  },
  setRowWrapper: {
    marginBottom: Spacing.xs,
  },
  baselineHintText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
    textAlign: "right",
    marginRight:
      SET_ROW_COL_MODE_WIDTH + Spacing.xs + SET_ROW_COL_ACTION_WIDTH + Spacing.xs,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.xs,
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.tintActive,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  addSetText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    includeFontPadding: false,
    textAlignVertical: "center",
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
});
