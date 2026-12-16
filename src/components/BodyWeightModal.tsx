import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "../constants/Colors";
import FontSize, {
  FONT_FAMILY,
  VERTICAL_CENTER_TEXT_STYLE,
} from "../constants/FontSize";
import Spacing, { RADIUS, SHADOWS, TOUCH_TARGET } from "../constants/Spacing";
import { t } from "../i18n";
import {
  formatDisplayDate,
  formatLocalDateKey,
  isValidDateKey,
  parseDisplayDateToDateKey,
} from "../services/bodyWeightService";
import { WeightUnit } from "../utils/weightUnits";
import { KeyboardViewport } from "./KeyboardViewport";
import { PrimaryButton } from "./PrimaryButton";
import { useAnimatedAlertModal } from "../hooks/useAnimatedAlertModal";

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
  if (Number.isFinite(year) && Number.isFinite(month) && month >= 0 && month <= 11) {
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
  const { shouldRender, backdropAnimatedStyle, cardAnimatedStyle } =
    useAnimatedAlertModal(visible);
  const todayDateKey = formatLocalDateKey(new Date());
  const selectedDateKey = resolveCanonicalDateKey(dateInput, todayDateKey);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [displayedMonth, setDisplayedMonth] = useState(() =>
    parseYearMonth(selectedDateKey)
  );

  useEffect(() => {
    if (visible) {
      setIsCalendarOpen(false);
      setDisplayedMonth(parseYearMonth(selectedDateKey));
    }
  }, [visible, mode]);

  const calendarWeeks = useMemo(
    () => buildCalendarWeeks(displayedMonth.year, displayedMonth.month),
    [displayedMonth.year, displayedMonth.month]
  );

  if (!shouldRender) {
    return null;
  }

  const isEdit = mode === "edit";
  const title = isEdit
    ? t("analytics.editWeightTitle")
    : t("analytics.logBodyWeight");
  const ctaTitle = isEdit ? t("analytics.updateEntry") : t("analytics.saveEntry");
  const formattedSelectedDate = formatDisplayDate(selectedDateKey);
  const monthLabel = `${t(`analytics.calendarMonths.${MONTH_KEYS[displayedMonth.month]}`)} ${displayedMonth.year}`;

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

  const handleRequestClose = () => {
    if (!visible) return;
    onClose();
  };

  return (
    <Modal
      visible={shouldRender}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <View style={styles.root} pointerEvents={visible ? "auto" : "none"}>
        <KeyboardViewport
          mode="modal"
          style={styles.overlay}
          testID="body-weight-modal"
        >
          <Animated.View
            style={[StyleSheet.absoluteFill, backdropAnimatedStyle]}
          >
            <Pressable
              testID="body-weight-modal-backdrop"
              style={[StyleSheet.absoluteFill, styles.backdrop]}
              onPress={onClose}
            />
          </Animated.View>

          <Animated.View
            testID="body-weight-modal-card"
            style={[styles.card, cardAnimatedStyle]}
          >
          <TouchableOpacity
            testID="body-weight-modal-close-btn"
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

          <View style={styles.iconCircle}>
            <Ionicons name="scale-outline" size={28} color={Colors.primary} />
          </View>

          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>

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
                placeholder={t("analytics.weightPlaceholder")}
                placeholderTextColor={Colors.textScale.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
              />
            </View>

            <View style={styles.fieldGroup}>
              <View style={styles.dateLabelRow}>
                <Text style={styles.inputLabel}>
                  {t("analytics.dateInputLabel")}
                </Text>
                <TouchableOpacity
                  testID="btn-body-weight-today"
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
                testID="input-body-weight-date"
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
                  testID="body-weight-inline-calendar"
                  style={styles.calendarContainer}
                >
                  <View style={styles.calendarHeader}>
                    <TouchableOpacity
                      testID="calendar-prev-month"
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
                      testID="calendar-month-label"
                      style={styles.calendarMonthLabel}
                    >
                      {monthLabel}
                    </Text>
                    <TouchableOpacity
                      testID="calendar-next-month"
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
                    <View key={`week-${weekIdx}`} style={styles.calendarWeekRow}>
                      {week.map((dateKey, dayIdx) => {
                        if (!dateKey) {
                          return (
                            <View
                              key={`empty-${weekIdx}-${dayIdx}`}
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
                            testID={`calendar-day-${dateKey}`}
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
          </Animated.View>
        </KeyboardViewport>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: Colors.surface.overlay,
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
  },
  card: {
    position: "relative",
    width: "100%",
    maxWidth: 360,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
    ...SHADOWS.modal,
  },
  closeButton: {
    position: "absolute",
    top: Spacing.sm,
    right: Spacing.sm,
    width: TOUCH_TARGET.min,
    height: TOUCH_TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  iconCircle: {
    width: Spacing["4xl"],
    height: Spacing["4xl"],
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: FontSize.lg,
    lineHeight: FontSize.lineHeight.lg,
    fontFamily: FONT_FAMILY.bold,
    color: Colors.textScale.primary,
    textAlign: "center",
    marginBottom: Spacing.md,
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
    borderRadius: RADIUS.md,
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
    borderRadius: RADIUS.md,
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
    minHeight: 36,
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
