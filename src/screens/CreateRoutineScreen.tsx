import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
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
  ReorderableListRef,
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";
import { BottomSheetFrame } from "../components/BottomSheetFrame";
import { KeyboardViewport } from "../components/KeyboardViewport";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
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
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const existingRoutine = route.params?.routine;
  const importedRoutine = route.params?.importedRoutine;
  const returnTo = route.params?.returnTo;
  const isImportMode = Boolean(importedRoutine);
  const isEditing = Boolean(existingRoutine) && !isImportMode;

  const initialImportedSlots = useMemo(
    () => buildImportedDraftSlots(importedRoutine),
    [importedRoutine]
  );

  const [name, setName] = useState<string>(
    importedRoutine?.name ?? existingRoutine?.name ?? ""
  );
  const [footerHeight, setFooterHeight] = useState(0);
  const [timers, setTimers] = useState<Timer[]>([]);
  const [liftingWorkouts, setLiftingWorkouts] = useState<LiftingWorkout[]>([]);
  const [slots, setSlots] = useState<DraftRoutineSlot[]>(() =>
    isImportMode ? initialImportedSlots : []
  );
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(() =>
    isImportMode
      ? serializeRoutineDraft(importedRoutine?.name ?? "", initialImportedSlots)
      : existingRoutine
        ? null
        : serializeRoutineDraft("", [])
  );
  const [isPickerVisible, setIsPickerVisible] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const listScrollShadow = useScrollShadow();
  const pickerScrollShadow = useScrollShadow();
  const listRef = useRef<ReorderableListRef>(null);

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
    initialSnapshot !== null &&
    serializeRoutineDraft(name, slots) !== initialSnapshot;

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

  async function handleSave(options?: {
    skipNavigate?: boolean;
  }): Promise<boolean> {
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
      if (!options?.skipNavigate) {
        allowNextExit();
        if (isEditing && returnTo === "RoutineDetail") {
          navigation.goBack();
        } else {
          navigation.navigate("Root");
        }
      }
      return true;
    } finally {
      setIsSaving(false);
    }
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: () => handleSave({ skipNavigate: true }),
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
      index,
      drag,
      isActive,
    }: ReorderableListRenderItemParams<DraftRoutineSlot>) => {
      const isLifting = item.workoutType === "lifting";
      return (
        <View
          testID={`routine-slot-row-${item.slotId}`}
          style={[
            styles.slotCard,
            item.workoutColor && {
              borderLeftWidth: 6,
              borderLeftColor: item.workoutColor,
            },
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

          <View style={styles.slotOrderBadge}>
            <Text maxFontSizeMultiplier={1.3} style={styles.slotOrderText}>
              {index + 1}
            </Text>
          </View>

          <View style={styles.slotInfo}>
            <Text style={styles.slotName} numberOfLines={1}>
              {item.workoutName}
            </Text>
            <View style={styles.slotTypeRow}>
              <Ionicons
                name={isLifting ? "barbell" : "timer-outline"}
                size={12}
                color={isLifting ? Colors.primaryDark : Colors.primary}
              />
              <Text
                style={[
                  styles.slotTypeText,
                  isLifting && styles.slotTypeLiftingText,
                ]}
              >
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
        <Text style={styles.inputLabel}>{t("routines.nameLabel")}</Text>
        <TextInput
          testID="input-routine-name"
          accessibilityLabel={t("routines.nameLabel")}
          style={styles.textInput}
          value={name}
          onChangeText={setName}
          placeholder={t("routines.namePlaceholder")}
          placeholderTextColor={Colors.textScale.muted}
          returnKeyType="done"
        />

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
    [name, slots.length]
  );

  const listFooter = useMemo(
    () => (
      <View style={styles.formFooterSection}>
        <TouchableOpacity
          testID="btn-add-routine-slot"
          accessibilityRole="button"
          accessibilityLabel={t("routines.addWorkout")}
          style={styles.addWorkoutButton}
          activeOpacity={0.8}
          onPress={handleOpenPicker}
        >
          <Ionicons name="add" size={18} color={Colors.primary} />
          <Text style={styles.addWorkoutButtonText}>
            {t("routines.addWorkout")}
          </Text>
        </TouchableOpacity>
      </View>
    ),
    [handleOpenPicker]
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <ScreenHeader
        title={
          isImportMode
            ? t("routines.importTitle")
            : isEditing
              ? t("routines.editTitle")
              : t("routines.createTitle")
        }
        onBack={() => {
          if (typeof navigation.canGoBack === "function" && !navigation.canGoBack()) {
            navigation.navigate("Root");
          } else {
            navigation.goBack();
          }
        }}
        backTestID="btn-back-create-routine"
        testID="routine-editor-header"
        rightAction={
          isEditing ? (
            <TouchableOpacity
              testID="btn-delete-routine"
              accessibilityRole="button"
              accessibilityLabel={t("routines.deleteRoutine")}
              style={styles.headerDeleteButton}
              activeOpacity={0.6}
              onPress={handleDelete}
              hitSlop={{
                top: Spacing.sm,
                bottom: Spacing.sm,
                left: Spacing.sm,
                right: Spacing.sm,
              }}
            >
              <Ionicons
                name="trash-outline"
                size={24}
                color={Colors.destructive}
              />
            </TouchableOpacity>
          ) : undefined
        }
      />

      {isImportMode && (
        <View testID="routine-import-banner" style={styles.importBanner}>
          <Ionicons name="download-outline" size={16} color={Colors.white} />
          <Text style={styles.importBannerText}>{t("routines.importBanner")}</Text>
        </View>
      )}

      <KeyboardViewport
        testID="create-routine-keyboard-viewport"
        style={styles.flex}
        scrollTargetRef={listRef}
        verticalOffset={footerHeight}
        extraScrollHeight={96}
      >
        <View
          testID="routine-editor-list-container"
          style={styles.listContainer}
        >
          <ReorderableList
            ref={listRef}
            testID="routine-slots-reorderable-list"
            data={slots}
            keyExtractor={(item) => item.slotId}
            animationConfig={REORDER_SPRING_CONFIG}
            activeScale={1.03}
            onDragEnd={({ data }) => setSlots(data)}
            onScrollStateChange={listScrollShadow.onScrollStateChange}
            renderItem={renderSlotItem}
            ListHeaderComponent={listHeader}
            ListFooterComponent={listFooter}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            contentContainerStyle={{
              paddingBottom: Spacing.md,
            }}
          />
          <ScrollShadow
            edge="top"
            visible={listScrollShadow.showTopShadow}
            testID="routine-editor-header-shadow"
          />
          <ScrollShadow
            edge="bottom"
            visible={listScrollShadow.showBottomShadow}
            testID="routine-editor-footer-shadow"
          />
        </View>
      </KeyboardViewport>

      <View
        testID="routine-editor-footer"
        onLayout={(event) => {
          const nextHeight = event.nativeEvent.layout.height;
          setFooterHeight((prev) => (prev !== nextHeight ? nextHeight : prev));
        }}
        style={[
          styles.bottomBar,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
      >
        <View testID="btn-save-routine">
          <PrimaryButton
            title={t("routines.saveRoutine")}
            onPress={() => {
              void handleSave();
            }}
          />
        </View>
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
                        workout.color && {
                          borderLeftWidth: 6,
                          borderLeftColor: workout.color,
                        },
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
                      <View style={[styles.pickerIconWrap, styles.liftingIconWrap]}>
                        <Ionicons
                          name="barbell"
                          size={18}
                          color={Colors.primaryDark}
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
                        timer.color && {
                          borderLeftWidth: 6,
                          borderLeftColor: timer.color,
                        },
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
    paddingTop: Spacing.sm,
  },
  inputLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  textInput: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    paddingHorizontal: Spacing.md,
    minHeight: TOUCH_TARGET.min,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
    marginBottom: Spacing.lg,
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
  slotOrderBadge: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
  },
  slotOrderText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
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
  slotTypeLiftingText: {
    color: Colors.primaryDark,
  },
  removeSlotButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -Spacing.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  formFooterSection: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  addWorkoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    gap: Spacing.xs,
    minHeight: TOUCH_TARGET.icon,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.card,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  addWorkoutButtonText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  headerDeleteButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomBar: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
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
  liftingIconWrap: {
    backgroundColor: Colors.surface.tintActive,
  },
  pickerRowTitle: {
    flex: 1,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
  },
});
