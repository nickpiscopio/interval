import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getUserStats,
  saveUserStats,
  getAllBadgesWithStatus,
  recordWorkoutCompletion,
  recordLiftingWorkoutCompletion,
  recordDeloadRecovery,
  recordRoutineCreated,
  recordShare,
  recordExerciseSearch,
  recordExerciseInspection,
  DEFAULT_USER_STATS,
  enqueueUnpresentedBadgeUnlocks,
  getUnpresentedBadgeUnlocks,
  drainUnpresentedBadgeUnlocks,
  clearUnpresentedBadgeUnlocks,
} from "../badgeService";
import { saveRoutines } from "../routineService";
import { subscribeBadgeUnlocks, setWorkoutSessionActive } from "../achievementAlertBus";
import { BADGE_CATALOG, getLocalizedBadge } from "../../constants/badges";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";

describe("badgeService", () => {
  const mockTimer: Timer = {
    id: "timer-1",
    name: "Morning Blast",
    rounds: 2,
    intervals: [
      { id: "i1", name: "Jumping Jacks", duration: 30, color: "#10B981" },
      { id: "i2", name: "Rest", duration: 15, color: "#6B7280" },
    ],
  };

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("returns initial empty user stats if not saved yet", async () => {
    const stats = await getUserStats();
    expect(stats.totalWorkouts).toBe(0);
    expect(stats.currentStreak).toBe(0);
    expect(stats.longestStreak).toBe(0);
    expect(stats.unlockedBadgeIds).toEqual([]);
    expect(stats.totalSeconds).toBe(0);
    expect(stats.totalShares).toBe(0);
    expect(stats.totalCorrectiveWorkouts).toBe(0);
    expect(stats.totalCorrectiveIntervals).toBe(0);
    expect(stats.totalSearches).toBe(0);
  });

  it("saves and retrieves user stats", async () => {
    const mockStats = {
      ...DEFAULT_USER_STATS,
      totalWorkouts: 5,
      totalSeconds: 1200,
      currentStreak: 3,
      longestStreak: 5,
      lastWorkoutDate: "2026-08-25",
      lastWorkoutDayOfWeek: 2,
      workedOutSaturday: false,
      workedOutSunday: false,
      totalIntervals: 20,
      importedSharedWorkouts: 0,
      sharedViaSms: false,
      sharedViaEmailOrLink: false,
      unlockedBadgeIds: ["first_step_hero"],
      totalShares: 2,
    };
    await saveUserStats(mockStats);
    const retrieved = await getUserStats();
    expect(retrieved).toEqual(mockStats);
  });

  it("returns all badges with unlocked status", async () => {
    const mockStats = {
      ...DEFAULT_USER_STATS,
      totalWorkouts: 1,
      totalSeconds: 300,
      currentStreak: 1,
      longestStreak: 1,
      lastWorkoutDate: "2026-08-25",
      lastWorkoutDayOfWeek: 2,
      workedOutSaturday: false,
      workedOutSunday: false,
      totalIntervals: 4,
      importedSharedWorkouts: 0,
      sharedViaSms: false,
      sharedViaEmailOrLink: false,
      unlockedBadgeIds: ["first_step_hero"],
      totalShares: 0,
    };
    await saveUserStats(mockStats);

    const badges = await getAllBadgesWithStatus();
    expect(badges.length).toBe(BADGE_CATALOG.length);
    const firstHero = badges.find((b) => b.id === "first_step_hero");
    expect(firstHero?.unlockedAt).toBeTruthy();

    const lockedBadge = badges.find((b) => b.id === "century_club");
    expect(lockedBadge?.unlockedAt).toBeUndefined();
  });

  it("records first workout completion and unlocks first_step_hero badge", async () => {
    const result = await recordWorkoutCompletion(mockTimer, 600);
    expect(result.stats.totalWorkouts).toBe(1);
    expect(result.stats.totalSeconds).toBe(600);
    expect(result.stats.currentStreak).toBe(1);
    expect(result.stats.longestStreak).toBe(1);
    expect(result.newlyUnlocked.some((b) => b.id === "first_step_hero")).toBe(true);
  });

  it("advances streak on consecutive days and updates longestStreak", async () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 1,
      totalSeconds: 300,
      currentStreak: 1,
      longestStreak: 1,
      lastWorkoutDate: yesterday,
      lastWorkoutDayOfWeek: 1,
      workedOutSaturday: false,
      workedOutSunday: false,
      totalIntervals: 4,
      importedSharedWorkouts: 0,
      sharedViaSms: false,
      sharedViaEmailOrLink: false,
      unlockedBadgeIds: [],
      totalShares: 0,
    });

    const result = await recordWorkoutCompletion(mockTimer, 300);
    expect(result.stats.currentStreak).toBe(2);
    expect(result.stats.longestStreak).toBe(2);
    expect(result.newlyUnlocked.some((b) => b.id === "back_to_back_beast")).toBe(true);
  });

  it("resets streak if more than 1 day was missed", async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().split("T")[0];
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 3,
      totalSeconds: 900,
      currentStreak: 3,
      longestStreak: 3,
      lastWorkoutDate: twoDaysAgo,
      lastWorkoutDayOfWeek: 0,
      workedOutSaturday: false,
      workedOutSunday: false,
      totalIntervals: 12,
      importedSharedWorkouts: 0,
      sharedViaSms: false,
      sharedViaEmailOrLink: false,
      unlockedBadgeIds: [],
      totalShares: 0,
    });

    const result = await recordWorkoutCompletion(mockTimer, 300);
    expect(result.stats.currentStreak).toBe(1);
    expect(result.stats.longestStreak).toBe(3); // preserved
  });

  it("unlocks volume, streak milestone, and imported shared badges", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-08-30T12:00:00Z")); // Sunday

    const importedTimer: Timer = {
      id: "ai_shared_123",
      name: "Shared Routine",
      rounds: 5,
      intervals: [
        { id: "1", name: "Pushups", duration: 30, color: "#3B82F6" },
      ],
    };

    const yesterday = "2026-08-29"; // Saturday
    await saveUserStats({
      ...DEFAULT_USER_STATS,
      totalWorkouts: 20,
      totalSeconds: 3500,
      currentStreak: 20,
      longestStreak: 20,
      lastWorkoutDate: yesterday,
      lastWorkoutDayOfWeek: 6,
      workedOutSaturday: true,
      workedOutSunday: true,
      totalIntervals: 98,
      importedSharedWorkouts: 0,
      sharedViaSms: false,
      sharedViaEmailOrLink: false,
      unlockedBadgeIds: [],
      totalShares: 0,
    });

    const result = await recordWorkoutCompletion(importedTimer, 200);
    expect(result.stats.totalSeconds).toBe(3700);
    expect(result.stats.currentStreak).toBe(21);
    expect(result.newlyUnlocked.some((b) => b.id === "habit_machine")).toBe(true);
    expect(result.newlyUnlocked.some((b) => b.id === "hour_of_power")).toBe(true);
    expect(result.newlyUnlocked.some((b) => b.id === "iron_lungs")).toBe(true);
    expect(result.newlyUnlocked.some((b) => b.id === "imported_gains")).toBe(true);
    expect(result.newlyUnlocked.some((b) => b.id === "weekend_warrior")).toBe(true);

    jest.useRealTimers();
  });

  it("retains imported_gains achievement credit for saved imported Timers (ai_shared_ with non-zero createdAt) while not crediting saved AI-generated Timers", async () => {
    const savedAiTimer: Timer = {
      id: "ai_generated_456",
      name: "Saved AI Routine",
      rounds: 2,
      createdAt: 1700000000000,
      isAiGenerated: true,
      intervals: [{ id: "1", name: "Burpees", duration: 30, color: "#10B981" }],
    };

    const aiResult = await recordWorkoutCompletion(savedAiTimer, 60);
    expect(aiResult.stats.importedSharedWorkouts).toBe(0);
    expect(aiResult.newlyUnlocked.some((b) => b.id === "imported_gains")).toBe(false);

    const savedImportedTimer: Timer = {
      id: "ai_shared_1700000000_xyz",
      name: "Saved Shared Routine",
      rounds: 2,
      createdAt: 1700000000500,
      intervals: [{ id: "1", name: "Pushups", duration: 30, color: "#3B82F6" }],
    };

    const importedResult = await recordWorkoutCompletion(savedImportedTimer, 60);
    expect(importedResult.stats.importedSharedWorkouts).toBe(1);
    expect(importedResult.newlyUnlocked.some((b) => b.id === "imported_gains")).toBe(true);
  });

  it("records viral sharing via mail/copy and unlocks sharing badges", async () => {
    const shareResult1 = await recordShare("com.apple.UIKit.activity.Message");
    expect(shareResult1.stats.totalShares).toBe(1);
    expect(shareResult1.newlyUnlocked.some((b) => b.id === "megaphone_maestro")).toBe(true);
    expect(shareResult1.newlyUnlocked.some((b) => b.id === "squad_recruiter")).toBe(true);

    const shareResult2 = await recordShare("com.apple.UIKit.activity.Mail");
    expect(shareResult2.newlyUnlocked.some((b) => b.id === "chain_letter_of_gains")).toBe(true);

    await saveUserStats({
      ...shareResult2.stats,
      totalShares: 4,
      unlockedBadgeIds: ["megaphone_maestro", "squad_recruiter", "chain_letter_of_gains"],
    });

    const shareResult3 = await recordShare();
    expect(shareResult3.stats.totalShares).toBe(5);
    expect(shareResult3.newlyUnlocked.some((b) => b.id === "hype_machine")).toBe(true);
  });

  it("unlocks discovery badges for searching and inspecting exercises", async () => {
    const search1 = await recordExerciseSearch("knees");
    expect(search1.stats.totalSearches).toBe(1);
    expect(search1.newlyUnlocked.some((b) => b.id === "curious_explorer")).toBe(true);

    // Search 5 body parts
    await recordExerciseSearch("ankle_feet");
    await recordExerciseSearch("lower_back");
    await recordExerciseSearch("neck");
    const search5 = await recordExerciseSearch("elbows_forearms");
    expect(search5.newlyUnlocked.some((b) => b.id === "anatomical_master")).toBe(true);

    // Inspect 10 exercises
    for (let i = 1; i <= 9; i++) {
      await recordExerciseInspection(`exercise_${i}`);
    }
    const inspect10 = await recordExerciseInspection("exercise_10");
    expect(inspect10.newlyUnlocked.some((b) => b.id === "movement_scholar")).toBe(true);
  });

  it("unlocks corrective badges for completing physical therapy exercises and intervals", async () => {
    const correctiveTimer: Timer = {
      id: "pt_timer_1",
      name: "Tibialis Raises Routine",
      rounds: 5,
      intervals: [
        { id: "c1", name: "Tibialis Raises", duration: 30, color: "#059669", exerciseId: "tibialis_raises" },
        { id: "c2", name: "Wall Angels", duration: 30, color: "#059669", exerciseId: "wall_angels" },
        { id: "c3", name: "Dead Bugs", duration: 30, color: "#059669", exerciseId: "dead_bugs" },
      ],
    };

    // First completion: 15 intervals, 1 workout
    const result1 = await recordWorkoutCompletion(correctiveTimer, 300);
    expect(result1.stats.totalCorrectiveWorkouts).toBe(1);
    expect(result1.stats.totalCorrectiveIntervals).toBe(15);
    expect(result1.newlyUnlocked.some((b) => b.id === "rehab_rookie")).toBe(true);
    expect(result1.newlyUnlocked.some((b) => b.id === "posture_perfectionist")).toBe(true);

    // 5 workouts
    await saveUserStats({
      ...result1.stats,
      totalCorrectiveWorkouts: 4,
    });
    const result5 = await recordWorkoutCompletion(correctiveTimer, 300);
    expect(result5.stats.totalCorrectiveWorkouts).toBe(5);
    expect(result5.newlyUnlocked.some((b) => b.id === "bulletproof_joints")).toBe(true);

    // 10 workouts
    await saveUserStats({
      ...result5.stats,
      totalCorrectiveWorkouts: 9,
    });
    const result10 = await recordWorkoutCompletion(correctiveTimer, 300);
    expect(result10.stats.totalCorrectiveWorkouts).toBe(10);
    expect(result10.newlyUnlocked.some((b) => b.id === "iron_alignment")).toBe(true);
  });

  describe("rapid-repeat (5-minute window) and daily multi-workout (1-hour spacing) achievements", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it("unlocks 2-in-a-row (quick_double) and 3-in-a-row (quick_triple) when started within 5 minutes of previous completion", async () => {
      jest.useFakeTimers();
      // Workout 1 finishes at 10:00:00 (duration 60s)
      jest.setSystemTime(new Date("2026-11-02T10:00:00Z"));
      const r1 = await recordWorkoutCompletion(mockTimer, 60);
      expect(r1.stats.consecutiveQuickRepeatCount).toBe(1);
      expect(r1.newlyUnlocked.some((b) => b.id === "quick_double")).toBe(false);

      // Workout 2 starts 4 minutes later at 10:04:00 and lasts 90s -> finishes at 10:05:30
      jest.setSystemTime(new Date("2026-11-02T10:05:30Z"));
      const r2 = await recordWorkoutCompletion(mockTimer, 90);
      expect(r2.stats.consecutiveQuickRepeatCount).toBe(2);
      expect(r2.newlyUnlocked.some((b) => b.id === "quick_double")).toBe(true);
      expect(r2.newlyUnlocked.some((b) => b.id === "quick_triple")).toBe(false);

      // Workout 3 starts exactly 5 minutes after 10:05:30 -> at 10:10:30, lasts 60s -> finishes at 10:11:30
      jest.setSystemTime(new Date("2026-11-02T10:11:30Z"));
      const r3 = await recordWorkoutCompletion(mockTimer, 60);
      expect(r3.stats.consecutiveQuickRepeatCount).toBe(3);
      expect(r3.newlyUnlocked.some((b) => b.id === "quick_triple")).toBe(true);
    });

    it("resets consecutiveQuickRepeatCount when gap between previous completion and next start exceeds 5 minutes", async () => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date("2026-11-02T10:00:00Z"));
      await recordWorkoutCompletion(mockTimer, 60);

      // Next workout starts 5 minutes and 1 second later at 10:05:01, lasts 60s -> finishes at 10:06:01
      jest.setSystemTime(new Date("2026-11-02T10:06:01Z"));
      const r2 = await recordWorkoutCompletion(mockTimer, 60);
      expect(r2.stats.consecutiveQuickRepeatCount).toBe(1);
      expect(r2.newlyUnlocked.some((b) => b.id === "quick_double")).toBe(false);
    });

    it("unlocks Two-a-Day and Three-a-Day only when same-day workouts are spaced at least 1 hour apart", async () => {
      jest.useFakeTimers();
      // First workout at 08:00:00
      jest.setSystemTime(new Date("2026-11-02T08:00:00"));
      const r1 = await recordWorkoutCompletion(mockTimer, 300);
      expect(r1.stats.todaySpacedWorkoutTimestamps?.length).toBe(1);
      expect(r1.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);

      // Quick repeat finishing 30 mins later at 08:30:00 (started 08:25, only 25m rest) -> should NOT count
      jest.setSystemTime(new Date("2026-11-02T08:30:00"));
      const rQuick = await recordWorkoutCompletion(mockTimer, 300);
      expect(rQuick.stats.todaySpacedWorkoutTimestamps?.length).toBe(1);
      expect(rQuick.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);

      // Second spaced workout finishing at 09:35:00 (5m workout started at 09:30, 1h rest after 08:30) -> unlocks Two-a-Day
      jest.setSystemTime(new Date("2026-11-02T09:35:00"));
      const r2 = await recordWorkoutCompletion(mockTimer, 300);
      expect(r2.stats.todaySpacedWorkoutTimestamps?.length).toBe(2);
      expect(r2.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(true);
      expect(r2.newlyUnlocked.some((b) => b.id === "three_a_day")).toBe(false);

      // Third spaced workout finishing at 11:05:00 (started at 11:00, 1h25m rest after 09:35) -> unlocks Three-a-Day
      jest.setSystemTime(new Date("2026-11-02T11:05:00"));
      const r3 = await recordWorkoutCompletion(mockTimer, 300);
      expect(r3.stats.todaySpacedWorkoutTimestamps?.length).toBe(3);
      expect(r3.newlyUnlocked.some((b) => b.id === "three_a_day")).toBe(true);
    });

    it("unlocks 2-day and 3-day consecutive Two-a-Day streak achievements and resets if a day is missed", async () => {
      jest.useFakeTimers();

      // Day 1 (Nov 2): Two-a-Day
      jest.setSystemTime(new Date("2026-11-02T08:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-02T12:00:00"));
      const day1 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day1.stats.consecutiveTwoADayDays).toBe(1);
      expect(day1.newlyUnlocked.some((b) => b.id === "two_a_day_streak_2")).toBe(false);

      // Day 2 (Nov 3): Two-a-Day -> unlocks 2-day Two-a-Day streak
      jest.setSystemTime(new Date("2026-11-03T09:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-03T18:00:00"));
      const day2 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day2.stats.consecutiveTwoADayDays).toBe(2);
      expect(day2.newlyUnlocked.some((b) => b.id === "two_a_day_streak_2")).toBe(true);
      expect(day2.newlyUnlocked.some((b) => b.id === "two_a_day_streak_3")).toBe(false);

      // Day 3 (Nov 4): Two-a-Day -> unlocks 3-day Two-a-Day streak
      jest.setSystemTime(new Date("2026-11-04T07:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-04T19:00:00"));
      const day3 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day3.stats.consecutiveTwoADayDays).toBe(3);
      expect(day3.newlyUnlocked.some((b) => b.id === "two_a_day_streak_3")).toBe(true);

      // Skip Nov 5, then do a Two-a-Day on Nov 6 -> resets consecutiveTwoADayDays to 1
      jest.setSystemTime(new Date("2026-11-06T08:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-06T12:00:00"));
      const dayAfterGap = await recordWorkoutCompletion(mockTimer, 300);
      expect(dayAfterGap.stats.consecutiveTwoADayDays).toBe(1);
    });

    it("unlocks 2-day and 3-day consecutive Three-a-Day streak achievements and resets if a day is missed", async () => {
      jest.useFakeTimers();

      // Day 1 (Nov 2): Three-a-Day (3 workouts spaced >= 1 hour apart)
      jest.setSystemTime(new Date("2026-11-02T08:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-02T12:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-02T18:00:00"));
      const day1 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day1.stats.consecutiveThreeADayDays).toBe(1);
      expect(day1.newlyUnlocked.some((b) => b.id === "three_a_day_streak_2")).toBe(false);

      // Day 2 (Nov 3): Three-a-Day -> unlocks 2-day Three-a-Day streak (Triple-Day Duo)
      jest.setSystemTime(new Date("2026-11-03T08:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-03T13:00:00"));
      const day2Workout2 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day2Workout2.newlyUnlocked.some((b) => b.id === "two_a_day_streak_2")).toBe(true);
      expect(day2Workout2.newlyUnlocked.some((b) => b.id === "three_a_day_streak_2")).toBe(false);

      jest.setSystemTime(new Date("2026-11-03T19:00:00"));
      const day2Workout3 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day2Workout3.stats.consecutiveThreeADayDays).toBe(2);
      expect(day2Workout3.newlyUnlocked.some((b) => b.id === "three_a_day_streak_2")).toBe(true);
      expect(day2Workout3.newlyUnlocked.some((b) => b.id === "three_a_day_streak_3")).toBe(false);

      // Day 3 (Nov 4): Three-a-Day -> unlocks 3-day Three-a-Day streak (Three-a-Day Dynasty)
      jest.setSystemTime(new Date("2026-11-04T07:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-04T12:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-04T20:00:00"));
      const day3 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day3.stats.consecutiveThreeADayDays).toBe(3);
      expect(day3.newlyUnlocked.some((b) => b.id === "three_a_day_streak_3")).toBe(true);

      // Skip Nov 5, then do a Three-a-Day on Nov 6 -> resets consecutiveThreeADayDays to 1
      jest.setSystemTime(new Date("2026-11-06T08:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-06T12:00:00"));
      await recordWorkoutCompletion(mockTimer, 300);
      jest.setSystemTime(new Date("2026-11-06T18:00:00"));
      const dayAfterGap = await recordWorkoutCompletion(mockTimer, 300);
      expect(dayAfterGap.stats.consecutiveThreeADayDays).toBe(1);
    });
  });

  describe("Timer Variety Badges", () => {
    const makeTimer = (id: string, overrides: Partial<Timer> = {}): Timer => ({
      ...mockTimer,
      id,
      name: `Timer ${id}`,
      ...overrides,
    });

    it("records unique timer IDs in completedTimerIds and deduplicates repeated completions", async () => {
      const initialStats = await getUserStats();
      expect(initialStats.completedTimerIds).toEqual([]);

      const first = await recordWorkoutCompletion(makeTimer("timer-a"), 120);
      expect(first.stats.completedTimerIds).toEqual(["timer-a"]);

      // Repeating the same timer ID does not duplicate it
      const repeat = await recordWorkoutCompletion(makeTimer("timer-a"), 120);
      expect(repeat.stats.completedTimerIds).toEqual(["timer-a"]);

      // Completing a second distinct timer appends its ID
      const second = await recordWorkoutCompletion(makeTimer("timer-b"), 120);
      expect(second.stats.completedTimerIds).toEqual(["timer-a", "timer-b"]);

      // Persisted stats retain the deduplicated IDs
      const persisted = await getUserStats();
      expect(persisted.completedTimerIds).toEqual(["timer-a", "timer-b"]);
    });

    it("counts all Timer origins and deduplicates repeated quick routines and temp_timer", async () => {
      // 1. Bundled default timer
      await recordWorkoutCompletion(makeTimer("default_hiit"), 120);
      // 2. Custom timer
      await recordWorkoutCompletion(makeTimer("custom_12345", { createdAt: 1700000000000 }), 120);
      // 3. AI-generated timer (isAiGenerated: true, with createdAt)
      await recordWorkoutCompletion(
        makeTimer("ai_generated_1", { isAiGenerated: true, createdAt: 1700000001000 }),
        120
      );
      // 4. Imported shared timer (ai_* without createdAt)
      const r4 = await recordWorkoutCompletion(makeTimer("ai_shared_999"), 120);
      expect(r4.stats.completedTimerIds).toHaveLength(4);
      expect(r4.newlyUnlocked.some((b) => b.id === "variety_5")).toBe(false);

      // 5. Deterministic Quick Routine -> reaches 5 distinct timers and unlocks variety_5
      const r5 = await recordWorkoutCompletion(makeTimer("quick_tibialis_raises"), 120);
      expect(r5.stats.completedTimerIds).toHaveLength(5);
      expect(r5.newlyUnlocked.some((b) => b.id === "variety_5")).toBe(true);

      // Repeating the same Quick Routine does not increment the count
      const r5Repeat = await recordWorkoutCompletion(makeTimer("quick_tibialis_raises"), 120);
      expect(r5Repeat.stats.completedTimerIds).toHaveLength(5);
      expect(r5Repeat.newlyUnlocked.some((b) => b.id === "variety_5")).toBe(false);

      // 6. Unsaved temporary timer ("temp_timer") counts once
      const rTemp1 = await recordWorkoutCompletion(makeTimer("temp_timer"), 120);
      expect(rTemp1.stats.completedTimerIds).toHaveLength(6);
      expect(rTemp1.stats.completedTimerIds).toContain("temp_timer");

      // Repeating "temp_timer" (even with different names/intervals) still counts only once
      const rTemp2 = await recordWorkoutCompletion(
        makeTimer("temp_timer", { name: "Different Ad-Hoc Routine" }),
        120
      );
      expect(rTemp2.stats.completedTimerIds).toHaveLength(6);
    });

    it("unlocks variety_5, variety_10, variety_25, and variety_50 at exact thresholds without duplicate unlocks", async () => {
      const thresholds: Array<{ count: number; badgeId: string }> = [
        { count: 5, badgeId: "variety_5" },
        { count: 10, badgeId: "variety_10" },
        { count: 25, badgeId: "variety_25" },
        { count: 50, badgeId: "variety_50" },
      ];

      let completed = 0;
      for (const { count, badgeId } of thresholds) {
        // Advance up to count - 1
        while (completed < count - 1) {
          completed += 1;
          const res = await recordWorkoutCompletion(makeTimer(`timer_${completed}`), 60);
          expect(res.newlyUnlocked.some((b) => b.id === badgeId)).toBe(false);
        }

        // Exact threshold completion unlocks the badge
        completed += 1;
        const unlockRes = await recordWorkoutCompletion(makeTimer(`timer_${completed}`), 60);
        expect(unlockRes.stats.completedTimerIds).toHaveLength(count);
        expect(unlockRes.newlyUnlocked.some((b) => b.id === badgeId)).toBe(true);

        // Repeating an existing timer or completing another new timer does NOT re-unlock the same badge
        const repeatRes = await recordWorkoutCompletion(makeTimer(`timer_${completed}`), 60);
        expect(repeatRes.newlyUnlocked.some((b) => b.id === badgeId)).toBe(false);

        completed += 1;
        const nextRes = await recordWorkoutCompletion(makeTimer(`timer_${completed}`), 60);
        expect(nextRes.newlyUnlocked.some((b) => b.id === badgeId)).toBe(false);
      }
    });

    it("loads legacy persisted stats without completedTimerIds cleanly and tracks from zero", async () => {
      // Simulate legacy persisted stats written before completedTimerIds existed
      const { completedTimerIds: _omitted, ...legacyStats } = DEFAULT_USER_STATS;
      await AsyncStorage.setItem(
        "@interval_user_stats",
        JSON.stringify({
          ...legacyStats,
          totalWorkouts: 12,
          unlockedBadgeIds: ["first_step_hero"],
        })
      );

      const loaded = await getUserStats();
      expect(loaded.completedTimerIds).toEqual([]);
      expect(loaded.totalWorkouts).toBe(12);

      const result = await recordWorkoutCompletion(makeTimer("legacy_followup_1"), 120);
      expect(result.stats.completedTimerIds).toEqual(["legacy_followup_1"]);
      expect(result.stats.totalWorkouts).toBe(13);
    });

    it("preserves permanent lifetime timer credit and reflects unlocked variety badges in getAllBadgesWithStatus", async () => {
      for (let i = 1; i <= 5; i++) {
        await recordWorkoutCompletion(makeTimer(`permanent_timer_${i}`), 60);
      }

      // Even after completing other timers (and regardless of whether earlier timers are later deleted from storage),
      // lifetime credit for previously completed timer IDs is retained.
      await recordWorkoutCompletion(makeTimer("permanent_timer_6"), 60);
      const stats = await getUserStats();
      expect(stats.completedTimerIds).toEqual([
        "permanent_timer_1",
        "permanent_timer_2",
        "permanent_timer_3",
        "permanent_timer_4",
        "permanent_timer_5",
        "permanent_timer_6",
      ]);

      const allBadges = await getAllBadgesWithStatus();
      const variety5 = allBadges.find((b) => b.id === "variety_5");
      const variety10 = allBadges.find((b) => b.id === "variety_10");
      const variety25 = allBadges.find((b) => b.id === "variety_25");
      const variety50 = allBadges.find((b) => b.id === "variety_50");

      expect(variety5?.unlockedAt).toBeTruthy();
      expect(variety10?.unlockedAt).toBeUndefined();
      expect(variety25?.unlockedAt).toBeUndefined();
      expect(variety50?.unlockedAt).toBeUndefined();
    });
  });

  describe("Weight Lifting badges, Comeback Deload Recovery & unified streaks", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it("loads legacy persisted stats without lifting or deload counters cleanly defaulting to 0", async () => {
      const legacyPayload = {
        currentStreak: 4,
        longestStreak: 7,
        lastWorkoutDate: "2026-11-10",
        lastWorkoutDayOfWeek: 2,
        workedOutSaturday: false,
        workedOutSunday: false,
        totalWorkouts: 10,
        totalSeconds: 3000,
        totalIntervals: 40,
        totalShares: 1,
        sharedViaSms: false,
        sharedViaEmailOrLink: false,
        importedSharedWorkouts: 0,
        totalCorrectiveWorkouts: 0,
        totalCorrectiveIntervals: 0,
        totalSearches: 0,
        exploredBodyParts: [],
        inspectedExerciseIds: [],
        completedTimerIds: [],
        unlockedBadgeIds: ["first_step_hero"],
      };
      await AsyncStorage.setItem("@interval_user_stats", JSON.stringify(legacyPayload));

      const stats = await getUserStats();
      expect(stats.totalLiftingWorkouts).toBe(0);
      expect(stats.totalDeloadRecoveries).toBe(0);
      expect(stats.totalWorkouts).toBe(10);
    });

    it("unlocks Lifting Sessions Completed ladder at 1, 10, 50, and 100 sessions without re-unlocking", async () => {
      const first = await recordLiftingWorkoutCompletion({ durationSeconds: 1800 });
      expect(first.stats.totalLiftingWorkouts).toBe(1);
      expect(first.stats.totalWorkouts).toBe(1);
      expect(first.stats.totalSeconds).toBe(1800);
      expect(first.newlyUnlocked.some((b) => b.id === "lifting_1")).toBe(true);
      expect(first.newlyUnlocked.some((b) => b.id === "first_step_hero")).toBe(true);

      const second = await recordLiftingWorkoutCompletion({ durationSeconds: 600 });
      expect(second.stats.totalLiftingWorkouts).toBe(2);
      expect(second.newlyUnlocked.some((b) => b.id === "lifting_1")).toBe(false);

      const thresholds: { count: number; badgeId: string }[] = [
        { count: 10, badgeId: "lifting_10" },
        { count: 50, badgeId: "lifting_50" },
        { count: 100, badgeId: "lifting_100" },
      ];

      for (const { count, badgeId } of thresholds) {
        const current = await getUserStats();
        await saveUserStats({
          ...current,
          totalLiftingWorkouts: count - 1,
          totalWorkouts: count - 1,
        });
        const res = await recordLiftingWorkoutCompletion({ durationSeconds: 900 });
        expect(res.stats.totalLiftingWorkouts).toBe(count);
        expect(res.newlyUnlocked.some((b) => b.id === badgeId)).toBe(true);

        const repeat = await recordLiftingWorkoutCompletion({ durationSeconds: 900 });
        expect(repeat.newlyUnlocked.some((b) => b.id === badgeId)).toBe(false);
      }
    });

    it("credits completed Weight Lifting sessions toward daily streaks across mixed HIIT and lifting days", async () => {
      jest.useFakeTimers();

      // Day 1: HIIT Timer
      jest.setSystemTime(new Date(2026, 10, 10, 9, 0, 0));
      const day1 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day1.stats.currentStreak).toBe(1);

      // Day 2: Weight Lifting Workout
      jest.setSystemTime(new Date(2026, 10, 11, 10, 0, 0));
      const day2 = await recordLiftingWorkoutCompletion({ durationSeconds: 1800 });
      expect(day2.stats.currentStreak).toBe(2);
      expect(day2.stats.longestStreak).toBe(2);
      expect(day2.newlyUnlocked.some((b) => b.id === "back_to_back_beast")).toBe(true);

      // Day 3: HIIT Timer continues streak built by lifting
      jest.setSystemTime(new Date(2026, 10, 12, 11, 0, 0));
      const day3 = await recordWorkoutCompletion(mockTimer, 300);
      expect(day3.stats.currentStreak).toBe(3);
      expect(day3.newlyUnlocked.some((b) => b.id === "spaghetti_legs")).toBe(true);
    });

    it("credits hybrid HIIT + Weight Lifting sessions toward Two-a-Day and Three-a-Day Multi-Session Daily Streaks respecting 1-hour spacing", async () => {
      jest.useFakeTimers();

      // Day 1: 08:00 HIIT
      jest.setSystemTime(new Date(2026, 10, 10, 8, 0, 0));
      await recordWorkoutCompletion(mockTimer, 300);

      // Day 1: 08:30 Lifting (20m workout started 08:10 -> only 10 min rest after 08:00)
      jest.setSystemTime(new Date(2026, 10, 10, 8, 30, 0));
      const tooSoon = await recordLiftingWorkoutCompletion({ durationSeconds: 1200 });
      expect(tooSoon.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);
      expect(tooSoon.stats.todaySpacedWorkoutTimestamps).toHaveLength(1);

      // Day 1: 09:50 Lifting (20m workout started 09:30 -> exact 1h rest after 08:30 -> unlocks Two-a-Day!)
      jest.setSystemTime(new Date(2026, 10, 10, 9, 50, 0));
      const secondSpaced = await recordLiftingWorkoutCompletion({ durationSeconds: 1200 });
      expect(secondSpaced.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(true);
      expect(secondSpaced.stats.todaySpacedWorkoutTimestamps).toHaveLength(2);

      // Day 1: 11:00 HIIT (5m workout started 10:55 -> 65 min rest after 09:50 -> unlocks Three-a-Day!)
      jest.setSystemTime(new Date(2026, 10, 10, 11, 0, 0));
      const thirdSpaced = await recordWorkoutCompletion(mockTimer, 300);
      expect(thirdSpaced.newlyUnlocked.some((b) => b.id === "three_a_day")).toBe(true);
      expect(thirdSpaced.stats.todaySpacedWorkoutTimestamps).toHaveLength(3);

      // Day 2: 08:00 Lifting + 09:15 HIIT (5m workout started 09:10 -> 70 min rest after 08:00 -> unlocks two_a_day_streak_2)
      jest.setSystemTime(new Date(2026, 10, 11, 8, 0, 0));
      await recordLiftingWorkoutCompletion({ durationSeconds: 1200 });

      jest.setSystemTime(new Date(2026, 10, 11, 9, 15, 0));
      const day2Two = await recordWorkoutCompletion(mockTimer, 300);
      expect(day2Two.stats.consecutiveTwoADayDays).toBe(2);
      expect(day2Two.newlyUnlocked.some((b) => b.id === "two_a_day_streak_2")).toBe(true);
    });

    it("unlocks Comeback Deload Recovery ladder at 1, 3, 5, and 10 recoveries without re-unlocking", async () => {
      const r1 = await recordDeloadRecovery();
      expect(r1.stats.totalDeloadRecoveries).toBe(1);
      expect(r1.newlyUnlocked.map((b) => b.id)).toEqual(["comeback_1"]);

      const r2 = await recordDeloadRecovery();
      expect(r2.stats.totalDeloadRecoveries).toBe(2);
      expect(r2.newlyUnlocked).toEqual([]);

      const r3 = await recordDeloadRecovery();
      expect(r3.stats.totalDeloadRecoveries).toBe(3);
      expect(r3.newlyUnlocked.map((b) => b.id)).toEqual(["comeback_3"]);

      // Jump to 4 -> 5
      await saveUserStats({ ...r3.stats, totalDeloadRecoveries: 4 });
      const r5 = await recordDeloadRecovery();
      expect(r5.stats.totalDeloadRecoveries).toBe(5);
      expect(r5.newlyUnlocked.map((b) => b.id)).toEqual(["comeback_5"]);

      // Jump to 9 -> 10
      await saveUserStats({ ...r5.stats, totalDeloadRecoveries: 9 });
      const r10 = await recordDeloadRecovery();
      expect(r10.stats.totalDeloadRecoveries).toBe(10);
      expect(r10.newlyUnlocked.map((b) => b.id)).toEqual(["comeback_10"]);

      // 11th does not re-unlock
      const r11 = await recordDeloadRecovery();
      expect(r11.stats.totalDeloadRecoveries).toBe(11);
      expect(r11.newlyUnlocked).toEqual([]);
    });
  });

  describe("Routine Achievements", () => {
    afterEach(() => {
      jest.useRealTimers();
      setWorkoutSessionActive(false);
    });

    it("unlocks Routine Architect on first Routine creation, persists totalRoutinesCreated, and emits via Instant Achievement Alert", async () => {
      const received: string[] = [];
      const unsub = subscribeBadgeUnlocks((badges) => {
        received.push(...badges.map((b) => b.id));
      });

      const first = await recordRoutineCreated();
      expect(first.stats.totalRoutinesCreated).toBe(1);
      expect(first.newlyUnlocked.map((b) => b.id)).toEqual(["routine_architect"]);
      expect(received).toEqual(["routine_architect"]);

      const second = await recordRoutineCreated();
      expect(second.stats.totalRoutinesCreated).toBe(2);
      expect(second.newlyUnlocked).toEqual([]);
      expect(received).toEqual(["routine_architect"]);

      unsub();
    });

    it("tracks unique routineSlotIds for duplicate workouts in a Routine and unlocks Full Circle when every slot is completed across HIIT and Lifting", async () => {
      const hybridRoutine: Routine = {
        id: "rt_hybrid",
        name: "Hybrid Split",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_1", workoutType: "timer", workoutId: mockTimer.id },
          { slotId: "slot_2", workoutType: "lifting", workoutId: "lift_1" },
          // Duplicate workoutId with a distinct slotId
          { slotId: "slot_3", workoutType: "timer", workoutId: mockTimer.id },
        ],
      };
      await saveRoutines([hybridRoutine]);

      // Complete slot_1 (HIIT)
      const c1 = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_hybrid", routineSlotId: "slot_1" },
      });
      expect(c1.stats.routineCycleProgress?.rt_hybrid).toEqual(["slot_1"]);
      expect(c1.stats.totalRoutineCyclesCompleted).toBe(0);
      expect(c1.newlyUnlocked.some((b) => b.id === "routine_full_circle")).toBe(false);

      // Repeating slot_1 must NOT count as completing slot_3 even though workoutId is identical
      const c1Repeat = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_hybrid", routineSlotId: "slot_1" },
      });
      expect(c1Repeat.stats.routineCycleProgress?.rt_hybrid).toEqual(["slot_1"]);
      expect(c1Repeat.stats.totalRoutineCyclesCompleted).toBe(0);

      // Complete slot_2 (Weight Lifting)
      const c2 = await recordLiftingWorkoutCompletion({
        durationSeconds: 1800,
        routineId: "rt_hybrid",
        routineSlotId: "slot_2",
      });
      expect(c2.stats.routineCycleProgress?.rt_hybrid).toEqual(["slot_1", "slot_2"]);
      expect(c2.stats.totalRoutineCyclesCompleted).toBe(0);
      expect(c2.newlyUnlocked.some((b) => b.id === "routine_full_circle")).toBe(false);

      // Complete slot_3 (duplicate HIIT workout, distinct slotId) -> completes 1 full cycle!
      const c3 = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_hybrid", routineSlotId: "slot_3" },
      });
      expect(c3.stats.routineCycleProgress?.rt_hybrid).toEqual([]);
      expect(c3.stats.routineCyclesCompletedById?.rt_hybrid).toBe(1);
      expect(c3.stats.totalRoutineCyclesCompleted).toBe(1);
      expect(c3.newlyUnlocked.some((b) => b.id === "routine_full_circle")).toBe(true);
    });

    it("prunes deleted slots from in-progress Routine cycle tracking when slots are removed", async () => {
      const initialRoutine: Routine = {
        id: "rt_prune",
        name: "Prunable Routine",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "s_keep_1", workoutType: "timer", workoutId: mockTimer.id },
          { slotId: "s_deleted", workoutType: "lifting", workoutId: "lift_1" },
          { slotId: "s_keep_2", workoutType: "lifting", workoutId: "lift_2" },
        ],
      };
      await saveRoutines([initialRoutine]);

      // Complete s_keep_1 and s_deleted
      await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_prune", routineSlotId: "s_keep_1" },
      });
      const afterTwo = await recordLiftingWorkoutCompletion({
        durationSeconds: 900,
        routineId: "rt_prune",
        routineSlotId: "s_deleted",
      });
      expect(afterTwo.stats.routineCycleProgress?.rt_prune).toEqual(["s_keep_1", "s_deleted"]);

      // User edits the Routine: deletes s_deleted and adds s_new
      const editedRoutine: Routine = {
        ...initialRoutine,
        slots: [
          { slotId: "s_keep_1", workoutType: "timer", workoutId: mockTimer.id },
          { slotId: "s_keep_2", workoutType: "lifting", workoutId: "lift_2" },
          { slotId: "s_new", workoutType: "timer", workoutId: mockTimer.id },
        ],
      };
      await saveRoutines([editedRoutine]);

      // Completing s_keep_2 must prune s_deleted and NOT complete the cycle yet (s_new still remaining)
      const afterEdit = await recordLiftingWorkoutCompletion({
        durationSeconds: 900,
        routineId: "rt_prune",
        routineSlotId: "s_keep_2",
      });
      expect(afterEdit.stats.routineCycleProgress?.rt_prune).toEqual(["s_keep_1", "s_keep_2"]);
      expect(afterEdit.stats.totalRoutineCyclesCompleted).toBe(0);

      // Completing s_new now finishes the cycle cleanly
      const finished = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_prune", routineSlotId: "s_new" },
      });
      expect(finished.stats.routineCycleProgress?.rt_prune).toEqual([]);
      expect(finished.stats.routineCyclesCompletedById?.rt_prune).toBe(1);
      expect(finished.stats.totalRoutineCyclesCompleted).toBe(1);
      expect(finished.newlyUnlocked.some((b) => b.id === "routine_full_circle")).toBe(true);
    });

    it("unlocks Same-Routine Mastery at 5, 10, 25, and 50 full cycles of the same Routine (not summed across different Routines)", async () => {
      const routineA: Routine = {
        id: "rt_A",
        name: "Routine A",
        createdAt: 1000,
        headIndex: 0,
        slots: [{ slotId: "a_1", workoutType: "lifting", workoutId: "lift_1" }],
      };
      const routineB: Routine = {
        id: "rt_B",
        name: "Routine B",
        createdAt: 2000,
        headIndex: 0,
        slots: [{ slotId: "b_1", workoutType: "timer", workoutId: mockTimer.id }],
      };
      await saveRoutines([routineA, routineB]);

      // Seed 3 cycles on A and 3 cycles on B (total 6 cycles, max same-routine = 3)
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        routineCyclesCompletedById: { rt_A: 3, rt_B: 3 },
        totalRoutineCyclesCompleted: 6,
        unlockedBadgeIds: ["routine_full_circle"],
      });

      // 4th cycle on A -> still below 5 on the same Routine
      const fourthA = await recordLiftingWorkoutCompletion({
        durationSeconds: 900,
        routineId: "rt_A",
        routineSlotId: "a_1",
      });
      expect(fourthA.stats.routineCyclesCompletedById?.rt_A).toBe(4);
      expect(fourthA.stats.totalRoutineCyclesCompleted).toBe(7);
      expect(fourthA.newlyUnlocked.some((b) => b.id === "routine_mastery_5")).toBe(false);

      // 5th cycle on A -> unlocks routine_mastery_5
      const fifthA = await recordLiftingWorkoutCompletion({
        durationSeconds: 900,
        routineId: "rt_A",
        routineSlotId: "a_1",
      });
      expect(fifthA.stats.routineCyclesCompletedById?.rt_A).toBe(5);
      expect(fifthA.newlyUnlocked.some((b) => b.id === "routine_mastery_5")).toBe(true);

      // Test remaining tiers: 10, 25, 50
      const tiers: { count: number; badgeId: string }[] = [
        { count: 10, badgeId: "routine_mastery_10" },
        { count: 25, badgeId: "routine_mastery_25" },
        { count: 50, badgeId: "routine_mastery_50" },
      ];

      for (const { count, badgeId } of tiers) {
        const current = await getUserStats();
        await saveUserStats({
          ...current,
          routineCyclesCompletedById: {
            ...current.routineCyclesCompletedById,
            rt_A: count - 1,
          },
          totalRoutineCyclesCompleted: count - 1,
        });

        const unlocked = await recordLiftingWorkoutCompletion({
          durationSeconds: 900,
          routineId: "rt_A",
          routineSlotId: "a_1",
        });
        expect(unlocked.stats.routineCyclesCompletedById?.rt_A).toBe(count);
        expect(unlocked.newlyUnlocked.some((b) => b.id === badgeId)).toBe(true);

        // Next cycle does not re-unlock
        const repeat = await recordLiftingWorkoutCompletion({
          durationSeconds: 900,
          routineId: "rt_A",
          routineSlotId: "a_1",
        });
        expect(repeat.newlyUnlocked.some((b) => b.id === badgeId)).toBe(false);
      }
    });

    it("tracks consecutive Sun-Sat calendar weeks for Routine Consistency (2, 4, 8 weeks) including Sat->Sun rollover, same-week dedupe, year boundary, and gap reset", async () => {
      jest.useFakeTimers();

      const routine: Routine = {
        id: "rt_weekly",
        name: "Weekly Plan",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "w_1", workoutType: "timer", workoutId: mockTimer.id },
          { slotId: "w_2", workoutType: "lifting", workoutId: "lift_1" },
        ],
      };
      await saveRoutines([routine]);

      // Week 1: Saturday Dec 27, 2025 (Sun-Sat week starting 2025-12-21)
      jest.setSystemTime(new Date(2025, 11, 27, 10, 0, 0));
      const w1 = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_weekly", routineSlotId: "w_1" },
      });
      expect(w1.stats.lastRoutineWorkoutWeekStart).toBe("2025-12-21");
      expect(w1.stats.consecutiveRoutineWeeks).toBe(1);

      // Week 2: Sunday Dec 28, 2025 (adjacent day, crosses Sat->Sun boundary into week 2025-12-28!)
      jest.setSystemTime(new Date(2025, 11, 28, 10, 0, 0));
      const w2 = await recordLiftingWorkoutCompletion({
        durationSeconds: 1200,
        routineId: "rt_weekly",
        routineSlotId: "w_2",
      });
      expect(w2.stats.lastRoutineWorkoutWeekStart).toBe("2025-12-28");
      expect(w2.stats.consecutiveRoutineWeeks).toBe(2);
      expect(w2.newlyUnlocked.some((b) => b.id === "routine_consistency_2")).toBe(true);

      // Same week (Wednesday Dec 31, 2025): still week 2025-12-28 -> does NOT increment
      jest.setSystemTime(new Date(2025, 11, 31, 10, 0, 0));
      const w2Same = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_weekly", routineSlotId: "w_1" },
      });
      expect(w2Same.stats.consecutiveRoutineWeeks).toBe(2);

      // Week 3: Monday Jan 5, 2026 (crosses year boundary into week 2026-01-04)
      jest.setSystemTime(new Date(2026, 0, 5, 10, 0, 0));
      const w3 = await recordLiftingWorkoutCompletion({
        durationSeconds: 1200,
        routineId: "rt_weekly",
        routineSlotId: "w_2",
      });
      expect(w3.stats.lastRoutineWorkoutWeekStart).toBe("2026-01-04");
      expect(w3.stats.consecutiveRoutineWeeks).toBe(3);

      // Week 4: Friday Jan 16, 2026 (week 2026-01-11) -> unlocks routine_consistency_4
      jest.setSystemTime(new Date(2026, 0, 16, 10, 0, 0));
      const w4 = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_weekly", routineSlotId: "w_1" },
      });
      expect(w4.stats.lastRoutineWorkoutWeekStart).toBe("2026-01-11");
      expect(w4.stats.consecutiveRoutineWeeks).toBe(4);
      expect(w4.stats.longestRoutineWeeks).toBe(4);
      expect(w4.newlyUnlocked.some((b) => b.id === "routine_consistency_4")).toBe(true);

      // Weeks 5, 6, 7, 8 -> unlocks routine_consistency_8
      const nextWeeks = [
        new Date(2026, 0, 19, 10, 0, 0), // 2026-01-18 (5)
        new Date(2026, 0, 26, 10, 0, 0), // 2026-01-25 (6)
        new Date(2026, 1, 2, 10, 0, 0),  // 2026-02-01 (7)
        new Date(2026, 1, 9, 10, 0, 0),  // 2026-02-08 (8)
      ];
      let lastRes = w4;
      for (const date of nextWeeks) {
        jest.setSystemTime(date);
        lastRes = await recordLiftingWorkoutCompletion({
          durationSeconds: 1200,
          routineId: "rt_weekly",
          routineSlotId: "w_2",
        });
      }
      expect(lastRes.stats.consecutiveRoutineWeeks).toBe(8);
      expect(lastRes.stats.longestRoutineWeeks).toBe(8);
      expect(lastRes.newlyUnlocked.some((b) => b.id === "routine_consistency_8")).toBe(true);

      // Skip a week (skip 2026-02-15, train on 2026-02-23 -> week 2026-02-22): resets to 1, preserves longestRoutineWeeks = 8
      jest.setSystemTime(new Date(2026, 1, 23, 10, 0, 0));
      const afterGap = await recordWorkoutCompletion(mockTimer, 300, {
        routineContext: { routineId: "rt_weekly", routineSlotId: "w_1" },
      });
      expect(afterGap.stats.consecutiveRoutineWeeks).toBe(1);
      expect(afterGap.stats.longestRoutineWeeks).toBe(8);
    });
  });

  describe("Two-a-Day & Three-a-Day rest-gap enforcement, 5-Day Streak rename, and Hype Machine", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it("does NOT unlock Two-a-Day for back-to-back workouts with < 1 hour rest even when the second workout lasts 60+ minutes", async () => {
      // Workout 1: 08:00 - 08:30 (30 min HIIT)
      const w1Start = new Date(2026, 10, 10, 8, 0, 0).getTime();
      const w1End = new Date(2026, 10, 10, 8, 30, 0).getTime();
      const r1 = await recordWorkoutCompletion(mockTimer, 1800, {
        startedAt: w1Start,
        completedAt: w1End,
      });
      expect(r1.stats.todaySpacedWorkoutTimestamps).toHaveLength(1);
      expect(r1.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);

      // Workout 2: 08:35 - 09:40 (65 min Weight Lifting; only 5 min rest after 08:30!)
      // Completion-to-completion is 70 min >= 60 min, but rest gap is 5 min < 60 min.
      const w2Start = new Date(2026, 10, 10, 8, 35, 0).getTime();
      const w2End = new Date(2026, 10, 10, 9, 40, 0).getTime();
      const r2 = await recordLiftingWorkoutCompletion({
        durationSeconds: 3900,
        startedAt: w2Start,
        completedAt: w2End,
      });
      expect(r2.stats.todaySpacedWorkoutTimestamps).toHaveLength(1);
      expect(r2.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);

      // Also verify 59m59s rest followed by 65m workout still does NOT unlock Two-a-Day
      const w3Start = new Date(2026, 10, 10, 10, 39, 59).getTime();
      const w3End = new Date(2026, 10, 10, 11, 45, 0).getTime();
      const r3 = await recordWorkoutCompletion(mockTimer, 3901, {
        startedAt: w3Start,
        completedAt: w3End,
      });
      expect(r3.stats.todaySpacedWorkoutTimestamps).toHaveLength(1);
      expect(r3.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);
    });

    it("unlocks Two-a-Day and Three-a-Day when rest gap between previous completion and next start is >= 1 hour on the same local calendar day", async () => {
      // Workout 1: 08:00 - 08:20 (HIIT)
      await recordWorkoutCompletion(mockTimer, 1200, {
        startedAt: new Date(2026, 10, 10, 8, 0, 0).getTime(),
        completedAt: new Date(2026, 10, 10, 8, 20, 0).getTime(),
      });

      // Workout 2: 09:20 - 10:00 (Lifting, exact 1h rest after 08:20) -> unlocks Two-a-Day
      const r2 = await recordLiftingWorkoutCompletion({
        durationSeconds: 2400,
        startedAt: new Date(2026, 10, 10, 9, 20, 0).getTime(),
        completedAt: new Date(2026, 10, 10, 10, 0, 0).getTime(),
      });
      expect(r2.stats.todaySpacedWorkoutTimestamps).toHaveLength(2);
      expect(r2.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(true);
      expect(r2.newlyUnlocked.some((b) => b.id === "three_a_day")).toBe(false);

      // Workout 3: 10:50 - 11:30 (only 50 min rest after 10:00) -> does NOT unlock Three-a-Day
      const r3TooSoon = await recordWorkoutCompletion(mockTimer, 2400, {
        startedAt: new Date(2026, 10, 10, 10, 50, 0).getTime(),
        completedAt: new Date(2026, 10, 10, 11, 30, 0).getTime(),
      });
      expect(r3TooSoon.stats.todaySpacedWorkoutTimestamps).toHaveLength(2);
      expect(r3TooSoon.newlyUnlocked.some((b) => b.id === "three_a_day")).toBe(false);

      // Workout 4: 12:30 - 13:00 (exact 1h rest after 11:30) -> unlocks Three-a-Day
      const r4 = await recordLiftingWorkoutCompletion({
        durationSeconds: 1800,
        startedAt: new Date(2026, 10, 10, 12, 30, 0).getTime(),
        completedAt: new Date(2026, 10, 10, 13, 0, 0).getTime(),
      });
      expect(r4.stats.todaySpacedWorkoutTimestamps).toHaveLength(3);
      expect(r4.newlyUnlocked.some((b) => b.id === "three_a_day")).toBe(true);
    });

    it("does NOT credit Two-a-Day across a local midnight boundary even with >= 1 hour rest", async () => {
      // Day 1: 23:00 - 23:30
      const r1 = await recordWorkoutCompletion(mockTimer, 1800, {
        startedAt: new Date(2026, 10, 10, 23, 0, 0).getTime(),
        completedAt: new Date(2026, 10, 10, 23, 30, 0).getTime(),
      });
      expect(r1.stats.todayDate).toBe("2026-11-10");
      expect(r1.stats.todaySpacedWorkoutTimestamps).toHaveLength(1);

      // Day 2: 00:45 - 01:05 (75 min rest, but new local calendar day 2026-11-11)
      const r2 = await recordLiftingWorkoutCompletion({
        durationSeconds: 1200,
        startedAt: new Date(2026, 10, 11, 0, 45, 0).getTime(),
        completedAt: new Date(2026, 10, 11, 1, 5, 0).getTime(),
      });
      expect(r2.stats.todayDate).toBe("2026-11-11");
      expect(r2.stats.todaySpacedWorkoutTimestamps).toHaveLength(1);
      expect(r2.newlyUnlocked.some((b) => b.id === "two_a_day")).toBe(false);
    });

    it("unlocks workweek_warrior (5-Day Streak) on any 5 consecutive days including ending on Sunday while preserving ID", async () => {
      // Wed Nov 11 -> Sun Nov 15, 2026 (5 consecutive days ending on Sunday)
      const dates = [
        new Date(2026, 10, 11, 10, 0, 0),
        new Date(2026, 10, 12, 10, 0, 0),
        new Date(2026, 10, 13, 10, 0, 0),
        new Date(2026, 10, 14, 10, 0, 0),
        new Date(2026, 10, 15, 10, 0, 0), // Sunday
      ];
      let lastResult = await recordWorkoutCompletion(mockTimer, 300, {
        completedAt: dates[0].getTime(),
      });
      for (let i = 1; i < dates.length; i++) {
        lastResult = await recordWorkoutCompletion(mockTimer, 300, {
          completedAt: dates[i].getTime(),
        });
      }
      expect(lastResult.stats.currentStreak).toBe(5);
      const badge = lastResult.newlyUnlocked.find((b) => b.id === "workweek_warrior");
      expect(badge).toBeDefined();
      const localized = getLocalizedBadge(badge!);
      expect(localized.id).toBe("workweek_warrior");
      expect(localized.name).toBe("5-Day Streak");
      expect(localized.tagline).toBe("Five days straight — unstoppable!");
      expect(localized.description).toBe("Achieved a 5-day workout streak.");
    });

    it("unlocks Hype Machine at 5 total shares across mixed share surfaces", async () => {
      // Simulate shares from Timer, Lifting, Routine, Badge, and App Invite surfaces
      const activityTypes = [
        "com.apple.UIKit.activity.Message", // 1: Timer share
        null, // 2: Lifting workout share (Android / generic)
        "com.apple.UIKit.activity.CopyToPasteboard", // 3: Routine share
        undefined, // 4: Badge share
        "com.apple.UIKit.activity.Mail", // 5: App invite share
      ];

      for (let i = 0; i < 4; i++) {
        const res = await recordShare(activityTypes[i]);
        expect(res.stats.totalShares).toBe(i + 1);
        expect(res.newlyUnlocked.some((b) => b.id === "hype_machine")).toBe(false);
      }

      const fifth = await recordShare(activityTypes[4]);
      expect(fifth.stats.totalShares).toBe(5);
      expect(fifth.newlyUnlocked.some((b) => b.id === "hype_machine")).toBe(true);
    });
  });

  describe("unpresented badge unlock queue", () => {
    it("persists enqueued badge unlocks with unlockedAt timestamps, deduplicates by badgeId, and drains once", async () => {
      const dec14 = new Date(2026, 11, 14, 9, 30, 0).getTime();
      const dec15 = new Date(2026, 11, 15, 10, 0, 0).getTime();

      expect(await getUnpresentedBadgeUnlocks()).toEqual([]);

      await enqueueUnpresentedBadgeUnlocks([
        { badgeId: "first_step_hero", unlockedAt: dec14 },
        { badgeId: "ten_minute_tornado", unlockedAt: dec14 },
      ]);
      // Re-enqueuing an already-queued badge preserves its original timestamp and adds new ones
      await enqueueUnpresentedBadgeUnlocks([
        { badgeId: "first_step_hero", unlockedAt: dec15 },
        { badgeId: "weekend_warrior", unlockedAt: dec15 },
      ]);

      expect(await getUnpresentedBadgeUnlocks()).toEqual([
        { badgeId: "first_step_hero", unlockedAt: dec14 },
        { badgeId: "ten_minute_tornado", unlockedAt: dec14 },
        { badgeId: "weekend_warrior", unlockedAt: dec15 },
      ]);

      const drained = await drainUnpresentedBadgeUnlocks();
      expect(drained).toEqual([
        { badgeId: "first_step_hero", unlockedAt: dec14 },
        { badgeId: "ten_minute_tornado", unlockedAt: dec14 },
        { badgeId: "weekend_warrior", unlockedAt: dec15 },
      ]);

      // Second drain returns empty because queue was cleared on drain
      expect(await getUnpresentedBadgeUnlocks()).toEqual([]);
      expect(await drainUnpresentedBadgeUnlocks()).toEqual([]);
    });

    it("clears queued unpresented badges via clearUnpresentedBadgeUnlocks and recovers from malformed storage", async () => {
      const dec14 = new Date(2026, 11, 14, 9, 30, 0).getTime();
      await enqueueUnpresentedBadgeUnlocks([
        { badgeId: "first_step_hero", unlockedAt: dec14 },
      ]);

      await clearUnpresentedBadgeUnlocks();
      expect(await getUnpresentedBadgeUnlocks()).toEqual([]);

      await AsyncStorage.setItem("@interval_unpresented_badges", "not-valid-json{");
      expect(await getUnpresentedBadgeUnlocks()).toEqual([]);
    });
  });
});
