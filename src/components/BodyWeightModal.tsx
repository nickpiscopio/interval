import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";
import Colors from "../constants/Colors";
import FontSize, {
  FONT_FAMILY,
  VERTICAL_CENTER_TEXT_STYLE,
} from "../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";
import { t } from "../i18n";
import { formatLocalDateKey } from "../services/bodyWeightService";
import { WeightUnit } from "../utils/weightUnits";
import {
  BottomSheetFrame,
  useBottomSheetFrameScrollPadding,
} from "./BottomSheetFrame";
import { InlineDatePicker, resolveCanonicalDateKey } from "./InlineDatePicker";
import { PrimaryButton } from "./PrimaryButton";
import { useBottomSheetKeyboardScroll } from "../hooks/useBottomSheetKeyboardScroll";

const BODY_WEIGHT_DATE_PICKER_TEST_IDS = {
  todayButton: "btn-body-weight-today",
  dateButton: "input-body-weight-date",
  calendarContainer: "body-weight-inline-calendar",
  prevMonthButton: "calendar-prev-month",
  monthLabel: "calendar-month-label",
  nextMonthButton: "calendar-next-month",
  dayCellPrefix: "calendar-day",
} as const;

export interface BodyWeightModalProps {
  visible: boolean;
  mode: "create" | "edit";
  weightUnit: WeightUnit;
  weightInput: string;
  dateInput: string;
  error: string | null;
  isSaving: boolean;
  onChangeWeight: (value: string) => void;
  onChangeDate: (value: string) => void;
  onPressToday: () => void;
  onSave: () => void;
  onClose: () => void;
}

export function BodyWeightModal({
  visible,
  mode,
  weightUnit,
  weightInput,
  dateInput,
  error,
  isSaving,
  onChangeWeight,
  onChangeDate,
  onPressToday,
  onSave,
  onClose,
}: BodyWeightModalProps) {
  const scrollPadding = useBottomSheetFrameScrollPadding();
  const keyboardScroll = useBottomSheetKeyboardScroll({ enabled: visible });
  const todayDateKey = formatLocalDateKey(new Date());
  const selectedDateKey = resolveCanonicalDateKey(dateInput, todayDateKey);

  const isEdit = mode === "edit";
  const title = isEdit
    ? t("analytics.editWeightTitle")
    : t("analytics.logBodyWeight");
  const ctaTitle = isEdit
    ? t("analytics.updateEntry")
    : t("analytics.saveEntry");

  return (
    <BottomSheetFrame visible={visible} onClose={onClose} scrollable>
      {visible && (
        <BottomSheetScrollView
          ref={keyboardScroll.scrollViewRef}
          testID="body-weight-modal"
          contentContainerStyle={scrollPadding}
          onScroll={keyboardScroll.onScroll}
          onTouchEnd={keyboardScroll.onTouchEnd}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header Row */}
          <View style={styles.headerRow}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <TouchableOpacity
              testID="body-weight-modal-close-btn"
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              accessibilityState={{ disabled: isSaving }}
              style={styles.closeButton}
              activeOpacity={0.7}
              onPress={onClose}
              disabled={isSaving}
            >
              <Ionicons
                name="close"
                size={24}
                color={Colors.textScale.secondary}
              />
            </TouchableOpacity>
          </View>

          <View style={styles.fieldsStack}>
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>
                {t("analytics.weightInputLabel", { unit: weightUnit })}
              </Text>
              <TextInput
                testID="input-body-weight"
                accessibilityLabel={t("analytics.weightInputLabel", {
                  unit: weightUnit,
                })}
                style={styles.textInput}
                value={weightInput}
                onChangeText={onChangeWeight}
                onFocus={keyboardScroll.onInputFocus}
                placeholder={t("analytics.weightPlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />
            </View>

            <InlineDatePicker
              selectedDateKey={selectedDateKey}
              todayDateKey={todayDateKey}
              onChangeDate={onChangeDate}
              onPressToday={onPressToday}
              visible={visible}
              resetKey={mode}
              testIDs={BODY_WEIGHT_DATE_PICKER_TEST_IDS}
            />
          </View>

          {error ? (
            <Text testID="body-weight-form-error" style={styles.formErrorText}>
              {error}
            </Text>
          ) : null}

          <View testID="body-weight-save-container" style={styles.saveButton}>
            <PrimaryButton
              testID="btn-save-body-weight"
              title={ctaTitle}
              accessibilityLabel={ctaTitle}
              disabled={isSaving}
              onPress={onSave}
            />
          </View>
        </BottomSheetScrollView>
      )}
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  title: {
    flex: 1,
    fontSize: FontSize.xl,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
  },
  closeButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -10,
  },
  fieldsStack: {
    width: "100%",
    gap: Spacing.md,
  },
  fieldGroup: {
    width: "100%",
  },
  inputLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    lineHeight: FontSize.lineHeight.xs,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  textInput: {
    minHeight: TOUCH_TARGET.min,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    paddingHorizontal: Spacing.md,
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  formErrorText: {
    width: "100%",
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.xs,
    color: Colors.destructive,
    marginTop: Spacing.sm,
  },
  saveButton: {
    width: "100%",
    marginTop: Spacing.lg,
  },
});
