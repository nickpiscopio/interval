import React, { useEffect, useMemo, useState } from "react";
import {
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
import {
  formatDisplayDate,
  formatLocalDateKey,
  isValidDateKey,
  parseDisplayDateToDateKey,
} from "../services/bodyWeightService";
import { WeightUnit } from "../utils/weightUnits";
import {
  BottomSheetFrame,
  useBottomSheetFrameScrollPadding,
} from "./BottomSheetFrame";
import { PrimaryButton } from "./PrimaryButton";

const MONTH_KEYS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
] as const;

const WEEKDAY_KEYS = [
  "sun",
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
] as const;

function resolveCanonicalDateKey(input: string, fallback: string): string {
  const trimmed = input.trim();
  if (isValidDateKey(trimmed)) {
    return trimmed;
  }
  const parsed = parseDisplayDateToDateKey(trimmed);
  return parsed ?? fallback;
}

function parseYearMonth(dateKey: string): { year: number; month: number } {
  const [yearStr, monthStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr) - 1;
  if (
    Number.isFinite(year) &&
    Number.isFinite(month) &&
    month >= 0 &&
    month <= 11
  ) {
    return { year, month };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function buildCalendarWeeks(year: number, month: number): (string | null)[][] {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [];

  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push(null);
  }
  const monthPadded = String(month + 1).padStart(2, "0");
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${year}-${monthPadded}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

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
  const todayDateKey = formatLocalDateKey(new Date());
  const selectedDateKey = resolveCanonicalDateKey(dateInput, todayDateKey);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isProfileExpanded, setIsProfileExpanded] = useState(!hasSavedProfile);
  const [displayedMonth, setDisplayedMonth] = useState(() =>
    parseYearMonth(selectedDateKey)
  );

  useEffect(() => {
    if (visible) {
      setIsCalendarOpen(false);
      setIsProfileExpanded(!hasSavedProfile);
      setDisplayedMonth(parseYearMonth(selectedDateKey));
    }
  }, [visible, mode, hasSavedProfile]);

  const calendarWeeks = useMemo(
    () => buildCalendarWeeks(displayedMonth.year, displayedMonth.month),
    [displayedMonth.year, displayedMonth.month]
  );

  const isEdit = mode === "edit";
  const title = isEdit
    ? t("analytics.editBodyFatTitle")
    : t("analytics.logBodyFat");
  const ctaTitle = isEdit
    ? t("analytics.bodyFatUpdateEntry")
    : t("analytics.bodyFatSaveEntry");
  const unitLabel = weightUnit === "lbs" ? "in" : "cm";
  const formattedSelectedDate = formatDisplayDate(selectedDateKey);
  const monthLabel = `${t(`analytics.calendarMonths.${MONTH_KEYS[displayedMonth.month]}`)} ${displayedMonth.year}`;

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

  const handleToggleCalendar = () => {
    Keyboard.dismiss();
    setIsCalendarOpen((prev) => {
      if (!prev) {
        setDisplayedMonth(parseYearMonth(selectedDateKey));
      }
      return !prev;
    });
  };

  const handlePrevMonth = () => {
    setDisplayedMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setDisplayedMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleSelectDay = (dateKey: string) => {
    if (dateKey > todayDateKey) {
      return;
    }
    onChangeDate(dateKey);
    setIsCalendarOpen(false);
  };

  const handlePressTodayShortcut = () => {
    setDisplayedMonth(parseYearMonth(todayDateKey));
    onPressToday();
  };

  return (
    <BottomSheetFrame visible={visible} onClose={onClose} scrollable>
      {visible && (
        <BottomSheetScrollView
          testID="body-fat-modal"
          contentContainerStyle={scrollPadding}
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
                        <BottomSheetTextInput
                          testID="input-body-fat-height-feet"
                          accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightFeetPlaceholder")})`}
                          style={styles.textInput}
                          value={heightFeetInput}
                          onChangeText={onChangeHeightFeet}
                          placeholder={t("settings.heightFeetPlaceholder")}
                          placeholderTextColor={Colors.textScale.muted}
                          keyboardType="number-pad"
                          returnKeyType="next"
                        />
                      </View>
                      <View style={styles.colItem}>
                        <BottomSheetTextInput
                          testID="input-body-fat-height-inches"
                          accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightInchesPlaceholder")})`}
                          style={styles.textInput}
                          value={heightInchesInput}
                          onChangeText={onChangeHeightInches}
                          placeholder={t("settings.heightInchesPlaceholder")}
                          placeholderTextColor={Colors.textScale.muted}
                          keyboardType="decimal-pad"
                          returnKeyType="next"
                        />
                      </View>
                    </View>
                  ) : (
                    <BottomSheetTextInput
                      testID="input-body-fat-height-cm"
                      accessibilityLabel={`${t("settings.heightLabel")} (${t("settings.heightCmPlaceholder")})`}
                      style={styles.textInput}
                      value={heightCmInput}
                      onChangeText={onChangeHeightCm}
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
                <BottomSheetTextInput
                  testID="input-body-fat-neck"
                  accessibilityLabel={t("analytics.neckInputLabel", {
                    unit: unitLabel,
                  })}
                  style={styles.textInput}
                  value={neckInput}
                  onChangeText={onChangeNeck}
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
                <BottomSheetTextInput
                  testID="input-body-fat-waist"
                  accessibilityLabel={t("analytics.waistInputLabel", {
                    unit: unitLabel,
                  })}
                  style={styles.textInput}
                  value={waistInput}
                  onChangeText={onChangeWaist}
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
                <BottomSheetTextInput
                  testID="input-body-fat-hip"
                  accessibilityLabel={t("analytics.hipInputLabel", {
                    unit: unitLabel,
                  })}
                  style={styles.textInput}
                  value={hipInput}
                  onChangeText={onChangeHip}
                  placeholder={unitLabel}
                  placeholderTextColor={Colors.textScale.muted}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                />
              </View>
            )}

            {/* Date Picker */}
            <View style={styles.fieldGroup}>
              <View style={styles.dateLabelRow}>
                <Text style={styles.inputLabel}>
                  {t("analytics.dateInputLabel")}
                </Text>
                <TouchableOpacity
                  testID="btn-body-fat-today"
                  accessibilityRole="button"
                  accessibilityLabel={t("analytics.today")}
                  hitSlop={{
                    top: Spacing.md,
                    bottom: Spacing.md,
                    left: Spacing.md,
                    right: Spacing.md,
                  }}
                  onPress={handlePressTodayShortcut}
                >
                  <Text style={styles.todayLink}>{t("analytics.today")}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                testID="input-body-fat-date"
                accessibilityRole="button"
                accessibilityLabel={t("analytics.dateInputLabel")}
                accessibilityState={{ expanded: isCalendarOpen }}
                activeOpacity={0.75}
                style={[
                  styles.dateFieldButton,
                  isCalendarOpen && styles.dateFieldButtonExpanded,
                ]}
                onPress={handleToggleCalendar}
              >
                <View style={styles.dateFieldValueRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color={Colors.primary}
                  />
                  <Text style={styles.dateFieldText}>
                    {formattedSelectedDate}
                  </Text>
                </View>
                <Ionicons
                  name={isCalendarOpen ? "chevron-up" : "chevron-down"}
                  size={18}
                  color={Colors.textScale.secondary}
                />
              </TouchableOpacity>

              {isCalendarOpen ? (
                <View
                  testID="body-fat-inline-calendar"
                  style={styles.calendarContainer}
                >
                  <View style={styles.calendarHeader}>
                    <TouchableOpacity
                      testID="body-fat-calendar-prev-month"
                      accessibilityRole="button"
                      accessibilityLabel={t("analytics.calendarPrevMonth")}
                      style={styles.calendarNavButton}
                      activeOpacity={0.7}
                      onPress={handlePrevMonth}
                    >
                      <Ionicons
                        name="chevron-back"
                        size={18}
                        color={Colors.textScale.primary}
                      />
                    </TouchableOpacity>
                    <Text
                      testID="body-fat-calendar-month-label"
                      style={styles.calendarMonthLabel}
                    >
                      {monthLabel}
                    </Text>
                    <TouchableOpacity
                      testID="body-fat-calendar-next-month"
                      accessibilityRole="button"
                      accessibilityLabel={t("analytics.calendarNextMonth")}
                      style={styles.calendarNavButton}
                      activeOpacity={0.7}
                      onPress={handleNextMonth}
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={Colors.textScale.primary}
                      />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.weekdayRow}>
                    {WEEKDAY_KEYS.map((dayKey) => (
                      <Text key={dayKey} style={styles.weekdayLabel}>
                        {t(`analytics.calendarWeekdays.${dayKey}`)}
                      </Text>
                    ))}
                  </View>

                  {calendarWeeks.map((week, weekIdx) => (
                    <View
                      key={`bf-week-${weekIdx}`}
                      style={styles.calendarWeekRow}
                    >
                      {week.map((dateKey, dayIdx) => {
                        if (!dateKey) {
                          return (
                            <View
                              key={`bf-empty-${weekIdx}-${dayIdx}`}
                              style={styles.calendarDayCell}
                            />
                          );
                        }
                        const dayNumber = Number(dateKey.slice(8, 10));
                        const isFuture = dateKey > todayDateKey;
                        const isSelected = dateKey === selectedDateKey;
                        const isToday = dateKey === todayDateKey;
                        return (
                          <TouchableOpacity
                            key={dateKey}
                            testID={`body-fat-calendar-day-${dateKey}`}
                            accessibilityRole="button"
                            accessibilityLabel={formatDisplayDate(dateKey)}
                            accessibilityState={{
                              selected: isSelected,
                              disabled: isFuture,
                            }}
                            disabled={isFuture}
                            activeOpacity={0.7}
                            style={[
                              styles.calendarDayCell,
                              isToday && !isSelected && styles.calendarDayToday,
                              isSelected && styles.calendarDaySelected,
                            ]}
                            onPress={() => handleSelectDay(dateKey)}
                          >
                            <Text
                              style={[
                                styles.calendarDayText,
                                isToday &&
                                  !isSelected &&
                                  styles.calendarDayTextToday,
                                isSelected && styles.calendarDayTextSelected,
                                isFuture && styles.calendarDayTextFuture,
                              ]}
                            >
                              {dayNumber}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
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
    marginRight: -Spacing.sm,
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
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  dateLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  todayLink: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    marginBottom: Spacing.inputLabelGap,
  },
  textInput: {
    minHeight: TOUCH_TARGET.min,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    paddingHorizontal: Spacing.md,
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  dateFieldButton: {
    minHeight: TOUCH_TARGET.min,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    paddingHorizontal: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateFieldButtonExpanded: {
    borderColor: Colors.primary,
  },
  dateFieldValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  dateFieldText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
    fontVariant: ["tabular-nums"],
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  calendarContainer: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    padding: Spacing.sm,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  calendarNavButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    borderRadius: RADIUS.full,
    justifyContent: "center",
    alignItems: "center",
  },
  calendarMonthLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
  },
  weekdayRow: {
    flexDirection: "row",
    marginBottom: Spacing.xs,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: "center",
    fontFamily: FONT_FAMILY.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.muted,
  },
  calendarWeekRow: {
    flexDirection: "row",
  },
  calendarDayCell: {
    flex: 1,
    minHeight: TOUCH_TARGET.icon,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.full,
    justifyContent: "center",
    alignItems: "center",
  },
  calendarDayToday: {
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  calendarDaySelected: {
    backgroundColor: Colors.primary,
  },
  calendarDayText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: FontSize.xs,
    color: Colors.textScale.primary,
    fontVariant: ["tabular-nums"],
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  calendarDayTextToday: {
    fontFamily: FONT_FAMILY.bold,
    color: Colors.primary,
  },
  calendarDayTextSelected: {
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.inverse,
  },
  calendarDayTextFuture: {
    color: Colors.textScale.inactive,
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
