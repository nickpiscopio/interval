import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RootStackScreenProps } from "../types";
import {
  BandColor,
  LiftingExercise,
  LiftingWorkout,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { Exercise } from "../model/Exercise";
import { normalizeWorkoutColor } from "../model/Interval";
import {
  getLiftingWorkouts,
  upsertLiftingWorkout,
} from "../services/liftingService";
import { logEvent } from "../services/analyticsService";
import {
  cloneLiftingWorkoutAsNew,
  resolveSaveAsNewName,
} from "../utils/workoutCopyHelpers";
import { useAlert } from "../context/AlertContext";
import { usePreferences } from "../context/PreferencesContext";
import { WeightUnit } from "../utils/weightUnits";
import {
  EditableLiftingSet,
  appendEditableSet,
  createDefaultEditableSet,
  exerciseSetsToEditableSets,
  removeEditableSet,
  serializeEditableSets,
  toggleEditableSetBandColor,
  toggleEditableSetResistanceType,
  updateEditableSetField,
} from "../utils/liftingSetHelpers";
import ReorderableList, {
  ReorderableListRef,
  ReorderableListRenderItemParams,
} from "../components/ReorderableList";
import { BottomSheetFrame } from "../components/BottomSheetFrame";
import { ExercisePickerView } from "../components/ExercisePickerView";
import {
  KeyboardViewport,
  KeyboardViewportTextInput,
  useKeyboardViewportFocus,
} from "../components/KeyboardViewport";
import { PrimaryButton } from "../components/PrimaryButton";
import { ScreenHeader } from "../components/ScreenHeader";
import { ScrollShadow } from "../components/ScrollShadow";
import {
  WorkoutColorTray,
  WorkoutColorTrigger,
} from "../components/WorkoutColorDropdown";
import { useScrollShadow } from "../hooks/useScrollShadow";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import {
  SET_ROW_COL_ACTION_WIDTH,
  SET_ROW_COL_INDEX_WIDTH,
  SET_ROW_COL_MODE_WIDTH,
  SetResistanceRow,
} from "../components/SetResistanceRow";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, {
  RADIUS,
  REORDER_SPRING_CONFIG,
  SHADOWS,
  TOUCH_TARGET,
} from "../constants/Spacing";

interface DraftExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes: string;
  sets: EditableLiftingSet[];
}

function workoutToDraftExercises(
  workout: LiftingWorkout,
  unit: WeightUnit
): DraftExercise[] {
  return workout.exercises.map((ex) => ({
    id: ex.id,
    exerciseId: ex.exerciseId,
    name: ex.name,
    notes: ex.notes ?? "",
    sets: exerciseSetsToEditableSets(ex, unit),
  }));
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

interface ExerciseCardProps {
  exercise: DraftExercise;
  exIndex: number;
  weightUnit: WeightUnit;
  isActive: boolean;
  drag: () => void;
  onChangeName: (exIndex: number, text: string) => void;
  onChangeNotes: (exIndex: number, text: string) => void;
  onRemoveExercise: (exIndex: number) => void;
  onAddSet: (exIndex: number) => void;
  onRemoveSet: (exIndex: number, setIndex: number) => void;
  onUpdateSetField: (
    exIndex: number,
    setIndex: number,
    field: "weightText" | "repsText",
    value: string
  ) => void;
  onToggleSetResistanceType: (exIndex: number, setIndex: number) => void;
  onToggleSetBandColor: (
    exIndex: number,
    setIndex: number,
    color: BandColor
  ) => void;
}

const ExerciseCard = React.memo(function ExerciseCard({
  exercise,
  exIndex,
  weightUnit,
  isActive,
  drag,
  onChangeName,
  onChangeNotes,
  onRemoveExercise,
  onAddSet,
  onRemoveSet,
  onUpdateSetField,
  onToggleSetResistanceType,
  onToggleSetBandColor,
}: ExerciseCardProps) {
  const notifyInputFocus = useKeyboardViewportFocus();

  return (
    <Pressable
      testID={`exercise-card-${exIndex}`}
      style={styles.card}
      delayLongPress={250}
      onLongPress={drag}
      accessibilityHint={t("lifting.reorderHint")}
    >
      <View style={styles.exerciseCardHeader}>
        <View
          testID={`exercise-label-row-${exIndex}`}
          style={styles.exerciseLabelRow}
        >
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
          <Text style={styles.exerciseNameLabel}>
            {t("lifting.exerciseNameLabel")}
          </Text>
        </View>
        <View
          testID={`exercise-input-row-${exIndex}`}
          style={styles.exerciseInputRow}
        >
          <TextInput
            testID={`exercise-name-input-${exIndex}`}
            accessibilityLabel={t("lifting.exerciseNameLabel")}
            style={[styles.textInput, styles.flex]}
            placeholder={t("lifting.exerciseNamePlaceholder")}
            placeholderTextColor={Colors.textScale.muted}
            value={exercise.name}
            onChangeText={(text) => onChangeName(exIndex, text)}
            onFocus={notifyInputFocus}
          />
          <TouchableOpacity
            testID={`remove-exercise-btn-${exIndex}`}
            accessibilityRole="button"
            accessibilityLabel={t("lifting.removeExercise")}
            style={styles.removeExerciseBtn}
            onPress={() => onRemoveExercise(exIndex)}
          >
            <Ionicons
              name="trash-outline"
              size={22}
              color={Colors.destructive}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Set Table Header */}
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
        <View style={styles.setColMode} />
        <View style={styles.setColAction} />
      </View>

      {exercise.sets.map((set, setIndex) => (
        <SetResistanceRow
          key={set.id}
          setNumber={setIndex + 1}
          resistanceType={set.resistanceType}
          weightText={set.weightText}
          bandColors={set.bandColors}
          repsText={set.repsText}
          weightUnit={weightUnit}
          canRemove={exercise.sets.length > 1}
          onToggleResistanceType={() =>
            onToggleSetResistanceType(exIndex, setIndex)
          }
          onChangeWeight={(text) =>
            onUpdateSetField(exIndex, setIndex, "weightText", text)
          }
          onToggleBandColor={(color) =>
            onToggleSetBandColor(exIndex, setIndex, color)
          }
          onChangeReps={(text) =>
            onUpdateSetField(exIndex, setIndex, "repsText", text)
          }
          onRemove={() => onRemoveSet(exIndex, setIndex)}
          weightInputTestID={`set-weight-input-${exIndex}-${setIndex}`}
          repsInputTestID={`set-reps-input-${exIndex}-${setIndex}`}
          modeToggleTestID={`set-mode-toggle-${exIndex}-${setIndex}`}
          bandPillTestID={`set-band-pill-${exIndex}-${setIndex}`}
          bandPickerTestID={`set-band-picker-${exIndex}-${setIndex}`}
          bandColorTestIDPrefix={`set-band-color-${exIndex}-${setIndex}`}
          removeButtonTestID={`remove-set-btn-${exIndex}-${setIndex}`}
        />
      ))}

      <TouchableOpacity
        testID={`btn-add-set-${exIndex}`}
        accessibilityRole="button"
        accessibilityLabel={t("lifting.addSet")}
        style={styles.addSetBtn}
        onPress={() => onAddSet(exIndex)}
      >
        <Ionicons
          name="add-circle-outline"
          size={18}
          color={Colors.primary}
        />
        <Text style={styles.addSetText}>{t("lifting.addSet")}</Text>
      </TouchableOpacity>

      {/* Exercise Notes */}
      <View>
        <Text style={styles.inputLabel}>
          {t("lifting.notesLabel")}
        </Text>
        <TextInput
          testID={`exercise-notes-input-${exIndex}`}
          accessibilityLabel={t("lifting.notesLabel")}
          style={[styles.textInput, styles.notesInput]}
          placeholder={t("lifting.notesPlaceholder")}
          placeholderTextColor={Colors.textScale.muted}
          multiline
          scrollEnabled={false}
          value={exercise.notes}
          onChangeText={(text) => onChangeNotes(exIndex, text)}
          onFocus={notifyInputFocus}
        />
      </View>
    </Pressable>
  );
});

export default function CreateLiftingWorkoutScreen({
  route,
  navigation,
}: RootStackScreenProps<"CreateLiftingWorkout">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { weightUnit } = usePreferences();
  const [footerHeight, setFooterHeight] = useState(0);

  const editWorkout = route.params?.workout;
  const isImportMode = Boolean(
    route.params?.isImportPreview ||
      (editWorkout &&
        typeof editWorkout.id === "string" &&
        editWorkout.id.startsWith("shared_lift_") &&
        !editWorkout.createdAt)
  );
  const isEditMode = Boolean(editWorkout) && !isImportMode;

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
  const [isColorTrayOpen, setIsColorTrayOpen] = useState(false);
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
  const [addSheetVisible, setAddSheetVisible] = useState(false);
  const [addSheetMode, setAddSheetMode] = useState<"chooser" | "library">(
    "chooser"
  );
  const listScrollShadow = useScrollShadow();
  const listRef = useRef<ReorderableListRef>(null);

  // Sync displayed draft weights if weightUnit loads asynchronously in edit mode
  const hydratedUnitRef = React.useRef<WeightUnit>(weightUnit);
  useEffect(() => {
    if (editWorkout && hydratedUnitRef.current !== weightUnit) {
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
    }
  }, [editWorkout, weightUnit]);

  useEffect(() => {
    if (!addSheetVisible) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (addSheetMode === "library") {
        setAddSheetMode("chooser");
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [addSheetVisible, addSheetMode]);

  function openAddSheet() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setAddSheetMode("chooser");
    setAddSheetVisible(true);
  }

  function closeAddSheet() {
    setAddSheetVisible(false);
    setAddSheetMode("chooser");
  }

  const hasUnsavedChanges =
    serializeLiftingDraft(workoutName, exercises, workoutColor) !==
    initialSnapshot;

  function handleAddCustomExercise() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExercises((prev) => [
      ...prev,
      {
        id: generateLiftingId("lex"),
        name: "",
        notes: "",
        sets: [createDefaultEditableSet()],
      },
    ]);
  }

  function handleSelectLibraryExercise(exercise: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExercises((prev) => [
      ...prev,
      {
        id: generateLiftingId("lex"),
        exerciseId: exercise.id,
        name: exercise.name,
        notes: "",
        sets: [
          createDefaultEditableSet(),
          createDefaultEditableSet(),
          createDefaultEditableSet(),
        ],
      },
    ]);
    closeAddSheet();
  }

  const handleRemoveExercise = useCallback((exIndex: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExercises((prev) => prev.filter((_, idx) => idx !== exIndex));
  }, []);

  const updateExercise = useCallback(
    (exIndex: number, updater: (ex: DraftExercise) => DraftExercise) => {
      setExercises((prev) =>
        prev.map((ex, idx) => (idx === exIndex ? updater(ex) : ex))
      );
    },
    []
  );

  const handleChangeExerciseName = useCallback(
    (exIndex: number, text: string) => {
      updateExercise(exIndex, (ex) => ({ ...ex, name: text }));
    },
    [updateExercise]
  );

  const handleChangeExerciseNotes = useCallback(
    (exIndex: number, text: string) => {
      updateExercise(exIndex, (ex) => ({ ...ex, notes: text }));
    },
    [updateExercise]
  );

  const handleAddSet = useCallback(
    (exIndex: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      updateExercise(exIndex, (ex) => ({
        ...ex,
        sets: appendEditableSet(ex.sets),
      }));
    },
    [updateExercise]
  );

  const handleRemoveSet = useCallback(
    (exIndex: number, setIndex: number) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      updateExercise(exIndex, (ex) => ({
        ...ex,
        sets: removeEditableSet(ex.sets, setIndex),
      }));
    },
    [updateExercise]
  );

  const handleUpdateSetField = useCallback(
    (
      exIndex: number,
      setIndex: number,
      field: "weightText" | "repsText",
      value: string
    ) => {
      updateExercise(exIndex, (ex) => ({
        ...ex,
        sets: updateEditableSetField(ex.sets, setIndex, field, value),
      }));
    },
    [updateExercise]
  );

  const handleToggleSetResistanceType = useCallback(
    (exIndex: number, setIndex: number) => {
      updateExercise(exIndex, (ex) => ({
        ...ex,
        sets: toggleEditableSetResistanceType(ex.sets, setIndex),
      }));
    },
    [updateExercise]
  );

  const handleToggleSetBandColor = useCallback(
    (exIndex: number, setIndex: number, color: BandColor) => {
      updateExercise(exIndex, (ex) => ({
        ...ex,
        sets: toggleEditableSetBandColor(ex.sets, setIndex, color),
      }));
    },
    [updateExercise]
  );

  async function persistWorkout(
    workoutToSave: LiftingWorkout,
    mode: "create" | "edit",
    skipNavigate = false
  ): Promise<boolean> {
    await upsertLiftingWorkout(workoutToSave);
    const totalSets = workoutToSave.exercises.reduce(
      (sum, ex) => sum + ex.sets.length,
      0
    );
    void logEvent("lifting_workout_created", {
      mode,
      is_ai_generated: Boolean(workoutToSave.isAiGenerated),
      exercise_count: workoutToSave.exercises.length,
      total_sets: totalSets,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (!skipNavigate) {
      allowNextExit();
      if (typeof navigation.canGoBack === "function" && !navigation.canGoBack()) {
        navigation.navigate("Root");
      } else {
        navigation.popToTop();
      }
    }
    return true;
  }

  async function handleSave(options?: {
    directOverwrite?: boolean;
    skipNavigate?: boolean;
  }): Promise<boolean> {
    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return false;
    }

    const validExercises: LiftingExercise[] = exercises
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex) => {
        const sets = serializeEditableSets(ex.sets, weightUnit);
        const firstBandSet = sets.find((s) => s.resistanceType === "band");
        return {
          id: ex.id,
          exerciseId: ex.exerciseId,
          name: ex.name.trim(),
          notes: ex.notes.trim() || undefined,
          usedBand: Boolean(firstBandSet),
          bandColor: firstBandSet?.bandColor,
          sets,
        };
      });

    if (validExercises.length === 0) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationExercisesRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return false;
    }

    const now = Date.now();
    const normalizedColor = normalizeWorkoutColor(workoutColor);
    const workoutToSave: LiftingWorkout = isImportMode
      ? {
          id: generateLiftingId("lift"),
          name: trimmedName,
          createdAt: now,
          updatedAt: now,
          isAiGenerated: editWorkout?.isAiGenerated ?? false,
          ...(normalizedColor ? { color: normalizedColor } : {}),
          exercises: validExercises,
        }
      : {
          id: editWorkout?.id ?? generateLiftingId("lift"),
          name: trimmedName,
          createdAt: editWorkout?.createdAt ?? now,
          updatedAt: now,
          lastPerformedAt: editWorkout?.lastPerformedAt,
          isAiGenerated: editWorkout?.isAiGenerated ?? false,
          deloadState: editWorkout?.deloadState,
          ...(normalizedColor ? { color: normalizedColor } : {}),
          exercises: validExercises,
        };

    const existingWorkouts = await getLiftingWorkouts();
    const isExistingSaved = Boolean(
      !isImportMode &&
        editWorkout &&
        existingWorkouts.some((w) => w.id === editWorkout.id)
    );

    if (isExistingSaved && editWorkout && !options?.directOverwrite) {
      const originalName = editWorkout.name ?? "";
      showAlert({
        title: t("common.saveChangesTitle"),
        message: t("lifting.saveOverwriteMessage", {
          name: originalName || trimmedName,
        }),
        icon: "help",
        showCloseButton: true,
        cancelable: true,
        buttons: [
          {
            text: t("common.overwrite"),
            style: "destructive",
            onPress: () => {
              void persistWorkout(workoutToSave, "edit");
            },
          },
          {
            text: t("common.saveAsNew"),
            style: "default",
            onPress: () => {
              const resolvedName = resolveSaveAsNewName(
                trimmedName,
                originalName,
                existingWorkouts.map((w) => w.name),
                t("createTimer.copySuffix")
              );
              const clonedWorkout = cloneLiftingWorkoutAsNew(workoutToSave, {
                name: resolvedName,
              });
              void persistWorkout(clonedWorkout, "create");
            },
          },
        ],
      });
      return false;
    }

    return await persistWorkout(
      workoutToSave,
      isExistingSaved ? "edit" : "create",
      options?.skipNavigate
    );
  }

  const { allowNextExit } = useUnsavedChangesGuard({
    navigation,
    hasUnsavedChanges,
    onSave: () => handleSave({ directOverwrite: true, skipNavigate: true }),
  });

  const renderExerciseCard = useCallback(
    ({
      item: exercise,
      index: exIndex,
      drag,
      isActive,
    }: ReorderableListRenderItemParams<DraftExercise>) => (
      <ExerciseCard
        exercise={exercise}
        exIndex={exIndex}
        weightUnit={weightUnit}
        isActive={isActive}
        drag={drag}
        onChangeName={handleChangeExerciseName}
        onChangeNotes={handleChangeExerciseNotes}
        onRemoveExercise={handleRemoveExercise}
        onAddSet={handleAddSet}
        onRemoveSet={handleRemoveSet}
        onUpdateSetField={handleUpdateSetField}
        onToggleSetResistanceType={handleToggleSetResistanceType}
        onToggleSetBandColor={handleToggleSetBandColor}
      />
    ),
    [
      weightUnit,
      handleChangeExerciseName,
      handleChangeExerciseNotes,
      handleRemoveExercise,
      handleAddSet,
      handleRemoveSet,
      handleUpdateSetField,
      handleToggleSetResistanceType,
      handleToggleSetBandColor,
    ]
  );

  const keyExtractor = useCallback((item: DraftExercise) => item.id, []);
  const handleReorderExercises = useCallback(
    ({ data }: { data: DraftExercise[] }) => setExercises(data),
    []
  );

  const listHeader = (
    <>
          {/* Workout Name Card */}
          <View style={styles.card}>
            <Text style={styles.inputLabel}>{t("lifting.workoutNameLabel")}</Text>
            <View style={styles.workoutNameRow}>
              <WorkoutColorTrigger
                color={workoutColor}
                isOpen={isColorTrayOpen}
                onToggle={() => setIsColorTrayOpen((prev) => !prev)}
              />
              <KeyboardViewportTextInput
                testID="lifting-workout-name-input"
                accessibilityLabel={t("lifting.workoutNameLabel")}
                style={[styles.textInput, styles.flex]}
                placeholder={t("lifting.workoutNamePlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                value={workoutName}
                onChangeText={setWorkoutName}
                returnKeyType="done"
              />
            </View>
            <WorkoutColorTray
              color={workoutColor}
              isOpen={isColorTrayOpen}
              onSelect={(nextColor) => {
                setWorkoutColor(nextColor);
                setIsColorTrayOpen(false);
              }}
            />
          </View>

          {/* Exercises Section Header */}
          <Text style={styles.sectionHeading}>
            {t("lifting.exercisesHeading")}
          </Text>
    </>
  );

  const listFooter =
    exercises.length === 0 ? (
      <TouchableOpacity
        testID="empty-exercises-card"
        accessibilityRole="button"
        accessibilityLabel={t("lifting.addExercise")}
        style={styles.emptyCard}
        activeOpacity={0.75}
        onPress={openAddSheet}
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

      <ScreenHeader
        title={
          isImportMode
            ? t("lifting.importTitle")
            : isEditMode
              ? t("lifting.editTitle")
              : t("lifting.createTitle")
        }
        onBack={() => {
          if (typeof navigation.canGoBack === "function" && !navigation.canGoBack()) {
            navigation.navigate("Root");
          } else {
            navigation.goBack();
          }
        }}
        rightAction={
          <TouchableOpacity
            testID="header-add-exercise-btn"
            accessibilityRole="button"
            accessibilityLabel={t("lifting.addExercise")}
            onPress={openAddSheet}
            style={styles.headerAddButton}
          >
            <Ionicons name="add" size={28} color={Colors.textScale.primary} />
          </TouchableOpacity>
        }
      />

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
        verticalOffset={footerHeight}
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
            onScrollStateChange={listScrollShadow.onScrollStateChange}
            renderItem={renderExerciseCard}
            ListHeaderComponent={listHeader}
            ListFooterComponent={listFooter}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            contentContainerStyle={{ ...styles.scrollContent, paddingBottom: Spacing.sm }}
          />
          <ScrollShadow
            edge="top"
            visible={listScrollShadow.showTopShadow}
            testID="lifting-editor-header-shadow"
          />
          <ScrollShadow
            edge="bottom"
            visible={listScrollShadow.showBottomShadow}
            testID="lifting-editor-footer-shadow"
          />
        </View>
      </KeyboardViewport>

      {/* Bottom Save CTA (stays beneath keyboard while typing) */}
      <View
        testID="lifting-editor-footer"
        onLayout={(event) => {
          const nextHeight = event.nativeEvent.layout.height;
          setFooterHeight((prev) => (prev !== nextHeight ? nextHeight : prev));
        }}
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
      >
        <PrimaryButton
          testID="save-lifting-workout-btn"
          title={t("lifting.saveWorkout")}
          onPress={() => {
            void handleSave();
          }}
        />
      </View>

      {/* Single-Overlay Add Exercise Bottom Sheet (Chooser <-> Library Picker) */}
      <BottomSheetFrame
        visible={addSheetVisible}
        onClose={closeAddSheet}
        noPadding={addSheetMode === "library"}
        snapPoints={addSheetMode === "library" ? ["90%"] : undefined}
      >
        {addSheetVisible &&
          (addSheetMode === "library" ? (
            <ExercisePickerView
              onBack={() => setAddSheetMode("chooser")}
              onSelect={handleSelectLibraryExercise}
            />
          ) : (
            <View testID="add-exercise-chooser-sheet">
              <View style={styles.sheetHeader}>
                <Text accessibilityRole="header" style={styles.sheetTitle}>
                  {t("lifting.addExercise")}
                </Text>
                <TouchableOpacity
                  testID="btn-close-add-exercise-sheet"
                  accessibilityRole="button"
                  accessibilityLabel={t("common.close")}
                  style={styles.sheetCloseButton}
                  onPress={closeAddSheet}
                >
                  <Ionicons
                    name="close"
                    size={24}
                    color={Colors.textScale.primary}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.chooserOptions}>
                <TouchableOpacity
                  testID="btn-add-from-library"
                  accessibilityRole="button"
                  accessibilityLabel={t("lifting.addFromLibrary")}
                  style={styles.chooserOptionRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setAddSheetMode("library");
                  }}
                >
                  <View style={styles.chooserOptionIconWrap}>
                    <Ionicons
                      name="book-outline"
                      size={20}
                      color={Colors.primary}
                    />
                  </View>
                  <Text style={styles.chooserOptionText}>
                    {t("lifting.addFromLibrary")}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={Colors.textScale.muted}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  testID="btn-add-custom-exercise"
                  accessibilityRole="button"
                  accessibilityLabel={t("lifting.addCustomExercise")}
                  style={styles.chooserOptionRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    closeAddSheet();
                    handleAddCustomExercise();
                  }}
                >
                  <View style={styles.chooserOptionIconWrap}>
                    <Ionicons
                      name="add-outline"
                      size={22}
                      color={Colors.primary}
                    />
                  </View>
                  <Text style={styles.chooserOptionText}>
                    {t("lifting.addCustomExercise")}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={Colors.textScale.muted}
                  />
                </TouchableOpacity>
              </View>
            </View>
          ))}
      </BottomSheetFrame>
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
  inputLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  textInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.card,
    minHeight: TOUCH_TARGET.icon,
  },
  workoutNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  exerciseCardHeader: {
    marginBottom: Spacing.md,
  },
  exerciseLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: Spacing.inputLabelGap,
  },
  exerciseNameLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
  },
  exerciseInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  dragHandle: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -Spacing.xs,
  },
  removeExerciseBtn: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.destructive,
    backgroundColor: Colors.destructiveSurface,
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
    alignItems: "center",
    justifyContent: "center",
  },
  setColMode: {
    width: SET_ROW_COL_MODE_WIDTH,
  },
  setColWeight: {
    flex: 1.25,
  },
  setColReps: {
    flex: 0.85,
  },
  setColAction: {
    width: SET_ROW_COL_ACTION_WIDTH,
    alignItems: "center",
    justifyContent: "center",
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    gap: Spacing.xs,
    minHeight: TOUCH_TARGET.min,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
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
  notesInput: {
    minHeight: 56,
    textAlignVertical: "top",
  },
  headerAddButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    marginRight: -10,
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
  chooserOptions: {
    gap: Spacing.sm,
  },
  chooserOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    minHeight: TOUCH_TARGET.cta,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.screen,
  },
  chooserOptionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
  },
  chooserOptionText: {
    flex: 1,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
});
