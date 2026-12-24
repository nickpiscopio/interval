import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useIsFocused } from "@react-navigation/native";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, {
  COMPACT_CONTROL,
  RADIUS,
  SHADOWS,
  TOUCH_TARGET,
} from "../constants/Spacing";
import { useAlert } from "../context/AlertContext";
import { usePreferences } from "../context/PreferencesContext";
import { t } from "../i18n";
import { LiftingSessionLog } from "../model/LiftingWorkout";
import { logEvent } from "../services/analyticsService";
import {
  BodyWeightLog,
  addBodyWeightLog,
  deleteBodyWeightLog,
  formatDisplayDate,
  formatLocalDateKey,
  getBodyWeightLogs,
  isValidDateKey,
  parseDateKeyToTimestamp,
  parseDisplayDateToDateKey,
  updateBodyWeightLog,
} from "../services/bodyWeightService";
import { getLiftingSessions } from "../services/liftingService";
import {
  ANALYTICS_TIME_RANGES,
  AnalyticsTimeRange,
  aggregateBodyWeightSeries,
  aggregateExerciseProgressionSeries,
  aggregateTotalVolumeSeries,
  getLoggedExerciseOptions,
  getTimeRangeCutoffTimestamp,
} from "../utils/analyticsAggregation";
import {
  formatWeight,
  formatWeightValue,
  toCanonicalLbs,
} from "../utils/weightUnits";
import { AnalyticsBarChart } from "./AnalyticsBarChart";
import { AnalyticsLineChart } from "./AnalyticsLineChart";
import { BodyWeightModal } from "./BodyWeightModal";
import { PrimaryButton } from "./PrimaryButton";

export interface AnalyticsTabViewProps {
  headerHeight: number;
  bottomPadding: number;
  onStartLiftingWorkout: () => void;
  onScrollOffsetChange?: (offsetY: number) => void;
}

const RANGE_LABEL_KEY: Record<AnalyticsTimeRange, string> = {
  "1M": "analytics.range1M",
  "3M": "analytics.range3M",
  "6M": "analytics.range6M",
  "1Y": "analytics.range1Y",
  ALL: "analytics.rangeAll",
};

function formatDisplayNumber(value: number): string {
  if (Math.abs(value) >= 1000) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function AnalyticsTabView({
  headerHeight,
  bottomPadding,
  onStartLiftingWorkout,
  onScrollOffsetChange,
}: AnalyticsTabViewProps) {
  const isFocused = useIsFocused();
  const { weightUnit } = usePreferences();
  const { showAlert } = useAlert();

  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<LiftingSessionLog[]>([]);
  const [bodyWeightLogs, setBodyWeightLogs] = useState<BodyWeightLog[]>([]);
  const [selectedRange, setSelectedRange] = useState<AnalyticsTimeRange>("3M");
  const [selectedExerciseKey, setSelectedExerciseKey] = useState<string>("");

  // Body Weight modal state
  const [isBodyWeightModalOpen, setIsBodyWeightModalOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [weightInput, setWeightInput] = useState("");
  const [dateInput, setDateInput] = useState(() =>
    formatLocalDateKey(new Date())
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingEntry, setIsSavingEntry] = useState(false);

  const loadAnalyticsData = useCallback(async () => {
    try {
      const [loadedSessions, loadedBodyWeight] = await Promise.all([
        getLiftingSessions(),
        getBodyWeightLogs(),
      ]);
      setSessions(loadedSessions);
      setBodyWeightLogs(loadedBodyWeight);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isFocused) {
      void loadAnalyticsData();
    }
  }, [isFocused, loadAnalyticsData]);

  const exerciseOptions = useMemo(
    () => getLoggedExerciseOptions(sessions),
    [sessions]
  );

  useEffect(() => {
    if (exerciseOptions.length === 0) {
      if (selectedExerciseKey !== "") {
        setSelectedExerciseKey("");
      }
      return;
    }
    const stillExists = exerciseOptions.some(
      (opt) => opt.key === selectedExerciseKey
    );
    if (!stillExists) {
      setSelectedExerciseKey(exerciseOptions[0].key);
    }
  }, [exerciseOptions, selectedExerciseKey]);

  const totalVolumeSeries = useMemo(
    () => aggregateTotalVolumeSeries(sessions, weightUnit, selectedRange),
    [sessions, weightUnit, selectedRange]
  );

  const exerciseProgressionSeries = useMemo(
    () =>
      aggregateExerciseProgressionSeries(
        sessions,
        selectedExerciseKey,
        weightUnit,
        selectedRange
      ),
    [sessions, selectedExerciseKey, weightUnit, selectedRange]
  );

  const bodyWeightSeries = useMemo(
    () => aggregateBodyWeightSeries(bodyWeightLogs, weightUnit, selectedRange),
    [bodyWeightLogs, weightUnit, selectedRange]
  );

  const recentBodyWeightEntries = useMemo(
    () => [...bodyWeightLogs].reverse().slice(0, 10),
    [bodyWeightLogs]
  );

  const latestVolumePoint =
    totalVolumeSeries.length > 0
      ? totalVolumeSeries[totalVolumeSeries.length - 1]
      : null;

  const peakExerciseEst1RM = useMemo(() => {
    const valid = exerciseProgressionSeries
      .map((pt) => pt.dailyEst1RM)
      .filter((v): v is number => v !== null);
    if (valid.length === 0) return null;
    return Math.max(...valid);
  }, [exerciseProgressionSeries]);

  const peakExerciseMaxWeight = useMemo(() => {
    if (exerciseProgressionSeries.length === 0) return null;
    return Math.max(...exerciseProgressionSeries.map((pt) => pt.maxWeight));
  }, [exerciseProgressionSeries]);

  const exerciseRollingEst1RMSeries = useMemo(
    () => exerciseProgressionSeries.map((pt) => pt.rollingAvgEst1RM),
    [exerciseProgressionSeries]
  );

  const latestBodyWeightLog =
    bodyWeightLogs.length > 0
      ? bodyWeightLogs[bodyWeightLogs.length - 1]
      : null;

  const openCreateBodyWeightForm = () => {
    Haptics.selectionAsync().catch(() => {});
    setEditingEntryId(null);
    setWeightInput(
      latestBodyWeightLog
        ? formatWeightValue(latestBodyWeightLog.weightLbs, weightUnit, 1)
        : ""
    );
    setDateInput(formatLocalDateKey(new Date()));
    setFormError(null);
    setIsBodyWeightModalOpen(true);
  };

  const openEditBodyWeightForm = (entry: BodyWeightLog) => {
    Haptics.selectionAsync().catch(() => {});
    setEditingEntryId(entry.id);
    setWeightInput(formatWeightValue(entry.weightLbs, weightUnit, 1));
    setDateInput(entry.date);
    setFormError(null);
    setIsBodyWeightModalOpen(true);
  };

  const closeBodyWeightForm = () => {
    setIsBodyWeightModalOpen(false);
    setEditingEntryId(null);
    setFormError(null);
  };

  const handleSaveBodyWeight = async () => {
    const parsedWeight = Number(weightInput.replace(",", ".").trim());
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      setFormError(t("analytics.invalidWeightError"));
      return;
    }

    const trimmedDate = dateInput.trim();
    const canonicalDate = isValidDateKey(trimmedDate)
      ? trimmedDate
      : parseDisplayDateToDateKey(trimmedDate);
    if (!canonicalDate || canonicalDate > formatLocalDateKey(new Date())) {
      setFormError(t("analytics.invalidDateError"));
      return;
    }

    setFormError(null);
    setIsSavingEntry(true);
    try {
      const weightLbs = toCanonicalLbs(parsedWeight, weightUnit);
      const mode: "create" | "edit" = editingEntryId ? "edit" : "create";

      if (editingEntryId) {
        await updateBodyWeightLog(editingEntryId, {
          date: canonicalDate,
          weightLbs,
        });
      } else {
        await addBodyWeightLog({
          date: canonicalDate,
          weightLbs,
        });
      }

      void logEvent("body_weight_logged", {
        mode,
        unit: weightUnit,
      });

      const entryTs = parseDateKeyToTimestamp(canonicalDate);
      const cutoff = getTimeRangeCutoffTimestamp(selectedRange);
      if (cutoff !== null && entryTs < cutoff) {
        setSelectedRange("ALL");
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
      closeBodyWeightForm();
      await loadAnalyticsData();
    } finally {
      setIsSavingEntry(false);
    }
  };

  const handleSelectRange = (nextRange: AnalyticsTimeRange) => {
    if (nextRange === selectedRange) return;
    setSelectedRange(nextRange);
    void logEvent("analytics_range_changed", { range: nextRange });
  };

  const handleDeleteBodyWeight = (entry: BodyWeightLog) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    showAlert({
      title: t("analytics.deleteEntryTitle"),
      message: t("analytics.deleteEntryMessage", {
        date: formatDisplayDate(entry.date),
      }),
      icon: "trash",
      buttons: [
        {
          text: t("common.cancel"),
          style: "cancel",
        },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            await deleteBodyWeightLog(entry.id);
            void logEvent("body_weight_deleted", { unit: weightUnit });
            if (editingEntryId === entry.id) {
              closeBodyWeightForm();
            }
            await loadAnalyticsData();
          },
        },
      ],
    });
  };

  if (loading) {
    return (
      <View
        testID="analytics-tab-loading"
        style={[
          styles.loadingContainer,
          { paddingTop: headerHeight, paddingBottom: bottomPadding },
        ]}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <>
    <ScrollView
      testID="analytics-tab-view"
      style={styles.scrollView}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: headerHeight + Spacing.sm,
          paddingBottom: bottomPadding + Spacing.md,
        },
      ]}
      showsVerticalScrollIndicator={false}
      onScroll={(e) => {
        onScrollOffsetChange?.(e.nativeEvent.contentOffset.y);
      }}
      scrollEventThrottle={16}
    >
      {/* Shared Time Range Filter Pills */}
      <View testID="analytics-time-range-bar" style={styles.rangeBar}>
        {ANALYTICS_TIME_RANGES.map((range) => {
          const isActive = selectedRange === range;
          return (
            <TouchableOpacity
              key={range}
              testID={`analytics-range-${range}`}
              accessibilityRole="button"
              accessibilityLabel={t(RANGE_LABEL_KEY[range])}
              accessibilityState={{ selected: isActive }}
              hitSlop={COMPACT_CONTROL.chip.hitSlop}
              activeOpacity={0.75}
              style={[
                styles.rangePill,
                isActive ? styles.rangePillActive : styles.rangePillInactive,
              ]}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                handleSelectRange(range);
              }}
            >
              <Text
                style={[
                  styles.rangePillText,
                  isActive
                    ? styles.rangePillTextActive
                    : styles.rangePillTextInactive,
                ]}
              >
                {t(RANGE_LABEL_KEY[range])}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Card 1: Total Lifting Volume Over Time */}
      <View testID="analytics-volume-card" style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.cardTitle}>
              {t("analytics.totalVolumeTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {t("analytics.totalVolumeSubtitle")}
            </Text>
          </View>
          {latestVolumePoint && (
            <View style={styles.metricBadge}>
              <Text style={styles.metricBadgeText}>
                {t("analytics.latestValue", {
                  value: `${formatDisplayNumber(latestVolumePoint.value)} ${weightUnit}`,
                })}
              </Text>
            </View>
          )}
        </View>

        {sessions.length === 0 ? (
          <View testID="analytics-volume-empty" style={styles.emptyCardBody}>
            <View style={styles.emptyIconCircle}>
              <Ionicons
                name="barbell-outline"
                size={28}
                color={Colors.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {t("analytics.emptyVolumeTitle")}
            </Text>
            <Text style={styles.emptySubtitle}>
              {t("analytics.emptyVolumeSubtitle")}
            </Text>
            <PrimaryButton
              testID="btn-empty-start-lifting"
              title={t("analytics.startLiftingCta")}
              size="compact"
              accessibilityLabel={t("analytics.startLiftingCta")}
              icon={<Ionicons name="barbell" size={18} color={Colors.white} />}
              style={styles.emptyPrimaryCta}
              onPress={onStartLiftingWorkout}
            />
          </View>
        ) : totalVolumeSeries.length === 0 ? (
          <View testID="analytics-volume-range-empty" style={styles.rangeEmptyBox}>
            <Text style={styles.rangeEmptyText}>
              {t("analytics.noDataInRange")}
            </Text>
            <TouchableOpacity
              testID="btn-volume-show-all"
              accessibilityRole="button"
              accessibilityLabel={t("analytics.showAll")}
              hitSlop={COMPACT_CONTROL.chip.hitSlop}
              style={styles.showAllButton}
              onPress={() => handleSelectRange("ALL")}
            >
              <Text style={styles.showAllText}>{t("analytics.showAll")}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <AnalyticsBarChart
            testID="analytics-volume-chart"
            data={totalVolumeSeries}
            unitLabel={weightUnit}
            barColor={Colors.primary}
            selectedBarColor={Colors.primaryDark}
            formatDate={formatDisplayDate}
          />
        )}
      </View>

      {/* Card 2: Per-Exercise Weight Progression */}
      <View testID="analytics-exercise-card" style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.cardTitle}>
              {t("analytics.exerciseProgressionTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {t("analytics.exerciseProgressionSubtitle")}
            </Text>
          </View>
          {(peakExerciseEst1RM !== null || peakExerciseMaxWeight !== null) && (
            <View style={[styles.metricBadge, styles.metricBadgeAccent]}>
              <Text
                testID="analytics-exercise-peak-badge"
                style={[styles.metricBadgeText, styles.metricBadgeTextAccent]}
              >
                {peakExerciseEst1RM !== null
                  ? t("analytics.peakEst1RM", {
                      value: `${formatDisplayNumber(peakExerciseEst1RM)} ${weightUnit}`,
                    })
                  : t("analytics.peakValue", {
                      value: `${formatDisplayNumber(peakExerciseMaxWeight!)} ${weightUnit}`,
                    })}
              </Text>
            </View>
          )}
        </View>

        {exerciseOptions.length === 0 ? (
          <View testID="analytics-exercise-empty" style={styles.emptyCardBody}>
            <View style={styles.emptyIconCircleAccent}>
              <Ionicons
                name="trending-up-outline"
                size={28}
                color={Colors.accentDark}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {t("analytics.emptyExerciseTitle")}
            </Text>
            <Text style={styles.emptySubtitle}>
              {t("analytics.emptyExerciseSubtitle")}
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.inputLabel}>
              {t("analytics.selectExerciseLabel")}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.exercisePickerRow}
            >
              {exerciseOptions.map((option) => {
                const isSelected = option.key === selectedExerciseKey;
                return (
                  <TouchableOpacity
                    key={option.key}
                    testID={`analytics-exercise-chip-${option.key}`}
                    accessibilityRole="button"
                    accessibilityLabel={option.name}
                    accessibilityState={{ selected: isSelected }}
                    hitSlop={COMPACT_CONTROL.chip.hitSlop}
                    activeOpacity={0.75}
                    style={[
                      styles.exerciseChip,
                      isSelected
                        ? styles.exerciseChipActive
                        : styles.exerciseChipInactive,
                    ]}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSelectedExerciseKey(option.key);
                    }}
                  >
                    <Text
                      style={[
                        styles.exerciseChipText,
                        isSelected
                          ? styles.exerciseChipTextActive
                          : styles.exerciseChipTextInactive,
                      ]}
                      numberOfLines={1}
                    >
                      {option.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {exerciseProgressionSeries.length === 0 ? (
              <View
                testID="analytics-exercise-range-empty"
                style={styles.rangeEmptyBox}
              >
                <Text style={styles.rangeEmptyText}>
                  {t("analytics.noDataInRange")}
                </Text>
                <TouchableOpacity
                  testID="btn-exercise-show-all"
                  accessibilityRole="button"
                  accessibilityLabel={t("analytics.showAll")}
                  hitSlop={COMPACT_CONTROL.chip.hitSlop}
                  style={styles.showAllButton}
                  onPress={() => handleSelectRange("ALL")}
                >
                  <Text style={styles.showAllText}>
                    {t("analytics.showAll")}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View testID="analytics-exercise-legend" style={styles.legendRow}>
                  <View style={styles.legendItem}>
                    <View style={styles.legendBarSwatch} />
                    <Text style={styles.legendText}>
                      {t("analytics.legendMaxWeight")}
                    </Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={styles.legendLineSwatch}>
                      <View style={styles.legendLineDot} />
                    </View>
                    <Text style={styles.legendText}>
                      {t("analytics.legendEst1RMAvg")}
                    </Text>
                  </View>
                </View>
                <AnalyticsBarChart
                  testID="analytics-exercise-chart"
                  data={exerciseProgressionSeries}
                  lineSeries={exerciseRollingEst1RMSeries}
                  unitLabel={weightUnit}
                  barColor={Colors.primary}
                  selectedBarColor={Colors.primaryDark}
                  lineColor={Colors.accentDark}
                  formatDate={formatDisplayDate}
                  renderTooltip={(_point, index) => {
                    const item = exerciseProgressionSeries[index];
                    if (!item) return null;
                    const na = t("analytics.tooltipNotAvailable");
                    return (
                      <View
                        testID="analytics-exercise-chart-tooltip"
                        style={styles.comboTooltip}
                      >
                        <Text style={styles.comboTooltipDate}>
                          {formatDisplayDate(item.dateKey)}
                        </Text>
                        <View style={styles.comboTooltipMetrics}>
                          <Text style={styles.comboTooltipMetricPrimary}>
                            {t("analytics.tooltipMaxWeight", {
                              value: `${formatDisplayNumber(item.maxWeight)} ${weightUnit}`,
                            })}
                          </Text>
                          <Text style={styles.comboTooltipMetricAccent}>
                            {t("analytics.tooltipDailyEst1RM", {
                              value:
                                item.dailyEst1RM !== null
                                  ? `${formatDisplayNumber(item.dailyEst1RM)} ${weightUnit}`
                                  : na,
                            })}
                          </Text>
                          <Text style={styles.comboTooltipMetricAccent}>
                            {t("analytics.tooltipRollingAvgEst1RM", {
                              value:
                                item.rollingAvgEst1RM !== null
                                  ? `${formatDisplayNumber(item.rollingAvgEst1RM)} ${weightUnit}`
                                  : na,
                            })}
                          </Text>
                        </View>
                      </View>
                    );
                  }}
                />
              </>
            )}
          </>
        )}
      </View>

      {/* Card 3: Physical Body Weight Over Time + CRUD */}
      <View
        testID="analytics-body-weight-card"
        style={[styles.card, bodyWeightLogs.length > 0 && styles.cardWithEntries]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.cardTitle}>
              {t("analytics.bodyWeightTitle")}
            </Text>
            <Text style={styles.cardSubtitle}>
              {latestBodyWeightLog
                ? t("analytics.latestValue", {
                    value: formatWeight(
                      latestBodyWeightLog.weightLbs,
                      weightUnit,
                      1
                    ),
                  })
                : t("analytics.bodyWeightSubtitle")}
            </Text>
          </View>

          <TouchableOpacity
            testID="btn-open-log-weight"
            accessibilityRole="button"
            accessibilityLabel={t("analytics.logWeight")}
            hitSlop={COMPACT_CONTROL.chip.hitSlop}
            style={styles.inlineLogButton}
            activeOpacity={0.8}
            onPress={openCreateBodyWeightForm}
          >
            <Ionicons name="add" size={18} color={Colors.white} />
            <Text style={styles.inlineLogButtonText}>
              {t("analytics.logWeight")}
            </Text>
          </TouchableOpacity>
        </View>

        {bodyWeightLogs.length === 0 ? (
          <View
            testID="analytics-body-weight-empty"
            style={styles.emptyCardBody}
          >
            <View style={styles.emptyIconCircle}>
              <Ionicons name="scale-outline" size={28} color={Colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>
              {t("analytics.emptyBodyWeightTitle")}
            </Text>
            <Text style={styles.emptySubtitle}>
              {t("analytics.emptyBodyWeightSubtitle")}
            </Text>
            <PrimaryButton
              testID="btn-empty-log-body-weight"
              title={t("analytics.logBodyWeight")}
              size="compact"
              accessibilityLabel={t("analytics.logBodyWeight")}
              icon={
                <Ionicons name="add-circle" size={18} color={Colors.white} />
              }
              style={styles.emptyPrimaryCta}
              onPress={openCreateBodyWeightForm}
            />
          </View>
        ) : (
          <>
            {bodyWeightSeries.length === 0 ? (
              <View
                testID="analytics-body-weight-range-empty"
                style={styles.rangeEmptyBox}
              >
                <Text style={styles.rangeEmptyText}>
                  {t("analytics.noDataInRange")}
                </Text>
                <TouchableOpacity
                  testID="btn-body-weight-show-all"
                  accessibilityRole="button"
                  accessibilityLabel={t("analytics.showAll")}
                  style={styles.showAllButton}
                  onPress={() => handleSelectRange("ALL")}
                >
                  <Text style={styles.showAllText}>
                    {t("analytics.showAll")}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <AnalyticsLineChart
                testID="analytics-body-weight-chart"
                data={bodyWeightSeries}
                unitLabel={weightUnit}
                lineColor={Colors.primaryDark}
                formatDate={formatDisplayDate}
              />
            )}

            <View style={styles.entriesSection}>
              <Text style={styles.entriesHeading}>
                {t("analytics.recentEntries")}
              </Text>
              {recentBodyWeightEntries.map((entry, index) => (
                <View
                  key={entry.id}
                  testID={`body-weight-entry-${entry.id}`}
                  style={[
                    styles.entryRow,
                    index === recentBodyWeightEntries.length - 1 &&
                      styles.entryRowLast,
                  ]}
                >
                  <View style={styles.entryInfo}>
                    <Text style={styles.entryWeight}>
                      {formatWeight(entry.weightLbs, weightUnit, 1)}
                    </Text>
                    <Text style={styles.entryDate}>
                      {formatDisplayDate(entry.date)}
                    </Text>
                  </View>

                  <View style={styles.entryActions}>
                    <TouchableOpacity
                      testID={`btn-edit-body-weight-${entry.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={t("common.edit")}
                      style={styles.entryIconButton}
                      onPress={() => openEditBodyWeightForm(entry)}
                    >
                      <MaterialCommunityIcons
                        testID={`icon-edit-body-weight-${entry.id}`}
                        name="pencil-outline"
                        size={20}
                        color={Colors.textScale.secondary}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      testID={`btn-delete-body-weight-${entry.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={t("common.delete")}
                      style={styles.entryIconButton}
                      onPress={() => handleDeleteBodyWeight(entry)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={20}
                        color={Colors.destructive}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </ScrollView>

    <BodyWeightModal
      visible={isBodyWeightModalOpen}
      mode={editingEntryId ? "edit" : "create"}
      weightUnit={weightUnit}
      weightInput={weightInput}
      dateInput={dateInput}
      error={formError}
      isSaving={isSavingEntry}
      onChangeWeight={(text) => {
        setWeightInput(text);
        if (formError) setFormError(null);
      }}
      onChangeDate={(text) => {
        setDateInput(text);
        if (formError) setFormError(null);
      }}
      onPressToday={() => {
        setDateInput(formatLocalDateKey(new Date()));
        if (formError) setFormError(null);
      }}
      onSave={handleSaveBodyWeight}
      onClose={closeBodyWeightForm}
    />
    </>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
  },
  scrollContent: {
    gap: Spacing.md,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: Colors.surface.screen,
  },
  rangeBar: {
    flexDirection: "row",
    marginHorizontal: Spacing.md,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.xs,
    gap: Spacing.xs,
    ...SHADOWS.card,
  },
  rangePill: {
    flex: 1,
    minHeight: COMPACT_CONTROL.chip.minHeight,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    borderRadius: RADIUS.md,
    justifyContent: "center",
    alignItems: "center",
  },
  rangePillActive: {
    backgroundColor: Colors.primary,
  },
  rangePillInactive: {
    backgroundColor: Colors.neutralAction.surface,
  },
  rangePillText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  rangePillTextActive: {
    color: Colors.textScale.inverse,
  },
  rangePillTextInactive: {
    color: Colors.textScale.secondary,
  },
  card: {
    marginHorizontal: Spacing.md,
    backgroundColor: Colors.surface.card,
    borderRadius: RADIUS.md,
    padding: Spacing.md,
    ...SHADOWS.card,
  },
  cardWithEntries: {
    paddingBottom: Spacing.sm,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  cardTitleGroup: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.textScale.primary,
  },
  cardSubtitle: {
    fontFamily: FontSize.fontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    marginTop: 2,
  },
  metricBadge: {
    backgroundColor: Colors.surface.tintActive,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.sm,
  },
  metricBadgeAccent: {
    backgroundColor: Colors.accentTint,
  },
  metricBadgeText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
  },
  metricBadgeTextAccent: {
    color: Colors.accentDark,
  },
  emptyCardBody: {
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.surface.tintActive,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  emptyIconCircleAccent: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.accentTint,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.textScale.primary,
    textAlign: "center",
  },
  emptySubtitle: {
    fontFamily: FontSize.fontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textScale.secondary,
    textAlign: "center",
    marginTop: Spacing.xs,
    lineHeight: FontSize.lineHeight.sm,
  },
  emptyPrimaryCta: {
    marginTop: Spacing.md,
  },
  rangeEmptyBox: {
    paddingVertical: Spacing.lg,
    alignItems: "center",
    gap: Spacing.sm,
  },
  rangeEmptyText: {
    fontFamily: FontSize.fontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textScale.secondary,
  },
  showAllButton: {
    minHeight: COMPACT_CONTROL.chip.minHeight,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.md,
    backgroundColor: Colors.surface.tintActive,
  },
  showAllText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  inputLabel: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.inputLabelGap,
  },
  exercisePickerRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  exerciseChip: {
    minHeight: COMPACT_CONTROL.chip.minHeight,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.md,
    maxWidth: 200,
  },
  exerciseChipActive: {
    backgroundColor: Colors.primary,
  },
  exerciseChipInactive: {
    backgroundColor: Colors.surface.screen,
  },
  exerciseChipText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  exerciseChipTextActive: {
    color: Colors.textScale.inverse,
  },
  exerciseChipTextInactive: {
    color: Colors.textScale.heading,
  },
  inlineLogButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    backgroundColor: Colors.primary,
    paddingHorizontal: COMPACT_CONTROL.chip.paddingHorizontal,
    paddingVertical: COMPACT_CONTROL.chip.paddingVertical,
    minHeight: COMPACT_CONTROL.chip.minHeight,
    borderRadius: RADIUS.md,
  },
  inlineLogButtonText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.inverse,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  entriesSection: {
    marginTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderDefault,
    paddingTop: Spacing.sm,
  },
  entriesHeading: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    marginBottom: Spacing.xs,
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderDefault,
  },
  entryRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  entryInfo: {
    flex: 1,
  },
  entryWeight: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.textScale.primary,
  },
  entryDate: {
    fontFamily: FontSize.fontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
  },
  entryActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  entryIconButton: {
    width: TOUCH_TARGET.icon,
    height: TOUCH_TARGET.icon,
    justifyContent: "center",
    alignItems: "center",
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  legendBarSwatch: {
    width: Spacing.sm,
    height: Spacing.sm,
    borderRadius: Spacing.xxs,
    backgroundColor: Colors.primary,
  },
  legendLineSwatch: {
    width: Spacing.md,
    height: Spacing.xxs,
    backgroundColor: Colors.accentDark,
    borderRadius: RADIUS.full,
    justifyContent: "center",
    alignItems: "center",
  },
  legendLineDot: {
    width: Spacing.xs + Spacing.xxs,
    height: Spacing.xs + Spacing.xxs,
    borderRadius: RADIUS.full,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.accentDark,
  },
  legendText: {
    fontFamily: FontSize.fontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textScale.secondary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  comboTooltip: {
    flex: 1,
    backgroundColor: Colors.surface.screen,
    borderRadius: RADIUS.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    gap: Spacing.xxs,
  },
  comboTooltipDate: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.textScale.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  comboTooltipMetrics: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: Spacing.sm,
    rowGap: Spacing.xxs,
  },
  comboTooltipMetricPrimary: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
  comboTooltipMetricAccent: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.accentDark,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
