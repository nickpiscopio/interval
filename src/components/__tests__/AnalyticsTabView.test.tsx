import React from "react";
import { StyleSheet } from "react-native";
import { render, fireEvent, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { AnalyticsTabView } from "../AnalyticsTabView";
import Colors from "../../constants/Colors";
import Spacing, { COMPACT_CONTROL, RADIUS, TOUCH_TARGET } from "../../constants/Spacing";
import { LIFTING_SESSIONS_STORAGE_KEY } from "../../services/liftingService";
import {
  BODY_WEIGHT_LOGS_STORAGE_KEY,
  addBodyWeightLog,
  formatDisplayDate,
  formatLocalDateKey,
  getBodyWeightLogs,
} from "../../services/bodyWeightService";
import {
  getUserPreferences,
  setWeightUnitPreference,
} from "../../services/preferencesService";
import {
  addBodyFatLog,
  getBodyFatLogs,
} from "../../services/bodyFatService";
import { LiftingSessionLog } from "../../model/LiftingWorkout";
import * as analyticsService from "../../services/analyticsService";

function renderAnalytics(props?: { onStartLiftingWorkout?: jest.Mock }) {
  const onStartLiftingWorkout = props?.onStartLiftingWorkout ?? jest.fn();
  const utils = render(
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreferencesProvider>
        <AlertProvider>
          <AnalyticsTabView
            headerHeight={100}
            bottomPadding={96}
            onStartLiftingWorkout={onStartLiftingWorkout}
          />
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );
  return { ...utils, onStartLiftingWorkout };
}

describe("AnalyticsTabView", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("renders encouraging empty states with direct CTAs when no data exists", async () => {
    const onStartLiftingWorkout = jest.fn();
    const { getByTestId, findByTestId } = renderAnalytics({
      onStartLiftingWorkout,
    });

    expect(await findByTestId("analytics-volume-empty")).toBeTruthy();
    expect(getByTestId("analytics-exercise-empty")).toBeTruthy();
    expect(getByTestId("analytics-body-weight-empty")).toBeTruthy();

    // Primary CTAs are rendered with compact non-full-width PrimaryButton sizing + hitSlop
    const startLiftingBtn = getByTestId("btn-empty-start-lifting");
    const startLiftingSurface = within(startLiftingBtn).getByTestId("primary-button-surface");
    const startLiftingStyle = StyleSheet.flatten(startLiftingSurface.props.style);
    expect(startLiftingStyle.minHeight).toBe(COMPACT_CONTROL.button.minHeight);
    expect(startLiftingBtn.props.hitSlop).toEqual(COMPACT_CONTROL.button.hitSlop);
    expect(
      startLiftingStyle.minHeight +
        startLiftingBtn.props.hitSlop.top +
        startLiftingBtn.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    fireEvent.press(startLiftingBtn);
    expect(onStartLiftingWorkout).toHaveBeenCalledTimes(1);

    const logWeightBtn = getByTestId("btn-empty-log-body-weight");
    const logWeightSurface = within(logWeightBtn).getByTestId("primary-button-surface");
    const logWeightStyle = StyleSheet.flatten(logWeightSurface.props.style);
    expect(logWeightStyle.minHeight).toBe(COMPACT_CONTROL.button.minHeight);
    expect(logWeightBtn.props.hitSlop).toEqual(COMPACT_CONTROL.button.hitSlop);

    const inlineLogBtn = getByTestId("btn-open-log-weight");
    const inlineLogStyle = StyleSheet.flatten(inlineLogBtn.props.style);
    expect(inlineLogStyle.minHeight).toBe(COMPACT_CONTROL.chip.minHeight);
    expect(inlineLogStyle.paddingVertical).toBe(COMPACT_CONTROL.chip.paddingVertical);
    expect(inlineLogStyle.paddingHorizontal).toBe(COMPACT_CONTROL.chip.paddingHorizontal);
    expect(inlineLogBtn.props.hitSlop).toEqual(COMPACT_CONTROL.chip.hitSlop);
    expect(
      inlineLogStyle.minHeight +
        inlineLogBtn.props.hitSlop.top +
        inlineLogBtn.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    const inlineLogLabel = within(inlineLogBtn).getByText("Log Weight");
    const inlineLogLabelStyle = StyleSheet.flatten(inlineLogLabel.props.style);
    expect(inlineLogLabelStyle.includeFontPadding).toBe(false);
    expect(inlineLogLabelStyle.textAlignVertical).toBe("center");

    fireEvent.press(logWeightBtn);
    expect(getByTestId("body-weight-modal")).toBeTruthy();
    expect(
      within(getByTestId("analytics-body-weight-card")).queryByTestId("body-weight-form")
    ).toBeNull();
    expect(
      within(getByTestId("btn-save-body-weight")).getByTestId("primary-button-surface")
    ).toBeTruthy();
  });

  it("supports creating, editing, validating, and deleting body weight entries via modal inline calendar and pencil-outline 20px edit icon", async () => {
    const logEventSpy = jest.spyOn(analyticsService, "logEvent");
    const today = new Date();
    const targetDate = new Date(
      today.getFullYear(),
      today.getMonth() - 1,
      10,
      12,
      0,
      0
    );
    const targetDateKey = formatLocalDateKey(targetDate);
    const targetDisplayDate = formatDisplayDate(targetDateKey);

    const { getByTestId, findByTestId, queryByTestId, getByText } =
      renderAnalytics();

    await findByTestId("analytics-body-weight-empty");
    fireEvent.press(getByTestId("btn-open-log-weight"));
    expect(getByTestId("body-weight-modal")).toBeTruthy();

    // Validation error on invalid weight
    fireEvent.changeText(getByTestId("input-body-weight"), "0");
    fireEvent.press(getByTestId("btn-save-body-weight"));
    expect(getByTestId("body-weight-form-error")).toBeTruthy();

    // Enter valid weight and pick date via embedded inline calendar
    fireEvent.changeText(getByTestId("input-body-weight"), "182.5");
    fireEvent.press(getByTestId("input-body-weight-date"));
    expect(getByTestId("body-weight-inline-calendar")).toBeTruthy();
    fireEvent.press(getByTestId("calendar-prev-month"));
    fireEvent.press(getByTestId(`calendar-day-${targetDateKey}`));
    expect(queryByTestId("body-weight-inline-calendar")).toBeNull();
    expect(
      within(getByTestId("input-body-weight-date")).getByText(targetDisplayDate)
    ).toBeTruthy();

    fireEvent.press(getByTestId("btn-save-body-weight"));

    await waitFor(() => {
      expect(getByTestId("analytics-body-weight-chart")).toBeTruthy();
      expect(queryByTestId("body-weight-modal") === null).toBe(true);
    });

    expect(logEventSpy).toHaveBeenCalledWith("body_weight_logged", {
      mode: "create",
      unit: "lbs",
    });

    const savedLogs = await getBodyWeightLogs();
    expect(savedLogs).toHaveLength(1);
    expect(savedLogs[0].weightLbs).toBe(182.5);
    expect(savedLogs[0].date).toBe(targetDateKey);

    // Recent entry displays formatted date and uses allowlisted MaterialCommunityIcons pencil-outline icon at 20px paired with Ionicons trash-outline at 20px
    const entryId = savedLogs[0].id;
    const entryRow = getByTestId(`body-weight-entry-${entryId}`);
    expect(within(entryRow).getByText(targetDisplayDate)).toBeTruthy();
    const editIcon = getByTestId(`icon-edit-body-weight-${entryId}`);
    expect(editIcon.props.iconLibrary).toBe("MaterialCommunityIcons");
    expect(editIcon.props.children).toBe("pencil-outline");
    expect(editIcon.props.size).toBe(20);
    expect(editIcon.props.color).toBe(Colors.textScale.secondary);
    const deleteBtn = getByTestId(`btn-delete-body-weight-${entryId}`);
    const deleteIcon = within(deleteBtn).getByTestId("icon-trash-outline");
    expect(deleteIcon.props.iconLibrary).toBe("Ionicons");
    expect(deleteIcon.props.children).toBe("trash-outline");
    expect(deleteIcon.props.size).toBe(editIcon.props.size);
    expect(deleteIcon.props.color).toBe(Colors.destructive);
    expect(queryByTestId("icon-mode-edit-outline")).toBeNull();
    expect(queryByTestId("icon-mode-edit")).toBeNull();
    expect(queryByTestId("icon-create-outline")).toBeNull();

    // Chart selected-point badge displays formatted date
    fireEvent.press(getByTestId("analytics-body-weight-chart-point-0"));
    const selectedBadge = getByTestId("analytics-body-weight-chart-selected-badge");
    expect(selectedBadge.props.children.join("")).toContain(targetDisplayDate);

    // Edit entry opens modal pre-filled with weight and saved date
    fireEvent.press(getByTestId(`btn-edit-body-weight-${entryId}`));
    expect(getByTestId("body-weight-modal")).toBeTruthy();
    expect(
      within(getByTestId("input-body-weight-date")).getByText(targetDisplayDate)
    ).toBeTruthy();
    expect(getByText("Update Weight")).toBeTruthy();
    fireEvent.changeText(getByTestId("input-body-weight"), "180");
    fireEvent.press(getByTestId("btn-save-body-weight"));

    await waitFor(async () => {
      const updatedLogs = await getBodyWeightLogs();
      expect(updatedLogs[0].weightLbs).toBe(180);
    });
    expect(logEventSpy).toHaveBeenCalledWith("body_weight_logged", {
      mode: "edit",
      unit: "lbs",
    });

    // Delete entry via Alert confirmation showing formatted date
    fireEvent.press(getByTestId(`btn-delete-body-weight-${entryId}`));
    await waitFor(() => {
      expect(getByText("Delete Entry")).toBeTruthy();
      expect(
        getByText(`Remove the body weight entry for ${targetDisplayDate}?`)
      ).toBeTruthy();
    });
    fireEvent.press(getByText("Delete"));

    await waitFor(async () => {
      expect(await getBodyWeightLogs()).toHaveLength(0);
      expect(getByTestId("analytics-body-weight-empty")).toBeTruthy();
    });
  });

  it("renders lifting volume & exercise progression charts, switches exercises, and filters by time range", async () => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const sessions: LiftingSessionLog[] = [
      {
        id: "s-old",
        workoutId: "w1",
        workoutName: "Push Day",
        completedAt: now - 120 * DAY_MS,
        durationSeconds: 1800,
        totalVolumeLbs: 2000,
        exercises: [
          {
            id: "e1",
            exerciseId: "barbell-bench-press",
            name: "Barbell Bench Press",
            usedBand: false,
            sets: [{ id: "st1", reps: 10, weightLbs: 150, completed: true }],
          },
          {
            id: "e2",
            exerciseId: "barbell-back-squat",
            name: "Barbell Back Squat",
            usedBand: false,
            sets: [{ id: "st2", reps: 5, weightLbs: 225, completed: true }],
          },
        ],
      },
      {
        id: "s-recent",
        workoutId: "w1",
        workoutName: "Push Day",
        completedAt: now - 3 * DAY_MS,
        durationSeconds: 1800,
        totalVolumeLbs: 2400,
        exercises: [
          {
            id: "e3",
            exerciseId: "barbell-bench-press",
            name: "Barbell Bench Press",
            usedBand: false,
            sets: [{ id: "st3", reps: 10, weightLbs: 165, completed: true }],
          },
        ],
      },
    ];
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions)
    );

    const { getByTestId, findByTestId, queryByTestId } = renderAnalytics();

    expect(await findByTestId("analytics-volume-chart")).toBeTruthy();
    expect(getByTestId("analytics-exercise-chart")).toBeTruthy();

    // Default range is 3M, so only s-recent (3 days ago) is in range for volume
    expect(getByTestId("analytics-volume-chart-bar-0")).toBeTruthy();
    expect(queryByTestId("analytics-volume-chart-bar-1")).toBeNull();

    // Switch to ALL range -> both sessions appear as bars
    fireEvent.press(getByTestId("analytics-range-ALL"));
    expect(getByTestId("analytics-volume-chart-bar-1")).toBeTruthy();

    // Switch exercise to Barbell Back Squat
    fireEvent.press(
      getByTestId("analytics-exercise-chip-id:barbell-back-squat")
    );
    expect(getByTestId("analytics-exercise-chart-point-0")).toBeTruthy();

    // Switch to 1M range -> Barbell Back Squat (120 days ago) has no data in 1M
    fireEvent.press(getByTestId("analytics-range-1M"));
    expect(getByTestId("analytics-exercise-range-empty")).toBeTruthy();

    // Tap "Show All" inside range-empty state -> restores ALL range
    fireEvent.press(getByTestId("btn-exercise-show-all"));
    expect(getByTestId("analytics-exercise-chart-point-0")).toBeTruthy();
  });

  it("displays and saves body weight in kg when kg preference is active", async () => {
    const today = new Date();
    const targetDate = new Date(
      today.getFullYear(),
      today.getMonth() - 1,
      8,
      12,
      0,
      0
    );
    const targetDateKey = formatLocalDateKey(targetDate);

    await setWeightUnitPreference("kg");
    await addBodyWeightLog({
      date: formatLocalDateKey(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)),
      weightLbs: 220.46, // ~100 kg
      timestamp: Date.now() - 2 * 24 * 60 * 60 * 1000,
    });

    const { getByTestId, findByText, queryByTestId } = renderAnalytics();

    // Displays 100 kg
    expect(await findByText("Latest: 100 kg")).toBeTruthy();

    // Log a new weight of 80 kg -> persisted as ~176.37 lbs
    fireEvent.press(getByTestId("btn-open-log-weight"));
    fireEvent.changeText(getByTestId("input-body-weight"), "80");
    fireEvent.press(getByTestId("input-body-weight-date"));
    fireEvent.press(getByTestId("calendar-prev-month"));
    fireEvent.press(getByTestId(`calendar-day-${targetDateKey}`));
    fireEvent.press(getByTestId("btn-save-body-weight"));

    await waitFor(() => {
      expect(queryByTestId("body-weight-modal") === null).toBe(true);
    });

    const raw = await AsyncStorage.getItem(BODY_WEIGHT_LOGS_STORAGE_KEY);
    const parsed = JSON.parse(raw!);
    const added = parsed.find(
      (entry: { date: string }) => entry.date === targetDateKey
    );
    expect(added).toBeDefined();
    expect(added.weightLbs).toBeCloseTo(176.37, 1);
  });

  it("styles time range segmented control with neutral gray deselected pills, primary blue selected pill, and RADIUS.md outer and inner corners", async () => {
    const { findByTestId, getByTestId } = renderAnalytics();

    const rangeBar = await findByTestId("analytics-time-range-bar");
    const outerStyle = StyleSheet.flatten(rangeBar.props.style);
    const activePillStyle = StyleSheet.flatten(
      getByTestId("analytics-range-3M").props.style
    );
    const inactivePillStyle = StyleSheet.flatten(
      getByTestId("analytics-range-1M").props.style
    );

    expect(outerStyle.borderRadius).toBe(RADIUS.md);
    expect(activePillStyle.borderRadius).toBe(RADIUS.md);
    expect(activePillStyle.backgroundColor).toBe(Colors.primary);
    expect(inactivePillStyle.borderRadius).toBe(RADIUS.md);
    expect(inactivePillStyle.backgroundColor).toBe(Colors.neutralAction.surface);
  });

  it("meets accessibility roles, labels, selection states, and 44px touch targets on range pills and actions", async () => {
    const { findByTestId, getByTestId } = renderAnalytics();

    const activeRange = await findByTestId("analytics-range-3M");
    expect(activeRange.props.accessibilityRole).toBe("button");
    expect(activeRange.props.accessibilityLabel).toBe("3M");
    expect(activeRange.props.accessibilityState).toEqual({ selected: true });
    const activeRangeStyle = StyleSheet.flatten(activeRange.props.style);
    expect(activeRangeStyle.minHeight).toBe(COMPACT_CONTROL.chip.minHeight);
    expect(activeRange.props.hitSlop).toEqual(COMPACT_CONTROL.chip.hitSlop);
    expect(
      (activeRangeStyle.minHeight ?? 0) +
        activeRange.props.hitSlop.top +
        activeRange.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    expect(getByTestId("btn-open-log-weight").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-empty-start-lifting").props.accessibilityRole).toBe("button");
    expect(getByTestId("btn-empty-log-body-weight").props.accessibilityRole).toBe("button");
  });

  it("emits analytics_range_changed and body_weight_deleted GA4 events at the Firebase SDK seam", async () => {
    const originalDev = (global as any).__DEV__;
    (global as any).__DEV__ = false;
    (firebaseLogEvent as jest.Mock).mockClear();
    try {
      const entry = await addBodyWeightLog({
        date: "2026-06-05",
        weightLbs: 175,
      });

      const { findByTestId, getByTestId, getByText } = renderAnalytics();
      await findByTestId("analytics-time-range-bar");

      // Pressing already-selected 3M range should not emit
      fireEvent.press(getByTestId("analytics-range-3M"));
      expect(firebaseLogEvent).not.toHaveBeenCalledWith(
        expect.anything(),
        "analytics_range_changed",
        expect.anything()
      );

      // Switching range to 6M emits analytics_range_changed
      fireEvent.press(getByTestId("analytics-range-6M"));
      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "analytics_range_changed",
          { range: "6M" }
        );
      });

      // Deleting a body weight entry emits body_weight_deleted after confirm
      fireEvent.press(getByTestId(`btn-delete-body-weight-${entry.id}`));
      fireEvent.press(getByText("Delete"));

      await waitFor(() => {
        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "body_weight_deleted",
          { unit: "lbs" }
        );
      });
    } finally {
      (global as any).__DEV__ = originalDev;
    }
  });

  it("omits bottom border on the sole body weight entry and renders dividers only between consecutive entries in multi-item lists", async () => {
    const soleEntry = await addBodyWeightLog({
      date: "2026-06-05",
      weightLbs: 175,
    });

    const singleRender = renderAnalytics();
    const soleRow = await singleRender.findByTestId(
      `body-weight-entry-${soleEntry.id}`
    );
    const soleRowStyle = StyleSheet.flatten(soleRow.props.style);
    expect(soleRowStyle.borderBottomWidth ?? 0).toBe(0);
    singleRender.unmount();

    const middleEntry = await addBodyWeightLog({
      date: "2026-06-06",
      weightLbs: 174.5,
    });
    const newestEntry = await addBodyWeightLog({
      date: "2026-06-07",
      weightLbs: 174,
    });

    const multiRender = renderAnalytics();
    const newestRow = await multiRender.findByTestId(
      `body-weight-entry-${newestEntry.id}`
    );
    const middleRow = multiRender.getByTestId(
      `body-weight-entry-${middleEntry.id}`
    );
    const oldestRow = multiRender.getByTestId(
      `body-weight-entry-${soleEntry.id}`
    );

    expect(StyleSheet.flatten(newestRow.props.style).borderBottomWidth).toBe(
      StyleSheet.hairlineWidth
    );
    expect(StyleSheet.flatten(middleRow.props.style).borderBottomWidth).toBe(
      StyleSheet.hairlineWidth
    );
    expect(
      StyleSheet.flatten(oldestRow.props.style).borderBottomWidth ?? 0
    ).toBe(0);
  });

  it("trims bottom padding on the body weight card and final entry row when entries exist while preserving 44x44 icon touch targets", async () => {
    // Empty state retains default card padding (16px)
    const emptyRender = renderAnalytics();
    const emptyCard = await emptyRender.findByTestId("analytics-body-weight-card");
    const emptyCardStyle = StyleSheet.flatten(emptyCard.props.style);
    expect(emptyCardStyle.padding).toBe(Spacing.md);
    expect(emptyCardStyle.paddingBottom).toBeUndefined();
    emptyRender.unmount();

    const oldest = await addBodyWeightLog({
      date: "2026-06-05",
      weightLbs: 175,
    });
    const newest = await addBodyWeightLog({
      date: "2026-06-07",
      weightLbs: 174,
    });

    const populatedRender = renderAnalytics();
    const populatedCard = await populatedRender.findByTestId(
      "analytics-body-weight-card"
    );
    const populatedCardStyle = StyleSheet.flatten(populatedCard.props.style);
    expect(populatedCardStyle.paddingBottom).toBe(Spacing.sm);

    const firstRow = populatedRender.getByTestId(`body-weight-entry-${newest.id}`);
    const lastRow = populatedRender.getByTestId(`body-weight-entry-${oldest.id}`);
    expect(StyleSheet.flatten(firstRow.props.style).paddingVertical).toBe(
      Spacing.xs
    );
    expect(StyleSheet.flatten(firstRow.props.style).paddingBottom).toBeUndefined();
    expect(StyleSheet.flatten(lastRow.props.style).paddingBottom).toBe(0);

    const editBtnStyle = StyleSheet.flatten(
      populatedRender.getByTestId(`btn-edit-body-weight-${oldest.id}`).props.style
    );
    const deleteBtnStyle = StyleSheet.flatten(
      populatedRender.getByTestId(`btn-delete-body-weight-${oldest.id}`).props.style
    );
    expect(editBtnStyle.width).toBe(TOUCH_TARGET.icon);
    expect(editBtnStyle.height).toBe(TOUCH_TARGET.icon);
    expect(deleteBtnStyle.width).toBe(TOUCH_TARGET.icon);
    expect(deleteBtnStyle.height).toBe(TOUCH_TARGET.icon);
  });

  it("applies 16px breathing room above bottomPadding on the analytics scroll container", async () => {
    const { findByTestId } = renderAnalytics();
    const scrollView = await findByTestId("analytics-tab-view");
    const contentStyle = StyleSheet.flatten(scrollView.props.contentContainerStyle);
    expect(contentStyle.paddingBottom).toBe(96 + Spacing.md);
  });

  it("vertically centers text labels on range pills, Exercise Progression picker chips, and the Show All button", async () => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const sessions: LiftingSessionLog[] = [
      {
        id: "s-old-align",
        workoutId: "w1",
        workoutName: "Leg Day",
        completedAt: now - 120 * DAY_MS,
        durationSeconds: 1800,
        totalVolumeLbs: 2000,
        exercises: [
          {
            id: "e-squat",
            exerciseId: "barbell-back-squat",
            name: "Barbell Back Squat",
            usedBand: false,
            sets: [{ id: "st1", reps: 5, weightLbs: 225, completed: true }],
          },
        ],
      },
    ];
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions)
    );

    const { findByTestId, getByTestId } = renderAnalytics();

    const rangePill = await findByTestId("analytics-range-3M");
    const rangePillTextStyle = StyleSheet.flatten(
      within(rangePill).getByText("3M").props.style
    );
    expect(rangePillTextStyle.textAlignVertical).toBe("center");
    expect(rangePillTextStyle.includeFontPadding).toBe(false);

    const exerciseChip = getByTestId(
      "analytics-exercise-chip-id:barbell-back-squat"
    );
    const exerciseChipTextStyle = StyleSheet.flatten(
      within(exerciseChip).getByText("Barbell Back Squat").props.style
    );
    expect(exerciseChipTextStyle.textAlignVertical).toBe("center");
    expect(exerciseChipTextStyle.includeFontPadding).toBe(false);

    const showAllBtn = getByTestId("btn-exercise-show-all");
    const showAllTextStyle = StyleSheet.flatten(
      within(showAllBtn).getByText("Show All").props.style
    );
    expect(showAllTextStyle.textAlignVertical).toBe("center");
    expect(showAllTextStyle.includeFontPadding).toBe(false);
  });

  it("supports Body Fat % Card 4 first-log profile persistence, geometric validation, subsequent pre-fill, edit, and delete", async () => {
    const { getByTestId, findByTestId, queryByTestId, getByText } =
      renderAnalytics();

    expect(await findByTestId("analytics-body-fat-empty")).toBeTruthy();

    fireEvent.press(getByTestId("btn-open-log-body-fat"));
    expect(getByTestId("body-fat-modal")).toBeTruthy();

    // First log expands sex and imperial height inputs
    fireEvent.press(getByTestId("body-fat-sex-male"));
    fireEvent.changeText(getByTestId("input-body-fat-height-feet"), "5");
    fireEvent.changeText(getByTestId("input-body-fat-height-inches"), "10");

    // Geometric violation: waist <= neck
    fireEvent.changeText(getByTestId("input-body-fat-neck"), "16");
    fireEvent.changeText(getByTestId("input-body-fat-waist"), "15");
    fireEvent.press(getByTestId("btn-save-body-fat"));
    expect(getByTestId("body-fat-form-error")).toBeTruthy();
    expect(
      getByText("Waist measurement must be larger than neck measurement.")
    ).toBeTruthy();

    // Valid imperial male measurements (5'10" = 177.8cm, neck 15in = 38.1cm, waist 33.5in = 85.09cm)
    fireEvent.changeText(getByTestId("input-body-fat-neck"), "15");
    fireEvent.changeText(getByTestId("input-body-fat-waist"), "33.5");
    fireEvent.press(getByTestId("btn-save-body-fat"));

    await waitFor(() => {
      expect(getByTestId("analytics-body-fat-chart")).toBeTruthy();
      expect(getByTestId("analytics-body-fat-latest-badge")).toBeTruthy();
    });

    const savedLogs = await getBodyFatLogs();
    expect(savedLogs).toHaveLength(1);
    expect(savedLogs[0].sex).toBe("male");
    expect(savedLogs[0].bodyFatPercent).toBeGreaterThan(15);
    expect(savedLogs[0].bodyFatPercent).toBeLessThan(18);

    const prefs = await getUserPreferences();
    expect(prefs.bodyFatSex).toBe("male");
    expect(prefs.heightCm).toBeCloseTo(177.8, 1);

    // Subsequent log collapses saved profile and pre-fills neck & waist from latest entry
    fireEvent.press(getByTestId("btn-open-log-body-fat"));
    expect(getByTestId("body-fat-profile-summary")).toBeTruthy();
    expect(getByTestId("input-body-fat-neck").props.value).toBe("15");
    expect(getByTestId("input-body-fat-waist").props.value).toBe("33.5");
    fireEvent.press(getByTestId("body-fat-modal-close-btn"));

    // Edit entry
    const entryId = savedLogs[0].id;
    const editIcon = getByTestId(`icon-edit-body-fat-${entryId}`);
    expect(editIcon.props.iconLibrary).toBe("MaterialCommunityIcons");
    expect(editIcon.props.children).toBe("pencil-outline");
    expect(editIcon.props.size).toBe(20);

    fireEvent.press(getByTestId(`btn-edit-body-fat-${entryId}`));
    fireEvent.changeText(getByTestId("input-body-fat-waist"), "32");
    fireEvent.press(getByTestId("btn-save-body-fat"));

    await waitFor(async () => {
      const updated = await getBodyFatLogs();
      expect(updated[0].bodyFatPercent).toBeLessThan(savedLogs[0].bodyFatPercent);
    });

    // Delete entry with confirmation alert
    fireEvent.press(getByTestId(`btn-delete-body-fat-${entryId}`));
    await waitFor(() => {
      expect(getByText("Delete Entry")).toBeTruthy();
    });
    fireEvent.press(getByText("Delete"));

    await waitFor(async () => {
      expect(await getBodyFatLogs()).toHaveLength(0);
      expect(getByTestId("analytics-body-fat-empty")).toBeTruthy();
    });
    expect(queryByTestId("analytics-body-fat-chart")).toBeNull();
  });

  it("supports metric (kg) female body fat logging and shared time-range filtering", async () => {
    await setWeightUnitPreference("kg");
    await addBodyFatLog({
      date: "2024-01-10",
      sex: "female",
      heightCm: 165,
      neckCm: 33,
      waistCm: 72,
      hipCm: 96,
    });

    const { getByTestId, findByTestId, getByText } = renderAnalytics();

    // Old entry outside default 3M range shows range-empty box until Show All
    expect(await findByTestId("analytics-body-fat-range-empty")).toBeTruthy();
    expect(getByText("Latest: 25.9%")).toBeTruthy();

    fireEvent.press(getByTestId("btn-body-fat-show-all"));
    await waitFor(() => {
      expect(getByTestId("analytics-body-fat-chart")).toBeTruthy();
    });
  });

  it("renders Total Lifting Volume as a bar chart with tap-to-inspect tooltips, unit conversion, and Show All recovery", async () => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const oldTs = now - 120 * DAY_MS;
    const recentTs = now - 45 * DAY_MS;
    const oldDateKey = formatLocalDateKey(new Date(oldTs));
    const recentDateKey = formatLocalDateKey(new Date(recentTs));

    await setWeightUnitPreference("kg");
    const sessions: LiftingSessionLog[] = [
      {
        id: "s-vol-1",
        workoutId: "w1",
        workoutName: "Pull Day",
        completedAt: oldTs,
        durationSeconds: 1800,
        totalVolumeLbs: 2204.62, // ~1000 kg
        exercises: [
          {
            id: "e1",
            exerciseId: "barbell-deadlift",
            name: "Barbell Deadlift",
            usedBand: false,
            sets: [{ id: "st1", reps: 5, weightLbs: 225, completed: true }],
          },
        ],
      },
      {
        id: "s-vol-2",
        workoutId: "w1",
        workoutName: "Pull Day",
        completedAt: recentTs,
        durationSeconds: 1800,
        totalVolumeLbs: 4409.25, // ~2000 kg
        exercises: [
          {
            id: "e2",
            exerciseId: "barbell-deadlift",
            name: "Barbell Deadlift",
            usedBand: false,
            sets: [{ id: "st2", reps: 5, weightLbs: 245, completed: true }],
          },
        ],
      },
    ];
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions)
    );

    const { findByTestId, getByTestId, queryByTestId } = renderAnalytics();

    // Default 3M range includes only recentTs (45 days ago)
    const bar0 = await findByTestId("analytics-volume-chart-bar-0");
    expect(String(bar0.props.d)).toMatch(/Q\s+[\d.]+\s+[\d.]+/);
    expect(queryByTestId("analytics-volume-chart-bar-1")).toBeNull();

    // Tap bar to inspect formatted date and converted kg volume
    fireEvent.press(bar0);
    const badge = getByTestId("analytics-volume-chart-selected-badge");
    const badgeText = badge.props.children.join("");
    expect(badgeText).toContain(formatDisplayDate(recentDateKey));
    expect(badgeText).toContain("2,000");
    expect(badgeText).toContain("kg");

    // Re-tap dismisses tooltip
    fireEvent.press(bar0);
    expect(queryByTestId("analytics-volume-chart-selected-badge")).toBeNull();

    // Switch to 1M -> no sessions in range -> shows range-empty state with Show All
    fireEvent.press(getByTestId("analytics-range-1M"));
    expect(getByTestId("analytics-volume-range-empty")).toBeTruthy();

    // Tap Show All -> restores ALL range with both bars
    fireEvent.press(getByTestId("btn-volume-show-all"));
    expect(getByTestId("analytics-volume-chart-bar-0")).toBeTruthy();
    expect(getByTestId("analytics-volume-chart-bar-1")).toBeTruthy();

    // Inspect older bar
    fireEvent.press(getByTestId("analytics-volume-chart-bar-0"));
    const oldBadgeText = getByTestId("analytics-volume-chart-selected-badge").props.children.join("");
    expect(oldBadgeText).toContain(formatDisplayDate(oldDateKey));
    expect(oldBadgeText).toContain("1,000");
    expect(oldBadgeText).toContain("kg");
  });

  it("renders Exercise Progression as a combo bar + Est. 1RM line chart with legend, Peak Est. 1RM badge, unit conversion, and combined tooltip", async () => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const d1Ts = now - 20 * DAY_MS;
    const d2Ts = now - 10 * DAY_MS;
    const d3Ts = now - 2 * DAY_MS;
    const d3Key = formatLocalDateKey(new Date(d3Ts));

    const sessions: LiftingSessionLog[] = [
      {
        id: "s-prog-1",
        workoutId: "w1",
        workoutName: "Push Day",
        completedAt: d1Ts,
        durationSeconds: 1800,
        totalVolumeLbs: 1800,
        exercises: [
          {
            id: "e1",
            exerciseId: "barbell-bench-press",
            name: "Barbell Bench Press",
            usedBand: false,
            // 180 x 5 -> Est. 1RM = 210
            sets: [{ id: "st1", reps: 5, weightLbs: 180, completed: true }],
          },
        ],
      },
      {
        id: "s-prog-2",
        workoutId: "w1",
        workoutName: "Push Day",
        completedAt: d2Ts,
        durationSeconds: 1800,
        totalVolumeLbs: 2000,
        exercises: [
          {
            id: "e2",
            exerciseId: "barbell-bench-press",
            name: "Barbell Bench Press",
            usedBand: false,
            // 200 x 5 -> Est. 1RM = 233.3
            sets: [{ id: "st2", reps: 5, weightLbs: 200, completed: true }],
          },
        ],
      },
      {
        id: "s-prog-3",
        workoutId: "w1",
        workoutName: "Push Day",
        completedAt: d3Ts,
        durationSeconds: 1800,
        totalVolumeLbs: 2100,
        exercises: [
          {
            id: "e3",
            exerciseId: "barbell-bench-press",
            name: "Barbell Bench Press",
            usedBand: false,
            // 210 x 5 -> Est. 1RM = 245; 3-session avg = (210 + 233.333 + 245) / 3 = 229.4
            sets: [{ id: "st3", reps: 5, weightLbs: 210, completed: true }],
          },
        ],
      },
    ];
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions)
    );

    const { findByTestId, getByTestId, queryByTestId } = renderAnalytics();

    // Combo chart renders bars, overlaid trend line, and dots
    expect(await findByTestId("analytics-exercise-chart-bar-0")).toBeTruthy();
    expect(getByTestId("analytics-exercise-chart-bar-2")).toBeTruthy();
    expect(getByTestId("analytics-exercise-chart-line")).toBeTruthy();
    expect(getByTestId("analytics-exercise-chart-point-2")).toBeTruthy();

    // Compact legend distinguishes Max Weight and Est. 1RM Avg
    const legend = getByTestId("analytics-exercise-legend");
    expect(within(legend).getByText("Max Weight")).toBeTruthy();
    expect(within(legend).getByText("Est. 1RM Avg")).toBeTruthy();

    // Top-right badge highlights Peak Est. 1RM in lbs
    const peakBadge = getByTestId("analytics-exercise-peak-badge");
    expect(peakBadge.props.children).toContain("Peak Est. 1RM:");
    expect(peakBadge.props.children).toContain("245 lbs");

    // Tap day 3 -> combined tooltip shows Date, Max Weight, Daily Est. 1RM, and Rolling Avg Est. 1RM
    fireEvent.press(getByTestId("analytics-exercise-chart-bar-2"));
    const tooltip = getByTestId("analytics-exercise-chart-tooltip");
    expect(within(tooltip).getByText(formatDisplayDate(d3Key))).toBeTruthy();
    expect(within(tooltip).getByText("Max Weight: 210 lbs")).toBeTruthy();
    expect(within(tooltip).getByText("Daily Est. 1RM: 245 lbs")).toBeTruthy();
    expect(within(tooltip).getByText("3-Session Avg: 229.4 lbs")).toBeTruthy();

    // Re-tap dismisses tooltip
    fireEvent.press(getByTestId("analytics-exercise-chart-bar-2"));
    expect(queryByTestId("analytics-exercise-chart-tooltip")).toBeNull();
  });

  it("converts Peak Est. 1RM badge and tooltip to kg and falls back cleanly when all sets exceed 15 reps", async () => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const d1Ts = now - 5 * DAY_MS;

    await setWeightUnitPreference("kg");
    const sessions: LiftingSessionLog[] = [
      {
        id: "s-high-rep",
        workoutId: "w1",
        workoutName: "Endurance",
        completedAt: d1Ts,
        durationSeconds: 1200,
        totalVolumeLbs: 2204.62,
        exercises: [
          {
            id: "e-endure",
            exerciseId: "dumbbell-curl",
            name: "Dumbbell Curl",
            usedBand: false,
            // 20 reps (>15 cap) -> maxWeight ~50 kg, Est. 1RM null
            sets: [{ id: "st-hr", reps: 20, weightLbs: 110.231, completed: true }],
          },
        ],
      },
    ];
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions)
    );

    const { findByTestId, getByTestId } = renderAnalytics();

    const bar0 = await findByTestId("analytics-exercise-chart-bar-0");
    expect(bar0).toBeTruthy();

    // Badge falls back to Peak max weight in kg when no valid <=15-rep sets exist
    const peakBadge = getByTestId("analytics-exercise-peak-badge");
    expect(peakBadge.props.children).toBe("Peak: 50 kg");

    // Tooltip shows converted kg Max Weight and N/A for Est. 1RM fields
    fireEvent.press(bar0);
    const tooltip = getByTestId("analytics-exercise-chart-tooltip");
    expect(within(tooltip).getByText("Max Weight: 50 kg")).toBeTruthy();
    expect(within(tooltip).getByText("Daily Est. 1RM: N/A")).toBeTruthy();
    expect(within(tooltip).getByText("3-Session Avg: N/A")).toBeTruthy();
  });

  it("extends the Exercise Progression horizontal exercise picker edge-to-edge across the card with start/end content padding", async () => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const sessions: LiftingSessionLog[] = [
      {
        id: "s-picker-edge",
        workoutId: "w1",
        workoutName: "Full Body",
        completedAt: now - 2 * DAY_MS,
        durationSeconds: 1800,
        totalVolumeLbs: 3200,
        exercises: [
          {
            id: "e1",
            exerciseId: "barbell-bench-press",
            name: "Barbell Bench Press",
            usedBand: false,
            sets: [{ id: "st1", reps: 8, weightLbs: 185, completed: true }],
          },
          {
            id: "e2",
            exerciseId: "barbell-back-squat",
            name: "Barbell Back Squat",
            usedBand: false,
            sets: [{ id: "st2", reps: 5, weightLbs: 225, completed: true }],
          },
        ],
      },
    ];
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(sessions)
    );

    const { findByTestId, getByTestId } = renderAnalytics();

    const pickerScroll = await findByTestId("analytics-exercise-picker-scroll");
    expect(pickerScroll.props.horizontal).toBe(true);

    const scrollStyle = StyleSheet.flatten(pickerScroll.props.style);
    expect(scrollStyle.marginHorizontal).toBe(-Spacing.md);

    const contentStyle = StyleSheet.flatten(
      pickerScroll.props.contentContainerStyle
    );
    expect(contentStyle.paddingHorizontal).toBe(Spacing.md);

    // Selection and accessibility semantics remain intact
    const squatChip = getByTestId(
      "analytics-exercise-chip-id:barbell-back-squat"
    );
    const benchChip = getByTestId(
      "analytics-exercise-chip-id:barbell-bench-press"
    );
    expect(squatChip.props.accessibilityRole).toBe("button");
    expect(squatChip.props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(benchChip.props.accessibilityRole).toBe("button");
    expect(benchChip.props.accessibilityState).toMatchObject({
      selected: false,
    });

    fireEvent.press(benchChip);
    expect(
      getByTestId("analytics-exercise-chip-id:barbell-bench-press").props
        .accessibilityState
    ).toMatchObject({ selected: true });
    expect(
      getByTestId("analytics-exercise-chip-id:barbell-back-squat").props
        .accessibilityState
    ).toMatchObject({ selected: false });
  });
});
