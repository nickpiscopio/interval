import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  BackHandler,
  Keyboard,
} from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import { createAudioPlayer, AudioPlayer, setAudioModeAsync } from "expo-audio";

import {
  Interval,
  INTERVAL_COLOR_PALETTE,
  normalizeIntervalColor,
} from "../model/Interval";
import { Exercise } from "../model/Exercise";
import { Spacer } from "./Spacer";
import {
  BottomSheetFrame,
  useBottomSheetFrameScrollPadding,
} from "./BottomSheetFrame";
import { ExercisePickerView } from "./ExercisePickerView";
import { SelectableChip } from "./SelectableChip";
import { useBottomSheetKeyboardScroll } from "../hooks/useBottomSheetKeyboardScroll";
import { recordNonFatalError } from "../services/crashlyticsService";
import { t } from "../i18n";
import {
  INTERVAL_SOUNDS,
  NONE_SOUND_ID,
  resolveSoundId,
  resolveSoundSource,
} from "../constants/Sounds";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Colors from "../constants/Colors";

function formatHHMMSS(totalSeconds: number): string {
  const safeSec = Math.max(0, Math.floor(isNaN(totalSeconds) ? 0 : totalSeconds));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function parseHHMMSSToSeconds(formatted: string): number {
  const digits = formatted.replace(/\D/g, "").slice(-6).padStart(6, "0");
  const hrs = parseInt(digits.slice(0, 2), 10) || 0;
  const mins = parseInt(digits.slice(2, 4), 10) || 0;
  const secs = parseInt(digits.slice(4, 6), 10) || 0;
  return hrs * 3600 + mins * 60 + secs;
}

export interface EditIntervalModalProps {
  visible: boolean;
  interval: Interval | null;
  sequenceNumber?: number;
  onClose: () => void;
  onUpdate: (updated: Partial<Interval>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onOpenExercisePicker?: () => void;
  onSelectExercise?: (exercise: Exercise) => void;
}

export function EditIntervalModal({
  visible,
  interval,
  sequenceNumber,
  onClose,
  onUpdate,
  onDelete,
  onDuplicate,
  onOpenExercisePicker,
  onSelectExercise,
}: EditIntervalModalProps) {
  const [viewMode, setViewMode] = useState<"edit" | "library">("edit");
  const [nameInputDefault, setNameInputDefault] = useState<string>(interval?.name ?? "");
  const [nameInputKey, setNameInputKey] = useState<number>(0);
  const nameInputRef = useRef<string>(interval?.name ?? "");
  const [durationInputText, setDurationInputText] = useState<string>("00:00:30");
  const previewPlayerRef = useRef<AudioPlayer | null>(null);
  const hasClosedRef = useRef<boolean>(false);
  const scrollFramePadding = useBottomSheetFrameScrollPadding();
  const keyboardScroll = useBottomSheetKeyboardScroll({
    enabled: Boolean(visible && interval && viewMode !== "library"),
  });

  function releasePreview() {
    if (previewPlayerRef.current) {
      try {
        previewPlayerRef.current.pause();
      } catch {}
      try {
        previewPlayerRef.current.release();
      } catch {}
      previewPlayerRef.current = null;
    }
  }

  useEffect(() => releasePreview, []);

  useEffect(() => {
    if (!visible) {
      setViewMode("edit");
      releasePreview();
    }
  }, [visible]);

  useEffect(() => {
    if (viewMode === "library") {
      releasePreview();
    }
  }, [viewMode]);

  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (viewMode === "library") {
        setViewMode("edit");
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [visible, viewMode]);

  function handleSelectSound(id: string) {
    if (resolveSoundId(interval?.sound) === id) {
      return;
    }
    onUpdate({ sound: id });
    releasePreview();
    const source = resolveSoundSource(id);
    if (!source) return;
    try {
      setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: "mixWithOthers",
      }).catch(() => {});
      const player = createAudioPlayer(source);
      previewPlayerRef.current = player;
      player.play();
    } catch (e) {
      recordNonFatalError(e, "audio.preview_sound");
      console.warn("Failed to preview sound:", e);
    }
  }

  useEffect(() => {
    if (visible && interval) {
      hasClosedRef.current = false;
      nameInputRef.current = interval.name;
      setNameInputDefault(interval.name);
      setNameInputKey((k) => k + 1);
    }
  }, [interval?.id, visible]);

  useEffect(() => {
    if (interval) {
      if (interval.duration > 0) {
        setDurationInputText(formatHHMMSS(interval.duration));
      } else if (interval.duration === 0) {
        setDurationInputText("00:00:00");
      } else {
        setDurationInputText("");
      }
    }
  }, [interval?.id, interval?.duration, visible]);

  if (!visible || !interval) {
    return null;
  }

  function handleNameChange(name: string) {
    nameInputRef.current = name;
    onUpdate({ name });
  }

  function handleCloseSheet() {
    if (hasClosedRef.current) {
      return;
    }
    hasClosedRef.current = true;
    onClose();
  }

  function handleDurationChange(text: string) {
    const rawDigits = text.replace(/\D/g, "");
    if (!rawDigits) {
      setDurationInputText("");
      onUpdate({ duration: -1 });
      return;
    }
    const truncated = rawDigits.slice(-6);
    const padded = truncated.padStart(6, "0");
    const formatted = `${padded.slice(0, 2)}:${padded.slice(2, 4)}:${padded.slice(4, 6)}`;
    setDurationInputText(formatted);
    const totalSeconds = parseHHMMSSToSeconds(formatted);
    onUpdate({ duration: totalSeconds });
  }

  function handleDurationBlur() {
    if (!durationInputText) {
      return;
    }
    const totalSeconds = parseHHMMSSToSeconds(durationInputText);
    setDurationInputText(formatHHMMSS(totalSeconds));
    onUpdate({ duration: totalSeconds });
  }

  function handleDone() {
    handleDurationBlur();
    handleCloseSheet();
  }

  function handleDelete() {
    onDelete();
  }

  function handleOpenLibrary() {
    setNameInputDefault(nameInputRef.current);
    onOpenExercisePicker?.();
    setViewMode("library");
  }

  function handleSelectExercise(exercise: Exercise) {
    const categoryColors: Record<string, string> = {
      cardio: "#1ACC6C",
      corrective: "#10B981",
      upper: "#3B82F6",
      lower: "#F9C74F",
      abs: "#8338EC",
      total: "#E63946",
    };
    nameInputRef.current = exercise.name;
    setNameInputDefault(exercise.name);
    setNameInputKey((k) => k + 1);
    if (onSelectExercise) {
      onSelectExercise(exercise);
    } else {
      onUpdate({
        name: exercise.name,
        exerciseId: exercise.id,
        color: categoryColors[exercise.category] || interval?.color || "#1ACC6C",
      });
    }
    setViewMode("edit");
  }

  return (
    <BottomSheetFrame
      visible={visible}
      onClose={handleCloseSheet}
      snapPoints={viewMode === "library" ? ["90%"] : undefined}
      scrollable={viewMode !== "library"}
      noPadding={viewMode === "library"}
    >
      {viewMode === "library" ? (
        <ExercisePickerView
          onBack={() => setViewMode("edit")}
          onSelect={handleSelectExercise}
          pickerContext="timer"
        />
      ) : (
        <BottomSheetScrollView
          ref={keyboardScroll.scrollViewRef}
          testID="edit-interval-sheet"
          contentContainerStyle={scrollFramePadding}
          onScroll={keyboardScroll.onScroll}
          onTouchEnd={keyboardScroll.onTouchEnd}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header Bar */}
          <View testID="edit-interval-header" style={styles.header}>
            <Text
              testID="edit-interval-title"
              accessibilityRole="header"
              style={styles.title}
            >
              {t("createTimer.titleEdit")}
            </Text>
            <TouchableOpacity
              testID="edit-interval-done-btn"
              accessibilityRole="button"
              accessibilityLabel={t("common.done", { defaultValue: "Done" })}
              onPress={handleDone}
              style={styles.doneIconButton}
            >
              <Ionicons
                name="checkmark-sharp"
                size={24}
                color={Colors.primary}
                style={styles.doneIcon}
                testID="edit-interval-done-icon"
              />
            </TouchableOpacity>
          </View>

          {/* Form Content */}
          <View testID="edit-interval-input-row" style={styles.editorInputRow}>
            {/* Interval Name */}
            <View style={styles.inputGroup}>
              <View testID="edit-interval-name-label-row" style={styles.inputLabelRow}>
                <Text testID="edit-interval-name-label" style={[styles.inputLabel, styles.inputLabelInRow]}>
                  {t("createTimer.intervalNameLabel")}
                </Text>
                <TouchableOpacity
                  testID="edit-interval-library-btn"
                  accessibilityRole="button"
                  accessibilityLabel={t("exercisePicker.chooseExercise", { defaultValue: "Library" })}
                  style={styles.libraryPickerBtn}
                  onPress={handleOpenLibrary}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                  <Ionicons
                    name="barbell-outline"
                    size={13}
                    color={Colors.primary}
                    style={styles.libraryPickerIcon}
                  />
                  <Text style={styles.libraryPickerBtnText}>
                    {t("exercisePicker.chooseExercise", { defaultValue: "Library" })}
                  </Text>
                </TouchableOpacity>
              </View>
              <TextInput
                key={`interval-name-${interval.id}-${nameInputKey}`}
                testID="edit-interval-name-input"
                accessibilityLabel={t("createTimer.intervalNameLabel")}
                style={styles.editorTextInput}
                defaultValue={nameInputDefault}
                onChangeText={handleNameChange}
                onFocus={keyboardScroll.onInputFocus}
                returnKeyType="done"
                blurOnSubmit={true}
                autoCorrect={false}
                spellCheck={false}
                onSubmitEditing={() => Keyboard.dismiss()}
                placeholder={
                  sequenceNumber
                    ? t("createTimer.defaultIntervalName", { number: sequenceNumber })
                    : t("createTimer.intervalNamePlaceholder")
                }
                placeholderTextColor="#9CA3AF"
              />
            </View>

            {/* Duration */}
            <View style={[styles.inputGroup, { flex: 0.55 }]}>
              <View testID="edit-interval-duration-label-row" style={styles.inputLabelRow}>
                <Text testID="edit-interval-duration-label" style={[styles.inputLabel, styles.inputLabelInRow]}>
                  {t("common.duration")}
                </Text>
              </View>
              <TextInput
                testID="edit-interval-duration-input"
                accessibilityLabel={t("common.duration")}
                style={styles.timeInput}
                value={durationInputText}
                onChangeText={handleDurationChange}
                onFocus={keyboardScroll.onInputFocus}
                onBlur={handleDurationBlur}
                placeholder="00:00:30"
                placeholderTextColor="#9CA3AF"
                keyboardType="number-pad"
                selectTextOnFocus
              />
            </View>
          </View>

          {/* Color Picker */}
          <Text testID="edit-interval-color-label" style={styles.inputLabel}>
            {t("createTimer.intervalColor")}
          </Text>
          <View testID="edit-interval-color-palette" style={styles.colorPalette}>
            {INTERVAL_COLOR_PALETTE.map((color) => {
              const isSelected = normalizeIntervalColor(interval.color) === color;
              return (
                <TouchableOpacity
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={t("accessibility.intervalColorOption", {
                    color,
                  })}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => onUpdate({ color })}
                  style={[styles.colorCircle, { backgroundColor: color }]}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  activeOpacity={0.8}
                >
                  {isSelected && (
                    <Ionicons name="checkmark" size={20} color="#FFFFFF" testID="icon-checkmark" />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Sound Picker */}
          <Text testID="edit-interval-sound-label" style={styles.inputLabel}>
            {t("createTimer.intervalSound")}
          </Text>
          <View testID="edit-interval-sound-palette" style={styles.soundPalette}>
            {[
              ...INTERVAL_SOUNDS.map((s) => ({ id: s.id, label: t(s.labelKey) })),
              { id: NONE_SOUND_ID, label: t("createTimer.soundNone") },
            ].map((sound) => {
              const isSelected = resolveSoundId(interval.sound) === sound.id;
              return (
                <SelectableChip
                  key={sound.id}
                  testID={`sound-pill-${sound.id}`}
                  label={sound.label}
                  selected={isSelected}
                  onPress={() => handleSelectSound(sound.id)}
                />
              );
            })}
          </View>

          {/* Interval Actions: Delete & Duplicate */}
          <View testID="edit-interval-actions" style={styles.intervalActions}>
            <TouchableOpacity
              testID="edit-interval-delete-btn"
              accessibilityRole="button"
              accessibilityLabel={t("common.delete")}
              onPress={handleDelete}
              style={styles.deleteIconButton}
            >
              <Ionicons name="trash-outline" size={22} color={Colors.destructive} />
            </TouchableOpacity>
            <Spacer />
            <TouchableOpacity
              testID="edit-interval-duplicate-btn"
              accessibilityRole="button"
              accessibilityLabel={t("accessibility.duplicateInterval")}
              onPress={onDuplicate}
              style={styles.duplicateIconButton}
            >
              <Ionicons name="copy-outline" size={22} color={Colors.neutralAction.text} />
            </TouchableOpacity>
          </View>
        </BottomSheetScrollView>
      )}
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  title: {
    flex: 1,
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: "Poppins-Bold",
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
  editorInputRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  inputGroup: {
    flex: 1,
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
    fontFamily: "Poppins-Bold",
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  inputLabelInRow: {
    marginBottom: 0,
  },
  libraryPickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  libraryPickerIcon: {
    transform: [{ translateY: 0 }, { translateX: -1 }],
  },
  libraryPickerBtnText: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    fontFamily: "Poppins-Bold",
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  editorTextInput: {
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
    minHeight: TOUCH_TARGET.min,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  timeInput: {
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    fontSize: FontSize.sm,
    lineHeight: FontSize.lineHeight.sm,
    fontFamily: "Poppins-Regular",
    color: Colors.textScale.primary,
    backgroundColor: Colors.surface.screen,
    textAlign: "center",
    minHeight: TOUCH_TARGET.min,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  colorPalette: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.lg,
  },
  colorCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  soundPalette: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  intervalActions: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 0,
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