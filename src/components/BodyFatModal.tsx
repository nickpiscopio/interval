import React, { useEffect, useMemo, useState } from "react";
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
import Spacing, {
  COMPACT_CONTROL,
  RADIUS,
  SHADOWS,
  TOUCH_TARGET,
} from "../constants/Spacing";
import { t } from "../i18n";
import { BodyFatSex } from "../services/bodyFatService";
import { formatLocalDateKey } from "../services/bodyWeightService";
import { WeightUnit } from "../utils/weightUnits";
import {
  BottomSheetFrame,
  useBottomSheetFrameScrollPadding,
} from "./BottomSheetFrame";
import { InlineDatePicker, resolveCanonicalDateKey } from "./InlineDatePicker";
import { PrimaryButton } from "./PrimaryButton";
import { useBottomSheetKeyboardScroll } from "../hooks/useBottomSheetKeyboardScroll";

const BODY_FAT_DATE_PICKER_TEST_IDS = {
  todayButton: "btn-body-fat-today",
  dateButton: "input-body-fat-date",
  calendarContainer: "body-fat-inline-calendar",
  prevMonthButton: "body-fat-calendar-prev-month",
  monthLabel: "body-fat-calendar-month-label",
  nextMonthButton: "body-fat-calendar-next-month",
  dayCellPrefix: "body-fat-calendar-day",
} as const;

export interface BodyFatModalProps {
  visible: boolean;
  mode: "create" | "edit";
  weightUnit: WeightUnit;
  hasSavedProfile: boolean;
  sex: BodyFatSex | undefined;
  heightFeetInput: string;
  heightInchesInput: string;
  heightCmInput: string;
  neckInput: string;
  waistInput: string;
  hipInput: string;
  dateInput: string;
  error: string | null;
  isSaving: boolean;
  onChangeSex: (sex: BodyFatSex) => void;
  onChangeHeightFeet: (value: string) => void;
  onChangeHeightInches: (value: string) => void;
  onChangeHeightCm: (value: string) => void;
  onChangeNeck: (value: string) => void;
  onChangeWaist: (value: string) => void;
  onChangeHip: (value: string) => void;
  onChangeDate: (value: string) => void;
  onPressToday: () => void;
  onSave: () => void;
  onClose: () => void;
}

export function BodyFatModal({
  visible,
  mode,
  weightUnit,
  hasSavedProfile,
  sex,
  heightFeetInput,
  heightInchesInput,
  heightCmInput,
  neckInput,
  waistInput,
  hipInput,
  dateInput,
  error,
  isSaving,
  onChangeSex,
  onChangeHeightFeet,
  onChangeHeightInches,
  onChangeHeightCm,
  onChangeNeck,
  onChangeWaist,
  onChangeHip,
  onChangeDate,
  onPressToday,
  onSave,
  onClose,
}: BodyFatModalProps) {
  const scrollPadding = useBottomSheetFrameScrollPadding();
  const keyboardScroll = useBottomSheetKeyboardScroll({ enabled: visible });
  const todayDateKey = formatLocalDateKey(new Date());
  const selectedDateKey = resolveCanonicalDateKey(dateInput, todayDateKey);
  const [isProfileExpanded, setIsProfileExpanded] = useState(!hasSavedProfile);

  useEffect(() => {
    if (visible) {
      setIsProfileExpanded(!hasSavedProfile);
    }
  }, [visible, mode, hasSavedProfile]);

  const isEdit = mode === "edit";
  const title = isEdit
    ? t("analytics.editBodyFatTitle")
    : t("analytics.logBodyFat");
  const ctaTitle = isEdit
    ? t("analytics.bodyFatUpdateEntry")
    : t("analytics.bodyFatSaveEntry");
  const unitLabel = weightUnit === "lbs" ? "in" : "cm";

  const profileSummaryText = useMemo(() => {
    const sexLabel =
      sex === "female"
        ? t("settings.sexFemale")
        : sex === "male"
          ? t("settings.sexMale")
          : "";
    const heightLabel =
      weightUnit === "lbs"
        ? heightFeetInput
          ? `${heightFeetInput}'${heightInchesInput || "0"}"`
          : ""
        : heightCmInput
          ? `${heightCmInput} cm`
          : "";
    return [sexLabel, heightLabel].filter(Boolean).join(" · ");
  }, [sex, weightUnit, heightFeetInput, heightInchesInput, heightCmInput]);

  return (
    <BottomSheetFrame visible={visible} onClose={onClose} scrollable>
      {visible && (
        <BottomSheetScrollView
          ref={keyboardScroll.scrollViewRef}
          testID="body-fat-modal"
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
              testID="body-fat-modal-close-btn"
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
            {/* Profile Section (Sex & Height) */}
            {hasSavedProfile && !isProfileExpanded ? (
              <View
                testID="body-fat-profile-summary"
                style={styles.profileSummaryCard}
              >
                <View style={styles.profileSummaryInfo}>
                  <Text style={styles.profileSummaryLabel}>
                    {t("analytics.bodyFatProfileLabel")}
                  </Text>
                  <Text style={styles.profileSummaryValue}>
                    {profileSummaryText}
                  </Text>
                </View>
                <TouchableOpacity
                  testID="btn-toggle-body-fat-profile"
                  accessibilityRole="button"
                  accessibilityLabel={t("analytics.bodyFatProfileEdit")}
                  hitSlop={COMPACT_CONTROL.chip.hitSlop}
                  style={styles.profileToggleButton}
                  activeOpacity={0.75}
                  onPress={() => setIsProfileExpanded(true)}
                >
                  <Text style={styles.profileToggleButtonText}>
                    {t("analytics.bodyFatProfileEdit")}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.profileExpandedBox}>
                {hasSavedProfile && (
                  <View style={styles.profileExpandedHeader}>
                    <Text style={styles.inputLabel}>
                      {t("analytics.bodyFatProfileLabel")}
                    </Text>
                    <TouchableOpacity
                      testID="btn-toggle-body-fat-profile"
                      accessibilityRole="button"
                      accessibilityLabel={t("analytics.bodyFatProfileDone")}
                      hitSlop={COMPACT_CONTROL.chip.hitSlop}
                      onPress={() => setIsProfileExpanded(false)}
                    >
                      <Text style={styles.profileToggleButtonText}>
                        {t("analytics.bodyFatProfileDone")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>
                    {t("settings.biologicalSexLabel")}
                  </Text>
                  <View
                    style={styles.segmentedControl}
                    accessibilityRole="radiogroup"
                    accessibilityLabel={t("settings.biologicalSexLabel")}
                  >
                    <TouchableOpacity
                      testID="body-fat-sex-male"
                      accessibilityRole="radio"
                      accessibilityLabel={t("settings.sexMale")}
                      accessibilityState={{ selected: sex === "male" }}
                      style={[
                        styles.segmentOption,
                        sex === "male" && styles.segmentOptionActive,
                      ]}
                      activeOpacity={0.8}
                      onPress={() => onChangeSex("male")}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          sex === "male" && styles.segmentTextActive,
                        ]}
                      >
                        {t("settings.sexMale")}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      testID="body-fat-sex-female"
                      accessibilityRole="radio"
                      accessibilityLabel={t("settings.sexFemale")}
                      accessibilityState={{ selected: sex === "female" }}
                      style={[
                        styles.segmentOption,
                        sex === "female" && styles.segmentOptionActive,
                      ]}
                      activeOpacity={0.8}
                      onPress={() => onChangeSex("female")}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          sex === "female" && styles.segmentTextActive,
                        ]}
                      >
                        {t("settings.sexFemale")}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>
                    {t("settings.heightLabel")}
                  </Text>
                  {weightUnit === "lbs" ? (
                    <View style={styles.twoColRow}>
                      <View style={styles.colItem}>
                        <TextInput
                          testID="input-body-fat-height-feet"
                          accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightFeetPlaceholder")})`}
                          style={styles.textInput}
                          value={heightFeetInput}
                          onChangeText={onChangeHeightFeet}
                          onFocus={keyboardScroll.onInputFocus}
                          placeholder={t("settings.heightFeetPlaceholder")}
                          placeholderTextColor={Colors.textScale.muted}
                          keyboardType="number-pad"
                          returnKeyType="next"
                        />
                      </View>
                      <View style={styles.colItem}>
                        <TextInput
                          testID="input-body-fat-height-inches"
                          accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightInchesPlaceholder")})`}
                          style={styles.textInput}
                          value={heightInchesInput}
                          onChangeText={onChangeHeightInches}
                          onFocus={keyboardScroll.onInputFocus}
                          placeholder={t("settings.heightInchesPlaceholder")}
                          placeholderTextColor={Colors.textScale.muted}
                          keyboardType="decimal-pad"
                          returnKeyType="next"
                        />
                      </View>
                    </View>
                  ) : (
                    <TextInput
                      testID="input-body-fat-height-cm"
                      accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightCmPlaceholder")})`}
                      style={styles.textInput}
                      value={heightCmInput}
                      onChangeText={onChangeHeightCm}
                      onFocus={keyboardScroll.onInputFocus}
                      placeholder={t("settings.heightCmPlaceholder")}
                      placeholderTextColor={Colors.textScale.muted}
                      keyboardType="decimal-pad"
                      returnKeyType="next"
                    />
                  )}
                </View>
              </View>
            )}

            {/* Neck & Waist Row */}
            <View style={styles.twoColRow}>
              <View style={styles.colItem}>
                <Text style={styles.inputLabel}>
                  {t("analytics.neckInputLabel", { unit: unitLabel })}
                </Text>
                <TextInput
                  testID="input-body-fat-neck"
                  accessibilityLabel={t("analytics.neckInputLabel", {
                    unit: unitLabel,
                  })}
                  style={styles.textInput}
                  value={neckInput}
                  onChangeText={onChangeNeck}
                  onFocus={keyboardScroll.onInputFocus}
                  placeholder={unitLabel}
                  placeholderTextColor={Colors.textScale.muted}
                  keyboardType="decimal-pad"
                  returnKeyType="next"
                />
              </View>

              <View style={styles.colItem}>
                <Text style={styles.inputLabel}>
                  {t("analytics.waistInputLabel", { unit: unitLabel })}
                </Text>
                <TextInput
                  testID="input-body-fat-waist"
                  accessibilityLabel={t("analytics.waistInputLabel", {
                    unit: unitLabel,
                  })}
                  style={styles.textInput}
                  value={waistInput}
                  onChangeText={onChangeWaist}
                  onFocus={keyboardScroll.onInputFocus}
                  placeholder={unitLabel}
                  placeholderTextColor={Colors.textScale.muted}
                  keyboardType="decimal-pad"
                  returnKeyType={sex === "female" ? "next" : "done"}
                />
              </View>
            </View>

            {/* Hip Row (Female only) */}
            {sex === "female" && (
              <View style={styles.fieldGroup}>
                <Text style={styles.inputLabel}>
                  {t("analytics.hipInputLabel", { unit: unitLabel })}
                </Text>
                <TextInput
                  testID="input-body-fat-hip"
                  accessibilityLabel={t("analytics.hipInputLabel", {
                    unit: unitLabel,
                  })}
                  style={styles.textInput}
                  value={hipInput}
                  onChangeText={onChangeHip}
                  onFocus={keyboardScroll.onInputFocus}
                  placeholder={unitLabel}
                  placeholderTextColor={Colors.textScale.muted}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </View>
            )}

            {/* Date Picker */}
            <InlineDatePicker
              selectedDateKey={selectedDateKey}
              todayDateKey={todayDateKey}
              onChangeDate={onChangeDate}
              onPressToday={onPressToday}
              visible={visible}
              resetKey={mode}
              testIDs={BODY_FAT_DATE_PICKER_TEST_IDS}
            />
          </View>

          {error ? (
            <Text testID="body-fat-form-error" style={styles.formErrorText}>
              {error}
            </Text>
          ) : null}

          <View style={styles.saveButton}>
            <PrimaryButton
              testID="btn-save-body-fat"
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
  twoColRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  colItem: {
    flex: 1,
  },
  profileSummaryCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  profileSummaryInfo: {
    flex: 1,
  },
  profileSummaryLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
  },
  profileSummaryValue: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    marginTop: Spacing.xxs,
  },
  profileToggleButton: {
    minHeight: COMPACT_CONTROL.chip.minHeight,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: Colors.surface.tintActive,
    justifyContent: "center",
    alignItems: "center",
  },
  profileToggleButtonText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  profileExpandedBox: {
    gap: Spacing.sm,
  },
  profileExpandedHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    padding: Spacing.xs,
    gap: Spacing.xs,
  },
  segmentOption: {
    flex: 1,
    minHeight: TOUCH_TARGET.min,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.neutralAction.surface,
  },
  segmentOptionActive: {
    backgroundColor: Colors.primary,
    ...SHADOWS.card,
  },
  segmentText: {
    fontSize: FontSize.base,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.secondary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  segmentTextActive: {
    color: Colors.textScale.inverse,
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
