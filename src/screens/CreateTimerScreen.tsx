import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import * as Haptics from "expo-haptics";
import ReorderableList, {
  ReorderableListRef,
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";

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
import {
  KeyboardViewport,
  KeyboardViewportTextInput,
} from "../components/KeyboardViewport";
import { ScreenHeader } from "../components/ScreenHeader";
import {
  WorkoutColorTray,
  WorkoutColorTrigger,
} from "../components/WorkoutColorDropdown";
import { t } from "../i18n";
import { useAlert } from "../context/AlertContext";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import {
  cloneTimerAsNew,
  resolveSaveAsNewName,
} from "../utils/workoutCopyHelpers";
import Spacing, { RADIUS, TOUCH_TARGET, SHADOWS, REORDER_SPRING_CONFIG } from "../constants/Spacing";
import FontSize from "../constants/FontSize";
import Colors from "../constants/Colors";

const STORAGE_KEY = "@hiit_timers";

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
  const insets = useSafeAreaInsets();
  const listRef = useRef<ReorderableListRef>(null);

  const editTimer = route.params?.timer;
  const isImportMode = Boolean(
    editTimer &&
      typeof editTimer.id === "string" &&
      editTimer.id.startsWith("ai_") &&
      !editTimer.createdAt
  );

  // Form State
  const [timerName, setTimerName] = useState("");
  const [rounds, setRounds] = useState(3);
  const [workoutColor, setWorkoutColor] = useState<string | undefined>(
    undefined
  );
  const [isColorTrayOpen, setIsColorTrayOpen] = useState<boolean>(false);
  const [isAiGenerated, setIsAiGenerated] = useState<boolean>(false);
  const [intervals, setIntervals] = useState<Interval[]>([
    { id: "init_1", name: "High Interval", duration: 30, color: "#1ACC6C" },
    { id: "init_2", name: "Low Interval", duration: 15, color: "#3B82F6" }
  ]);
  const [editingInterval, setEditingInterval] = useState<Interval | null>(null);
  const [isAddingNewInterval, setIsAddingNewInterval] = useState<boolean>(false);
  const [showEditIntervalModal, setShowEditIntervalModal] = useState<boolean>(false);
  const editingIntervalRef = useRef<Interval | null>(null);
  const isAddingNewIntervalRef = useRef<boolean>(false);
  const isClosingModalRef = useRef<boolean>(false);
  const scrollShadow = useScrollShadow();
  const [isReorderMode, setIsReorderMode] = useState<boolean>(false);
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);

  // Initialize form if in edit/import mode
  useEffect(() => {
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
      setIsColorTrayOpen(false);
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
      setIsColorTrayOpen(false);
      setIsAiGenerated(false);
      const initial: Interval[] = [
        { id: generateIntervalId(), name: "High Interval", duration: 30, color: "#1ACC6C" },
        { id: generateIntervalId(), name: "Low Interval", duration: 15, color: "#3B82F6" }
      ];
      setIntervals(initial);
      setInitialSnapshot(serializeTimerDraft("", 3, initial, undefined));
    }
  }, [editTimer]);

  const hasUnsavedChanges =
    initialSnapshot !== null &&
    serializeTimerDraft(timerName, rounds, intervals, workoutColor) !==
      initialSnapshot;

  const isSaved = Boolean(editTimer && editTimer.createdAt && !isImportMode);
  const fallbackTitle = isSaved ? t("createTimer.titleEdit") : t("createTimer.titleCreate");
  const headerTitle = timerName.trim().length > 0 ? timerName.trim() : fallbackTitle;
  const totalTimeSeconds =
    rounds *
    intervals.reduce((sum, interval) => sum + Math.max(0, interval.duration), 0);
  const formattedTotalTime = formatSeconds(totalTimeSeconds);

  // Action: Open Edit Modal for Interval
  function handleSelectInterval(interval: Interval) {
    isClosingModalRef.current = false;
    isAddingNewIntervalRef.current = false;
    editingIntervalRef.current = interval;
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
      color: INTERVAL_COLOR_PALETTE[intervals.length % INTERVAL_COLOR_PALETTE.length]
    };
    isClosingModalRef.current = false;
    isAddingNewIntervalRef.current = true;
    editingIntervalRef.current = newInterval;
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
    const isNameOnlyUpdate = Object.keys(fields).length === 1 && "name" in fields;
    if (!isNameOnlyUpdate) {
      setEditingInterval(updatedInterval);
    }
    if (!isAddingNewIntervalRef.current && !isNameOnlyUpdate) {
      setIntervals((prev) =>
        prev.map((int) => (int.id === current.id ? updatedInterval : int))
      );
    }
  }

  function resolveIntervalDefaults(interval: Interval, addingNew: boolean) {
    const seqNum = addingNew
      ? intervals.length + 1
      : Math.max(1, intervals.findIndex((int) => int.id === interval.id) + 1);
    const defaultName = t("createTimer.defaultIntervalName", { number: seqNum });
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
      setIntervals((prev) =>
        prev.some((int) => int.id === finalInterval.id)
          ? prev.map((int) => (int.id === finalInterval.id ? finalInterval : int))
          : [...prev, finalInterval]
      );
      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 50);
    } else {
      setIntervals((prev) =>
        prev.map((int) =>
          int.id === currentEditing.id
            ? {
                ...int,
                ...currentEditing,
                name: resolvedName,
                duration: resolvedDuration > 0 ? resolvedDuration : int.duration,
              }
            : int
        )
      );
    }

    editingIntervalRef.current = null;
    isAddingNewIntervalRef.current = false;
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
      setIntervals((prev) => [...prev, committedInterval, duplicated]);
      editingIntervalRef.current = duplicated;
      isAddingNewIntervalRef.current = false;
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
    setIntervals(updated);
    editingIntervalRef.current = duplicated;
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
    const updated = intervals.filter((int) => int.id !== currentEditing.id);
    setIntervals(updated);
    isClosingModalRef.current = true;
    editingIntervalRef.current = null;
    setShowEditIntervalModal(false);
    setEditingInterval(null);
  }

  async function persistTimer(
    timerToSave: Timer,
    savedTimers: Timer[],
    existingIndex: number,
    skipNavigate = false
  ): Promise<boolean> {
    try {
      const nextTimers = [...savedTimers];
      if (existingIndex >= 0) {
        // Update existing timer
        nextTimers[existingIndex] = timerToSave;
      } else {
        // Create new timer
        nextTimers.push(timerToSave);
      }

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextTimers));
      void logEvent("timer_saved", {
        mode: existingIndex >= 0 ? "edit" : "create",
        is_ai_generated: Boolean(timerToSave.isAiGenerated),
        interval_count: timerToSave.intervals.length,
        rounds: timerToSave.rounds,
        total_seconds: totalTimeSeconds,
      });
      if (!skipNavigate) {
        allowNextExit();
        navigation.popToTop();
      }
      return true;
    } catch (e) {
      recordNonFatalError(e, "storage.saveTimer");
      console.error(e);
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.saveError"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return false;
    }
  }

  // Save Timer to local database
  async function saveTimer(options?: {
    directOverwrite?: boolean;
    skipNavigate?: boolean;
  }): Promise<boolean> {
    if (!timerName.trim()) {
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.validationNameRequired"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return false;
    }

    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      const savedTimers: Timer[] = data ? JSON.parse(data) : [];

      const normalizedColor = normalizeWorkoutColor(workoutColor);
      const timerToSave: Timer = {
        id: editTimer?.id || `timer_${Date.now()}`,
        name: timerName.trim(),
        rounds,
        intervals,
        createdAt: editTimer?.createdAt || Date.now(),
        isAiGenerated: isAiGenerated ? true : undefined,
        ...(normalizedColor ? { color: normalizedColor } : {}),
      };

      const existingIndex = savedTimers.findIndex(
        (item) => item.id === timerToSave.id
      );

      if (
        existingIndex >= 0 &&
        editTimer &&
        !isImportMode &&
        !options?.directOverwrite
      ) {
        const originalName = editTimer.name ?? "";
        showAlert({
          title: t("common.saveChangesTitle"),
          message: t("createTimer.saveOverwriteMessage", {
            name: originalName || timerToSave.name,
          }),
          icon: "help",
          showCloseButton: true,
          cancelable: true,
          buttons: [
            {
              text: t("common.overwrite"),
              style: "destructive",
              onPress: () => {
                void persistTimer(timerToSave, savedTimers, existingIndex);
              },
            },
            {
              text: t("common.saveAsNew"),
              style: "default",
              onPress: () => {
                const resolvedName = resolveSaveAsNewName(
                  timerName,
                  originalName,
                  savedTimers.map((item) => item.name),
                  t("createTimer.copySuffix")
                );
                const clonedTimer = cloneTimerAsNew(timerToSave, {
                  name: resolvedName,
                });
                void persistTimer(clonedTimer, savedTimers, -1);
              },
            },
          ],
        });
        return false;
      }

      return await persistTimer(
        timerToSave,
        savedTimers,
        existingIndex,
        options?.skipNavigate
      );
    } catch (e) {
      recordNonFatalError(e, "storage.saveTimer");
      console.error(e);
      showAlert({
        title: t("common.appName"),
        message: t("createTimer.saveError"),
        icon: "error",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return false;
    }
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: () => saveTimer({ directOverwrite: true, skipNavigate: true }),
  });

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
      id: editTimer?.id || "temp_timer",
      name: timerName.trim(),
      rounds,
      intervals,
      createdAt: isImportMode ? 0 : editTimer?.createdAt || Date.now(),
      isAiGenerated: isAiGenerated ? true : undefined,
      ...(normalizedColor ? { color: normalizedColor } : {}),
    };

    navigation.navigate("Timer", { timer: unsavedTimer });
  }

  // Delete entire timer
  function deleteTimer() {
    showAlert({
      title: t("createTimer.deleteConfirmTitle"),
      message: t("createTimer.deleteConfirmMessage", { name: timerName || t("createTimer.titleCreate") }),
      icon: "warning",
      buttons: [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            if (!editTimer) return;
            try {
              const data = await AsyncStorage.getItem(STORAGE_KEY);
              if (data) {
                const savedTimers: Timer[] = JSON.parse(data);
                const filtered = savedTimers.filter((t) => t.id !== editTimer.id);
                await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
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

  const renderIntervalItem = React.useCallback(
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
          <Text style={styles.intervalDuration}>{formatSeconds(item.duration)}</Text>
        </TouchableOpacity>
      );
    },
    [isReorderMode, canReorder]
  );

  return (
    <KeyboardViewport
      testID="create-timer-keyboard-viewport"
      style={styles.container}
      scrollTargetRef={listRef}
    >
      {/* Header Container */}
      <View>
        {/* Custom In-Screen Navigation Header */}
        {isReorderMode ? (
          <View
            testID="interval-reorder-header"
            style={[styles.header, { paddingTop: Math.max(insets.top, Spacing.md) + Spacing.xs }]}
          >
            <TouchableOpacity
              testID="btn-close-reorder"
              accessibilityRole="button"
              accessibilityLabel={t("common.cancel")}
              activeOpacity={0.6}
              onPress={exitReorderMode}
              style={styles.backButton}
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
              <Text style={styles.doneReorderText}>{t("createTimer.doneReorder")}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScreenHeader
            title={headerTitle}
            onBack={() => navigation.goBack()}
          />
        )}

        {/* Header Banner */}
        {isImportMode && (
          <View style={styles.importBanner}>
            <Ionicons name="download-outline" size={16} color={Colors.white} />
            <Text style={styles.importBannerText}>{t("createTimer.importBanner")}</Text>
          </View>
        )}

        {/* Fixed Intervals Section Header (kept outside ReorderableList for stable drag offsets) */}
        <View testID="interval-list-header" style={styles.intervalListHeader}>
          <Text style={styles.sectionTitle}>{t("createTimer.intervals")}</Text>
          {!isReorderMode && (
            <TouchableOpacity
              testID="btn-add-interval"
              accessibilityRole="button"
              accessibilityLabel={t("createTimer.addInterval")}
              style={styles.addIntervalLink}
              onPress={addInterval}
              activeOpacity={0.7}
            >
              <Ionicons
                name="add-circle"
                size={18}
                color={Colors.primary}
                style={styles.addIntervalIcon}
              />
              <Text style={styles.addIntervalLinkText}>{t("createTimer.addInterval")}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Interval Reorderable List Area */}
      <View style={styles.listContainer}>
        <ReorderableList
          testID="interval-list"
          ref={listRef}
          data={intervals}
          keyExtractor={(item) => item.id}
          animationConfig={REORDER_SPRING_CONFIG}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          onDragEnd={({ data }) => {
            setIntervals(data);
          }}
          onScrollStateChange={scrollShadow.onScrollStateChange}
          scrollEventThrottle={16}
          renderItem={renderIntervalItem}
          contentContainerStyle={styles.scrollContent}
        />
        <ScrollShadow
          edge="top"
          visible={scrollShadow.showTopShadow}
          testID="timer-editor-header-shadow"
        />
        <ScrollShadow
          edge="bottom"
          visible={scrollShadow.showBottomShadow}
          offset={!isReorderMode ? RADIUS.md : 0}
          testID="timer-editor-footer-shadow"
        />
      </View>

      {/* Bottom Docked Timer Details Card */}
      {!isReorderMode && (
        <View
          testID="bottom-docked-container"
          pointerEvents="box-none"
          style={[styles.bottomContainer, { paddingBottom: Math.max(insets.bottom, Spacing.md) }]}
        >
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>{t("createTimer.titleDetails")}</Text>
            <View
              testID="timer-total-time-badge"
              accessibilityLabel={`${t("common.totalTime")}: ${formattedTotalTime}`}
              style={styles.totalTimeBadge}
            >
              <Ionicons name="time-outline" size={12} color="#1D4ED8" />
              <Text style={styles.totalTimeBadgeText}>{formattedTotalTime}</Text>
            </View>
          </View>

          <View
            style={[
              styles.editorInputRow,
              isColorTrayOpen && styles.editorInputRowTrayOpen,
            ]}
          >
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t("createTimer.timerNameLabel")}</Text>
              <View style={styles.timerNameRow}>
                <WorkoutColorTrigger
                  color={workoutColor}
                  isOpen={isColorTrayOpen}
                  onToggle={() => setIsColorTrayOpen((prev) => !prev)}
                />
                <KeyboardViewportTextInput
                  accessibilityLabel={t("createTimer.timerNameLabel")}
                  style={[styles.editorTextInput, styles.timerNameInput]}
                  value={timerName}
                  onChangeText={setTimerName}
                  placeholder={t("createTimer.timerNamePlaceholder")}
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            </View>

            <View style={[styles.inputGroup, { flex: 0.55 }]}>
              <Text style={styles.inputLabel}>{t("createTimer.rounds")}</Text>
              <View testID="timer-rounds-control" style={styles.roundsControl}>
                <TouchableOpacity
                  testID="btn-rounds-decrement"
                  accessibilityRole="button"
                  accessibilityLabel={t("accessibility.decreaseRounds")}
                  accessibilityState={{ disabled: rounds <= 1 }}
                  onPress={() => setRounds(Math.max(1, rounds - 1))}
                  style={styles.roundButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="remove" size={16} color="#4B5563" />
                </TouchableOpacity>
                <Text style={styles.roundsValue}>{rounds}</Text>
                <TouchableOpacity
                  testID="btn-rounds-increment"
                  accessibilityRole="button"
                  accessibilityLabel={t("accessibility.increaseRounds")}
                  onPress={() => setRounds(rounds + 1)}
                  style={styles.roundButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="add" size={16} color="#4B5563" />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <WorkoutColorTray
            color={workoutColor}
            isOpen={isColorTrayOpen}
            onSelect={(nextColor) => {
              setWorkoutColor(nextColor);
              setIsColorTrayOpen(false);
            }}
            style={styles.colorTray}
          />

          {/* Timer Icon-Only Actions */}
          <View style={styles.timerActions}>
            {editTimer && !isImportMode && (
              <TouchableOpacity
                testID="btn-delete-timer"
                accessibilityRole="button"
                accessibilityLabel={t("common.delete")}
                onPress={deleteTimer}
                style={styles.deleteIconButton}
              >
                <Ionicons name="trash-outline" size={22} color="#E63946" />
              </TouchableOpacity>
            )}
            <View style={styles.actionSpacer} />
            <TouchableOpacity
              testID="btn-save-timer"
              accessibilityRole="button"
              accessibilityLabel={t("common.save")}
              onPress={() => {
                void saveTimer();
              }}
              style={styles.saveIconButton}
            >
              <Ionicons name="save-outline" size={22} color="#4B5563" />
            </TouchableOpacity>
            <TouchableOpacity
              testID="btn-start-timer"
              accessibilityRole="button"
              accessibilityLabel={t("common.play", { defaultValue: "Start" })}
              onPress={startTimer}
              style={styles.startIconButton}
            >
              <Ionicons name="play" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
        </View>
      )}

      {/* Edit Interval Bottom Sheet Modal */}
      <EditIntervalModal
        visible={showEditIntervalModal}
        interval={editingInterval}
        sequenceNumber={
          isAddingNewInterval
            ? intervals.length + 1
            : editingInterval
            ? Math.max(1, intervals.findIndex((int) => int.id === editingInterval.id) + 1)
            : 1
        }
        onClose={handleCloseIntervalModal}
        onUpdate={updateInterval}
        onDelete={deleteSelectedInterval}
        onDuplicate={duplicateSelectedInterval}
        onSelectExercise={handlePickExercise}
      />
    </KeyboardViewport>
  );
}

const styles = StyleSheet.create({
  container: {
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
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl + RADIUS.md,
  },
  intervalListHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.md + Spacing.xs,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  sectionTitle: {
    fontSize: FontSize.md,
    lineHeight: FontSize.lineHeight.md,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
  },
  addIntervalLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  addIntervalIcon: {
    transform: [{ translateY: -1 }],
  },
  addIntervalLinkText: {
    fontSize: FontSize.sm,
    fontFamily: "Poppins-Bold",
    fontWeight: "700",
    color: Colors.primary,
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
    borderWidth: 1,
    borderColor: "transparent",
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
  bottomContainer: {
    backgroundColor: "transparent",
    marginTop: -RADIUS.md,
    zIndex: 1,
    paddingHorizontal: Spacing.md,
    paddingTop: 0,
  },
  card: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    ...SHADOWS.card,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  cardTitle: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.heading,
  },
  totalTimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.tintActive,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    gap: 4,
  },
  totalTimeBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1D4ED8",
  },
  editorInputRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  editorInputRowTrayOpen: {
    marginBottom: 0,
  },
  timerNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  timerNameInput: {
    flex: 1,
  },
  colorTray: {
    marginBottom: Spacing.md,
  },
  inputGroup: {
    flex: 1,
  },
  inputLabel: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  editorTextInput: {
    minHeight: TOUCH_TARGET.min,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Regular",
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.screen,
  },
  roundsControl: {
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
    flex: 1,
    alignSelf: "stretch",
    justifyContent: "center",
    alignItems: "center",
  },
  roundsValue: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.primary,
    paddingHorizontal: Spacing.sm,
    textAlign: "center",
  },
  timerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  actionSpacer: {
    flex: 1,
  },
  deleteIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.destructive,
    backgroundColor: Colors.destructiveSurface,
    justifyContent: "center",
    alignItems: "center",
  },
  saveIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.neutralAction.border,
    backgroundColor: Colors.neutralAction.surface,
    justifyContent: "center",
    alignItems: "center",
  },
  startIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
});
