import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { CommonActions } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { RootStackScreenProps } from "../types";
import {
  DeloadState,
  LiftingExercise,
  LiftingWorkout,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { normalizeWorkoutColor } from "../model/Interval";
import {
  deleteLiftingWorkouts,
  getLiftingWorkouts,
  insertDuplicatedWorkoutInUnifiedOrder,
  upsertLiftingWorkout,
} from "../services/liftingService";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import {
  cloneLiftingWorkoutAsNew,
  resolveSaveAsNewName,
} from "../utils/workoutCopyHelpers";
import { useAlert } from "../context/AlertContext";
import { useToast } from "../context/ToastContext";
import { usePreferences } from "../context/PreferencesContext";
import { WeightUnit } from "../utils/weightUnits";
import {
  createDefaultEditableSet,
  formatExerciseSummary,
  serializeDraftExercise,
  workoutToDraftExercises,
} from "../utils/liftingSetHelpers";
import ReorderableList, {
  ReorderableListRef,
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";
import {
  EditableExerciseDraft,
  ExerciseDetailsBottomSheet,
} from "../components/ExerciseDetailsBottomSheet";
import { KeyboardViewport } from "../components/KeyboardViewport";
import {
  CollapsedWorkoutColorDot,
  WorkoutColorPalette,
} from "../components/WorkoutColorDropdown";
import { EditorKebabMenu } from "../components/EditorKebabMenu";
import { shareLiftingWorkoutLink } from "../services/shareService";
import { EditorFabRow } from "../components/EditorFabRow";
import {
  EditorDoneFooter,
  executeEditorDonePress,
  useEditorDoneFooterMetrics,
} from "../components/EditorDoneFooter";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import {
  editorHeaderStyles,
  sanitizeEditorNameInput,
  useCollapsibleEditorHeader,
} from "../hooks/useCollapsibleEditorHeader";
import {
  animatedHeaderPlayButtonStyles,
  useAnimatedHeaderPlayButton,
} from "../hooks/useAnimatedHeaderPlayButton";
import { CollapsibleEditorTitle } from "../components/CollapsibleEditorTitle";
import { useEditorUndoHistory } from "../hooks/useEditorUndoHistory";
import {
  buildValidationAlertButtons,
  useUnsavedChangesGuard,
} from "../hooks/useUnsavedChangesGuard";
import { useEditorAutoSaveOnBackground } from "../hooks/useEditorAutoSaveOnBackground";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, {
  RADIUS,
  REORDER_SPRING_CONFIG,
  SHADOWS,
  TOUCH_TARGET,
} from "../constants/Spacing";

type DraftExercise = EditableExerciseDraft;

function createBlankDraftExercise(): DraftExercise {
  return {
    id: generateLiftingId("lex"),
    name: "",
    notes: "",
    sets: [
      createDefaultEditableSet(),
      createDefaultEditableSet(),
      createDefaultEditableSet(),
    ],
  };
}

function serializeLiftingDraft(
  name: string,
  exercises: DraftExercise[],
  color?: string
): string {
  return JSON.stringify({
    name,
    color: color ?? "",
    exercises: exercises.map((ex) => ({
      id: ex.id,
      exerciseId: ex.exerciseId ?? "",
      name: ex.name,
      notes: ex.notes,
      sets: ex.sets.map((s) => ({
        id: s.id,
        resistanceType: s.resistanceType,
        weightText: s.weightText,
        bandColors: s.bandColors,
        repsText: s.repsText,
      })),
    })),
  });
}

interface ExerciseSummaryCardProps {
  exercise: DraftExercise;
  exIndex: number;
  weightUnit: WeightUnit;
  isActive: boolean;
  drag: () => void;
  onPress: (exercise: DraftExercise) => void;
}

const ExerciseSummaryCard = React.memo(function ExerciseSummaryCard({
  exercise,
  exIndex,
  weightUnit,
  isActive,
  drag,
  onPress,
}: ExerciseSummaryCardProps) {
  const exerciseSummary = useMemo(
    () => formatExerciseSummary(exercise.sets, weightUnit),
    [exercise.sets, weightUnit]
  );

  return (
    <Pressable
      testID={`exercise-card-${exIndex}`}
      accessibilityRole="button"
      accessibilityLabel={`${exercise.name}, ${exerciseSummary}`}
      accessibilityHint={t("lifting.editExerciseHint")}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
      onPress={() => onPress(exercise)}
      delayLongPress={250}
      onLongPress={drag}
    >
      <View style={styles.summaryCardRow}>
        <TouchableOpacity
          testID={`drag-handle-exercise-${exIndex}`}
          accessibilityRole="button"
          accessibilityLabel={t("accessibility.reorderItemLabel", {
            name: exercise.name.trim() || t("lifting.exerciseNameLabel"),
          })}
          accessibilityHint={t("accessibility.dragToReorderHint")}
          onPressIn={drag}
          style={styles.dragHandle}
          hitSlop={{
            top: Spacing.md,
            bottom: Spacing.md,
            left: Spacing.md,
            right: Spacing.md,
          }}
        >
          <MaterialIcons
            name="drag-indicator"
            size={22}
            color={isActive ? Colors.primary : Colors.textScale.muted}
          />
        </TouchableOpacity>

        <View
          testID={`exercise-card-text-${exIndex}`}
          style={styles.summaryCardTextCol}
        >
          <Text
            testID={`exercise-card-name-${exIndex}`}
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.summaryCardName}
          >
            {exercise.name}
          </Text>
          <Text
            testID={`exercise-card-summary-${exIndex}`}
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.summaryCardMeta}
          >
            {exerciseSummary}
          </Text>
        </View>
      </View>
    </Pressable>
  );
});

const DEFAULT_LIFTING_BOTTOM_ROW_HEIGHT = 68;

export default function CreateLiftingWorkoutScreen({
  route,
  navigation,
}: RootStackScreenProps<"CreateLiftingWorkout">) {
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const { weightUnit } = usePreferences();

  const editWorkout = route.params?.workout;
  const isDoneMode = Boolean(route.params?.doneMode);
  const isImportMode = Boolean(
    route.params?.isImportPreview ||
      (editWorkout &&
        typeof editWorkout.id === "string" &&
        editWorkout.id.startsWith("shared_lift_") &&
        !editWorkout.createdAt)
  );
  const isUnsavedDraft = Boolean(
    isImportMode || (editWorkout && !editWorkout.createdAt)
  );
  const isEditMode = Boolean(editWorkout) && !isUnsavedDraft;
  const listScrollShadow = useScrollShadow();

  const initialDraftExercises = useMemo<DraftExercise[]>(
    () => (editWorkout ? workoutToDraftExercises(editWorkout, weightUnit) : []),
    // Compute initial draft once so exercises and initialSnapshot share identical generated IDs;
    // async weightUnit hydration is synced in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const initialColor = normalizeWorkoutColor(editWorkout?.color);
  const [workoutName, setWorkoutName] = useState(editWorkout?.name ?? "");
  const [workoutColor, setWorkoutColor] = useState<string | undefined>(
    initialColor
  );
  const [exercises, setExercises] = useState<DraftExercise[]>(
    () => initialDraftExercises
  );
  const [initialSnapshot, setInitialSnapshot] = useState<string>(() =>
    serializeLiftingDraft(
      editWorkout?.name ?? "",
      initialDraftExercises,
      initialColor
    )
  );
  const [editingSheet, setEditingSheet] = useState<{
    exercise: DraftExercise;
    isNew: boolean;
  } | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const persistedWorkoutIdRef = useRef<string | null>(
    isEditMode && editWorkout ? editWorkout.id : null
  );
  const persistedCreatedAtRef = useRef<number | null>(
    isEditMode && editWorkout ? editWorkout.createdAt : null
  );
  const persistedLastPerformedAtRef = useRef<number | undefined>(
    isEditMode && editWorkout ? editWorkout.lastPerformedAt : undefined
  );
  const persistedDeloadStateRef = useRef<DeloadState | undefined>(
    isEditMode && editWorkout ? editWorkout.deloadState : undefined
  );
  const hasDuplicatedRef = useRef<boolean>(false);
  const hasPersistedInitialImportRef = useRef<boolean>(false);
  const listRef = useRef<ReorderableListRef>(null);

  const {
    isHeaderCollapsed,
    isEditingHeaderTitle,
    collapseProgress,
    bottomRowHeight,
    nameInputRef,
    metrics,
    handleHeaderLayout,
    handleBottomRowLayout,
    handleCollapsedMetaLayout,
    handleTitleInputLayout,
    handleCollapsedTitleLayout,
    handleListScroll,
    handleHeaderPress,
    handleTitleFocus,
    handleTitleBlur,
    topCardAnimatedStyle,
    nameFieldAnimatedStyle,
    bottomRowAnimatedStyle,
    titleContainerAnimatedStyle,
    titleInputAnimatedStyle,
    collapsedTitleAnimatedStyle,
    collapsedMetaAnimatedStyle,
  } = useCollapsibleEditorHeader({
    defaultBottomRowHeight: DEFAULT_LIFTING_BOTTOM_ROW_HEIGHT,
    defaultCollapsedMetaHeight: 20,
  });

  const doneFooterMetrics = useEditorDoneFooterMetrics(isDoneMode, metrics);

  const {
    handleHeaderRow1Layout,
    compactPlaySlotAnimatedStyle,
    playButtonAnimatedStyle,
  } = useAnimatedHeaderPlayButton({
    collapseProgress,
    bottomRowHeight,
    isHeaderCollapsed,
    isEditMode,
    defaultBottomRowHeight: DEFAULT_LIFTING_BOTTOM_ROW_HEIGHT,
    expandedTopPadding: metrics.expandedTopPadding,
    collapsedTopPadding: metrics.collapsedTopPadding,
  });

  const { canUndo, pushSnapshot, popSnapshot, resetHistory } =
    useEditorUndoHistory<{
      workoutName: string;
      workoutColor?: string;
      exercises: DraftExercise[];
    }>();

  const syncedWorkoutIdRef = useRef<string | undefined>(editWorkout?.id);
  useEffect(() => {
    if (!editWorkout || editWorkout.id === syncedWorkoutIdRef.current) {
      return;
    }
    syncedWorkoutIdRef.current = editWorkout.id;
    const nextDraftExercises = workoutToDraftExercises(editWorkout, weightUnit);
    const nextColor = normalizeWorkoutColor(editWorkout.color);
    setWorkoutName(editWorkout.name ?? "");
    setWorkoutColor(nextColor);
    setExercises(nextDraftExercises);
    setInitialSnapshot(
      serializeLiftingDraft(editWorkout.name ?? "", nextDraftExercises, nextColor)
    );
    persistedWorkoutIdRef.current = isEditMode ? editWorkout.id : null;
    persistedCreatedAtRef.current = isEditMode ? editWorkout.createdAt : null;
    persistedLastPerformedAtRef.current = isEditMode
      ? editWorkout.lastPerformedAt
      : undefined;
    persistedDeloadStateRef.current = isEditMode
      ? editWorkout.deloadState
      : undefined;
    hasDuplicatedRef.current = false;
    hasPersistedInitialImportRef.current = false;
    resetHistory();
  }, [editWorkout, isEditMode, resetHistory, weightUnit]);

  const handleNameChange = useCallback(
    (nextText: string) => {
      const hasNewline = /[\r\n]/.test(nextText);
      const sanitized = hasNewline
        ? sanitizeEditorNameInput(nextText)
        : nextText;
      if (hasNewline) {
        Keyboard.dismiss();
      }
      if (sanitized === workoutName) return;
      pushSnapshot(
        { workoutName, workoutColor, exercises },
        {
          coalesceKey: "name",
          actionLabel: t("common.undoToast.nameChange"),
        }
      );
      setWorkoutName(sanitized);
    },
    [exercises, pushSnapshot, workoutColor, workoutName]
  );

  const handleSelectColor = useCallback(
    (nextColor?: string) => {
      if (nextColor !== workoutColor) {
        pushSnapshot(
          { workoutName, workoutColor, exercises },
          { actionLabel: t("common.undoToast.colorSelection") }
        );
        setWorkoutColor(nextColor);
      }
    },
    [exercises, pushSnapshot, workoutColor, workoutName]
  );

  const handleUndo = useCallback(() => {
    const popped = popSnapshot();
    if (!popped) return;
    const { snapshot: previous, actionLabel } = popped;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setWorkoutName(previous.workoutName);
    setWorkoutColor(previous.workoutColor);
    setExercises(previous.exercises);
    showToast(actionLabel ?? t("common.undoToast.fallback"));
  }, [popSnapshot, showToast]);

  // Sync displayed draft weights if weightUnit loads asynchronously in edit mode
  const hydratedUnitRef = React.useRef<WeightUnit>(weightUnit);
  useEffect(() => {
    if (
      editWorkout &&
      !hasDuplicatedRef.current &&
      hydratedUnitRef.current !== weightUnit
    ) {
      hydratedUnitRef.current = weightUnit;
      const hydrated = workoutToDraftExercises(editWorkout, weightUnit);
      setExercises(hydrated);
      setInitialSnapshot(
        serializeLiftingDraft(
          editWorkout.name ?? "",
          hydrated,
          normalizeWorkoutColor(editWorkout.color)
        )
      );
      resetHistory();
    }
  }, [editWorkout, resetHistory, weightUnit]);

  const openNewExerciseSheet = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Keyboard.dismiss();
    setEditingSheet({
      exercise: createBlankDraftExercise(),
      isNew: true,
    });
  }, []);

  const handleOpenExistingExercise = useCallback((exercise: DraftExercise) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Keyboard.dismiss();
    setEditingSheet({
      exercise,
      isNew: false,
    });
  }, []);

  const handleCloseExerciseSheet = useCallback(() => {
    setEditingSheet(null);
  }, []);

  const handleCommitExercise = useCallback(
    (committed: EditableExerciseDraft) => {
      const exists = exercises.some((ex) => ex.id === committed.id);
      const nextExercises = exists
        ? exercises.map((ex) => (ex.id === committed.id ? committed : ex))
        : [...exercises, committed];
      if (
        serializeLiftingDraft(workoutName, nextExercises, workoutColor) !==
        serializeLiftingDraft(workoutName, exercises, workoutColor)
      ) {
        pushSnapshot(
          { workoutName, workoutColor, exercises },
          {
            actionLabel: exists
              ? t("common.undoToast.edit")
              : t("common.undoToast.add"),
          }
        );
        setExercises(nextExercises);
      }
    },
    [exercises, pushSnapshot, workoutColor, workoutName]
  );

  const handleDeleteExerciseFromSheet = useCallback(() => {
    if (editingSheet && !editingSheet.isNew) {
      pushSnapshot(
        { workoutName, workoutColor, exercises },
        { actionLabel: t("common.undoToast.delete") }
      );
      setExercises((prev) =>
        prev.filter((ex) => ex.id !== editingSheet.exercise.id)
      );
    }
    setEditingSheet(null);
  }, [editingSheet, exercises, pushSnapshot, workoutColor, workoutName]);

  const handleDuplicateExerciseFromSheet = useCallback(
    (current: EditableExerciseDraft) => {
      const copy: DraftExercise = {
        id: generateLiftingId("lex"),
        exerciseId: current.exerciseId,
        name: `${current.name.trim()} ${t("createTimer.copySuffix")}`,
        notes: current.notes,
        sets: current.sets.map((s) => ({
          ...s,
          id: generateLiftingId("set"),
          bandColors: [...s.bandColors],
        })),
      };

      pushSnapshot(
        { workoutName, workoutColor, exercises },
        { actionLabel: t("common.undoToast.duplicate") }
      );
      setExercises((prev) => {
        const idx = prev.findIndex((ex) => ex.id === current.id);
        if (idx === -1) {
          return [...prev, current, copy];
        }
        const next = [...prev];
        next[idx] = current;
        next.splice(idx + 1, 0, copy);
        return next;
      });

      setEditingSheet({ exercise: copy, isNew: false });
    },
    [exercises, pushSnapshot, workoutColor, workoutName]
  );

  const hasUnsavedChanges =
    (isUnsavedDraft && !hasPersistedInitialImportRef.current) ||
    serializeLiftingDraft(workoutName, exercises, workoutColor) !==
      initialSnapshot;

  async function persistWorkout(options: {
    silent: boolean;
    showValidationAlerts?: boolean;
    onDiscard?: () => void;
  }): Promise<LiftingWorkout | null> {
    if (isSavingRef.current) return null;

    const shouldShowValidationAlerts =
      options.showValidationAlerts ?? !options.silent;
    const validationButtons = buildValidationAlertButtons(options.onDiscard);

    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      if (shouldShowValidationAlerts) {
        showAlert({
          title: t("lifting.validationTitle"),
          message: t("lifting.validationNameRequired"),
          icon: "warning",
          buttons: validationButtons,
        });
      }
      return null;
    }

    const validExercises: LiftingExercise[] = exercises
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex) => serializeDraftExercise(ex, weightUnit));

    if (validExercises.length === 0) {
      if (shouldShowValidationAlerts) {
        showAlert({
          title: t("lifting.validationTitle"),
          message: t("lifting.validationExercisesRequired"),
          icon: "warning",
          buttons: validationButtons,
        });
      }
      return null;
    }

    isSavingRef.current = true;
    try {
      const now = Date.now();
      const normalizedColor = normalizeWorkoutColor(workoutColor);
      const workoutId =
        persistedWorkoutIdRef.current ?? generateLiftingId("lift");
      const createdAt = persistedCreatedAtRef.current ?? now;
      persistedWorkoutIdRef.current = workoutId;
      persistedCreatedAtRef.current = createdAt;

      const workoutToSave: LiftingWorkout = {
        id: workoutId,
        name: trimmedName,
        createdAt,
        updatedAt: now,
        lastPerformedAt: isEditMode
          ? persistedLastPerformedAtRef.current
          : undefined,
        isAiGenerated: editWorkout?.isAiGenerated ?? false,
        deloadState: isEditMode ? persistedDeloadStateRef.current : undefined,
        ...(normalizedColor ? { color: normalizedColor } : {}),
        exercises: validExercises,
      };

      const existingWorkouts = await getLiftingWorkouts();
      const isExistingSaved = Boolean(
        !isUnsavedDraft &&
          workoutId &&
          existingWorkouts.some((w) => w.id === workoutId)
      );

      await upsertLiftingWorkout(workoutToSave);
      hasPersistedInitialImportRef.current = true;
      setInitialSnapshot(
        serializeLiftingDraft(workoutName, exercises, workoutColor)
      );

      if (!options.silent) {
        const totalSets = workoutToSave.exercises.reduce(
          (sum, ex) => sum + ex.sets.length,
          0
        );
        void logEvent("lifting_workout_created", {
          mode: isExistingSaved ? "edit" : "create",
          is_ai_generated: Boolean(workoutToSave.isAiGenerated),
          exercise_count: workoutToSave.exercises.length,
          total_sets: totalSets,
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast(t("common.savedToast", { name: trimmedName }));
      }
      return workoutToSave;
    } finally {
      isSavingRef.current = false;
    }
  }

  async function handleStartWorkout() {
    Keyboard.dismiss();
    const savedWorkout = await persistWorkout({
      silent: true,
      showValidationAlerts: true,
    });
    if (!savedWorkout) return;
    navigation.navigate("LiftingWorkout", { workout: savedWorkout });
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: async (context) =>
      Boolean(
        await persistWorkout({ silent: false, onDiscard: context?.onDiscard })
      ),
    autoSaveOnBack: true,
    onBackExit: isDoneMode ? handleDonePress : undefined,
  });

  useEditorAutoSaveOnBackground({
    hasUnsavedChanges,
    onAutoSave: async () => Boolean(await persistWorkout({ silent: true })),
  });

  async function handleShare() {
    Keyboard.dismiss();

    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    const validExercises: LiftingExercise[] = exercises
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex) => serializeDraftExercise(ex, weightUnit));
    if (validExercises.length === 0) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationExercisesRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    const normalizedColor = normalizeWorkoutColor(workoutColor);
    const currentWorkout: LiftingWorkout = {
      id:
        persistedWorkoutIdRef.current ??
        editWorkout?.id ??
        generateLiftingId("lift"),
      name: trimmedName,
      createdAt:
        persistedCreatedAtRef.current ?? editWorkout?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      lastPerformedAt: persistedLastPerformedAtRef.current,
      isAiGenerated: editWorkout?.isAiGenerated ?? false,
      deloadState: persistedDeloadStateRef.current,
      ...(normalizedColor ? { color: normalizedColor } : {}),
      exercises: validExercises,
    };

    await shareLiftingWorkoutLink(currentWorkout, showAlert);
  }

  async function handleDuplicate() {
    if (isSavingRef.current) return;
    Keyboard.dismiss();

    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    const validExercises: LiftingExercise[] = exercises
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex) => serializeDraftExercise(ex, weightUnit));
    if (validExercises.length === 0) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationExercisesRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (hasUnsavedChanges) {
      const savedOriginal = await persistWorkout({
        silent: true,
        showValidationAlerts: true,
      });
      if (!savedOriginal) return;
    }

    isSavingRef.current = true;
    try {
      const existingWorkouts = await getLiftingWorkouts();
      const sourceId =
        persistedWorkoutIdRef.current ??
        editWorkout?.id ??
        generateLiftingId("lift");
      const sourceCreatedAt =
        persistedCreatedAtRef.current ?? editWorkout?.createdAt ?? Date.now();
      const normalizedColor = normalizeWorkoutColor(workoutColor);
      const sourceWorkout: LiftingWorkout = {
        id: sourceId,
        name: trimmedName,
        createdAt: sourceCreatedAt,
        updatedAt: Date.now(),
        lastPerformedAt: persistedLastPerformedAtRef.current,
        isAiGenerated: editWorkout?.isAiGenerated ?? false,
        deloadState: persistedDeloadStateRef.current,
        ...(normalizedColor ? { color: normalizedColor } : {}),
        exercises: validExercises,
      };

      const copyName = resolveSaveAsNewName(
        trimmedName,
        trimmedName,
        existingWorkouts.map((item) => item.name),
        t("createTimer.copySuffix")
      );
      const duplicated = cloneLiftingWorkoutAsNew(sourceWorkout, {
        name: copyName,
      });
      await upsertLiftingWorkout(duplicated);

      await insertDuplicatedWorkoutInUnifiedOrder({
        type: "lifting",
        sourceId: sourceWorkout.id,
        duplicatedId: duplicated.id,
        liftingWorkoutsBeforeDuplicate: existingWorkouts,
      });

      void logEvent("lifting_workout_duplicated", {
        exercise_count: duplicated.exercises.length,
      });

      const clonedDraftExercises = workoutToDraftExercises(
        duplicated,
        weightUnit
      );
      hasDuplicatedRef.current = true;
      persistedWorkoutIdRef.current = duplicated.id;
      persistedCreatedAtRef.current = duplicated.createdAt;
      persistedLastPerformedAtRef.current = undefined;
      persistedDeloadStateRef.current = undefined;
      hasPersistedInitialImportRef.current = true;
      setWorkoutName(duplicated.name);
      setWorkoutColor(duplicated.color);
      setExercises(clonedDraftExercises);
      setInitialSnapshot(
        serializeLiftingDraft(
          duplicated.name,
          clonedDraftExercises,
          duplicated.color
        )
      );
      resetHistory();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(t("common.duplicatedToast", { name: duplicated.name }));
    } catch (e) {
      recordNonFatalError(e, "storage.duplicateLiftingWorkout");
      console.error(e);
      showAlert({
        title: t("generateLifting.saveErrorTitle"),
        message: t("generateLifting.saveErrorMessage"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
    } finally {
      isSavingRef.current = false;
    }
  }

  function handleDelete() {
    const targetId = persistedWorkoutIdRef.current ?? editWorkout?.id;
    if (!targetId || !isEditMode) return;
    const targetName = workoutName.trim() || editWorkout?.name || "";
    showAlert({
      title: t("lifting.deleteConfirmTitle"),
      message: t("lifting.deleteConfirmMessage", {
        name: targetName,
      }),
      icon: "trash",
      buttons: [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            await deleteLiftingWorkouts([targetId]);
            void logEvent("lifting_workout_deleted", { count: 1 });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            allowNextExit();
            navigation.popToTop();
          },
        },
      ],
    });
  }

  function handleBackPress() {
    if (typeof navigation.canGoBack === "function" && !navigation.canGoBack()) {
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: "Root" }],
        })
      );
    } else {
      navigation.goBack();
    }
  }

  async function handleDonePress() {
    await executeEditorDonePress({
      hasUnsavedChanges,
      persistDraft: persistWorkout,
      allowNextExit,
      navigation,
      getReturnFocus: () => ({
        targetTab: "workouts",
        highlightItemId:
          persistedWorkoutIdRef.current ??
          (isEditMode ? editWorkout?.id : undefined),
      }),
    });
  }

  const renderExerciseCard = useCallback(
    ({
      item: exercise,
      index: exIndex,
      drag,
      isActive,
    }: ReorderableListRenderItemParams<DraftExercise>) => (
      <ExerciseSummaryCard
        exercise={exercise}
        exIndex={exIndex}
        weightUnit={weightUnit}
        isActive={isActive}
        drag={drag}
        onPress={handleOpenExistingExercise}
      />
    ),
    [weightUnit, handleOpenExistingExercise]
  );

  const keyExtractor = useCallback((item: DraftExercise) => item.id, []);
  const handleReorderExercises = useCallback(
    ({ data }: { data: DraftExercise[] }) => {
      const changed =
        data.length !== exercises.length ||
        data.some((item, idx) => item.id !== exercises[idx]?.id);
      if (changed) {
        pushSnapshot(
          { workoutName, workoutColor, exercises },
          { actionLabel: t("common.undoToast.move") }
        );
        setExercises(data);
      }
    },
    [exercises, pushSnapshot, workoutColor, workoutName]
  );


  const listHeader = (
    <Text style={styles.sectionHeading}>{t("lifting.exercisesHeading")}</Text>
  );

  const listFooter =
    exercises.length === 0 ? (
      <TouchableOpacity
        testID="empty-exercises-card"
        accessibilityRole="button"
        accessibilityLabel={t("lifting.addExercise")}
        style={styles.emptyCard}
        activeOpacity={0.75}
        onPress={openNewExerciseSheet}
      >
        <Ionicons
          name="barbell-outline"
          size={36}
          color={Colors.textScale.muted}
        />
        <Text style={styles.emptyHint}>
          {t("lifting.emptyExercisesHint")}
        </Text>
      </TouchableOpacity>
    ) : null;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <Animated.View
        testID="lifting-editor-header"
        onLayout={handleHeaderLayout}
        style={[editorHeaderStyles.topCard, topCardAnimatedStyle]}
      >
        <Pressable
          testID="lifting-header-expand-trigger"
          disabled={!isHeaderCollapsed && !isEditingHeaderTitle}
          onPress={handleHeaderPress}
        >
          <View
            testID="lifting-header-content"
            onLayout={handleHeaderRow1Layout}
            style={editorHeaderStyles.topCardRow}
          >
            {!isDoneMode ? (
              <TouchableOpacity
                testID="btn-back-create-lifting"
                accessibilityRole="button"
                accessibilityLabel={t("common.back")}
                activeOpacity={0.6}
                onPress={handleBackPress}
                style={editorHeaderStyles.backButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name="arrow-back"
                  size={24}
                  color={Colors.textScale.primary}
                  accessible={false}
                  importantForAccessibility="no"
                />
              </TouchableOpacity>
            ) : null}

            <Animated.View
              testID="lifting-header-name-field"
              style={[
                editorHeaderStyles.nameFieldContainer,
                nameFieldAnimatedStyle,
              ]}
            >
              <CollapsibleEditorTitle
                value={workoutName}
                onChangeText={handleNameChange}
                onFocus={handleTitleFocus}
                onBlur={handleTitleBlur}
                placeholder={t("lifting.workoutNamePlaceholder")}
                accessibilityLabel={t("lifting.workoutNameLabel")}
                inputRef={nameInputRef}
                isCollapsed={isHeaderCollapsed}
                titleContainerAnimatedStyle={titleContainerAnimatedStyle}
                titleInputAnimatedStyle={titleInputAnimatedStyle}
                collapsedTitleAnimatedStyle={collapsedTitleAnimatedStyle}
                onTitleInputLayout={handleTitleInputLayout}
                onCollapsedTitleLayout={handleCollapsedTitleLayout}
                titleContainerTestID="lifting-header-title-container"
                inputTestID="lifting-workout-name-input"
                inputLayerTestID="lifting-header-input-layer"
                collapsedLayerTestID="lifting-header-collapsed-name-layer"
                collapsedNameTestID="lifting-header-collapsed-name"
              />

              {workoutColor ? (
                <Animated.View
                  testID="lifting-header-collapsed-meta"
                  pointerEvents={isHeaderCollapsed ? "auto" : "none"}
                  accessibilityElementsHidden={!isHeaderCollapsed}
                  importantForAccessibility={
                    isHeaderCollapsed ? "auto" : "no-hide-descendants"
                  }
                  style={collapsedMetaAnimatedStyle}
                >
                  <View
                    testID="lifting-header-collapsed-meta-content"
                    onLayout={handleCollapsedMetaLayout}
                    style={editorHeaderStyles.collapsedSubheadContent}
                  >
                    <CollapsedWorkoutColorDot
                      color={workoutColor}
                      testID="lifting-header-collapsed-color-dot"
                    />
                  </View>
                </Animated.View>
              ) : null}
            </Animated.View>

            <Animated.View
              testID="lifting-header-compact-play-slot"
              pointerEvents="none"
              style={[
                animatedHeaderPlayButtonStyles.compactPlaySlot,
                compactPlaySlotAnimatedStyle,
              ]}
            />

            {isEditMode ? (
              <EditorKebabMenu
                onShare={() => {
                  void handleShare();
                }}
                shareLabel={t("common.share")}
                shareItemTestID="btn-share-lifting-workout"
                onDuplicate={handleDuplicate}
                duplicateLabel={t("common.duplicate")}
                duplicateItemTestID="btn-duplicate-lifting-workout"
                onDelete={handleDelete}
                deleteLabel={t("lifting.deleteWorkout")}
                triggerTestID="btn-lifting-menu"
                menuTestID="lifting-kebab-menu"
                deleteItemTestID="btn-delete-lifting-workout"
              />
            ) : null}
          </View>
        </Pressable>

        <Animated.View
          testID="lifting-header-bottom-row"
          pointerEvents={isHeaderCollapsed ? "none" : "auto"}
          accessibilityElementsHidden={isHeaderCollapsed}
          importantForAccessibility={
            isHeaderCollapsed ? "no-hide-descendants" : "auto"
          }
          style={[
            editorHeaderStyles.expandedIndentedRow,
            isDoneMode && styles.doneModeBottomRow,
            animatedHeaderPlayButtonStyles.expandedHeaderSecondRow,
            bottomRowAnimatedStyle,
          ]}
        >
          <View
            testID="lifting-header-bottom-row-content"
            onLayout={handleBottomRowLayout}
            style={animatedHeaderPlayButtonStyles.expandedHeaderSecondRowContent}
          >
            <View
              testID="lifting-header-color-section"
              style={styles.headerColorSection}
            >
              <Text
                testID="lifting-header-color-label"
                style={editorHeaderStyles.headerSectionLabel}
              >
                {t("createTimer.colorLabel")}
              </Text>
              <WorkoutColorPalette
                color={workoutColor}
                onSelect={handleSelectColor}
                layout="compactRow"
                testID="lifting-workout-color-palette"
              />
            </View>

            <View
              testID="lifting-header-play-divider"
              style={animatedHeaderPlayButtonStyles.headerPlayDivider}
            />

            <View
              testID="lifting-header-expanded-play-slot"
              pointerEvents="none"
              style={animatedHeaderPlayButtonStyles.expandedPlaySlot}
            />
          </View>
        </Animated.View>

        <Animated.View
          testID="lifting-header-play-button-animated"
          style={[
            animatedHeaderPlayButtonStyles.floatingPlayButtonContainer,
            playButtonAnimatedStyle,
          ]}
        >
          <TouchableOpacity
            testID="btn-start-lifting-workout"
            accessibilityRole="button"
            accessibilityLabel={t("common.play", {
              defaultValue: "Start",
            })}
            onPress={handleStartWorkout}
            style={animatedHeaderPlayButtonStyles.startIconButton}
            hitSlop={
              isHeaderCollapsed ? Spacing.compact.chip.hitSlop : undefined
            }
            activeOpacity={0.8}
          >
            <Ionicons name="play" size={20} color={Colors.white} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>

      {isImportMode && (
        <View testID="lifting-import-banner" style={styles.importBanner}>
          <Ionicons name="download-outline" size={16} color={Colors.white} />
          <Text style={styles.importBannerText}>{t("lifting.importBanner")}</Text>
        </View>
      )}

      <KeyboardViewport
        testID="create-lifting-keyboard-viewport"
        style={styles.flex}
        scrollTargetRef={listRef}
        extraScrollHeight={96}
      >
        <View testID="lifting-editor-list-container" style={styles.listContainer}>
          <ReorderableList
            ref={listRef}
            testID="lifting-exercises-reorderable-list"
            data={exercises}
            keyExtractor={keyExtractor}
            animationConfig={REORDER_SPRING_CONFIG}
            activeScale={1.03}
            onDragEnd={handleReorderExercises}
            onScroll={handleListScroll}
            onScrollStateChange={listScrollShadow.onScrollStateChange}
            renderItem={renderExerciseCard}
            ListHeaderComponent={listHeader}
            ListFooterComponent={listFooter}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            contentContainerStyle={{
              ...styles.scrollContent,
              paddingBottom: doneFooterMetrics.listBottomPadding,
            }}
          />
          {isDoneMode ? (
            <ScrollShadow
              edge="bottom"
              visible={listScrollShadow.showBottomShadow}
              testID="lifting-editor-bottom-shadow"
            />
          ) : null}
        </View>
      </KeyboardViewport>

      {isDoneMode ? (
        <EditorDoneFooter
          onPress={handleDonePress}
          onLayout={doneFooterMetrics.handleFooterLayout}
          containerTestID="lifting-done-footer"
          buttonTestID="btn-done-create-lifting"
        />
      ) : null}

      <EditorFabRow
        bottomOffset={doneFooterMetrics.fabBottomOffset}
        canUndo={canUndo}
        onUndo={handleUndo}
        onAdd={openNewExerciseSheet}
        addAccessibilityLabel={t("lifting.addExercise")}
        addTestID="btn-add-lifting-exercise"
        containerTestID="lifting-add-exercise-fab-container"
        undoTestID="btn-undo-lifting"
      />

      <ExerciseDetailsBottomSheet
        visible={editingSheet !== null}
        mode="editor"
        exercise={editingSheet?.exercise ?? null}
        isNew={editingSheet?.isNew ?? false}
        weightUnit={weightUnit}
        onCommit={handleCommitExercise}
        onClose={handleCloseExerciseSheet}
        onDelete={handleDeleteExerciseFromSheet}
        onDuplicate={handleDuplicateExerciseFromSheet}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  importBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  importBannerText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.white,
  },
  flex: {
    flex: 1,
  },
  listContainer: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
  },
  scrollContent: {
    paddingTop: Spacing.md,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingVertical: Spacing.sm,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.md,
    minHeight: TOUCH_TARGET.min,
    justifyContent: "center",
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.sm,
    ...SHADOWS.card,
  },
  cardPressed: {
    opacity: 0.9,
  },
  summaryCardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  summaryCardTextCol: {
    flex: 1,
    gap: Spacing.xxs,
  },
  summaryCardName: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    includeFontPadding: false,
  },
  summaryCardMeta: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    includeFontPadding: false,
  },
  emptyCard: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.lg,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.md,
    alignItems: "center",
    gap: Spacing.sm,
    ...SHADOWS.card,
  },
  emptyHint: {
    fontSize: FontSize.sm,
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
  sectionHeading: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.heading,
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.sm,
  },
  dragHandle: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -Spacing.xs,
  },
  headerColorSection: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  doneModeBottomRow: {
    paddingLeft: Spacing.screen,
  },
});
