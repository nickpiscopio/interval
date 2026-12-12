import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { CommonActions } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { ScrollShadow } from "../components/ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
  getRotatedSlots,
  upsertRoutine,
} from "../services/routineService";
import {
  getLiftingWorkouts,
  saveLiftingWorkouts,
} from "../services/liftingService";
import {
  cloneLiftingWorkoutAsNew,
  cloneTimerAsNew,
} from "../utils/workoutCopyHelpers";
import type { DecodedSharedRoutine } from "../utils/timerSharing";
import { recordRoutineCreated } from "../services/badgeService";
import { logEvent } from "../services/analyticsService";
import { useAlert } from "../context/AlertContext";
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
const PRIMARY_FAB_SIZE = 56;
const HEADER_COLLAPSE_SCROLL_DELTA = 8;
const HEADER_ANIMATION_DURATION_MS = 200;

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
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const existingRoutine = route.params?.routine;
  const importedRoutine = route.params?.importedRoutine;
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
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState<boolean>(false);
  const scrollCollapseRef = useRef<{
    isCollapsed: boolean;
    lastY: number;
    anchorY: number;
    direction: "down" | "up" | null;
  }>({
    isCollapsed: false,
    lastY: 0,
    anchorY: 0,
    direction: null,
  });
  const collapseProgress = useSharedValue(0);
  const nameInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const pendingFocusRef = useRef<boolean>(false);
  const pickerScrollShadow = useScrollShadow();

  const setHeaderCollapsed = useCallback(
    (collapsed: boolean) => {
      if (scrollCollapseRef.current.isCollapsed === collapsed) return;
      scrollCollapseRef.current.isCollapsed = collapsed;
      setIsHeaderCollapsed(collapsed);
      collapseProgress.value = withTiming(collapsed ? 1 : 0, {
        duration: HEADER_ANIMATION_DURATION_MS,
      });
      if (collapsed) {
        Keyboard.dismiss();
      }
    },
    [collapseProgress]
  );

  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;
      const rawOffsetY = contentOffset.y;
      const maxScrollY =
        contentSize?.height && layoutMeasurement?.height
          ? Math.max(0, contentSize.height - layoutMeasurement.height)
          : null;
      if (maxScrollY !== null && maxScrollY > 0 && rawOffsetY > maxScrollY) {
        return;
      }

      const state = scrollCollapseRef.current;
      const clampedY = Math.max(0, rawOffsetY);
      if (clampedY <= 0) {
        state.lastY = 0;
        state.anchorY = 0;
        state.direction = null;
        setHeaderCollapsed(false);
        return;
      }

      const stepDelta = clampedY - state.lastY;
      if (stepDelta !== 0) {
        const nextDirection: "down" | "up" = stepDelta > 0 ? "down" : "up";
        const targetCollapsed = nextDirection === "down";
        if (state.direction !== nextDirection) {
          state.anchorY = state.lastY;
          state.direction = nextDirection;
        }
        const travel = Math.abs(clampedY - state.anchorY);
        if (
          state.isCollapsed !== targetCollapsed &&
          travel > HEADER_COLLAPSE_SCROLL_DELTA
        ) {
          setHeaderCollapsed(targetCollapsed);
          state.anchorY = clampedY;
        }
      }

      state.lastY = clampedY;
    },
    [setHeaderCollapsed]
  );

  const handleExpandAndFocus = useCallback(() => {
    const state = scrollCollapseRef.current;
    if (!state.isCollapsed) return;
    pendingFocusRef.current = true;
    state.anchorY = state.lastY;
    state.direction = null;
    setHeaderCollapsed(false);
  }, [setHeaderCollapsed]);

  useEffect(() => {
    if (!isHeaderCollapsed && pendingFocusRef.current) {
      pendingFocusRef.current = false;
      nameInputRef.current?.focus();
    }
  }, [isHeaderCollapsed]);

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
      }
    }
    void loadAvailableWorkouts();
    return () => {
      mounted = false;
    };
  }, [existingRoutine]);

  const hasAvailableWorkouts = timers.length > 0 || liftingWorkouts.length > 0;
  const hasUnsavedChanges =
    isImportMode ||
    (initialSnapshot !== null &&
      serializeRoutineDraft(name, slots) !== initialSnapshot);

  function handleAddSlot(
    workoutType: RoutineWorkoutType,
    workoutId: string,
    workoutName: string,
    workoutColor?: string
  ) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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

  function handleRemoveSlot(slotId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSlots((prev) => prev.filter((item) => item.slotId !== slotId));
  }

  async function handleSave(): Promise<boolean> {
    if (isSaving) return false;

    const trimmedName = name.trim();
    if (!trimmedName) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return false;
    }

    if (slots.length === 0) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationSlotsRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return false;
    }

    setIsSaving(true);
    try {
      let persistedSlots: RoutineSlot[];

      if (isImportMode && importedRoutine) {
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

        persistedSlots = slots.map((s) => {
          let resolvedWorkoutId = s.workoutId;
          if (s.bundledRefIndex !== undefined) {
            resolvedWorkoutId =
              s.workoutType === "timer"
                ? (remappedTimerIds.get(s.bundledRefIndex) ?? s.workoutId)
                : (remappedLiftingIds.get(s.bundledRefIndex) ?? s.workoutId);
          }
          return {
            slotId: s.slotId,
            workoutType: s.workoutType,
            workoutId: resolvedWorkoutId,
          };
        });
      } else {
        persistedSlots = slots.map((s) => ({
          slotId: s.slotId,
          workoutType: s.workoutType,
          workoutId: s.workoutId,
        }));
      }

      const routineToSave: Routine = {
        id: isEditing && existingRoutine ? existingRoutine.id : generateRoutineId(),
        name: trimmedName,
        createdAt: isEditing && existingRoutine ? existingRoutine.createdAt : Date.now(),
        lastPerformedAt: isEditing && existingRoutine ? existingRoutine.lastPerformedAt : undefined,
        headIndex: 0,
        slots: persistedSlots,
      };

      await upsertRoutine(routineToSave);
      if (!isEditing) {
        await recordRoutineCreated();
      }

      const timerCount = persistedSlots.filter(
        (s) => s.workoutType === "timer"
      ).length;
      const liftingCount = persistedSlots.length - timerCount;

      void logEvent("routine_created", {
        mode: isEditing ? "edit" : "create",
        slot_count: persistedSlots.length,
        timer_count: timerCount,
        lifting_count: liftingCount,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return true;
    } finally {
      setIsSaving(false);
    }
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: handleSave,
  });

  function handleDelete() {
    if (!existingRoutine) return;
    showAlert({
      title: t("routines.deleteConfirmTitle"),
      message: t("routines.deleteConfirmMessage", {
        name: existingRoutine.name,
      }),
      icon: "trash",
      buttons: [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            await deleteRoutine(existingRoutine.id);
            void logEvent("routine_deleted", {
              slot_count: existingRoutine.slots.length,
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
    []
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.formHeaderSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.inputLabel}>{t("routines.workoutsLabel")}</Text>
          {slots.length > 1 && (
            <Text style={styles.reorderHint}>{t("routines.reorderHint")}</Text>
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

  const fabBottomOffset = Math.max(insets.bottom, Spacing.md) + Spacing.sm;
  const listBottomPadding = fabBottomOffset + PRIMARY_FAB_SIZE + Spacing.md;
  const expandedTopPadding = Math.max(insets.top, Spacing.md) + Spacing.sm;
  const collapsedTopPadding = Math.max(insets.top, Spacing.sm) + Spacing.xs;
  const expandedBottomPadding = Spacing.md;
  const collapsedBottomPadding = Spacing.sm;
  const trimmedDisplayName = name.trim();

  const topCardAnimatedStyle = useAnimatedStyle(() => {
    const p = collapseProgress.value;
    return {
      paddingTop:
        expandedTopPadding + (collapsedTopPadding - expandedTopPadding) * p,
      paddingBottom:
        expandedBottomPadding +
        (collapsedBottomPadding - expandedBottomPadding) * p,
    };
  }, [expandedTopPadding, collapsedTopPadding]);

  const nameFieldAnimatedStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, collapseProgress.value));
    const expandedRatio = 1 - p;
    const alpha = expandedRatio.toFixed(3);
    return {
      minHeight: TOUCH_TARGET.min + (TOUCH_TARGET.icon - TOUCH_TARGET.min) * p,
      borderWidth: expandedRatio,
      borderColor: `rgba(209, 213, 219, ${alpha})`,
      backgroundColor: `rgba(255, 255, 255, ${alpha})`,
      borderRadius: RADIUS.md * expandedRatio,
      paddingHorizontal: Spacing.md + (Spacing.xs - Spacing.md) * p,
    };
  });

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

  return (
    <View testID="routine-editor-container" style={styles.container}>
      <StatusBar style="dark" />

      <View testID="routine-editor-header" style={styles.topCard}>
        <Pressable
          testID="routine-header-expand-trigger"
          disabled={!isHeaderCollapsed}
          onPress={handleExpandAndFocus}
        >
          <Animated.View
            testID="routine-header-content"
            style={[styles.topCardRow, topCardAnimatedStyle]}
          >
            <TouchableOpacity
              testID="btn-back-create-routine"
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
              activeOpacity={0.6}
              onPress={handleBackPress}
              style={styles.backButton}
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

            <Animated.View
              testID="routine-header-name-field"
              style={[styles.nameFieldContainer, nameFieldAnimatedStyle]}
            >
              {isHeaderCollapsed ? (
                <Text
                  testID="routine-header-collapsed-name"
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={[
                    styles.collapsedNameText,
                    !trimmedDisplayName && styles.collapsedNamePlaceholder,
                  ]}
                >
                  {trimmedDisplayName || t("routines.namePlaceholder")}
                </Text>
              ) : (
                <TextInput
                  ref={nameInputRef}
                  testID="input-routine-name"
                  accessibilityLabel={t("routines.nameLabel")}
                  style={styles.textInput}
                  value={name}
                  onChangeText={setName}
                  placeholder={t("routines.namePlaceholder")}
                  placeholderTextColor={Colors.textScale.muted}
                  returnKeyType="done"
                />
              )}
            </Animated.View>

            {isEditing ? (
              <TouchableOpacity
                testID="btn-delete-routine"
                accessibilityRole="button"
                accessibilityLabel={t("routines.deleteRoutine")}
                style={styles.deleteIconButton}
                activeOpacity={0.7}
                onPress={handleDelete}
              >
                <Ionicons
                  name="trash-outline"
                  size={22}
                  color={Colors.destructive}
                />
              </TouchableOpacity>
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
            onDragEnd={({ data }) => setSlots(data)}
            onScroll={handleListScroll}
            renderItem={renderSlotItem}
            ListHeaderComponent={listHeader}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            contentContainerStyle={{
              paddingBottom: listBottomPadding,
            }}
          />
        </View>
      </KeyboardViewport>

      <View
        testID="routine-add-workout-fab-container"
        style={[styles.fabContainer, { bottom: fabBottomOffset }]}
      >
        <TouchableOpacity
          testID="btn-add-routine-slot"
          accessibilityRole="button"
          accessibilityLabel={t("routines.addWorkout")}
          style={styles.primaryFab}
          activeOpacity={0.85}
          onPress={handleOpenPicker}
        >
          <Ionicons name="add" size={28} color={Colors.white} />
        </TouchableOpacity>
      </View>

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
  topCard: {
    backgroundColor: Colors.surface.card,
    borderBottomLeftRadius: RADIUS.md,
    borderBottomRightRadius: RADIUS.md,
    zIndex: 10,
    ...SHADOWS.card,
  },
  topCardRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.screen,
    gap: Spacing.sm,
  },
  backButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -10,
    backgroundColor: Colors.transparent,
  },
  nameFieldContainer: {
    flex: 1,
    justifyContent: "center",
  },
  collapsedNameText: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  collapsedNamePlaceholder: {
    color: Colors.textScale.muted,
    fontFamily: FontSize.fontFamily.medium,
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
  inputLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  textInput: {
    backgroundColor: Colors.transparent,
    borderWidth: 0,
    borderColor: Colors.transparent,
    paddingHorizontal: 0,
    minHeight: TOUCH_TARGET.min,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
  },
  sectionHeaderRow: {
    marginBottom: Spacing.sm,
  },
  reorderHint: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.muted,
    marginTop: 2,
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
  fabContainer: {
    position: "absolute",
    right: Spacing.screen,
    alignItems: "center",
    zIndex: 20,
  },
  primaryFab: {
    width: PRIMARY_FAB_SIZE,
    height: PRIMARY_FAB_SIZE,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...SHADOWS.fab,
  },
  deleteIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.destructive,
    backgroundColor: Colors.destructiveSurface,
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
