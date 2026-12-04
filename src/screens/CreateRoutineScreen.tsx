import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Dimensions,
  KeyboardAvoidingView,
  Platform,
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
import { LinearGradient } from "expo-linear-gradient";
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
import { Timer } from "../model/Timer";
import { LiftingWorkout } from "../model/LiftingWorkout";
import {
  deleteRoutine,
  getRotatedSlots,
  upsertRoutine,
} from "../services/routineService";
import { getLiftingWorkouts } from "../services/liftingService";
import { recordRoutineCreated } from "../services/badgeService";
import { logEvent } from "../services/analyticsService";
import { useAlert } from "../context/AlertContext";
import ReorderableList, {
  ReorderableListRenderItemParams,
  ReorderableListScrollState,
} from "../components/ReorderableList";
import { BottomSheetFrame, SHEET_MAX_HEIGHT_RATIO } from "../components/BottomSheetFrame";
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
const SCROLL_SHADOW_COLORS = [
  "rgba(0, 0, 0, 0.15)",
  "rgba(0, 0, 0, 0.05)",
  "transparent",
] as const;
const SCROLL_SHADOW_HEIGHT = 12;
// Space the sheet spends outside the scroll area: top padding + title row + breathing room.
const SHEET_CHROME_HEIGHT = Spacing.md + TOUCH_TARGET.icon + Spacing.sm;

interface DraftRoutineSlot extends RoutineSlot {
  workoutName: string;
}

export default function CreateRoutineScreen({
  route,
  navigation,
}: RootStackScreenProps<"CreateRoutine">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const existingRoutine = route.params?.routine;
  const returnTo = route.params?.returnTo;
  const isEditing = Boolean(existingRoutine);

  const [name, setName] = useState<string>(existingRoutine?.name ?? "");
  const [timers, setTimers] = useState<Timer[]>([]);
  const [liftingWorkouts, setLiftingWorkouts] = useState<LiftingWorkout[]>([]);
  const [slots, setSlots] = useState<DraftRoutineSlot[]>([]);
  const [isPickerVisible, setIsPickerVisible] = useState<boolean>(false);
  const [isPickerScrolled, setIsPickerScrolled] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isListScrolled, setIsListScrolled] = useState<boolean>(false);
  const [hasMoreBelow, setHasMoreBelow] = useState<boolean>(false);

  const handleListScrollState = useCallback(
    (state: ReorderableListScrollState) => {
      setIsListScrolled((prev) =>
        prev !== state.isScrolled ? state.isScrolled : prev
      );
      setHasMoreBelow((prev) =>
        prev !== state.hasMoreBelow ? state.hasMoreBelow : prev
      );
    },
    []
  );

  const handleOpenPicker = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsPickerScrolled(false);
    setIsPickerVisible(true);
  }, []);

  const handleClosePicker = useCallback(() => {
    setIsPickerScrolled(false);
    setIsPickerVisible(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function loadAvailableWorkouts() {
      let loadedTimers: Timer[] = [];
      try {
        const raw = await AsyncStorage.getItem(TIMERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            loadedTimers = parsed as Timer[];
          }
        }
      } catch {
        loadedTimers = [];
      }

      const loadedLifting = await getLiftingWorkouts();
      if (!mounted) return;

      setTimers(loadedTimers);
      setLiftingWorkouts(loadedLifting);

      if (existingRoutine) {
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
              });
            }
          } else {
            const workout = liftingMap.get(slot.workoutId);
            if (workout) {
              initialDraftSlots.push({
                ...slot,
                workoutName: workout.name,
              });
            }
          }
        }
        setSlots(initialDraftSlots);
      }
    }
    void loadAvailableWorkouts();
    return () => {
      mounted = false;
    };
  }, [existingRoutine]);

  const hasAvailableWorkouts = timers.length > 0 || liftingWorkouts.length > 0;

  function handleAddSlot(
    workoutType: RoutineWorkoutType,
    workoutId: string,
    workoutName: string
  ) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSlots((prev) => [
      ...prev,
      {
        slotId: generateSlotId(),
        workoutType,
        workoutId,
        workoutName,
      },
    ]);
    handleClosePicker();
  }

  function handleRemoveSlot(slotId: string) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSlots((prev) => prev.filter((item) => item.slotId !== slotId));
  }

  async function handleSave() {
    if (isSaving) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return;
    }

    if (slots.length === 0) {
      showAlert({
        title: t("routines.validationTitle"),
        message: t("routines.validationSlotsRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return;
    }

    setIsSaving(true);
    try {
      const persistedSlots: RoutineSlot[] = slots.map((s) => ({
        slotId: s.slotId,
        workoutType: s.workoutType,
        workoutId: s.workoutId,
      }));

      const routineToSave: Routine = {
        id: existingRoutine?.id ?? generateRoutineId(),
        name: trimmedName,
        createdAt: existingRoutine?.createdAt ?? Date.now(),
        lastPerformedAt: existingRoutine?.lastPerformedAt,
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
      if (isEditing && returnTo === "RoutineDetail") {
        navigation.goBack();
      } else {
        navigation.navigate("Root");
      }
    } finally {
      setIsSaving(false);
    }
  }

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
            navigation.navigate("Root");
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
          style={styles.slotCard}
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
          <TouchableOpacity
            testID="empty-routine-slots"
            accessibilityRole="button"
            accessibilityLabel={t("routines.addWorkout")}
            style={styles.emptySlotsCard}
            activeOpacity={0.8}
            onPress={handleOpenPicker}
          >
            <Ionicons
              name="add-circle"
              size={32}
              color={Colors.primary}
            />
            <Text style={styles.emptySlotsText}>
              {t("routines.emptySlotsHint")}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    ),
    [name, slots.length, handleOpenPicker]
  );

  const listFooter = useMemo(
    () => (
      <View style={styles.formFooterSection}>
        {slots.length > 0 && (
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
        )}
      </View>
    ),
    [slots.length, handleOpenPicker]
  );

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <ScreenHeader
        title={isEditing ? t("routines.editTitle") : t("routines.createTitle")}
        onBack={() => navigation.goBack()}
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

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ReorderableList
          testID="routine-slots-reorderable-list"
          data={slots}
          keyExtractor={(item) => item.slotId}
          animationConfig={REORDER_SPRING_CONFIG}
          activeScale={1.03}
          onDragEnd={({ data }) => setSlots(data)}
          onScrollStateChange={handleListScrollState}
          renderItem={renderSlotItem}
          ListHeaderComponent={listHeader}
          ListFooterComponent={listFooter}
          contentContainerStyle={{
            paddingBottom: Spacing.xl,
          }}
        />
        {isListScrolled && (
          <LinearGradient
            testID="routine-editor-header-shadow"
            colors={SCROLL_SHADOW_COLORS}
            style={styles.headerShadow}
            pointerEvents="none"
          />
        )}

        <View
          testID="routine-editor-footer"
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) },
          ]}
        >
          {hasMoreBelow && (
            <LinearGradient
              testID="routine-editor-footer-shadow"
              colors={["transparent", "rgba(0, 0, 0, 0.05)", "rgba(0, 0, 0, 0.15)"]}
              style={styles.footerShadow}
              pointerEvents="none"
            />
          )}
          <View testID="btn-save-routine">
            <PrimaryButton
              title={t("routines.saveRoutine")}
              onPress={handleSave}
            />
          </View>
        </View>
      </KeyboardAvoidingView>

      <BottomSheetFrame
        visible={isPickerVisible}
        onClose={handleClosePicker}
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
            style={[
              styles.pickerScrollWrapper,
              {
                maxHeight: Math.max(
                  0,
                  Dimensions.get("window").height * SHEET_MAX_HEIGHT_RATIO -
                    SHEET_CHROME_HEIGHT -
                    Math.max(insets.bottom, Spacing.md)
                ),
              },
            ]}
          >
            {isPickerScrolled && (
              <LinearGradient
                testID="routine-picker-scroll-shadow"
                colors={[
                  "rgba(0, 0, 0, 0.15)",
                  "rgba(0, 0, 0, 0.05)",
                  "transparent",
                ]}
                style={styles.pickerScrollShadow}
                pointerEvents="none"
              />
            )}
            <BottomSheetScrollView
              testID="routine-picker-scroll-view"
              style={styles.pickerScroll}
              contentContainerStyle={styles.pickerScrollContent}
              showsVerticalScrollIndicator={false}
              onScroll={(e) => {
                const nextScrolled = e.nativeEvent.contentOffset.y > 0;
                setIsPickerScrolled((prev) =>
                  prev !== nextScrolled ? nextScrolled : prev
                );
              }}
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
                      style={styles.pickerRow}
                      activeOpacity={0.75}
                      onPress={() =>
                        handleAddSlot("lifting", workout.id, workout.name)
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
                      style={styles.pickerRow}
                      activeOpacity={0.75}
                      onPress={() => handleAddSlot("timer", timer.id, timer.name)}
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
  flex: {
    flex: 1,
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
  emptySlotsCard: {
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.lg,
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
    ...SHADOWS.card,
  },
  emptySlotsText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.heading,
    textAlign: "center",
    lineHeight: FontSize.lineHeight.sm,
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
  },
  headerDeleteButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  headerShadow: {
    position: "absolute",
    left: 0,
    right: 0,
    // Pinned to the top of the content area, i.e. directly beneath the header.
    top: 0,
    height: SCROLL_SHADOW_HEIGHT,
    zIndex: 9,
  },
  footerShadow: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -SCROLL_SHADOW_HEIGHT,
    height: SCROLL_SHADOW_HEIGHT,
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
    flexShrink: 1,
    position: "relative",
  },
  pickerScrollShadow: {
    position: "absolute",
    top: 0,
    left: -Spacing.md,
    right: -Spacing.md,
    height: 12,
    zIndex: 9,
  },
  pickerScroll: {
    flexShrink: 1,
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
