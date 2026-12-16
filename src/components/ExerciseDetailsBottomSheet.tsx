import React, { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Keyboard,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { BandColor } from "../model/LiftingWorkout";
import { Exercise } from "../model/Exercise";
import { formatWeight, WeightUnit } from "../utils/weightUnits";
import {
  EditableExerciseDraft,
  appendEditableSet,
  removeEditableSet,
  toggleEditableSetBandColor,
  toggleEditableSetResistanceType,
  updateEditableSetField,
} from "../utils/liftingSetHelpers";
import { BottomSheetFrame } from "./BottomSheetFrame";
import { ExercisePickerView } from "./ExercisePickerView";
import { ScrollShadow } from "./ScrollShadow";
import { useScrollShadow } from "../hooks/useScrollShadow";
import {
  SET_ROW_COL_ACTION_WIDTH,
  SET_ROW_COL_INDEX_WIDTH,
  SET_ROW_COL_MODE_WIDTH,
  SetResistanceRow,
} from "./SetResistanceRow";
import { Spacer } from "./Spacer";
import { t } from "../i18n";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";

export type { EditableExerciseDraft } from "../utils/liftingSetHelpers";

export interface ExerciseDetailsBottomSheetProps {
  visible: boolean;
  mode: "editor" | "perform";
  exercise: EditableExerciseDraft | null;
  weightUnit: WeightUnit;
  /** True when creating a brand-new unsaved exercise in editor mode. */
  isNew?: boolean;
  /** Optional deload baseline weights (in lbs) indexed by setIndex, used in Perform mode. */
  baselineWeightsLbs?: number[];
  /** Called immediately on any draft edit (useful in perform mode for live card updates). */
  onChange?: (updated: EditableExerciseDraft) => void;
  /** Called when valid edits are committed (checkmark, backdrop, or hardware back in editor mode). */
  onCommit?: (committed: EditableExerciseDraft) => void;
  /** Called when the sheet closes. */
  onClose: () => void;
  /** Called when bottom-left Delete is tapped in editor mode. */
  onDelete?: () => void;
  /** Called when bottom-right Duplicate is tapped with a valid non-blank name in editor mode. */
  onDuplicate?: (currentExercise: EditableExerciseDraft) => void;
}

const LIBRARY_SNAP_POINTS = ["90%"];

export function ExerciseDetailsBottomSheet({
  visible,
  mode,
  exercise,
  weightUnit,
  isNew = false,
  baselineWeightsLbs,
  onChange,
  onCommit,
  onClose,
  onDelete,
  onDuplicate,
}: ExerciseDetailsBottomSheetProps) {
  const [prevSyncKey, setPrevSyncKey] = useState<string | null>(
    visible && exercise ? exercise.id : null
  );
  const [viewMode, setViewMode] = useState<"edit" | "library">("edit");
  const [draft, setDraft] = useState<EditableExerciseDraft | null>(exercise);
  const [nameError, setNameError] = useState<string | null>(null);
  const scrollShadow = useScrollShadow();
  const { reset: resetScrollShadow } = scrollShadow;

  const currentSyncKey = visible && exercise ? exercise.id : null;
  if (currentSyncKey !== prevSyncKey) {
    setPrevSyncKey(currentSyncKey);
    if (visible && exercise) {
      setDraft(exercise);
    }
    setNameError(null);
    setViewMode("edit");
  }

  const activeDraft =
    visible && exercise
      ? draft && draft.id === exercise.id
        ? draft
        : exercise
      : null;
  const isSheetOpen = Boolean(visible && activeDraft);

  const draftRef = useRef<EditableExerciseDraft | null>(activeDraft);
  const initialNameRef = useRef<string>(exercise?.name ?? "");
  const hasClosedRef = useRef<boolean>(false);

  draftRef.current = activeDraft;

  useEffect(() => {
    if (visible && exercise) {
      hasClosedRef.current = false;
      initialNameRef.current = exercise.name;
    }
    // Sync open refs when opening or switching to a different exercise (e.g., after Duplicate).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, exercise?.id]);

  useEffect(() => {
    resetScrollShadow();
  }, [isSheetOpen, viewMode, activeDraft?.id, resetScrollShadow]);

  useEffect(() => {
    if (!isSheetOpen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (viewMode === "library") {
        setViewMode("edit");
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [isSheetOpen, viewMode]);

  const isEditorMode = mode === "editor";

  function updateDraft(updater: (prev: EditableExerciseDraft) => EditableExerciseDraft) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      draftRef.current = next;
      onChange?.(next);
      return next;
    });
  }

  function handleNameChange(text: string) {
    if (nameError && text.trim().length > 0) {
      setNameError(null);
    }
    updateDraft((prev) => ({ ...prev, name: text }));
  }

  function handleNotesChange(text: string) {
    updateDraft((prev) => ({ ...prev, notes: text }));
  }

  function handleAddSet() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateDraft((prev) => ({
      ...prev,
      sets: appendEditableSet(prev.sets),
    }));
  }

  function handleRemoveSet(setIndex: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateDraft((prev) => ({
      ...prev,
      sets: removeEditableSet(prev.sets, setIndex),
    }));
  }

  function handleUpdateSetField(
    setIndex: number,
    field: "weightText" | "repsText",
    value: string
  ) {
    updateDraft((prev) => ({
      ...prev,
      sets: updateEditableSetField(prev.sets, setIndex, field, value),
    }));
  }

  function handleToggleSetResistanceType(setIndex: number) {
    updateDraft((prev) => ({
      ...prev,
      sets: toggleEditableSetResistanceType(prev.sets, setIndex),
    }));
  }

  function handleToggleSetBandColor(setIndex: number, color: BandColor) {
    updateDraft((prev) => ({
      ...prev,
      sets: toggleEditableSetBandColor(prev.sets, setIndex, color),
    }));
  }

  function handleSelectLibraryExercise(selected: Exercise) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNameError(null);
    updateDraft((prev) => ({
      ...prev,
      name: selected.name,
      exerciseId: selected.id,
    }));
    setViewMode("edit");
  }

  function closeOnce() {
    if (hasClosedRef.current) return;
    hasClosedRef.current = true;
    onClose();
  }

  function handleDone() {
    const current = draftRef.current;
    if (!current) {
      closeOnce();
      return;
    }

    if (isEditorMode) {
      const trimmedName = current.name.trim();
      if (!trimmedName) {
        setNameError(t("lifting.exerciseNameRequiredError"));
        return;
      }
      onCommit?.({ ...current, name: trimmedName });
    }

    closeOnce();
  }

  function handleBackdropOrBackDismiss() {
    if (hasClosedRef.current) return;
    const current = draftRef.current;

    if (isEditorMode && current) {
      const trimmedName = current.name.trim();
      if (trimmedName) {
        onCommit?.({ ...current, name: trimmedName });
      } else if (!isNew) {
        onCommit?.({ ...current, name: initialNameRef.current });
      }
      // Blank-name new exercise: discard silently without committing.
    }

    closeOnce();
  }

  function handleDuplicate() {
    const current = draftRef.current;
    if (!current) return;
    const trimmedName = current.name.trim();
    if (!trimmedName) {
      setNameError(t("lifting.exerciseNameRequiredError"));
      return;
    }
    setNameError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onDuplicate?.({ ...current, name: trimmedName });
  }

  function handleDelete() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    hasClosedRef.current = true;
    onDelete?.();
  }

  const headerTitle = isEditorMode
    ? t("lifting.exerciseDetailsTitle")
    : activeDraft?.name ?? "";

  return (
    <BottomSheetFrame
      visible={isSheetOpen}
      onClose={handleBackdropOrBackDismiss}
      snapPoints={isSheetOpen && viewMode === "library" ? LIBRARY_SNAP_POINTS : undefined}
      scrollable={isSheetOpen && viewMode !== "library"}
      noPadding={isSheetOpen && viewMode === "library"}
    >
      {!isSheetOpen || !activeDraft ? null : viewMode === "library" ? (
        <ExercisePickerView
          onBack={() => setViewMode("edit")}
          onSelect={handleSelectLibraryExercise}
        />
      ) : (
        <View testID="exercise-details-sheet" style={styles.sheetContainer}>
          {/* Pinned Header Bar */}
          <View testID="exercise-details-header" style={styles.header}>
            <Text
              testID="exercise-details-title"
              accessibilityRole="header"
              numberOfLines={2}
              style={styles.title}
            >
              {headerTitle}
            </Text>
            <TouchableOpacity
              testID="exercise-details-done-btn"
              accessibilityRole="button"
              accessibilityLabel={t("common.done")}
              onPress={handleDone}
              style={styles.doneIconButton}
            >
              <Ionicons
                name="checkmark-sharp"
                size={24}
                color={Colors.primary}
                style={styles.doneIcon}
                testID="exercise-details-done-icon"
              />
            </TouchableOpacity>
          </View>

          <View style={styles.scrollWrapper}>
            <ScrollShadow
              edge="top"
              visible={scrollShadow.showTopShadow}
              style={styles.scrollShadow}
              testID="exercise-details-scroll-shadow"
            />
            <BottomSheetScrollView
              testID="exercise-details-scroll"
              style={styles.sheetScroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets={true}
              showsVerticalScrollIndicator={false}
              {...scrollShadow.scrollProps}
            >

          {/* Name Input + Library Shortcut (Editor Mode only) */}
          {isEditorMode && (
            <View style={styles.nameSection}>
              <View
                testID="exercise-details-name-label-row"
                style={styles.inputLabelRow}
              >
                <Text
                  testID="exercise-details-name-label"
                  style={[styles.inputLabel, styles.inputLabelInRow]}
                >
                  {t("lifting.nameLabel")}
                </Text>
                <TouchableOpacity
                  testID="exercise-details-library-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("exercisePicker.chooseExercise")}
                  style={styles.libraryPickerBtn}
                  onPress={() => {
                    Keyboard.dismiss();
                    setViewMode("library");
                  }}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Ionicons
                    name="barbell-outline"
                    size={13}
                    color={Colors.primary}
                    style={styles.libraryPickerIcon}
                  />
                  <Text style={styles.libraryPickerBtnText}>
                    {t("exercisePicker.chooseExercise")}
                  </Text>
                </TouchableOpacity>
              </View>
              <BottomSheetTextInput
                testID="exercise-details-name-input"
                accessibilityLabel={t("lifting.nameLabel")}
                style={[
                  styles.editorTextInput,
                  nameError ? styles.editorTextInputError : null,
                ]}
                value={activeDraft.name}
                onChangeText={handleNameChange}
                placeholder={t("lifting.exerciseNamePlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                returnKeyType="done"
                blurOnSubmit={true}
                onSubmitEditing={() => Keyboard.dismiss()}
              />
              {nameError ? (
                <Text
                  testID="exercise-details-name-error"
                  accessibilityRole="alert"
                  style={styles.validationErrorText}
                >
                  {nameError}
                </Text>
              ) : null}
            </View>
          )}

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

          {/* Sets Rows */}
          {activeDraft.sets.map((set, setIndex) => {
            const baselineWeightLbs = baselineWeightsLbs?.[setIndex];
            const showBaselineHint =
              !isEditorMode &&
              set.resistanceType !== "band" &&
              typeof baselineWeightLbs === "number" &&
              baselineWeightLbs > 0;

            return (
              <View key={set.id}>
                <SetResistanceRow
                  setNumber={setIndex + 1}
                  resistanceType={set.resistanceType}
                  weightText={set.weightText}
                  bandColors={set.bandColors}
                  repsText={set.repsText}
                  weightUnit={weightUnit}
                  canRemove={activeDraft.sets.length > 1}
                  onToggleResistanceType={() =>
                    handleToggleSetResistanceType(setIndex)
                  }
                  onChangeWeight={(text) =>
                    handleUpdateSetField(setIndex, "weightText", text)
                  }
                  onToggleBandColor={(color) =>
                    handleToggleSetBandColor(setIndex, color)
                  }
                  onChangeReps={(text) =>
                    handleUpdateSetField(setIndex, "repsText", text)
                  }
                  onRemove={() => handleRemoveSet(setIndex)}
                  weightInputTestID={`exercise-details-set-weight-input-${setIndex}`}
                  repsInputTestID={`exercise-details-set-reps-input-${setIndex}`}
                  modeToggleTestID={`exercise-details-set-mode-toggle-${setIndex}`}
                  bandPillTestID={`exercise-details-set-band-pill-${setIndex}`}
                  bandPickerTestID={`exercise-details-set-band-picker-${setIndex}`}
                  bandColorTestIDPrefix={`exercise-details-set-band-color-${setIndex}`}
                  removeButtonTestID={`exercise-details-remove-set-btn-${setIndex}`}
                  TextInputComponent={BottomSheetTextInput}
                />
                {showBaselineHint && (
                  <Text
                    testID={`exercise-details-baseline-hint-${setIndex}`}
                    style={styles.baselineHintText}
                  >
                    {t("deload.baselineHint", {
                      weight: formatWeight(baselineWeightLbs, weightUnit, 1),
                    })}
                  </Text>
                )}
              </View>
            );
          })}

          <TouchableOpacity
            testID="exercise-details-add-set-btn"
            accessibilityRole="button"
            accessibilityLabel={t("lifting.addSet")}
            style={styles.addSetBtn}
            onPress={handleAddSet}
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color={Colors.primary}
            />
            <Text style={styles.addSetText}>{t("lifting.addSet")}</Text>
          </TouchableOpacity>

          {/* Notes */}
          <View
            style={[
              styles.notesSection,
              !isEditorMode && styles.notesSectionLast,
            ]}
          >
            <Text style={styles.inputLabel}>{t("lifting.notesLabel")}</Text>
            <BottomSheetTextInput
              testID="exercise-details-notes-input"
              accessibilityLabel={t("lifting.notesLabel")}
              style={[styles.editorTextInput, styles.notesInput]}
              placeholder={t("lifting.notesPlaceholder")}
              placeholderTextColor={Colors.textScale.muted}
              multiline
              scrollEnabled={false}
              value={activeDraft.notes}
              onChangeText={handleNotesChange}
            />
          </View>

          {/* Bottom Actions: Delete & Duplicate (Editor Mode only) */}
          {isEditorMode && (
            <View testID="exercise-details-actions" style={styles.actionsRow}>
              <TouchableOpacity
                testID="exercise-details-delete-btn"
                accessibilityRole="button"
                accessibilityLabel={t("lifting.removeExercise")}
                onPress={handleDelete}
                style={styles.deleteIconButton}
              >
                <Ionicons
                  name="trash-outline"
                  size={22}
                  color={Colors.destructive}
                />
              </TouchableOpacity>
              <Spacer />
              <TouchableOpacity
                testID="exercise-details-duplicate-btn"
                accessibilityRole="button"
                accessibilityLabel={t("lifting.duplicateExercise")}
                onPress={handleDuplicate}
                style={styles.duplicateIconButton}
              >
                <Ionicons
                  name="copy-outline"
                  size={22}
                  color={Colors.neutralAction.text}
                />
              </TouchableOpacity>
            </View>
          )}
            </BottomSheetScrollView>
          </View>
        </View>
      )}
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    flexShrink: 1,
  },
  scrollWrapper: {
    flexShrink: 1,
    position: "relative",
  },
  scrollShadow: {
    left: -Spacing.md,
    right: -Spacing.md,
  },
  sheetScroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingTop: Spacing.xs,
    paddingBottom: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: Spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  doneIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -10,
  },
  doneIcon: {
    transform: [{ translateY: -Spacing.xxs }],
  },
  nameSection: {
    marginBottom: Spacing.lg,
  },
  inputLabelRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    minHeight: FontSize.lineHeight.xs,
    marginBottom: Spacing.inputLabelGap,
  },
  inputLabel: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  inputLabelInRow: {
    marginBottom: 0,
  },
  libraryPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xs,
  },
  libraryPickerIcon: {
    transform: [{ translateY: 0 }, { translateX: -1 }],
  },
  libraryPickerBtnText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  editorTextInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.base,
    fontFamily: FontSize.fontFamily.regular,
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.screen,
    minHeight: TOUCH_TARGET.min,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  editorTextInputError: {
    borderColor: Colors.destructive,
  },
  validationErrorText: {
    marginTop: Spacing.xs,
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.destructive,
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
  baselineHintText: {
    fontSize: FontSize.xs,
    fontFamily: FontSize.fontFamily.medium,
    color: Colors.textScale.secondary,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.sm,
    marginLeft: SET_ROW_COL_INDEX_WIDTH + Spacing.xs,
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
    gap: Spacing.sm,
    minHeight: TOUCH_TARGET.min,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.tintActive,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  addSetText: {
    fontSize: FontSize.sm,
    fontFamily: FontSize.fontFamily.bold,
    color: Colors.primary,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  notesSection: {
    marginBottom: Spacing.lg,
  },
  notesSectionLast: {
    marginBottom: 0,
  },
  notesInput: {
    minHeight: Spacing["4xl"],
    textAlignVertical: "top",
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xs,
    marginBottom: 0,
  },
  deleteIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.destructiveSurface,
    borderWidth: 1,
    borderColor: Colors.destructive,
    alignItems: "center",
    justifyContent: "center",
  },
  duplicateIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.md,
    backgroundColor: Colors.neutralAction.surface,
    borderWidth: 1,
    borderColor: Colors.neutralAction.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
