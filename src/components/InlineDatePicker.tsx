import React, { useEffect, useMemo, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "../constants/Colors";
import FontSize, {
  FONT_FAMILY,
  VERTICAL_CENTER_TEXT_STYLE,
} from "../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../constants/Spacing";
import { t } from "../i18n";
import {
  formatDisplayDate,
  isValidDateKey,
  parseDisplayDateToDateKey,
} from "../services/bodyWeightService";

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

export function resolveCanonicalDateKey(
  input: string,
  fallback: string
): string {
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

export interface InlineDatePickerTestIDs {
  todayButton?: string;
  dateButton?: string;
  calendarContainer?: string;
  prevMonthButton?: string;
  monthLabel?: string;
  nextMonthButton?: string;
  dayCellPrefix?: string;
}

export interface InlineDatePickerProps {
  selectedDateKey: string;
  todayDateKey: string;
  onChangeDate: (dateKey: string) => void;
  onPressToday: () => void;
  /**
   * When the hosting sheet reopens (`visible` becomes `true`) or `resetKey`
   * changes (e.g. create/edit mode switch), collapse the calendar and re-sync
   * the displayed month to `selectedDateKey`.
   */
  visible?: boolean;
  resetKey?: string | number;
  testIDs?: InlineDatePickerTestIDs;
}

export function InlineDatePicker({
  selectedDateKey,
  todayDateKey,
  onChangeDate,
  onPressToday,
  visible = true,
  resetKey,
  testIDs,
}: InlineDatePickerProps) {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [displayedMonth, setDisplayedMonth] = useState(() =>
    parseYearMonth(selectedDateKey)
  );

  useEffect(() => {
    if (visible) {
      setIsCalendarOpen(false);
      setDisplayedMonth(parseYearMonth(selectedDateKey));
    }
  }, [visible, resetKey]);

  const calendarWeeks = useMemo(
    () => buildCalendarWeeks(displayedMonth.year, displayedMonth.month),
    [displayedMonth.year, displayedMonth.month]
  );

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

  const dayCellPrefix = testIDs?.dayCellPrefix ?? "calendar-day";

  return (
    <View style={styles.fieldGroup}>
      <View style={styles.dateLabelRow}>
        <Text style={styles.inputLabel}>{t("analytics.dateInputLabel")}</Text>
        <TouchableOpacity
          testID={testIDs?.todayButton ?? "btn-date-today"}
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
        testID={testIDs?.dateButton ?? "input-date"}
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
          <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
          <Text style={styles.dateFieldText}>{formattedSelectedDate}</Text>
        </View>
        <Ionicons
          name={isCalendarOpen ? "chevron-up" : "chevron-down"}
          size={18}
          color={Colors.textScale.secondary}
        />
      </TouchableOpacity>

      {isCalendarOpen ? (
        <View
          testID={testIDs?.calendarContainer ?? "inline-calendar"}
          style={styles.calendarContainer}
        >
          <View style={styles.calendarHeader}>
            <TouchableOpacity
              testID={testIDs?.prevMonthButton ?? "calendar-prev-month"}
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
              testID={testIDs?.monthLabel ?? "calendar-month-label"}
              style={styles.calendarMonthLabel}
            >
              {monthLabel}
            </Text>
            <TouchableOpacity
              testID={testIDs?.nextMonthButton ?? "calendar-next-month"}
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
                    testID={`${dayCellPrefix}-${dateKey}`}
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
                        isToday && !isSelected && styles.calendarDayTextToday,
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
  );
}

const styles = StyleSheet.create({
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
});
