import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import SelectTimerScreen from "../SelectTimerScreen";
import { AlertProvider } from "../../context/AlertContext";
import { PreferencesProvider } from "../../context/PreferencesContext";
import { AchievementAlertProvider } from "../../context/AchievementAlertContext";
import { getUserPreferences } from "../../services/preferencesService";
import {
  getAllBadgesWithStatus,
  getBadgeTimestamps,
  getUserStats,
} from "../../services/badgeService";
import {
  LIFTING_SESSIONS_STORAGE_KEY,
  LIFTING_WORKOUTS_STORAGE_KEY,
  completeLiftingSession,
  getLiftingSessions,
  getLiftingWorkouts,
  saveLiftingWorkouts,
} from "../../services/liftingService";
import { getRoutines, upsertRoutine } from "../../services/routineService";
import { getBodyWeightLogs } from "../../services/bodyWeightService";
import { evaluateWorkoutDeloadStaleness } from "../../services/deloadService";
import { recordLiftingWorkoutCompletion } from "../../services/badgeService";
import {
  aggregateExerciseProgressionSeries,
  aggregateTotalVolumeSeries,
} from "../../utils/analyticsAggregation";
import { resetActiveRootTab } from "../../navigation/screenTracking";
import { Timer } from "../../model/Timer";

const LEGACY_TIMERS: Timer[] = [
  {
    id: "legacy-hiit-1",
    name: "Legacy Tabata Sprint",
    rounds: 4,
    createdAt: 1700000000000,
    isAiGenerated: false,
    intervals: [
      { id: "int-1", name: "Sprint", duration: 20, color: "#E63946", sound: "beep" },
      { id: "int-2", name: "Rest", duration: 10, color: "#3B82F6", sound: "none" },
    ],
  },
  {
    id: "legacy-hiit-2",
    name: "Legacy Core Burner",
    rounds: 3,
    createdAt: 1700050000000,
    isAiGenerated: true,
    intervals: [
      { id: "int-3", name: "Plank", duration: 45, color: "#1ACC6C", sound: "chime" },
      { id: "int-4", name: "Rest", duration: 15, color: "#3B82F6", sound: "none" },
    ],
  },
];

// Pre-feature UserStats payload (prior to totalLiftingWorkouts & totalDeloadRecoveries)
const LEGACY_USER_STATS = {
  totalWorkouts: 14,
  totalWorkoutSeconds: 8400,
  currentStreak: 5,
  longestStreak: 9,
  lastWorkoutDate: "2026-11-10",
  lastWorkoutCompletionTimestamp: new Date("2026-11-10T08:00:00.000Z").getTime(),
  sameDayWorkoutCount: 1,
  dailyCompletionTimestamps: [new Date("2026-11-10T08:00:00.000Z").getTime()],
  twoADayStreak: 1,
  twoADayBestStreak: 2,
  twoADayLastDate: "2026-11-09",
  threeADayStreak: 0,
  threeADayBestStreak: 0,
  totalShares: 2,
  aiWorkoutsCompleted: 6,
  customWorkoutsCompleted: 8,
  completedTimerIds: ["legacy-hiit-1", "legacy-hiit-2"],
  exercisesInspectedCount: 4,
  inspectedExerciseIds: ["pushups", "squats", "plank", "burpees"],
  correctiveWorkoutsCompleted: 1,
  searchedBodyParts: ["lower_back"],
  unlockedBadgeIds: ["first_step_hero", "spaghetti_legs", "workweek_warrior"],
};

const LEGACY_BADGE_TIMESTAMPS: Record<string, number> = {
  first_step_hero: 1700000000000,
  spaghetti_legs: 1700086400000,
  workweek_warrior: 1700200000000,
};

const LEGACY_ACCEPTED_DATE = "2025-11-01T12:00:00.000Z";

async function seedPreFeatureHiitOnlyStorage(): Promise<void> {
  await AsyncStorage.setItem("@hiit_timers", JSON.stringify(LEGACY_TIMERS));
  await AsyncStorage.setItem("@hiit_initialized", "true");
  await AsyncStorage.setItem(
    "@interval_user_stats",
    JSON.stringify(LEGACY_USER_STATS)
  );
  await AsyncStorage.setItem(
    "@interval_badge_timestamps",
    JSON.stringify(LEGACY_BADGE_TIMESTAMPS)
  );
  await AsyncStorage.setItem("@legal_disclaimer_accepted", "true");
  await AsyncStorage.setItem(
    "@legal_disclaimer_accepted_date",
    LEGACY_ACCEPTED_DATE
  );
}

function renderRootScreen(navigation: any) {
  return render(
    <GestureHandlerRootView>
      <PreferencesProvider>
        <AlertProvider>
          <AchievementAlertProvider>
            <SelectTimerScreen navigation={navigation} route={{} as any} />
          </AchievementAlertProvider>
        </AlertProvider>
      </PreferencesProvider>
    </GestureHandlerRootView>
  );
}

describe("ADR 0034 Backward-Compatible AsyncStorage Upgrade (Pre-Feature HIIT-Only Data)", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetActiveRootTab();
    jest.clearAllMocks();
    await seedPreFeatureHiitOnlyStorage();
  });

  it("loads pre-feature HIIT-only storage cleanly on SelectTimerScreen, opens on Workouts tab, preserves Timers/streak, and suppresses legal gate & deload prompt", async () => {
    const mockNavigation = {
      navigate: jest.fn(),
    };

    const { getByText, getByTestId, queryByTestId } =
      renderRootScreen(mockNavigation);

    await waitFor(
      () => {
        expect(getByText("Legacy Tabata Sprint")).toBeTruthy();
        expect(getByText("Legacy Core Burner")).toBeTruthy();
      },
      { timeout: 3500 }
    );

    // Opens on Workouts tab because no Routines exist
    expect(getByTestId("btn-add-workout")).toBeTruthy();
    expect(queryByTestId("btn-add-routine")).toBeNull();

    // Preserves existing streak in header trophy/streak pill
    expect(getByText("5")).toBeTruthy();

    // Does NOT re-prompt the blocking legal disclaimer gate
    expect(queryByTestId("legal-accept-btn")).toBeNull();

    // Does NOT trigger the 7-day deload prompt (user has no lifting workouts)
    expect(queryByTestId("deload-prompt-modal")).toBeNull();

    // Opening Settings shows default 'lbs' selected and Legal Disclaimer review works
    fireEvent.press(getByTestId("settings-header-btn"));
    await waitFor(() => {
      const lbsOption = getByTestId("settings-unit-lbs");
      const kgOption = getByTestId("settings-unit-kg");
      expect(lbsOption.props.accessibilityState).toEqual({ selected: true });
      expect(kgOption.props.accessibilityState).toEqual({ selected: false });
    });

    // Verify all legacy AsyncStorage keys remain intact with zero data loss
    const persistedTimersRaw = await AsyncStorage.getItem("@hiit_timers");
    const persistedTimers = JSON.parse(persistedTimersRaw || "[]") as Timer[];
    expect(persistedTimers).toHaveLength(2);
    expect(persistedTimers.map((t) => t.id)).toEqual([
      "legacy-hiit-1",
      "legacy-hiit-2",
    ]);
    expect(await AsyncStorage.getItem("@hiit_initialized")).toBe("true");
    expect(await AsyncStorage.getItem("@legal_disclaimer_accepted")).toBe(
      "true"
    );
    expect(await AsyncStorage.getItem("@legal_disclaimer_accepted_date")).toBe(
      LEGACY_ACCEPTED_DATE
    );
  });

  it("defaults preferences to lbs, preserves pre-feature stats & unlocked badges, and returns empty collections for new lifting/routine/body-weight stores", async () => {
    // 1. Preferences default to lbs and ["bodyweight", "dumbbells"] when @interval_user_preferences is absent
    const prefs = await getUserPreferences();
    expect(prefs).toEqual({
      weightUnit: "lbs",
      selectedEquipment: ["bodyweight", "dumbbells"],
    });

    // 2. Pre-feature UserStats load with all legacy values preserved and new lifting counters defaulted to 0
    const stats = await getUserStats();
    expect(stats.totalWorkouts).toBe(14);
    expect(stats.totalWorkoutSeconds).toBe(8400);
    expect(stats.currentStreak).toBe(5);
    expect(stats.longestStreak).toBe(9);
    expect(stats.completedTimerIds).toEqual(["legacy-hiit-1", "legacy-hiit-2"]);
    expect(stats.totalLiftingWorkouts).toBe(0);
    expect(stats.totalDeloadRecoveries).toBe(0);

    // 3. Pre-feature badge timestamps remain intact and unlocked
    const timestamps = await getBadgeTimestamps();
    expect(timestamps).toEqual(LEGACY_BADGE_TIMESTAMPS);

    const allBadges = await getAllBadgesWithStatus();
    const firstStepHero = allBadges.find((b) => b.id === "first_step_hero");
    const spaghettiLegs = allBadges.find((b) => b.id === "spaghetti_legs");
    const liftingFirst = allBadges.find((b) => b.id === "lifting_1");
    const comebackFirst = allBadges.find((b) => b.id === "comeback_1");
    expect(firstStepHero?.unlockedAt).toBe(
      LEGACY_BADGE_TIMESTAMPS.first_step_hero
    );
    expect(spaghettiLegs?.unlockedAt).toBe(
      LEGACY_BADGE_TIMESTAMPS.spaghetti_legs
    );
    expect(liftingFirst?.unlockedAt).toBeUndefined();
    expect(comebackFirst?.unlockedAt).toBeUndefined();

    // 4. All new additive collections load cleanly as empty arrays
    expect(await getLiftingWorkouts()).toEqual([]);
    expect(await getLiftingSessions()).toEqual([]);
    expect(await getRoutines()).toEqual([]);
    expect(await getBodyWeightLogs()).toEqual([]);

    // 5. Per-exercise deload staleness check does not prompt HIIT-only users with 0 lifting sessions
    const deloadCheck = await evaluateWorkoutDeloadStaleness(
      {
        id: "lift_upgrade_check",
        name: "First Lifting Workout",
        createdAt: new Date("2026-12-01T12:00:00.000Z").getTime(),
        updatedAt: new Date("2026-12-01T12:00:00.000Z").getTime(),
        exercises: [
          {
            id: "ex_squat",
            exerciseId: "barbell_back_squat",
            name: "Barbell Back Squat",
            sets: [{ id: "s1", reps: 5, weightLbs: 135 }],
          },
        ],
      },
      new Date("2026-12-02T12:00:00.000Z").getTime()
    );
    expect(deloadCheck.shouldPrompt).toBe(false);
  });

  it("upgrades legacy UserPreferences without selectedEquipment and ignores retired workoutLayout cleanly while preserving weightUnit", async () => {
    await AsyncStorage.setItem(
      "@interval_user_preferences",
      JSON.stringify({ weightUnit: "kg", workoutLayout: "expanded" })
    );

    const prefs = await getUserPreferences();
    expect(prefs).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["bodyweight", "dumbbells"],
    });
    expect("workoutLayout" in prefs).toBe(false);
  });
});

describe("Per-Set Resistance Backward-Compatible AsyncStorage Upgrade", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("idempotently migrates legacy exercise-level band workouts and session logs on load", async () => {
    const legacyWorkouts = [
      {
        id: "lift_legacy_1",
        name: "Legacy Band & Barbell",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_band_purple",
            name: "Band Pull-Apart",
            usedBand: true,
            bandColor: "purple",
            sets: [
              { id: "s1", reps: 15, weightLbs: 0 },
              { id: "s2", reps: 10, weightLbs: 45 },
            ],
          },
          {
            id: "ex_band_no_color",
            name: "Band Dislocate",
            usedBand: true,
            sets: [{ id: "s3", reps: 12, weightLbs: 0 }],
          },
        ],
      },
    ];

    const legacySessions = [
      {
        id: "lsess_legacy_1",
        workoutId: "lift_legacy_1",
        workoutName: "Legacy Band & Barbell",
        completedAt: 1700005000000,
        durationSeconds: 1200,
        totalVolumeLbs: 450,
        exercises: [
          {
            id: "ex_band_purple",
            name: "Band Pull-Apart",
            usedBand: true,
            bandColor: "purple",
            sets: [
              { id: "s1", reps: 15, weightLbs: 0, completed: true },
              { id: "s2", reps: 10, weightLbs: 45, completed: true },
            ],
          },
        ],
      },
    ];

    await AsyncStorage.setItem(
      LIFTING_WORKOUTS_STORAGE_KEY,
      JSON.stringify(legacyWorkouts)
    );
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(legacySessions)
    );

    const firstLoadWorkouts = await getLiftingWorkouts();
    expect(firstLoadWorkouts[0].exercises[0].sets).toEqual([
      {
        id: "s1",
        reps: 15,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "purple",
        bandColors: ["purple"],
      },
      {
        id: "s2",
        reps: 10,
        weightLbs: 45,
        resistanceType: "weight",
      },
    ]);
    expect(firstLoadWorkouts[0].exercises[1].sets).toEqual([
      {
        id: "s3",
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "red",
        bandColors: ["red"],
      },
    ]);

    // Idempotent across save + reload
    await saveLiftingWorkouts(firstLoadWorkouts);
    expect(await getLiftingWorkouts()).toEqual(firstLoadWorkouts);

    const migratedSessions = await getLiftingSessions();
    expect(migratedSessions[0].startedAt).toBe(1700005000000 - 1200 * 1000);
    expect(migratedSessions[0].exercises[0].sets).toEqual([
      {
        id: "s1",
        reps: 15,
        weightLbs: 0,
        completed: true,
        resistanceType: "band",
        bandColor: "purple",
        bandColors: ["purple"],
      },
      {
        id: "s2",
        reps: 10,
        weightLbs: 45,
        completed: true,
        resistanceType: "weight",
      },
    ]);
  });

  it("counts band-only sessions toward workout totals, streaks, and Routine completion while excluding them from weight charts", async () => {
    const now = new Date("2026-12-03T12:00:00.000Z").getTime();
    await saveLiftingWorkouts([
      {
        id: "lift_band_only",
        name: "Band Recovery",
        createdAt: now - 10000,
        updatedAt: now - 10000,
        exercises: [
          {
            id: "ex_band",
            name: "Band Pull-Apart",
            sets: [
              {
                id: "s1",
                reps: 15,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "yellow",
              },
            ],
          },
        ],
      },
    ]);

    await upsertRoutine({
      id: "routine_band",
      name: "Recovery Split",
      headIndex: 0,
      createdAt: now - 10000,
      slots: [
        { slotId: "slot_1", workoutType: "lifting", workoutId: "lift_band_only" },
        { slotId: "slot_2", workoutType: "lifting", workoutId: "lift_band_only" },
      ],
    });

    const { session } = await completeLiftingSession({
      workoutId: "lift_band_only",
      workoutName: "Band Recovery",
      routineId: "routine_band",
      routineSlotId: "slot_1",
      startedAt: now - 600 * 1000,
      completedAt: now,
      durationSeconds: 600,
      exercises: [
        {
          id: "ex_band",
          name: "Band Pull-Apart",
          sets: [
            {
              id: "s1",
              reps: 15,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "yellow",
              completed: true,
            },
          ],
        },
      ],
    });

    await recordLiftingWorkoutCompletion(600, false, false, now);

    // Band-only session still counts toward totals, streaks, and Routine advancement
    const stats = await getUserStats();
    expect(stats.totalWorkouts).toBe(1);
    expect(stats.totalLiftingWorkouts).toBe(1);
    expect(stats.currentStreak).toBe(1);

    const routines = await getRoutines();
    expect(routines[0].headIndex).toBe(1);

    // Weight-based Analytics charts exclude band-only sets (weightLbs: 0)
    expect(aggregateTotalVolumeSeries([session], "lbs", "ALL", now)).toEqual(
      []
    );
    expect(
      aggregateExerciseProgressionSeries(
        [session],
        "name:band pull-apart",
        "lbs",
        "ALL",
        now
      )
    ).toEqual([]);
  });
});
