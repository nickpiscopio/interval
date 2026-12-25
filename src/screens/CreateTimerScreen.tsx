import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import Animated from "react-native-reanimated";
import * as Haptics from "expo-haptics";

import {
  buildValidationAlertButtons,
  useUnsavedChangesGuard,
} from "../hooks/useUnsavedChangesGuard";
import { useEditorAutoSaveOnBackground } from "../hooks/useEditorAutoSaveOnBackground";
import { useEditorUndoHistory } from "../hooks/useEditorUndoHistory";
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
import ReorderableList, {
  ReorderableListRef,
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";
import { EditorKebabMenu } from "../components/EditorKebabMenu";
import { shareTimerLink } from "../services/shareService";
import { EditorFabRow } from "../components/EditorFabRow";
import {
  EditorDoneFooter,
  executeEditorDonePress,
  useEditorDoneFooterMetrics,
} from "../components/EditorDoneFooter";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { RootStackScreenProps } from "../types";
import { Timer } from "../model/Timer";
import {
  Interval,
  INTERVAL_COLOR_PALETTE,
  generateIntervalId,
  normalizeInterval,
  normalizeWorkoutColor,
} from "../model/Interval";
import { Exercise } from "../model/Exercise";
import { EditIntervalModal } from "../components/EditIntervalModal";
import { KeyboardViewport } from "../components/KeyboardViewport";
import {
  CollapsedWorkoutColorDot,
  WorkoutColorPalette,
} from "../components/WorkoutColorDropdown";
import { t } from "../i18n";
import { useAlert } from "../context/AlertContext";
import { useToast } from "../context/ToastContext";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import { insertDuplicatedWorkoutInUnifiedOrder } from "../services/liftingService";
import {
  cloneTimerAsNew,
  resolveSaveAsNewName,
} from "../utils/workoutCopyHelpers";
import Spacing, {
  RADIUS,
  REORDER_SPRING_CONFIG,
  SHADOWS,
  TOUCH_TARGET,
} from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Colors from "../constants/Colors";

const STORAGE_KEY = "@hiit_timers";
const DEFAULT_TIMER_BOTTOM_ROW_HEIGHT = 74;

interface TimerDraftSnapshot {
  name: string;
  rounds: number;
  workoutColor: string | undefined;
  intervals: Interval[];
}

function serializeTimerDraft(
  name: string,
  rounds: number,
  intervals: Interval[],
  color?: string
): string {
  return JSON.stringify({
    name,
    rounds,
    color: color ?? "",
    intervals: intervals.map((item) => ({
      id: item.id,
      name: item.name,
      duration: item.duration,
      color: item.color ?? "",
      sound: item.sound ?? "",
      exerciseId: item.exerciseId ?? "",
    })),
  });
}

function formatSeconds(totalSec: number): string {
  const safeSec = Math.max(0, Math.floor(isNaN(totalSec) ? 0 : totalSec));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;

  if (hrs > 0) {
    if (mins === 0 && secs === 0) return `${hrs}h`;
    if (secs === 0) return `${hrs}h ${mins}m`;
    if (mins === 0) return `${hrs}h ${secs}s`;
    return `${hrs}h ${mins}m ${secs}s`;
  }
  if (mins > 0) {
    return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export default function CreateTimerScreen({
  route,
  navigation,
}: RootStackScreenProps<"CreateTimer">) {
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const listRef = useRef<ReorderableListRef>(null);

  const editTimer = route.params?.timer;
  const isDoneMode = Boolean(route.params?.doneMode);
  const isImportMode = Boolean(
    editTimer &&
      typeof editTimer.id === "string" &&
      editTimer.id.startsWith("ai_") &&
      !editTimer.createdAt
  );
  const isEditMode = Boolean(editTimer && !isImportMode);
  const listScrollShadow = useScrollShadow();

  // Form State
  const [timerName, setTimerName] = useState("");
  const [rounds, setRounds] = useState(3);
  const [workoutColor, setWorkoutColor] = useState<string | undefined>(
    undefined
  );
  const [isAiGenerated, setIsAiGenerated] = useState<boolean>(false);
  const [intervals, setIntervals] = useState<Interval[]>([
    { id: "init_1", name: "High Interval", duration: 30, color: "#1ACC6C" },
    { id: "init_2", name: "Low Interval", duration: 15, color: "#3B82F6" },
  ]);
  const [editingInterval, setEditingInterval] = useState<Interval | null>(null);
  const [isAddingNewInterval, setIsAddingNewInterval] =
    useState<boolean>(false);
  const [showEditIntervalModal, setShowEditIntervalModal] =
    useState<boolean>(false);
  const editingIntervalRef = useRef<Interval | null>(null);
  const isAddingNewIntervalRef = useRef<boolean>(false);
  const isClosingModalRef = useRef<boolean>(false);
  const [isReorderMode, setIsReorderMode] = useState<boolean>(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);

  // Refs for stable persistence across background auto-save & back press
  const persistedTimerIdRef = useRef<string | null>(editTimer?.id ?? null);
  const persistedCreatedAtRef = useRef<number | null>(
    editTimer?.createdAt ?? null
  );
  const hasPersistedInitialImportRef = useRef<boolean>(false);
  const isSavingRef = useRef<boolean>(false);

  // Refs for grouping EditIntervalModal edits into a single undo step
  const draftRef = useRef<TimerDraftSnapshot>({
    name: timerName,
    rounds,
    workoutColor,
    intervals,
  });
  draftRef.current = {
    name: timerName,
    rounds,
    workoutColor,
    intervals,
  };
  const intervalModalEntrySnapshotRef = useRef<TimerDraftSnapshot | null>(null);
  const hasPushedModalSnapshotRef = useRef<boolean>(false);

  const { canUndo, pushSnapshot, popSnapshot, resetHistory } =
    useEditorUndoHistory<TimerDraftSnapshot>();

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
    paused: showEditIntervalModal,
    defaultBottomRowHeight: DEFAULT_TIMER_BOTTOM_ROW_HEIGHT,
  });

  const doneFooterMetrics = useEditorDoneFooterMetrics(
    isDoneMode && !isReorderMode,
    metrics
  );

  const {
    handleHeaderRow1Layout,
    compactPlaySlotAnimatedStyle,
    playButtonAnimatedStyle,
  } = useAnimatedHeaderPlayButton({
    collapseProgress,
    bottomRowHeight,
    isHeaderCollapsed,
    isEditMode,
    defaultBottomRowHeight: DEFAULT_TIMER_BOTTOM_ROW_HEIGHT,
    expandedTopPadding: metrics.expandedTopPadding,
    collapsedTopPadding: metrics.collapsedTopPadding,
  });

  // Initialize form if in edit/import mode
  useEffect(() => {
    persistedTimerIdRef.current = editTimer?.id ?? null;
    persistedCreatedAtRef.current = editTimer?.createdAt ?? null;
    hasPersistedInitialImportRef.current = false;

    if (editTimer) {
      const initName = editTimer.name ?? "";
      const initRounds =
        typeof editTimer.rounds === "number" && editTimer.rounds > 0
          ? editTimer.rounds
          : 1;
      const initColor = normalizeWorkoutColor(editTimer.color);
      setTimerName(initName);
      setRounds(initRounds);
      setWorkoutColor(initColor);
      setIsAiGenerated(
        Boolean(
          editTimer.isAiGenerated ||
            (typeof editTimer.id === "string" &&
              editTimer.id.startsWith("ai_") &&
              !editTimer.id.startsWith("ai_shared_"))
        )
      );
      const rawIntervals = Array.isArray(editTimer.intervals)
        ? editTimer.intervals
        : [];
      const normalized = rawIntervals.map((int, idx) =>
        normalizeInterval(int, idx)
      );
      setIntervals(normalized);
      setInitialSnapshot(
        serializeTimerDraft(initName, initRounds, normalized, initColor)
      );
    } else {
      setTimerName("");
      setRounds(3);
      setWorkoutColor(undefined);
      setIsAiGenerated(false);
      const initial: Interval[] = [
        {
          id: generateIntervalId(),
          name: "High Interval",
          duration: 30,
          color: "#1ACC6C",
        },
        {
          id: generateIntervalId(),
          name: "Low Interval",
          duration: 15,
          color: "#3B82F6",
        },
      ];
      setIntervals(initial);
      setInitialSnapshot(serializeTimerDraft("", 3, initial, undefined));
    }
    resetHistory();
  }, [editTimer, resetHistory]);

  const hasUnsavedChanges =
    (isImportMode && !hasPersistedInitialImportRef.current) ||
    (initialSnapshot !== null &&
      serializeTimerDraft(timerName, rounds, intervals, workoutColor) !==
        initialSnapshot);

  const totalTimeSeconds =
    rounds *
    intervals.reduce((sum, interval) => sum + Math.max(0, interval.duration), 0);
  const formattedTotalTime = formatSeconds(totalTimeSeconds);
  const roundsAccessibilityLabel =
    rounds === 1
      ? t("common.roundSingular", { count: rounds })
      : t("common.roundPlural", { count: rounds });

  const handleNameChange = useCallback(
    (nextText: string) => {
      const hasNewline = /[\r\n]/.test(nextText);
      const sanitized = hasNewline
        ? sanitizeEditorNameInput(nextText)
        : nextText;
      if (hasNewline) {
        Keyboard.dismiss();
      }
      if (sanitized === timerName) return;
      pushSnapshot(
        { name: timerName, rounds, workoutColor, intervals },
        {
          coalesceKey: "name",
          actionLabel: t("common.undoToast.nameChange"),
        }
      );
      setTimerName(sanitized);
    },
    [intervals, pushSnapshot, rounds, timerName, workoutColor]
  );

  const handleSelectColor = useCallback(
    (nextColor: string | undefined) => {
      if (nextColor !== workoutColor) {
        pushSnapshot(
          { name: timerName, rounds, workoutColor, intervals },
          { actionLabel: t("common.undoToast.colorSelection") }
        );
        setWorkoutColor(nextColor);
      }
    },
    [intervals, pushSnapshot, rounds, timerName, workoutColor]
  );

  const handleDecrementRounds = useCallback(() => {
    const nextRounds = Math.max(1, rounds - 1);
    if (nextRounds === rounds) return;
    pushSnapshot(
      { name: timerName, rounds, workoutColor, intervals },
      { actionLabel: t("common.undoToast.roundsChange") }
    );
    setRounds(nextRounds);
  }, [intervals, pushSnapshot, rounds, timerName, workoutColor]);

  const handleIncrementRounds = useCallback(() => {
    pushSnapshot(
      { name: timerName, rounds, workoutColor, intervals },
      { actionLabel: t("common.undoToast.roundsChange") }
    );
    setRounds(rounds + 1);
  }, [intervals, pushSnapshot, rounds, timerName, workoutColor]);

  const handleUndo = useCallback(() => {
    const popped = popSnapshot();
    if (!popped) return;
    const { snapshot: previous, actionLabel } = popped;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimerName(previous.name);
    setRounds(previous.rounds);
    setWorkoutColor(previous.workoutColor);
    setIntervals(previous.intervals);
    showToast(actionLabel ?? t("common.undoToast.fallback"));
  }, [popSnapshot, showToast]);

  // Action: Open Edit Modal for Interval
  function handleSelectInterval(interval: Interval) {
    isClosingModalRef.current = false;
    isAddingNewIntervalRef.current = false;
    editingIntervalRef.current = interval;
    intervalModalEntrySnapshotRef.current = draftRef.current;
    hasPushedModalSnapshotRef.current = false;
    setIsAddingNewInterval(false);
    setEditingInterval(interval);
    setShowEditIntervalModal(true);
  }

  // Action: Add Interval and immediately open Edit Modal
  function addInterval() {
    const newInterval: Interval = {
      id: generateIntervalId(),
      name: "",
      duration: -1,
      color:
        INTERVAL_COLOR_PALETTE[
          intervals.length % INTERVAL_COLOR_PALETTE.length
        ],
    };
    isClosingModalRef.current = false;
    isAddingNewIntervalRef.current = true;
    editingIntervalRef.current = newInterval;
    intervalModalEntrySnapshotRef.current = null;
    hasPushedModalSnapshotRef.current = false;
    setIsAddingNewInterval(true);
    setEditingInterval(newInterval);
    setShowEditIntervalModal(true);
  }

  // Action: Update Interval Properties
  function updateInterval(fields: Partial<Interval>) {
    const current = editingIntervalRef.current || editingInterval;
    if (!current) return;
    const updatedInterval = { ...current, ...fields };
    editingIntervalRef.current = updatedInterval;
    const isNameOnlyUpdate =
      Object.keys(fields).length === 1 && "name" in fields;
    if (!isNameOnlyUpdate) {
      setEditingInterval(updatedInterval);
    }
    if (!isAddingNewIntervalRef.current && !isNameOnlyUpdate) {
      if (
        !hasPushedModalSnapshotRef.current &&
        intervalModalEntrySnapshotRef.current
      ) {
        pushSnapshot(intervalModalEntrySnapshotRef.current, {
          actionLabel: t("common.undoToast.edit"),
        });
        hasPushedModalSnapshotRef.current = true;
      }
      setIntervals((prev) =>
        prev.map((int) => (int.id === current.id ? updatedInterval : int))
      );
    }
  }

  function resolveIntervalDefaults(interval: Interval, addingNew: boolean) {
    const seqNum = addingNew
      ? intervals.length + 1
      : Math.max(1, intervals.findIndex((int) => int.id === interval.id) + 1);
    const defaultName = t("createTimer.defaultIntervalName", {
      number: seqNum,
    });
    const resolvedName = interval.name.trim() || defaultName;
    const resolvedDuration = interval.duration < 0 ? 30 : interval.duration;
    return { resolvedName, resolvedDuration };
  }

  // Action: Pick Exercise from Library
  function handlePickExercise(exercise: Exercise) {
    const categoryColors: Record<string, string> = {
      cardio: "#1ACC6C",
      corrective: "#10B981",
      upper: "#3B82F6",
      lower: "#F9C74F",
      abs: "#8338EC",
      total: "#E63946",
    };
    const current = editingIntervalRef.current || editingInterval;
    updateInterval({
      name: exercise.name,
      exerciseId: exercise.id,
      color: categoryColors[exercise.category] || current?.color || "#1ACC6C",
    });
  }

  // Action: Close / Save Interval Modal
  function handleCloseIntervalModal() {
    if (isClosingModalRef.current) {
      return;
    }
    isClosingModalRef.current = true;

    const currentEditing = editingIntervalRef.current || editingInterval;
    const addingNew = isAddingNewIntervalRef.current;

    if (!currentEditing) {
      editingIntervalRef.current = null;
      isAddingNewIntervalRef.current = false;
      intervalModalEntrySnapshotRef.current = null;
      hasPushedModalSnapshotRef.current = false;
      setShowEditIntervalModal(false);
      setIsAddingNewInterval(false);
      return;
    }

    const { resolvedName, resolvedDuration } = resolveIntervalDefaults(
      currentEditing,
      addingNew
    );

    if (addingNew) {
      if (resolvedDuration <= 0) {
        editingIntervalRef.current = null;
        isAddingNewIntervalRef.current = false;
        intervalModalEntrySnapshotRef.current = null;
        hasPushedModalSnapshotRef.current = false;
        setShowEditIntervalModal(false);
        setEditingInterval(null);
        setIsAddingNewInterval(false);
        return;
      }
      const finalInterval: Interval = {
        ...currentEditing,
        name: resolvedName,
        duration: resolvedDuration,
      };
      pushSnapshot(
        { name: timerName, rounds, workoutColor, intervals },
        { actionLabel: t("common.undoToast.add") }
      );
      setIntervals((prev) =>
        prev.some((int) => int.id === finalInterval.id)
          ? prev.map((int) =>
              int.id === finalInterval.id ? finalInterval : int
            )
          : [...prev, finalInterval]
      );
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 50);
    } else {
      const entryInterval = intervalModalEntrySnapshotRef.current?.intervals.find(
        (int) => int.id === currentEditing.id
      );
      const nextDuration =
        resolvedDuration > 0
          ? resolvedDuration
          : (entryInterval?.duration ?? currentEditing.duration);
      const didMutate =
        entryInterval !== undefined &&
        (resolvedName !== entryInterval.name ||
          nextDuration !== entryInterval.duration ||
          (currentEditing.color ?? "") !== (entryInterval.color ?? "") ||
          (currentEditing.sound ?? "") !== (entryInterval.sound ?? "") ||
          (currentEditing.exerciseId ?? "") !==
            (entryInterval.exerciseId ?? ""));

      if (
        didMutate &&
        !hasPushedModalSnapshotRef.current &&
        intervalModalEntrySnapshotRef.current
      ) {
        pushSnapshot(intervalModalEntrySnapshotRef.current, {
          actionLabel: t("common.undoToast.edit"),
        });
        hasPushedModalSnapshotRef.current = true;
      }

      setIntervals((prev) =>
        prev.map((int) =>
          int.id === currentEditing.id
            ? {
                ...int,
                ...currentEditing,
                name: resolvedName,
                duration:
                  resolvedDuration > 0 ? resolvedDuration : int.duration,
              }
            : int
        )
      );
    }

    editingIntervalRef.current = null;
    isAddingNewIntervalRef.current = false;
    intervalModalEntrySnapshotRef.current = null;
    hasPushedModalSnapshotRef.current = false;
    setShowEditIntervalModal(false);
    setEditingInterval(null);
    setIsAddingNewInterval(false);
  }

  // Action: Duplicate Interval
  function duplicateSelectedInterval() {
    const currentEditing = editingIntervalRef.current || editingInterval;
    if (!currentEditing) return;

    const addingNew = isAddingNewIntervalRef.current;
    const { resolvedName, resolvedDuration } = resolveIntervalDefaults(
      currentEditing,
      addingNew
    );

    if (resolvedDuration <= 0) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationDurationRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (addingNew) {
      const committedInterval: Interval = {
        ...currentEditing,
        name: resolvedName,
        duration: resolvedDuration,
      };
      const duplicated: Interval = {
        id: generateIntervalId(),
        name: `${resolvedName} ${t("createTimer.copySuffix")}`,
        duration: resolvedDuration,
        color: currentEditing.color,
        exerciseId: currentEditing.exerciseId,
        sound: currentEditing.sound,
      };
      pushSnapshot(
        { name: timerName, rounds, workoutColor, intervals },
        { actionLabel: t("common.undoToast.duplicate") }
      );
      setIntervals((prev) => [...prev, committedInterval, duplicated]);
      editingIntervalRef.current = duplicated;
      isAddingNewIntervalRef.current = false;
      intervalModalEntrySnapshotRef.current = null;
      hasPushedModalSnapshotRef.current = false;
      setEditingInterval(duplicated);
      setIsAddingNewInterval(false);
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 50);
      return;
    }

    const index = intervals.findIndex((int) => int.id === currentEditing.id);
    if (index === -1) return;
    const duplicated: Interval = {
      id: generateIntervalId(),
      name: `${resolvedName} ${t("createTimer.copySuffix")}`,
      duration: resolvedDuration,
      color: currentEditing.color,
      exerciseId: currentEditing.exerciseId,
      sound: currentEditing.sound,
    };
    const updated = [...intervals];
    updated[index] = {
      ...currentEditing,
      name: resolvedName,
      duration: resolvedDuration,
    };
    updated.splice(index + 1, 0, duplicated);
    pushSnapshot(
      { name: timerName, rounds, workoutColor, intervals },
      { actionLabel: t("common.undoToast.duplicate") }
    );
    setIntervals(updated);
    editingIntervalRef.current = duplicated;
    intervalModalEntrySnapshotRef.current = null;
    hasPushedModalSnapshotRef.current = false;
    setEditingInterval(duplicated);
    setTimeout(() => {
      try {
        listRef.current?.scrollToIndex({ index: index + 1, animated: true });
      } catch {
        listRef.current?.scrollToEnd({ animated: true });
      }
    }, 50);
  }

  // Action: Delete Selected Interval
  function deleteSelectedInterval() {
    if (isAddingNewIntervalRef.current) {
      isClosingModalRef.current = true;
      editingIntervalRef.current = null;
      isAddingNewIntervalRef.current = false;
      intervalModalEntrySnapshotRef.current = null;
      hasPushedModalSnapshotRef.current = false;
      setShowEditIntervalModal(false);
      setEditingInterval(null);
      setIsAddingNewInterval(false);
      return;
    }
    if (intervals.length <= 1) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationIntervalRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }
    const currentEditing = editingIntervalRef.current || editingInterval;
    if (!currentEditing) return;
    pushSnapshot(
      { name: timerName, rounds, workoutColor, intervals },
      { actionLabel: t("common.undoToast.delete") }
    );
    const updated = intervals.filter((int) => int.id !== currentEditing.id);
    setIntervals(updated);
    isClosingModalRef.current = true;
    editingIntervalRef.current = null;
    intervalModalEntrySnapshotRef.current = null;
    hasPushedModalSnapshotRef.current = false;
    setShowEditIntervalModal(false);
    setEditingInterval(null);
  }

  // Persist Timer draft silently (background) or with toast (back press)
  async function persistTimerDraft(options: {
    silent: boolean;
    showValidationAlerts?: boolean;
    onDiscard?: () => void;
  }): Promise<boolean> {
    if (isSavingRef.current) return false;

    const shouldShowValidationAlerts =
      options.showValidationAlerts ?? !options.silent;
    const validationButtons = buildValidationAlertButtons(options.onDiscard);

    const trimmedName = timerName.trim();
    if (!trimmedName) {
      if (shouldShowValidationAlerts) {
        showAlert({
          title: t("common.appName"),
          message: t("createTimer.validationNameRequired"),
          icon: "error",
          buttons: validationButtons,
        });
      }
      return false;
    }

    if (intervals.length === 0) {
      if (shouldShowValidationAlerts) {
        showAlert({
          title: t("common.appName"),
          message: t("createTimer.validationIntervalRequired"),
          icon: "warning",
          buttons: validationButtons,
        });
      }
      return false;
    }

    isSavingRef.current = true;
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      const savedTimers: Timer[] = data ? JSON.parse(data) : [];

      const timerId = persistedTimerIdRef.current || `timer_${Date.now()}`;
      const createdAt = persistedCreatedAtRef.current || Date.now();
      persistedTimerIdRef.current = timerId;
      persistedCreatedAtRef.current = createdAt;

      const normalizedColor = normalizeWorkoutColor(workoutColor);
      const timerToSave: Timer = {
        id: timerId,
        name: trimmedName,
        rounds,
        intervals,
        createdAt,
        isAiGenerated: isAiGenerated ? true : undefined,
        ...(normalizedColor ? { color: normalizedColor } : {}),
      };

      const existingIndex = savedTimers.findIndex(
        (item) => item.id === timerToSave.id
      );
      const nextTimers = [...savedTimers];
      if (existingIndex >= 0) {
        nextTimers[existingIndex] = timerToSave;
      } else {
        nextTimers.push(timerToSave);
      }

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextTimers));
      hasPersistedInitialImportRef.current = true;
      setInitialSnapshot(
        serializeTimerDraft(timerName, rounds, intervals, workoutColor)
      );

      if (!options.silent) {
        void logEvent("timer_saved", {
          mode: existingIndex >= 0 ? "edit" : "create",
          is_ai_generated: Boolean(timerToSave.isAiGenerated),
          interval_count: timerToSave.intervals.length,
          rounds: timerToSave.rounds,
          total_seconds: totalTimeSeconds,
        });
        showToast(t("common.savedToast", { name: trimmedName }));
      }
      return true;
    } catch (e) {
      recordNonFatalError(e, "storage.saveTimer");
      console.error(e);
      if (!options.silent) {
        showAlert({
          title: t("common.appName"),
          message: t("createTimer.saveError"),
          icon: "error",
          buttons: [{ text: t("common.ok"), style: "default" }],
        });
      }
      return false;
    } finally {
      isSavingRef.current = false;
    }
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: (context) =>
      persistTimerDraft({ silent: false, onDiscard: context?.onDiscard }),
    autoSaveOnBack: true,
    onBackExit: isDoneMode ? handleDonePress : undefined,
  });

  useEditorAutoSaveOnBackground({
    hasUnsavedChanges,
    onAutoSave: () => persistTimerDraft({ silent: true }),
  });

  async function handleDonePress() {
    await executeEditorDonePress({
      hasUnsavedChanges,
      persistDraft: persistTimerDraft,
      allowNextExit,
      navigation,
      getReturnFocus: () => ({
        targetTab: "workouts",
        highlightItemId: persistedTimerIdRef.current ?? editTimer?.id ?? undefined,
      }),
    });
  }

  // Start workout directly without saving
  function startTimer() {
    if (!timerName.trim()) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationNameRequired"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    const normalizedColor = normalizeWorkoutColor(workoutColor);
    const unsavedTimer: Timer = {
      id: persistedTimerIdRef.current || editTimer?.id || "temp_timer",
      name: timerName.trim(),
      rounds,
      intervals,
      createdAt:
        isImportMode && !hasPersistedInitialImportRef.current
          ? 0
          : persistedCreatedAtRef.current || editTimer?.createdAt || Date.now(),
      isAiGenerated: isAiGenerated ? true : undefined,
      ...(normalizedColor ? { color: normalizedColor } : {}),
    };

    navigation.navigate("Timer", { timer: unsavedTimer });
  }

  async function shareTimer() {
    const trimmedName = timerName.trim();
    if (!trimmedName) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationNameRequired"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (intervals.length === 0) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationIntervalRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    const normalizedColor = normalizeWorkoutColor(workoutColor);
    const currentTimer: Timer = {
      id: persistedTimerIdRef.current ?? editTimer?.id ?? "temp_timer",
      name: trimmedName,
      rounds,
      intervals,
      createdAt:
        persistedCreatedAtRef.current ?? editTimer?.createdAt ?? Date.now(),
      isAiGenerated: isAiGenerated ? true : undefined,
      ...(normalizedColor ? { color: normalizedColor } : {}),
    };

    await shareTimerLink(currentTimer, showAlert);
  }

  // Duplicate current timer and switch editor in-place onto the copy
  async function duplicateTimer() {
    if (isSavingRef.current) return;

    const trimmedName = timerName.trim();
    if (!trimmedName) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationNameRequired"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (intervals.length === 0) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationIntervalRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (hasUnsavedChanges) {
      const saved = await persistTimerDraft({
        silent: true,
        showValidationAlerts: true,
      });
      if (!saved) return;
    }

    isSavingRef.current = true;
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      const savedTimers: Timer[] = data ? JSON.parse(data) : [];

      const sourceId =
        persistedTimerIdRef.current ?? editTimer?.id ?? `timer_${Date.now()}`;
      const sourceCreatedAt =
        persistedCreatedAtRef.current ?? editTimer?.createdAt ?? Date.now();
      const normalizedColor = normalizeWorkoutColor(workoutColor);
      const sourceTimer: Timer = {
        id: sourceId,
        name: trimmedName,
        rounds,
        intervals,
        createdAt: sourceCreatedAt,
        isAiGenerated: isAiGenerated ? true : undefined,
        ...(normalizedColor ? { color: normalizedColor } : {}),
      };

      const copyName = resolveSaveAsNewName(
        trimmedName,
        trimmedName,
        savedTimers.map((item) => item.name),
        t("createTimer.copySuffix")
      );
      const duplicated = cloneTimerAsNew(sourceTimer, { name: copyName });
      const nextTimers = [...savedTimers, duplicated];
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextTimers));

      await insertDuplicatedWorkoutInUnifiedOrder({
        type: "timer",
        sourceId: sourceTimer.id,
        duplicatedId: duplicated.id,
        timersBeforeDuplicate: savedTimers,
      });

      void logEvent("timer_duplicated", {
        interval_count: duplicated.intervals.length,
      });

      persistedTimerIdRef.current = duplicated.id;
      persistedCreatedAtRef.current = duplicated.createdAt;
      hasPersistedInitialImportRef.current = true;
      setTimerName(duplicated.name);
      setRounds(duplicated.rounds);
      setWorkoutColor(duplicated.color);
      setIntervals(duplicated.intervals);
      setInitialSnapshot(
        serializeTimerDraft(
          duplicated.name,
          duplicated.rounds,
          duplicated.intervals,
          duplicated.color
        )
      );
      resetHistory();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(t("common.duplicatedToast", { name: duplicated.name }));
    } catch (e) {
      recordNonFatalError(e, "storage.duplicateTimer");
      console.error(e);
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.saveError"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
    } finally {
      isSavingRef.current = false;
    }
  }

  // Delete entire timer
  function deleteTimer() {
    showAlert({
      title: t("createTimer.deleteConfirmTitle"),
      message: t("createTimer.deleteConfirmMessage", {
        name: timerName || t("createTimer.titleCreate"),
      }),
      icon: "warning",
      buttons: [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            const targetId = persistedTimerIdRef.current ?? editTimer?.id;
            if (!targetId) return;
            try {
              const data = await AsyncStorage.getItem(STORAGE_KEY);
              if (data) {
                const savedTimers: Timer[] = JSON.parse(data);
                const filtered = savedTimers.filter(
                  (item) => item.id !== targetId
                );
                await AsyncStorage.setItem(
                  STORAGE_KEY,
                  JSON.stringify(filtered)
                );
                void logEvent("timer_deleted", { count: 1 });
              }
              allowNextExit();
              navigation.popToTop();
            } catch (e) {
              recordNonFatalError(e, "storage.deleteTimer");
              console.error(e);
            }
          },
        },
      ],
    });
  }

  const canReorder = intervals.length >= 2;

  function exitReorderMode() {
    setIsReorderMode(false);
  }

  const handleReorderIntervals = useCallback(
    ({ data }: { data: Interval[] }) => {
      const changed =
        data.length !== intervals.length ||
        data.some((item, idx) => item.id !== intervals[idx]?.id);
      if (changed) {
        pushSnapshot(
          { name: timerName, rounds, workoutColor, intervals },
          { actionLabel: t("common.undoToast.move") }
        );
        setIntervals(data);
      }
    },
    [intervals, pushSnapshot, rounds, timerName, workoutColor]
  );

  const renderIntervalItem = useCallback(
    ({ item, drag, isActive }: ReorderableListRenderItemParams<Interval>) => {
      return (
        <TouchableOpacity
          testID={`interval-row-${item.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${formatSeconds(item.duration)}`}
          accessibilityHint={
            isReorderMode
              ? t("accessibility.dragToReorderHint")
              : canReorder
                ? t("accessibility.longPressToReorderHint")
                : undefined
          }
          activeOpacity={0.8}
          onPress={() => {
            if (!isReorderMode) {
              handleSelectInterval(item);
            }
          }}
          onLongPress={() => {
            if (isReorderMode) {
              drag();
            } else if (canReorder) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setIsReorderMode(true);
            }
          }}
          delayLongPress={250}
          style={[
            styles.intervalItem,
            { borderLeftColor: item.color || Colors.primary },
          ]}
        >
          {isReorderMode && (
            <TouchableOpacity
              testID={`interval-drag-handle-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={t("accessibility.reorderItemLabel", {
                name: item.name,
              })}
              accessibilityHint={t("accessibility.dragToReorderHint")}
              onPressIn={drag}
              style={styles.intervalDragHandle}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <MaterialIcons
                name="drag-indicator"
                size={20}
                color={isActive ? Colors.primary : Colors.textScale.muted}
              />
            </TouchableOpacity>
          )}

          <View style={styles.intervalInfo}>
            <Text style={styles.intervalName}>{item.name}</Text>
          </View>
          <Text style={styles.intervalDuration}>
            {formatSeconds(item.duration)}
          </Text>
        </TouchableOpacity>
      );
    },
    [isReorderMode, canReorder]
  );

  const listHeader = useMemo(
    () => (
      <View testID="interval-list-header" style={styles.intervalListHeader}>
        <Text style={styles.sectionTitle}>{t("createTimer.intervals")}</Text>
      </View>
    ),
    []
  );


  const renderTotalTimeBadge = (testID: string) => (
    <View
      testID={testID}
      accessibilityLabel={`${t("common.totalTime")}: ${formattedTotalTime}`}
      style={styles.totalTimeBadge}
    >
      <Ionicons name="time-outline" size={12} color={Colors.primary} />
      <Text
        style={styles.totalTimeBadgeText}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {formattedTotalTime}
      </Text>
    </View>
  );

  return (
    <View testID="timer-editor-container" style={styles.container}>
      <StatusBar style="dark" />

      {/* Top Header: Contextual Reorder Mode Header or Unified Collapsible Top Header Card */}
      {isReorderMode ? (
        <View
          testID="interval-reorder-header"
          style={[
            styles.reorderHeader,
            { paddingTop: Math.max(insets.top, Spacing.md) + Spacing.xs },
          ]}
        >
          <TouchableOpacity
            testID="btn-close-reorder"
            accessibilityRole="button"
            accessibilityLabel={t("common.cancel")}
            activeOpacity={0.6}
            onPress={exitReorderMode}
            style={editorHeaderStyles.backButton}
          >
            <Ionicons name="close" size={26} color={Colors.textScale.primary} />
          </TouchableOpacity>
          <Text
            accessibilityRole="header"
            style={styles.reorderHeaderTitle}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {t("createTimer.reorderTitle")}
          </Text>
          <TouchableOpacity
            testID="btn-done-reorder"
            accessibilityRole="button"
            accessibilityLabel={t("createTimer.doneReorder")}
            style={styles.doneReorderButton}
            activeOpacity={0.7}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              exitReorderMode();
            }}
          >
            <Text style={styles.doneReorderText}>
              {t("createTimer.doneReorder")}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <Animated.View
          testID="timer-editor-header"
          onLayout={handleHeaderLayout}
          style={[editorHeaderStyles.topCard, topCardAnimatedStyle]}
        >
          <Pressable
            testID="timer-header-expand-trigger"
            disabled={!isHeaderCollapsed && !isEditingHeaderTitle}
            onPress={handleHeaderPress}
          >
            <View
              testID="timer-header-content"
              onLayout={handleHeaderRow1Layout}
              style={editorHeaderStyles.topCardRow}
            >
              {!isDoneMode ? (
                <TouchableOpacity
                  testID="btn-back-create-timer"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.back")}
                  activeOpacity={0.6}
                  onPress={() => navigation.goBack()}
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
                testID="timer-header-name-field"
                style={[
                  editorHeaderStyles.nameFieldContainer,
                  nameFieldAnimatedStyle,
                ]}
              >
                <CollapsibleEditorTitle
                  value={timerName}
                  onChangeText={handleNameChange}
                  onFocus={handleTitleFocus}
                  onBlur={handleTitleBlur}
                  placeholder={t("createTimer.timerNamePlaceholder")}
                  accessibilityLabel={t("createTimer.timerNameLabel")}
                  inputRef={nameInputRef}
                  isCollapsed={isHeaderCollapsed}
                  titleContainerAnimatedStyle={titleContainerAnimatedStyle}
                  titleInputAnimatedStyle={titleInputAnimatedStyle}
                  collapsedTitleAnimatedStyle={collapsedTitleAnimatedStyle}
                  onTitleInputLayout={handleTitleInputLayout}
                  onCollapsedTitleLayout={handleCollapsedTitleLayout}
                  titleContainerTestID="timer-header-title-container"
                  inputTestID="input-timer-name"
                  inputLayerTestID="timer-header-input-layer"
                  collapsedLayerTestID="timer-header-collapsed-name-layer"
                  collapsedNameTestID="timer-header-collapsed-name"
                />

                <Animated.View
                  testID="timer-header-collapsed-meta"
                  pointerEvents={isHeaderCollapsed ? "auto" : "none"}
                  accessibilityElementsHidden={!isHeaderCollapsed}
                  importantForAccessibility={
                    isHeaderCollapsed ? "auto" : "no-hide-descendants"
                  }
                  style={collapsedMetaAnimatedStyle}
                >
                  <View
                    testID="timer-header-collapsed-meta-content"
                    onLayout={handleCollapsedMetaLayout}
                    style={editorHeaderStyles.collapsedSubheadContent}
                  >
                    <CollapsedWorkoutColorDot
                      color={workoutColor}
                      testID="timer-header-collapsed-color-dot"
                    />

                    <View
                      testID="timer-rounds-compact"
                      accessible={true}
                      accessibilityLabel={roundsAccessibilityLabel}
                      style={styles.compactRoundsBadge}
                    >
                      <Ionicons
                        name="repeat"
                        size={12}
                        color={Colors.textScale.secondary}
                      />
                      <Text style={styles.compactRoundsText}>
                        {String(rounds)}
                      </Text>
                    </View>

                    {renderTotalTimeBadge(
                      isHeaderCollapsed
                        ? "timer-total-time-badge"
                        : "timer-total-time-badge-collapsed"
                    )}
                  </View>
                </Animated.View>
              </Animated.View>

              <Animated.View
                testID="timer-header-compact-play-slot"
                pointerEvents="none"
                style={[
                  animatedHeaderPlayButtonStyles.compactPlaySlot,
                  compactPlaySlotAnimatedStyle,
                ]}
              />

              {isEditMode ? (
                <EditorKebabMenu
                  onShare={() => {
                    void shareTimer();
                  }}
                  shareLabel={t("common.share")}
                  shareItemTestID="btn-share-timer"
                  onDuplicate={duplicateTimer}
                  duplicateLabel={t("common.duplicate")}
                  duplicateItemTestID="btn-duplicate-timer"
                  onDelete={deleteTimer}
                  deleteLabel={t("createTimer.deleteConfirmTitle")}
                  triggerTestID="btn-timer-menu"
                  menuTestID="timer-kebab-menu"
                  deleteItemTestID="btn-delete-timer"
                />
              ) : null}
            </View>
          </Pressable>

          <Animated.View
            testID="timer-header-bottom-row"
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
              testID="timer-header-bottom-row-content"
              onLayout={handleBottomRowLayout}
              style={animatedHeaderPlayButtonStyles.expandedHeaderSecondRowContent}
            >
              <View
                testID="timer-header-rounds-section"
                style={styles.headerHalfSection}
              >
              <View
                testID="timer-header-rounds-label-row"
                style={styles.headerLabelRow}
              >
                <Text
                  testID="timer-header-rounds-label"
                  numberOfLines={1}
                  style={[
                    editorHeaderStyles.headerSectionLabel,
                    styles.headerInlineLabel,
                  ]}
                >
                  {t("createTimer.rounds")}
                </Text>
                {renderTotalTimeBadge(
                  isHeaderCollapsed
                    ? "timer-total-time-badge-expanded"
                    : "timer-total-time-badge"
                )}
              </View>

              <View
                testID="timer-rounds-control"
                style={styles.roundsControl}
              >
                <TouchableOpacity
                  testID="btn-rounds-decrement"
                  accessibilityRole="button"
                  accessibilityLabel={t("accessibility.decreaseRounds")}
                  accessibilityState={{ disabled: rounds <= 1 }}
                  onPress={handleDecrementRounds}
                  style={styles.roundButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="remove"
                    size={16}
                    color={Colors.neutralAction.text}
                  />
                </TouchableOpacity>
                <Text style={styles.roundsValue}>{rounds}</Text>
                <TouchableOpacity
                  testID="btn-rounds-increment"
                  accessibilityRole="button"
                  accessibilityLabel={t("accessibility.increaseRounds")}
                  onPress={handleIncrementRounds}
                  style={styles.roundButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="add"
                    size={16}
                    color={Colors.neutralAction.text}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <View
              testID="timer-header-color-section"
              style={[styles.headerHalfSection, styles.headerColorSection]}
            >
              <View
                testID="timer-header-color-label-row"
                style={styles.headerLabelRow}
              >
                <Text
                  testID="timer-header-color-label"
                  numberOfLines={1}
                  style={[
                    editorHeaderStyles.headerSectionLabel,
                    styles.headerInlineLabel,
                  ]}
                >
                  {t("createTimer.colorLabel")}
                </Text>
              </View>
              <WorkoutColorPalette
                color={workoutColor}
                onSelect={handleSelectColor}
                layout="grid"
                testID="timer-workout-color-palette"
                style={styles.headerColorPalette}
              />
            </View>

            <View
              testID="timer-header-play-divider"
              style={animatedHeaderPlayButtonStyles.headerPlayDivider}
            />

            <View
              testID="timer-header-expanded-play-slot"
              pointerEvents="none"
              style={animatedHeaderPlayButtonStyles.expandedPlaySlot}
            />
            </View>
          </Animated.View>

          <Animated.View
            testID="timer-header-play-button-animated"
            style={[
              animatedHeaderPlayButtonStyles.floatingPlayButtonContainer,
              playButtonAnimatedStyle,
            ]}
          >
            <TouchableOpacity
              testID="btn-start-timer"
              accessibilityRole="button"
              accessibilityLabel={t("common.play", {
                defaultValue: "Start",
              })}
              onPress={startTimer}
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
      )}

      {/* Import Banner */}
      {isImportMode && (
        <View testID="timer-import-banner" style={styles.importBanner}>
          <Ionicons name="download-outline" size={16} color={Colors.white} />
          <Text style={styles.importBannerText}>
            {t("createTimer.importBanner")}
          </Text>
        </View>
      )}

      {/* Interval Reorderable List Area */}
      <KeyboardViewport
        testID="create-timer-keyboard-viewport"
        style={styles.flex}
        scrollTargetRef={listRef}
      >
        <View testID="timer-editor-list-container" style={styles.listContainer}>
          <ReorderableList
            testID="interval-list"
            ref={listRef}
            data={intervals}
            keyExtractor={(item) => item.id}
            animationConfig={REORDER_SPRING_CONFIG}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            onDragEnd={handleReorderIntervals}
            onScroll={handleListScroll}
            onScrollStateChange={listScrollShadow.onScrollStateChange}
            scrollEventThrottle={16}
            renderItem={renderIntervalItem}
            ListHeaderComponent={listHeader}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: doneFooterMetrics.listBottomPadding },
            ]}
          />
          {isDoneMode && !isReorderMode ? (
            <ScrollShadow
              edge="bottom"
              visible={listScrollShadow.showBottomShadow}
              testID="timer-editor-bottom-shadow"
            />
          ) : null}
        </View>
      </KeyboardViewport>

      {isDoneMode && !isReorderMode ? (
        <EditorDoneFooter
          onPress={handleDonePress}
          onLayout={doneFooterMetrics.handleFooterLayout}
          containerTestID="timer-done-footer"
          buttonTestID="btn-done-create-timer"
        />
      ) : null}

      {/* Floating Undo + Add Interval FAB Row */}
      {!isReorderMode && (
        <EditorFabRow
          bottomOffset={doneFooterMetrics.fabBottomOffset}
          canUndo={canUndo}
          onUndo={handleUndo}
          onAdd={addInterval}
          addAccessibilityLabel={t("createTimer.addInterval")}
          addTestID="btn-add-interval"
          containerTestID="timer-add-interval-fab-container"
          undoTestID="btn-undo-timer"
        />
      )}

      {/* Edit Interval Bottom Sheet Modal */}
      <EditIntervalModal
        visible={showEditIntervalModal}
        interval={editingInterval}
        sequenceNumber={
          isAddingNewInterval
            ? intervals.length + 1
            : editingInterval
              ? Math.max(
                  1,
                  intervals.findIndex((int) => int.id === editingInterval.id) +
                    1
                )
              : 1
        }
        onClose={handleCloseIntervalModal}
        onUpdate={updateInterval}
        onDelete={deleteSelectedInterval}
        onDuplicate={duplicateSelectedInterval}
        onSelectExercise={handlePickExercise}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  flex: {
    flex: 1,
  },
  reorderHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  reorderHeaderTitle: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    flex: 1,
    marginHorizontal: Spacing.sm,
  },
  doneReorderButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
    minHeight: TOUCH_TARGET.icon,
    marginTop: 1,
  },
  doneReorderText: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.white,
    includeFontPadding: false,
  },
  headerHalfSection: {
    flex: 1,
    minWidth: 0,
  },
  headerColorSection: {
    paddingHorizontal: Spacing.sm,
  },
  headerColorPalette: {
    flex: 1,
  },
  headerLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.xs,
    minHeight: FontSize.lineHeight.xs + Spacing.xxs * 2,
    marginBottom: Spacing.inputLabelGap,
  },
  headerInlineLabel: {
    marginBottom: 0,
  },
  compactRoundsBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.screen,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    gap: Spacing.xs,
  },
  compactRoundsText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
  },
  roundsControl: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    minHeight: TOUCH_TARGET.min,
    backgroundColor: Colors.surface.screen,
    overflow: "hidden",
  },
  roundButton: {
    width: 36,
    alignSelf: "stretch",
    justifyContent: "center",
    alignItems: "center",
  },
  roundsValue: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  totalTimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    backgroundColor: Colors.surface.tintActive,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xxs,
    borderRadius: RADIUS.sm,
    gap: Spacing.xxs,
  },
  totalTimeBadgeText: {
    flexShrink: 1,
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  listContainer: {
    flex: 1,
    position: "relative",
  },
  importBanner: {
    flexDirection: "row",
    backgroundColor: Colors.accentDark,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  importBannerText: {
    color: Colors.white,
    fontFamily: "Poppins-SemiBold",
    fontSize: FontSize.xs,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  intervalListHeader: {
    paddingHorizontal: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  sectionTitle: {
    fontSize: FontSize.base,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.heading,
  },
  intervalItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.card,
    paddingVertical: Spacing.sm,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.md,
    marginBottom: Spacing.cardGap,
    borderRadius: RADIUS.md,
    borderLeftWidth: 6,
    borderLeftColor: Colors.primary,
    minHeight: TOUCH_TARGET.min,
    ...SHADOWS.card,
  },
  intervalDragHandle: {
    paddingRight: Spacing.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  intervalInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginLeft: Spacing.xs,
  },
  intervalName: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.heading,
    flex: 1,
  },
  intervalDuration: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Medium",
    color: Colors.textScale.secondary,
    marginRight: Spacing.xs,
  },
  doneModeBottomRow: {
    paddingLeft: Spacing.screen,
  },
});
