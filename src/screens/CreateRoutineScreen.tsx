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
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { ScrollShadow } from "../components/ScrollShadow";
import { EditorKebabMenu } from "../components/EditorKebabMenu";
import { shareRoutineLink } from "../services/shareService";
import { EditorFabRow } from "../components/EditorFabRow";
import {
  EditorDoneFooter,
  executeEditorDonePress,
  useEditorDoneFooterMetrics,
} from "../components/EditorDoneFooter";
import { useScrollShadow } from "../hooks/useScrollShadow";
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
import { CollapsibleEditorTitle } from "../components/CollapsibleEditorTitle";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";

import { RootStackScreenProps } from "../types";
import {
  Routine,
  RoutineSlot,
  RoutineWorkoutType,
  generateRoutineId,
  generateSlotId,
} from "../model/Routine";
import { normalizeWorkoutColor } from "../model/Interval";
import { Timer } from "../model/Timer";
import { LiftingWorkout } from "../model/LiftingWorkout";
import {
  deleteRoutine,
  getRoutines,
  getRotatedSlots,
  upsertRoutine,
} from "../services/routineService";
import {
  getLiftingWorkouts,
  saveLiftingWorkouts,
} from "../services/liftingService";
import {
  cloneLiftingWorkoutAsNew,
  cloneRoutineAsNew,
  cloneTimerAsNew,
  resolveSaveAsNewName,
} from "../utils/workoutCopyHelpers";
import type { DecodedSharedRoutine } from "../utils/timerSharing";
import { recordRoutineCreated } from "../services/badgeService";
import { logEvent } from "../services/analyticsService";
import { recordNonFatalError } from "../services/crashlyticsService";
import { useAlert } from "../context/AlertContext";
import { useToast } from "../context/ToastContext";
import ReorderableList, {
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";
import { BottomSheetFrame } from "../components/BottomSheetFrame";
import { KeyboardViewport } from "../components/KeyboardViewport";
import { getWorkoutColorAccentStyle } from "../components/WorkoutColorDropdown";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, {
  RADIUS,
  REORDER_SPRING_CONFIG,
  SHADOWS,
  TOUCH_TARGET,
} from "../constants/Spacing";

const TIMERS_STORAGE_KEY = "@hiit_timers";
const PICKER_SHEET_SNAP_POINTS = ["90%"];

interface DraftRoutineSlot extends RoutineSlot {
  workoutName: string;
  workoutColor?: string;
  bundledRefIndex?: number;
}

function buildImportedDraftSlots(
  importedRoutine?: DecodedSharedRoutine
): DraftRoutineSlot[] {
  if (!importedRoutine) return [];
  const draft: DraftRoutineSlot[] = [];
  for (const slot of importedRoutine.slots) {
    if (slot.workoutType === "timer") {
      const bundled = importedRoutine.bundledTimers[slot.refIndex];
      if (bundled) {
        draft.push({
          slotId: slot.slotId,
          workoutType: "timer",
          workoutId: bundled.id,
          workoutName: bundled.name,
          workoutColor: normalizeWorkoutColor(bundled.color),
          bundledRefIndex: slot.refIndex,
        });
      }
    } else {
      const bundled = importedRoutine.bundledLiftingWorkouts[slot.refIndex];
      if (bundled) {
        draft.push({
          slotId: slot.slotId,
          workoutType: "lifting",
          workoutId: bundled.id,
          workoutName: bundled.name,
          workoutColor: normalizeWorkoutColor(bundled.color),
          bundledRefIndex: slot.refIndex,
        });
      }
    }
  }
  return draft;
}

function serializeRoutineDraft(
  name: string,
  slots: DraftRoutineSlot[]
): string {
  return JSON.stringify({
    name,
    slots: slots.map((s) => ({
      slotId: s.slotId,
      workoutType: s.workoutType,
      workoutId: s.workoutId,
    })),
  });
}

export default function CreateRoutineScreen({
  route,
  navigation,
}: RootStackScreenProps<"CreateRoutine">) {
  const { showAlert } = useAlert();
  const { showToast } = useToast();
  const existingRoutine = route.params?.routine;
  const importedRoutine = route.params?.importedRoutine;
  const isDoneMode = Boolean(route.params?.doneMode);
  const isImportMode = Boolean(importedRoutine);
  const isEditing = Boolean(existingRoutine) && !isImportMode;

  const initialImportedSlots = useMemo(
    () => buildImportedDraftSlots(importedRoutine),
    [importedRoutine]
  );

  const [name, setName] = useState<string>(
    importedRoutine?.name ?? existingRoutine?.name ?? ""
  );
  const [timers, setTimers] = useState<Timer[]>([]);
  const [liftingWorkouts, setLiftingWorkouts] = useState<LiftingWorkout[]>([]);
  const [slots, setSlots] = useState<DraftRoutineSlot[]>(() =>
    isImportMode ? initialImportedSlots : []
  );
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(() =>
    isImportMode || existingRoutine ? null : serializeRoutineDraft("", [])
  );
  const [isPickerVisible, setIsPickerVisible] = useState<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const persistedRoutineIdRef = useRef<string | null>(
    isEditing && existingRoutine ? existingRoutine.id : null
  );
  const persistedCreatedAtRef = useRef<number | null>(
    isEditing && existingRoutine ? existingRoutine.createdAt : null
  );
  const persistedLastPerformedAtRef = useRef<number | undefined>(
    isEditing && existingRoutine ? existingRoutine.lastPerformedAt : undefined
  );
  const hasPersistedInitialImportRef = useRef<boolean>(false);
  const hasRecordedCreatedBadgeRef = useRef<boolean>(isEditing);
  const duplicatedRoutineIdRef = useRef<string | null>(null);
  const hasUpdatedPrevDetailRouteRef = useRef<boolean>(false);
  const pickerScrollShadow = useScrollShadow();
  const listScrollShadow = useScrollShadow();

  const {
    isHeaderCollapsed,
    isEditingHeaderTitle,
    nameInputRef,
    metrics,
    handleHeaderLayout,
    handleTitleInputLayout,
    handleCollapsedTitleLayout,
    handleListScroll,
    handleHeaderPress,
    handleTitleFocus,
    handleTitleBlur,
    topCardAnimatedStyle,
    nameFieldAnimatedStyle,
    titleContainerAnimatedStyle,
    titleInputAnimatedStyle,
    collapsedTitleAnimatedStyle,
  } = useCollapsibleEditorHeader();

  const doneFooterMetrics = useEditorDoneFooterMetrics(isDoneMode, metrics);

  const { canUndo, pushSnapshot, popSnapshot, resetHistory } =
    useEditorUndoHistory<{ name: string; slots: DraftRoutineSlot[] }>();

  const handleOpenPicker = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pickerScrollShadow.reset();
    setIsPickerVisible(true);
  }, [pickerScrollShadow]);

  const handleClosePicker = useCallback(() => {
    pickerScrollShadow.reset();
    setIsPickerVisible(false);
  }, [pickerScrollShadow]);

  useEffect(() => {
    let mounted = true;
    async function loadAvailableWorkouts() {
      let loadedTimers: Timer[] = [];
      try {
        const raw = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            loadedTimers = (parsed as Timer[]).map((item) => ({
              ...item,
              color: normalizeWorkoutColor(item.color),
            }));
          }
        }
      } catch {
        loadedTimers = [];
      }

      const loadedLifting = await getLiftingWorkouts();
      if (!mounted) return;

      setTimers(loadedTimers);
      setLiftingWorkouts(loadedLifting);

      if (existingRoutine && !isImportMode) {
        persistedRoutineIdRef.current = existingRoutine.id;
        persistedCreatedAtRef.current = existingRoutine.createdAt;
        persistedLastPerformedAtRef.current = existingRoutine.lastPerformedAt;
        setName(existingRoutine.name);
        const timerMap = new Map(loadedTimers.map((item) => [item.id, item]));
        const liftingMap = new Map(
          loadedLifting.map((item) => [item.id, item])
        );

        const initialDraftSlots: DraftRoutineSlot[] = [];
        for (const { slot } of getRotatedSlots(existingRoutine)) {
          if (slot.workoutType === "timer") {
            const timer = timerMap.get(slot.workoutId);
            if (timer) {
              initialDraftSlots.push({
                ...slot,
                workoutName: timer.name,
                workoutColor: timer.color,
              });
            }
          } else {
            const workout = liftingMap.get(slot.workoutId);
            if (workout) {
              initialDraftSlots.push({
                ...slot,
                workoutName: workout.name,
                workoutColor: workout.color,
              });
            }
          }
        }
        setSlots(initialDraftSlots);
        setInitialSnapshot(
          serializeRoutineDraft(existingRoutine.name, initialDraftSlots)
        );
        resetHistory();
      }
    }
    void loadAvailableWorkouts();
    return () => {
      mounted = false;
    };
  }, [existingRoutine, isImportMode, resetHistory]);

  const hasAvailableWorkouts = timers.length > 0 || liftingWorkouts.length > 0;
  const hasUnsavedChanges =
    (isImportMode && !hasPersistedInitialImportRef.current) ||
    (initialSnapshot !== null &&
      serializeRoutineDraft(name, slots) !== initialSnapshot);

  const handleNameChange = useCallback(
    (nextText: string) => {
      const hasNewline = /[\r\n]/.test(nextText);
      const sanitized = hasNewline
        ? sanitizeEditorNameInput(nextText)
        : nextText;
      if (hasNewline) {
        Keyboard.dismiss();
      }
      if (sanitized === name) return;
      pushSnapshot(
        { name, slots },
        {
          coalesceKey: "name",
          actionLabel: t("common.undoToast.nameChange"),
        }
      );
      setName(sanitized);
    },
    [name, pushSnapshot, slots]
  );

  function handleAddSlot(
    workoutType: RoutineWorkoutType,
    workoutId: string,
    workoutName: string,
    workoutColor?: string
  ) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pushSnapshot({ name, slots }, { actionLabel: t("common.undoToast.add") });
    setSlots((prev) => [
      ...prev,
      {
        slotId: generateSlotId(),
        workoutType,
        workoutId,
        workoutName,
        workoutColor,
      },
    ]);
    handleClosePicker();
  }

  const handleRemoveSlot = useCallback(
    (slotId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      pushSnapshot(
        { name, slots },
        { actionLabel: t("common.undoToast.delete") }
      );
      setSlots((prev) => prev.filter((item) => item.slotId !== slotId));
    },
    [name, pushSnapshot, slots]
  );

  const handleReorderSlots = useCallback(
    ({ data }: { data: DraftRoutineSlot[] }) => {
      const changed =
        data.length !== slots.length ||
        data.some((item, idx) => item.slotId !== slots[idx]?.slotId);
      if (changed) {
        pushSnapshot(
          { name, slots },
          { actionLabel: t("common.undoToast.move") }
        );
        setSlots(data);
      }
    },
    [name, pushSnapshot, slots]
  );

  const handleUndo = useCallback(() => {
    const popped = popSnapshot();
    if (!popped) return;
    const { snapshot: previous, actionLabel } = popped;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setName(previous.name);
    setSlots(previous.slots);
    showToast(actionLabel ?? t("common.undoToast.fallback"));
  }, [popSnapshot, showToast]);

  async function persistRoutine(options: {
    silent: boolean;
    showValidationAlerts?: boolean;
    onDiscard?: () => void;
  }): Promise<boolean> {
    if (isSavingRef.current) return false;

    const shouldShowValidationAlerts =
      options.showValidationAlerts ?? !options.silent;
    const validationButtons = buildValidationAlertButtons(options.onDiscard);

    const trimmedName = name.trim();
    if (!trimmedName) {
      if (shouldShowValidationAlerts) {
        showAlert({
          title: t("routines.validationTitle"),
          message: t("routines.validationNameRequired"),
          icon: "warning",
          buttons: validationButtons,
        });
      }
      return false;
    }

    if (slots.length === 0) {
      if (shouldShowValidationAlerts) {
        showAlert({
          title: t("routines.validationTitle"),
          message: t("routines.validationSlotsRequired"),
          icon: "warning",
          buttons: validationButtons,
        });
      }
      return false;
    }

    isSavingRef.current = true;
    try {
      let persistedSlots: RoutineSlot[];
      let nextDraftSlots = slots;

      if (
        isImportMode &&
        importedRoutine &&
        !hasPersistedInitialImportRef.current
      ) {
        const now = Date.now();
        const remappedTimerIds = new Map<number, string>();
        const remappedLiftingIds = new Map<number, string>();
        const newTimersToSave: Timer[] = [];
        const newLiftingToSave: LiftingWorkout[] = [];

        for (const slot of slots) {
          if (slot.bundledRefIndex === undefined) continue;
          if (slot.workoutType === "timer") {
            if (!remappedTimerIds.has(slot.bundledRefIndex)) {
              const sourceTimer =
                importedRoutine.bundledTimers[slot.bundledRefIndex];
              if (sourceTimer) {
                const cloned = cloneTimerAsNew(sourceTimer, {
                  name: sourceTimer.name,
                  now: now + newTimersToSave.length,
                });
                remappedTimerIds.set(slot.bundledRefIndex, cloned.id);
                newTimersToSave.push(cloned);
              }
            }
          } else if (!remappedLiftingIds.has(slot.bundledRefIndex)) {
            const sourceLifting =
              importedRoutine.bundledLiftingWorkouts[slot.bundledRefIndex];
            if (sourceLifting) {
              const cloned = cloneLiftingWorkoutAsNew(sourceLifting, {
                name: sourceLifting.name,
                now: now + newLiftingToSave.length,
              });
              remappedLiftingIds.set(slot.bundledRefIndex, cloned.id);
              newLiftingToSave.push(cloned);
            }
          }
        }

        if (newTimersToSave.length > 0) {
          const existingRaw = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
          const existingTimers: Timer[] = existingRaw
            ? JSON.parse(existingRaw)
            : [];
          await AsyncStorage.setItem(
            TIMERS_STORAGE_KEY,
            JSON.stringify([...existingTimers, ...newTimersToSave])
          );
        }

        if (newLiftingToSave.length > 0) {
          const existingLifting = await getLiftingWorkouts();
          await saveLiftingWorkouts([...existingLifting, ...newLiftingToSave]);
        }

        nextDraftSlots = slots.map((s) => {
          let resolvedWorkoutId = s.workoutId;
          if (s.bundledRefIndex !== undefined) {
            resolvedWorkoutId =
              s.workoutType === "timer"
                ? (remappedTimerIds.get(s.bundledRefIndex) ?? s.workoutId)
                : (remappedLiftingIds.get(s.bundledRefIndex) ?? s.workoutId);
          }
          return {
            ...s,
            workoutId: resolvedWorkoutId,
            bundledRefIndex: undefined,
          };
        });

        persistedSlots = nextDraftSlots.map((s) => ({
          slotId: s.slotId,
          workoutType: s.workoutType,
          workoutId: s.workoutId,
        }));
        hasPersistedInitialImportRef.current = true;
        setSlots(nextDraftSlots);
      } else {
        persistedSlots = slots.map((s) => ({
          slotId: s.slotId,
          workoutType: s.workoutType,
          workoutId: s.workoutId,
        }));
      }

      const routineId = persistedRoutineIdRef.current ?? generateRoutineId();
      const createdAt = persistedCreatedAtRef.current ?? Date.now();
      persistedRoutineIdRef.current = routineId;
      persistedCreatedAtRef.current = createdAt;

      const routineToSave: Routine = {
        id: routineId,
        name: trimmedName,
        createdAt,
        lastPerformedAt: persistedLastPerformedAtRef.current,
        headIndex: 0,
        slots: persistedSlots,
      };

      await upsertRoutine(routineToSave);
      if (!hasRecordedCreatedBadgeRef.current) {
        hasRecordedCreatedBadgeRef.current = true;
        await recordRoutineCreated();
      }

      setInitialSnapshot(serializeRoutineDraft(name, nextDraftSlots));

      const timerCount = persistedSlots.filter(
        (s) => s.workoutType === "timer"
      ).length;
      const liftingCount = persistedSlots.length - timerCount;

      if (!options.silent) {
        void logEvent("routine_created", {
          mode: isEditing ? "edit" : "create",
          slot_count: persistedSlots.length,
          timer_count: timerCount,
          lifting_count: liftingCount,
        });

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast(t("common.savedToast", { name: trimmedName }));
      }
      return true;
    } finally {
      isSavingRef.current = false;
    }
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: (context) =>
      persistRoutine({ silent: false, onDiscard: context?.onDiscard }),
    autoSaveOnBack: true,
    onBackExit: isDoneMode ? handleDonePress : undefined,
  });

  useEditorAutoSaveOnBackground({
    hasUnsavedChanges,
    onAutoSave: () => persistRoutine({ silent: true }),
  });

  async function handleShare() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (slots.length === 0) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationSlotsRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    const currentRoutine: Routine = {
      id:
        persistedRoutineIdRef.current ??
        existingRoutine?.id ??
        generateRoutineId(),
      name: trimmedName,
      createdAt:
        persistedCreatedAtRef.current ??
        existingRoutine?.createdAt ??
        Date.now(),
      lastPerformedAt: persistedLastPerformedAtRef.current,
      headIndex: existingRoutine?.headIndex ?? 0,
      slots: slots.map((s) => ({
        slotId: s.slotId,
        workoutType: s.workoutType,
        workoutId: s.workoutId,
      })),
    };

    await shareRoutineLink(currentRoutine, timers, liftingWorkouts, showAlert);
  }

  async function handleDuplicate() {
    if (isSavingRef.current) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (slots.length === 0) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationSlotsRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok"), style: "default" }],
      });
      return;
    }

    if (hasUnsavedChanges) {
      const saved = await persistRoutine({
        silent: true,
        showValidationAlerts: true,
      });
      if (!saved) return;
    }

    isSavingRef.current = true;
    try {
      const existingRoutines = await getRoutines();
      const sourceId =
        persistedRoutineIdRef.current ??
        existingRoutine?.id ??
        generateRoutineId();
      const sourceCreatedAt =
        persistedCreatedAtRef.current ??
        existingRoutine?.createdAt ??
        Date.now();
      const sourceRoutine: Routine = {
        id: sourceId,
        name: trimmedName,
        createdAt: sourceCreatedAt,
        lastPerformedAt: persistedLastPerformedAtRef.current,
        headIndex: 0,
        slots: slots.map((s) => ({
          slotId: s.slotId,
          workoutType: s.workoutType,
          workoutId: s.workoutId,
        })),
      };

      const copyName = resolveSaveAsNewName(
        trimmedName,
        trimmedName,
        existingRoutines.map((r) => r.name),
        t("createTimer.copySuffix")
      );
      const duplicated = cloneRoutineAsNew(sourceRoutine, { name: copyName });
      await upsertRoutine(duplicated);

      void logEvent("routine_duplicated", {
        slot_count: duplicated.slots.length,
      });

      const clonedDraftSlots: DraftRoutineSlot[] = duplicated.slots.map(
        (clonedSlot, index) => ({
          ...clonedSlot,
          workoutName: slots[index]?.workoutName ?? "",
          workoutColor: slots[index]?.workoutColor,
        })
      );

      persistedRoutineIdRef.current = duplicated.id;
      persistedCreatedAtRef.current = duplicated.createdAt;
      persistedLastPerformedAtRef.current = undefined;
      hasPersistedInitialImportRef.current = true;
      duplicatedRoutineIdRef.current = duplicated.id;

      if (route.params?.returnTo === "RoutineDetail") {
        let updatedPrevRoute = false;
        if (typeof navigation.getState === "function") {
          const state = navigation.getState();
          const routes = state?.routes;
          if (Array.isArray(routes) && routes.length >= 2) {
            const prevRoute = routes[routes.length - 2];
            if (prevRoute?.name === "RoutineDetail" && prevRoute.key) {
              navigation.dispatch({
                ...CommonActions.setParams({ routineId: duplicated.id }),
                source: prevRoute.key,
              });
              updatedPrevRoute = true;
            }
          }
        }
        hasUpdatedPrevDetailRouteRef.current = updatedPrevRoute;
      }

      setName(duplicated.name);
      setSlots(clonedDraftSlots);
      setInitialSnapshot(
        serializeRoutineDraft(duplicated.name, clonedDraftSlots)
      );
      resetHistory();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(t("common.duplicatedToast", { name: duplicated.name }));
    } catch (error) {
      recordNonFatalError(error, "storage.duplicateRoutine");
      console.error(error);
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
    const targetId = persistedRoutineIdRef.current ?? existingRoutine?.id;
    if (!targetId) return;
    const targetName = name.trim() || existingRoutine?.name || "";
    showAlert({
      title: t("routines.deleteConfirmTitle"),
      message: t("routines.deleteConfirmMessage", {
        name: targetName,
      }),
      icon: "trash",
      buttons: [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            await deleteRoutine(targetId);
            void logEvent("routine_deleted", {
              slot_count: slots.length,
            });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            allowNextExit();
            navigation.popToTop();
          },
        },
      ],
    });
  }

  const renderSlotItem = useCallback(
    ({
      item,
      drag,
      isActive,
    }: ReorderableListRenderItemParams<DraftRoutineSlot>) => {
      const isLifting = item.workoutType === "lifting";
      return (
        <View
          testID={`routine-slot-row-${item.slotId}`}
          style={[
            styles.slotCard,
            getWorkoutColorAccentStyle(item.workoutColor),
          ]}
        >
          <TouchableOpacity
            testID={`drag-handle-slot-${item.slotId}`}
            accessibilityRole="button"
            accessibilityLabel={t("accessibility.reorderItemLabel", {
              name: item.workoutName,
            })}
            accessibilityHint={t("accessibility.dragToReorderHint")}
            onPressIn={drag}
            style={styles.dragHandle}
            hitSlop={{
              top: Spacing.sm,
              bottom: Spacing.sm,
              left: Spacing.sm,
              right: Spacing.sm,
            }}
          >
            <MaterialIcons
              name="drag-indicator"
              size={22}
              color={isActive ? Colors.primary : Colors.textScale.muted}
            />
          </TouchableOpacity>

          <View style={styles.slotInfo}>
            <Text style={styles.slotName} numberOfLines={1}>
              {item.workoutName}
            </Text>
            <View style={styles.slotTypeRow}>
              <Ionicons
                name={isLifting ? "barbell" : "timer-outline"}
                size={12}
                color={Colors.primary}
              />
              <Text style={styles.slotTypeText}>
                {isLifting
                  ? t("selectTimer.liftingTypeBadge")
                  : t("selectTimer.timerTypeBadge")}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            testID={`btn-remove-slot-${item.slotId}`}
            accessibilityRole="button"
            accessibilityLabel={t("routines.removeSlot")}
            style={styles.removeSlotButton}
            onPress={() => handleRemoveSlot(item.slotId)}
          >
            <Ionicons
              name="close-circle"
              size={22}
              color={Colors.textScale.muted}
            />
          </TouchableOpacity>
        </View>
      );
    },
    [handleRemoveSlot]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.formHeaderSection}>
        <View style={styles.sectionHeaderRow}>
          <Text testID="routine-workouts-heading" style={styles.sectionTitle}>
            {t("routines.workoutsLabel")}
          </Text>
          {slots.length > 1 && (
            <Text testID="routine-reorder-hint" style={styles.reorderHint}>
              {t("routines.reorderHint")}
            </Text>
          )}
        </View>

        {slots.length === 0 && (
          <Text testID="empty-routine-slots" style={styles.emptySlotsHint}>
            {t("routines.emptySlotsHint")}
          </Text>
        )}
      </View>
    ),
    [slots.length]
  );


  async function handleBackPress() {
    if (
      route.params?.returnTo === "RoutineDetail" &&
      duplicatedRoutineIdRef.current &&
      !hasUpdatedPrevDetailRouteRef.current
    ) {
      const targetRoutineId = duplicatedRoutineIdRef.current;
      if (hasUnsavedChanges) {
        const saved = await persistRoutine({
          silent: false,
          onDiscard: () => {
            allowNextExit();
            navigation.navigate("RoutineDetail", {
              routineId: targetRoutineId,
            });
          },
        });
        if (!saved) return;
      }
      allowNextExit();
      navigation.navigate("RoutineDetail", {
        routineId: targetRoutineId,
      });
      return;
    }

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
      persistDraft: persistRoutine,
      allowNextExit,
      navigation,
      getReturnFocus: () => ({
        targetTab: "routines",
        highlightItemId:
          persistedRoutineIdRef.current ??
          (isEditing ? existingRoutine?.id : undefined),
      }),
    });
  }

  return (
    <View testID="routine-editor-container" style={styles.container}>
      <StatusBar style="dark" />

      <View
        testID="routine-editor-header"
        onLayout={handleHeaderLayout}
        style={editorHeaderStyles.topCard}
      >
        <Pressable
          testID="routine-header-expand-trigger"
          disabled={!isHeaderCollapsed && !isEditingHeaderTitle}
          onPress={handleHeaderPress}
        >
          <Animated.View
            testID="routine-header-content"
            style={[editorHeaderStyles.topCardRow, topCardAnimatedStyle]}
          >
            {!isDoneMode ? (
              <TouchableOpacity
                testID="btn-back-create-routine"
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
              testID="routine-header-name-field"
              style={[
                editorHeaderStyles.nameFieldContainer,
                nameFieldAnimatedStyle,
              ]}
            >
              <CollapsibleEditorTitle
                value={name}
                onChangeText={handleNameChange}
                onFocus={handleTitleFocus}
                onBlur={handleTitleBlur}
                placeholder={t("routines.namePlaceholder")}
                accessibilityLabel={t("routines.nameLabel")}
                inputRef={nameInputRef}
                isCollapsed={isHeaderCollapsed}
                titleContainerAnimatedStyle={titleContainerAnimatedStyle}
                titleInputAnimatedStyle={titleInputAnimatedStyle}
                collapsedTitleAnimatedStyle={collapsedTitleAnimatedStyle}
                onTitleInputLayout={handleTitleInputLayout}
                onCollapsedTitleLayout={handleCollapsedTitleLayout}
                titleContainerTestID="routine-header-title-container"
                inputTestID="input-routine-name"
                inputLayerTestID="routine-header-input-layer"
                collapsedLayerTestID="routine-header-collapsed-name-layer"
                collapsedNameTestID="routine-header-collapsed-name"
              />
            </Animated.View>

            {isEditing ? (
              <EditorKebabMenu
                onShare={() => {
                  void handleShare();
                }}
                shareLabel={t("common.share")}
                shareItemTestID="btn-share-routine"
                onDuplicate={handleDuplicate}
                duplicateLabel={t("common.duplicate")}
                duplicateItemTestID="btn-duplicate-routine"
                onDelete={handleDelete}
                deleteLabel={t("routines.deleteRoutine")}
                triggerTestID="btn-routine-menu"
                menuTestID="routine-kebab-menu"
                deleteItemTestID="btn-delete-routine"
              />
            ) : null}
          </Animated.View>
        </Pressable>
      </View>

      {isImportMode && (
        <View testID="routine-import-banner" style={styles.importBanner}>
          <Ionicons name="download-outline" size={16} color={Colors.white} />
          <Text style={styles.importBannerText}>{t("routines.importBanner")}</Text>
        </View>
      )}

      <KeyboardViewport
        testID="create-routine-keyboard-viewport"
        style={styles.flex}
      >
        <View
          testID="routine-editor-list-container"
          style={styles.listContainer}
        >
          <ReorderableList
            testID="routine-slots-reorderable-list"
            data={slots}
            keyExtractor={(item) => item.slotId}
            animationConfig={REORDER_SPRING_CONFIG}
            activeScale={1.03}
            onDragEnd={handleReorderSlots}
            onScroll={handleListScroll}
            onScrollStateChange={listScrollShadow.onScrollStateChange}
            renderItem={renderSlotItem}
            ListHeaderComponent={listHeader}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            contentContainerStyle={{
              paddingBottom: doneFooterMetrics.listBottomPadding,
            }}
          />
          {isDoneMode ? (
            <ScrollShadow
              edge="bottom"
              visible={listScrollShadow.showBottomShadow}
              testID="routine-editor-bottom-shadow"
            />
          ) : null}
        </View>
      </KeyboardViewport>

      {isDoneMode ? (
        <EditorDoneFooter
          onPress={handleDonePress}
          onLayout={doneFooterMetrics.handleFooterLayout}
          containerTestID="routine-done-footer"
          buttonTestID="btn-done-create-routine"
        />
      ) : null}

      <EditorFabRow
        bottomOffset={doneFooterMetrics.fabBottomOffset}
        canUndo={canUndo}
        onUndo={handleUndo}
        onAdd={handleOpenPicker}
        addAccessibilityLabel={t("routines.addWorkout")}
        addTestID="btn-add-routine-slot"
        containerTestID="routine-add-workout-fab-container"
        undoTestID="btn-undo-routine"
      />

      <BottomSheetFrame
        visible={isPickerVisible}
        onClose={handleClosePicker}
        snapPoints={hasAvailableWorkouts ? PICKER_SHEET_SNAP_POINTS : undefined}
      >
        {isPickerVisible && (
        <>
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>
            {t("routines.pickerTitle")}
          </Text>
          <TouchableOpacity
            testID="btn-close-workout-picker"
            accessibilityRole="button"
            accessibilityLabel={t("common.close")}
            style={styles.sheetCloseButton}
            onPress={handleClosePicker}
          >
            <Ionicons name="close" size={24} color={Colors.textScale.primary} />
          </TouchableOpacity>
        </View>

        {!hasAvailableWorkouts ? (
          <View style={styles.pickerEmptyContainer}>
            <Text style={styles.pickerEmptyText}>
              {t("routines.pickerEmpty")}
            </Text>
          </View>
        ) : (
          <View
            testID="routine-picker-scroll-wrapper"
            style={styles.pickerScrollWrapper}
          >
            <ScrollShadow
              edge="top"
              visible={pickerScrollShadow.showTopShadow}
              style={styles.pickerScrollShadow}
              testID="routine-picker-scroll-shadow"
            />
            <BottomSheetScrollView
              testID="routine-picker-scroll-view"
              style={styles.pickerScroll}
              contentContainerStyle={styles.pickerScrollContent}
              showsVerticalScrollIndicator={false}
              {...pickerScrollShadow.scrollProps}
            >
              {liftingWorkouts.length > 0 && (
                <View style={styles.pickerSection}>
                  <Text style={styles.pickerSectionLabel}>
                    {t("routines.liftingSection")}
                  </Text>
                  {liftingWorkouts.map((workout) => (
                    <TouchableOpacity
                      key={`pick-lifting-${workout.id}`}
                      testID={`pick-lifting-${workout.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={workout.name}
                      style={[
                        styles.pickerRow,
                        getWorkoutColorAccentStyle(workout.color),
                      ]}
                      activeOpacity={0.75}
                      onPress={() =>
                        handleAddSlot(
                          "lifting",
                          workout.id,
                          workout.name,
                          workout.color
                        )
                      }
                    >
                      <View style={styles.pickerIconWrap}>
                        <Ionicons
                          name="barbell"
                          size={18}
                          color={Colors.primary}
                        />
                      </View>
                      <Text style={styles.pickerRowTitle} numberOfLines={1}>
                        {workout.name}
                      </Text>
                      <Ionicons
                        name="add-circle"
                        size={22}
                        color={Colors.primary}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {timers.length > 0 && (
                <View style={styles.pickerSection}>
                  <Text style={styles.pickerSectionLabel}>
                    {t("routines.timersSection")}
                  </Text>
                  {timers.map((timer) => (
                    <TouchableOpacity
                      key={`pick-timer-${timer.id}`}
                      testID={`pick-timer-${timer.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={timer.name}
                      style={[
                        styles.pickerRow,
                        getWorkoutColorAccentStyle(timer.color),
                      ]}
                      activeOpacity={0.75}
                      onPress={() =>
                        handleAddSlot("timer", timer.id, timer.name, timer.color)
                      }
                    >
                      <View style={styles.pickerIconWrap}>
                        <Ionicons
                          name="timer-outline"
                          size={18}
                          color={Colors.primary}
                        />
                      </View>
                      <Text style={styles.pickerRowTitle} numberOfLines={1}>
                        {timer.name}
                      </Text>
                      <Ionicons
                        name="add-circle"
                        size={22}
                        color={Colors.primary}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </BottomSheetScrollView>
          </View>
        )}
        </>
        )}
      </BottomSheetFrame>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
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
  formHeaderSection: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  sectionTitle: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.heading,
  },
  sectionHeaderRow: {
    marginBottom: Spacing.md,
  },
  reorderHint: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    marginTop: 2,
    lineHeight: FontSize.lineHeight.xs,
  },
  emptySlotsHint: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    lineHeight: FontSize.lineHeight.sm,
    marginBottom: Spacing.sm,
  },
  slotCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.cardGap,
    paddingVertical: Spacing.sm,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.sm,
    gap: Spacing.sm,
    ...SHADOWS.card,
  },
  dragHandle: {
    width: 32,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  slotInfo: {
    flex: 1,
  },
  slotName: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  slotTypeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  slotTypeText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.primary,
  },
  removeSlotButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -Spacing.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: Spacing.sm,
  },
  sheetTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  sheetCloseButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerEmptyContainer: {
    paddingVertical: Spacing.xl,
    alignItems: "center",
  },
  pickerEmptyText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.secondary,
    textAlign: "center",
  },
  pickerScrollWrapper: {
    flex: 1,
    position: "relative",
  },
  pickerScrollShadow: {
    left: -Spacing.md,
    right: -Spacing.md,
  },
  pickerScroll: {
    flex: 1,
  },
  pickerScrollContent: {
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.md,
  },
  pickerSection: {
    marginBottom: Spacing.md,
  },
  pickerSectionLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.xs,
  },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    padding: Spacing.sm,
    marginBottom: Spacing.xs,
    gap: Spacing.sm,
  },
  pickerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerRowTitle: {
    flex: 1,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
  },
});
