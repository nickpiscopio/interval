import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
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
  BAND_COLORS,
  BAND_COLOR_HEX,
  BandColor,
  LiftingExercise,
  LiftingWorkout,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { Exercise } from "../model/Exercise";
import { upsertLiftingWorkout } from "../services/liftingService";
import { logEvent } from "../services/analyticsService";
import { useAlert } from "../context/AlertContext";
import { usePreferences } from "../context/PreferencesContext";
import {
  formatWeightValue,
  toCanonicalLbs,
  WeightUnit,
} from "../utils/weightUnits";
import { BottomSheetFrame } from "../components/BottomSheetFrame";
import { ExercisePickerView } from "../components/ExercisePickerView";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";

interface DraftSet {
  id: string;
  weightText: string;
  repsText: string;
}

interface DraftExercise {
  id: string;
  exerciseId?: string;
  name: string;
  notes: string;
  usedBand: boolean;
  bandColor: BandColor;
  sets: DraftSet[];
}

function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function parseRepsInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, "");
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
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
    usedBand: ex.usedBand,
    bandColor: ex.bandColor ?? "red",
    sets:
      ex.sets.length > 0
        ? ex.sets.map((s) => ({
            id: s.id,
            weightText:
              s.weightLbs > 0 ? formatWeightValue(s.weightLbs, unit, 1) : "",
            repsText: s.reps > 0 ? String(s.reps) : "",
          }))
        : [
            {
              id: generateLiftingId("set"),
              weightText: "",
              repsText: "10",
            },
          ],
  }));
}

export default function CreateLiftingWorkoutScreen({
  route,
  navigation,
}: RootStackScreenProps<"CreateLiftingWorkout">) {
  const insets = useSafeAreaInsets();
  const { showAlert } = useAlert();
  const { weightUnit } = usePreferences();

  const editWorkout = route.params?.workout;
  const isEditMode = Boolean(editWorkout);

  const [workoutName, setWorkoutName] = useState(editWorkout?.name ?? "");
  const [exercises, setExercises] = useState<DraftExercise[]>(() =>
    editWorkout ? workoutToDraftExercises(editWorkout, weightUnit) : []
  );
  const [showExercisePicker, setShowExercisePicker] = useState(false);

  // Sync displayed draft weights if weightUnit loads asynchronously in edit mode
  const hydratedUnitRef = React.useRef<WeightUnit>(weightUnit);
  useEffect(() => {
    if (editWorkout && hydratedUnitRef.current !== weightUnit) {
      hydratedUnitRef.current = weightUnit;
      setExercises(workoutToDraftExercises(editWorkout, weightUnit));
    }
  }, [editWorkout, weightUnit]);

  function handleAddCustomExercise() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExercises((prev) => [
      ...prev,
      {
        id: generateLiftingId("lex"),
        name: "",
        notes: "",
        usedBand: false,
        bandColor: "red",
        sets: [
          {
            id: generateLiftingId("set"),
            weightText: "",
            repsText: "10",
          },
        ],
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
        usedBand: false,
        bandColor: "red",
        sets: [
          { id: generateLiftingId("set"), weightText: "", repsText: "10" },
          { id: generateLiftingId("set"), weightText: "", repsText: "10" },
          { id: generateLiftingId("set"), weightText: "", repsText: "10" },
        ],
      },
    ]);
    setShowExercisePicker(false);
  }

  function handleRemoveExercise(exIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExercises((prev) => prev.filter((_, idx) => idx !== exIndex));
  }

  function updateExercise(
    exIndex: number,
    updater: (ex: DraftExercise) => DraftExercise
  ) {
    setExercises((prev) =>
      prev.map((ex, idx) => (idx === exIndex ? updater(ex) : ex))
    );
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
            weightText: lastSet?.weightText ?? "",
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

  async function handleSave() {
    const trimmedName = workoutName.trim();
    if (!trimmedName) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationNameRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return;
    }

    const validExercises: LiftingExercise[] = exercises
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex) => ({
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.name.trim(),
        notes: ex.notes.trim() || undefined,
        usedBand: ex.usedBand,
        bandColor: ex.usedBand ? ex.bandColor : undefined,
        sets: ex.sets.map((s) => ({
          id: s.id,
          weightLbs: toCanonicalLbs(parseNumericInput(s.weightText), weightUnit),
          reps: parseRepsInput(s.repsText),
        })),
      }));

    if (validExercises.length === 0) {
      showAlert({
        title: t("lifting.validationTitle"),
        message: t("lifting.validationExercisesRequired"),
        icon: "warning",
        buttons: [{ text: t("common.ok") }],
      });
      return;
    }

    const now = Date.now();
    const workoutToSave: LiftingWorkout = {
      id: editWorkout?.id ?? generateLiftingId("lift"),
      name: trimmedName,
      createdAt: editWorkout?.createdAt ?? now,
      updatedAt: now,
      lastPerformedAt: editWorkout?.lastPerformedAt,
      isAiGenerated: editWorkout?.isAiGenerated ?? false,
      deloadState: editWorkout?.deloadState,
      exercises: validExercises,
    };

    await upsertLiftingWorkout(workoutToSave);
    const totalSets = validExercises.reduce(
      (sum, ex) => sum + ex.sets.length,
      0
    );
    void logEvent("lifting_workout_created", {
      mode: isEditMode ? "edit" : "create",
      is_ai_generated: Boolean(workoutToSave.isAiGenerated),
      exercise_count: validExercises.length,
      total_sets: totalSets,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    navigation.goBack();
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 16) + Spacing.xs },
        ]}
      >
        <TouchableOpacity
          testID="header-back-button"
          accessibilityLabel={t("common.back")}
          activeOpacity={0.6}
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color={Colors.textScale.primary}
          />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
          {isEditMode ? t("lifting.editTitle") : t("lifting.createTitle")}
        </Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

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
          {/* Workout Name Card */}
          <View style={styles.card}>
            <Text style={styles.inputLabel}>{t("lifting.workoutNameLabel")}</Text>
            <TextInput
              testID="lifting-workout-name-input"
              style={styles.textInput}
              placeholder={t("lifting.workoutNamePlaceholder")}
              placeholderTextColor={Colors.textScale.muted}
              value={workoutName}
              onChangeText={setWorkoutName}
              returnKeyType="done"
            />
          </View>

          {/* Exercises Section Header */}
          <Text style={styles.sectionHeading}>
            {t("lifting.exercisesHeading")}
          </Text>

          {exercises.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="barbell-outline"
                size={36}
                color={Colors.textScale.muted}
              />
              <Text style={styles.emptyHint}>
                {t("lifting.emptyExercisesHint")}
              </Text>
            </View>
          ) : (
            exercises.map((exercise, exIndex) => (
              <View
                key={exercise.id}
                testID={`exercise-card-${exIndex}`}
                style={styles.card}
              >
                <View style={styles.exerciseCardHeader}>
                  <View style={styles.flex}>
                    <Text style={styles.inputLabel}>
                      {t("lifting.exerciseNameLabel")}
                    </Text>
                    <TextInput
                      testID={`exercise-name-input-${exIndex}`}
                      style={styles.textInput}
                      placeholder={t("lifting.exerciseNamePlaceholder")}
                      placeholderTextColor={Colors.textScale.muted}
                      value={exercise.name}
                      onChangeText={(text) =>
                        updateExercise(exIndex, (ex) => ({ ...ex, name: text }))
                      }
                    />
                  </View>
                  <TouchableOpacity
                    testID={`remove-exercise-btn-${exIndex}`}
                    accessibilityLabel={t("lifting.removeExercise")}
                    style={styles.removeExerciseBtn}
                    onPress={() => handleRemoveExercise(exIndex)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={20}
                      color={Colors.destructive}
                    />
                  </TouchableOpacity>
                </View>

                {/* Set Table Header */}
                <View style={styles.setHeaderRow}>
                  <Text style={[styles.setHeaderText, styles.setColIndex]}>
                    {t("lifting.setHeader")}
                  </Text>
                  <Text style={[styles.setHeaderText, styles.setColInput]}>
                    {t("lifting.weightHeader", { unit: weightUnit })}
                  </Text>
                  <Text style={[styles.setHeaderText, styles.setColInput]}>
                    {t("lifting.repsHeader")}
                  </Text>
                  <View style={styles.setColAction} />
                </View>

                {exercise.sets.map((set, setIndex) => (
                  <View key={set.id} style={styles.setRow}>
                    <View style={styles.setColIndex}>
                      <Text style={styles.setNumber}>{setIndex + 1}</Text>
                    </View>
                    <TextInput
                      testID={`set-weight-input-${exIndex}-${setIndex}`}
                      style={[styles.setInput, styles.setColInput]}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={Colors.textScale.muted}
                      value={set.weightText}
                      onChangeText={(text) =>
                        handleUpdateSetField(
                          exIndex,
                          setIndex,
                          "weightText",
                          text
                        )
                      }
                    />
                    <TextInput
                      testID={`set-reps-input-${exIndex}-${setIndex}`}
                      style={[styles.setInput, styles.setColInput]}
                      keyboardType="number-pad"
                      placeholder="10"
                      placeholderTextColor={Colors.textScale.muted}
                      value={set.repsText}
                      onChangeText={(text) =>
                        handleUpdateSetField(
                          exIndex,
                          setIndex,
                          "repsText",
                          text
                        )
                      }
                    />
                    <View style={styles.setColAction}>
                      {exercise.sets.length > 1 && (
                        <TouchableOpacity
                          testID={`remove-set-btn-${exIndex}-${setIndex}`}
                          accessibilityLabel={t("lifting.removeSet")}
                          style={styles.removeSetBtn}
                          onPress={() => handleRemoveSet(exIndex, setIndex)}
                        >
                          <Ionicons
                            name="close-circle-outline"
                            size={20}
                            color={Colors.textScale.muted}
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}

                <TouchableOpacity
                  testID={`btn-add-set-${exIndex}`}
                  style={styles.addSetBtn}
                  onPress={() => handleAddSet(exIndex)}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={18}
                    color={Colors.primary}
                  />
                  <Text style={styles.addSetText}>{t("lifting.addSet")}</Text>
                </TouchableOpacity>

                {/* Exercise Notes */}
                <View style={styles.notesBlock}>
                  <Text style={styles.inputLabel}>
                    {t("lifting.notesLabel")}
                  </Text>
                  <TextInput
                    testID={`exercise-notes-input-${exIndex}`}
                    style={[styles.textInput, styles.notesInput]}
                    placeholder={t("lifting.notesPlaceholder")}
                    placeholderTextColor={Colors.textScale.muted}
                    multiline
                    value={exercise.notes}
                    onChangeText={(text) =>
                      updateExercise(exIndex, (ex) => ({ ...ex, notes: text }))
                    }
                  />
                </View>

                {/* Fitness Band Toggle + 6 Band Colors */}
                <View style={styles.bandSection}>
                  <TouchableOpacity
                    testID={`band-toggle-${exIndex}`}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: exercise.usedBand }}
                    style={styles.bandToggleRow}
                    activeOpacity={0.7}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      updateExercise(exIndex, (ex) => ({
                        ...ex,
                        usedBand: !ex.usedBand,
                      }));
                    }}
                  >
                    <View style={styles.bandToggleLeft}>
                      <Ionicons
                        name={
                          exercise.usedBand
                            ? "checkbox"
                            : "square-outline"
                        }
                        size={22}
                        color={
                          exercise.usedBand
                            ? Colors.primary
                            : Colors.textScale.muted
                        }
                      />
                      <Text style={styles.bandToggleText}>
                        {t("lifting.fitnessBandLabel")}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {exercise.usedBand && (
                    <View style={styles.bandColorPalette}>
                      <Text style={styles.inputLabel}>
                        {t("lifting.bandColorLabel")}
                      </Text>
                      <View style={styles.bandColorRow}>
                        {BAND_COLORS.map((color) => {
                          const selected = exercise.bandColor === color;
                          return (
                            <TouchableOpacity
                              key={color}
                              testID={`band-color-${exIndex}-${color}`}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              style={[
                                styles.bandColorChip,
                                selected && styles.bandColorChipSelected,
                              ]}
                              onPress={() => {
                                Haptics.impactAsync(
                                  Haptics.ImpactFeedbackStyle.Light
                                );
                                updateExercise(exIndex, (ex) => ({
                                  ...ex,
                                  bandColor: color,
                                }));
                              }}
                            >
                              <View
                                style={[
                                  styles.bandColorDot,
                                  { backgroundColor: BAND_COLOR_HEX[color] },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.bandColorLabel,
                                  selected && styles.bandColorLabelSelected,
                                ]}
                              >
                                {t(`lifting.bandColors.${color}`)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            ))
          )}

          {/* Add Exercise Action Buttons */}
          <View style={styles.addActionsContainer}>
            <TouchableOpacity
              testID="btn-add-from-library"
              style={styles.secondaryActionBtn}
              activeOpacity={0.8}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowExercisePicker(true);
              }}
            >
              <Ionicons
                name="book-outline"
                size={20}
                color={Colors.primary}
              />
              <Text style={styles.secondaryActionText}>
                {t("lifting.addFromLibrary")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              testID="btn-add-custom-exercise"
              style={styles.secondaryActionBtn}
              activeOpacity={0.8}
              onPress={handleAddCustomExercise}
            >
              <Ionicons
                name="add-outline"
                size={20}
                color={Colors.primary}
              />
              <Text style={styles.secondaryActionText}>
                {t("lifting.addCustomExercise")}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Bottom Save CTA */}
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, Spacing.md) },
          ]}
        >
          <Pressable
            testID="save-lifting-workout-btn"
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.saveButton,
              {
                backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
              },
            ]}
            onPress={handleSave}
          >
            <Text style={styles.saveButtonText}>
              {t("lifting.saveWorkout")}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* Exercise Library Picker Sheet */}
      <BottomSheetFrame
        visible={showExercisePicker}
        onClose={() => setShowExercisePicker(false)}
        noPadding
        snapPoints={["90%"]}
      >
        <ExercisePickerView
          onBack={() => setShowExercisePicker(false)}
          onSelect={handleSelectLibraryExercise}
        />
      </BottomSheetFrame>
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
  headerTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    maxWidth: "70%",
    textAlign: "center",
  },
  headerRightPlaceholder: {
    width: TOUCH_TARGET.icon,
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
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.card,
    minHeight: TOUCH_TARGET.icon,
  },
  exerciseCardHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  removeExerciseBtn: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.sm,
    backgroundColor: Colors.destructiveSurface,
  },
  setHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  setHeaderText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  setColIndex: {
    width: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  setColInput: {
    flex: 1,
  },
  setColAction: {
    width: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  setNumber: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
  },
  setInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.primary,
    textAlign: "center",
    minHeight: 40,
  },
  removeSetBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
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
    marginBottom: Spacing.md,
  },
  notesInput: {
    minHeight: 56,
    textAlignVertical: "top",
  },
  bandSection: {
    gap: Spacing.sm,
  },
  bandToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: TOUCH_TARGET.icon,
  },
  bandToggleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  bandToggleText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
  },
  bandColorPalette: {
    gap: Spacing.xs,
  },
  bandColorRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  bandColorChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm + 4,
    paddingVertical: Spacing.xs + 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    backgroundColor: Colors.surface.card,
  },
  bandColorChipSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
  },
  bandColorDot: {
    width: 12,
    height: 12,
    borderRadius: RADIUS.full,
  },
  bandColorLabel: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
  },
  bandColorLabelSelected: {
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
  },
  addActionsContainer: {
    marginHorizontal: Spacing.screen,
    gap: Spacing.sm,
  },
  secondaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.card,
    ...SHADOWS.card,
  },
  secondaryActionText: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
  },
  footer: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
  },
  saveButton: {
    width: "100%",
    minHeight: TOUCH_TARGET.cta,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    ...SHADOWS.card,
  },
  saveButtonText: {
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.white,
  },
});
