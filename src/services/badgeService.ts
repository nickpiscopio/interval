import AsyncStorage from "@react-native-async-storage/async-storage";
import { Badge, UserStats } from "../model/Badge";
import { Routine } from "../model/Routine";
import { Timer } from "../model/Timer";
import { BADGE_CATALOG } from "../constants/badges";
import { EXERCISE_CATALOG } from "../constants/exerciseCatalog";
import { logEvent } from "./analyticsService";
import { recordNonFatalError } from "./crashlyticsService";
import { emitBadgeUnlocks, EmitBadgeUnlocksOptions } from "./achievementAlertBus";
import { getRoutineById } from "./routineService";

export type BadgeRecordOptions = EmitBadgeUnlocksOptions;

export interface RoutineCompletionContext {
  routineId: string;
  routineSlotId: string;
  routine?: Routine;
}

export interface WorkoutCompletionOptions extends BadgeRecordOptions {
  routineContext?: RoutineCompletionContext;
  startedAt?: number;
  completedAt?: number;
}

export interface UnpresentedBadgeUnlock {
  badgeId: string;
  unlockedAt: number;
}

function logUnlockedBadges(newlyUnlocked: Badge[]): void {
  newlyUnlocked.forEach((badge) => {
    void logEvent("badge_unlocked", {
      badge_id: badge.id,
      category: badge.category,
    });
  });
}

const USER_STATS_KEY = "@interval_user_stats";
const UNLOCKED_TIMESTAMPS_KEY = "@interval_badge_timestamps";
const UNPRESENTED_BADGES_KEY = "@interval_unpresented_badges";

export const DEFAULT_USER_STATS: UserStats = {
  currentStreak: 0,
  longestStreak: 0,
  lastWorkoutDate: "",
  lastWorkoutDayOfWeek: -1,
  workedOutSaturday: false,
  workedOutSunday: false,
  totalWorkouts: 0,
  totalSeconds: 0,
  totalIntervals: 0,
  totalShares: 0,
  sharedViaSms: false,
  sharedViaEmailOrLink: false,
  importedSharedWorkouts: 0,
  totalCorrectiveWorkouts: 0,
  totalCorrectiveIntervals: 0,
  totalSearches: 0,
  exploredBodyParts: [],
  inspectedExerciseIds: [],
  completedTimerIds: [],
  unlockedBadgeIds: [],
  totalLiftingWorkouts: 0,
  totalDeloadRecoveries: 0,
  totalRoutinesCreated: 0,
  routineCycleProgress: {},
  routineCyclesCompletedById: {},
  totalRoutineCyclesCompleted: 0,
  lastRoutineWorkoutWeekStart: "",
  consecutiveRoutineWeeks: 0,
  longestRoutineWeeks: 0,
};

function getFormattedDate(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getYesterdayFormattedDate(refDate = new Date()): string {
  const d = new Date(refDate);
  d.setDate(d.getDate() - 1);
  return getFormattedDate(d);
}

function getWeekStartDateString(d: Date): string {
  const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  return getFormattedDate(sunday);
}

function getPreviousWeekStartDateString(d: Date): string {
  const prevSunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay() - 7);
  return getFormattedDate(prevSunday);
}

interface RoutineProgressUpdate {
  routineCycleProgress: Record<string, string[]>;
  routineCyclesCompletedById: Record<string, number>;
  totalRoutineCyclesCompleted: number;
  lastRoutineWorkoutWeekStart: string;
  consecutiveRoutineWeeks: number;
  longestRoutineWeeks: number;
}

async function computeRoutineProgressUpdate(
  stats: UserStats,
  context: RoutineCompletionContext,
  now: Date
): Promise<RoutineProgressUpdate> {
  const routineCycleProgress: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(stats.routineCycleProgress || {})) {
    routineCycleProgress[k] = Array.isArray(v) ? [...v] : [];
  }
  const routineCyclesCompletedById: Record<string, number> = {
    ...(stats.routineCyclesCompletedById || {}),
  };
  let totalRoutineCyclesCompleted = stats.totalRoutineCyclesCompleted || 0;

  // Weekly consistency streak (Sun–Sat calendar weeks)
  const currentWeekStart = getWeekStartDateString(now);
  const prevWeekStart = getPreviousWeekStartDateString(now);
  const prevRecordedWeek = stats.lastRoutineWorkoutWeekStart || "";
  let consecutiveRoutineWeeks = stats.consecutiveRoutineWeeks || 0;

  if (prevRecordedWeek === currentWeekStart) {
    // Already completed a Routine workout this Sun–Sat week
    consecutiveRoutineWeeks = Math.max(1, consecutiveRoutineWeeks);
  } else if (prevRecordedWeek === prevWeekStart) {
    consecutiveRoutineWeeks += 1;
  } else {
    consecutiveRoutineWeeks = 1;
  }
  const longestRoutineWeeks = Math.max(
    stats.longestRoutineWeeks || 0,
    consecutiveRoutineWeeks
  );

  // Per-Routine full-cycle tracking by unique routineSlotId
  const routine = context.routine ?? (await getRoutineById(context.routineId));
  if (routine && routine.slots.length > 0) {
    const validSlotIds = new Set(routine.slots.map((s) => s.slotId));
    const prevSlots = routineCycleProgress[context.routineId] || [];
    const progressSet = new Set(prevSlots.filter((slotId) => validSlotIds.has(slotId)));

    if (validSlotIds.has(context.routineSlotId)) {
      progressSet.add(context.routineSlotId);
    }

    if (progressSet.size >= validSlotIds.size) {
      routineCycleProgress[context.routineId] = [];
      routineCyclesCompletedById[context.routineId] =
        (routineCyclesCompletedById[context.routineId] || 0) + 1;
      totalRoutineCyclesCompleted += 1;
    } else {
      routineCycleProgress[context.routineId] = Array.from(progressSet);
    }
  }

  return {
    routineCycleProgress,
    routineCyclesCompletedById,
    totalRoutineCyclesCompleted,
    lastRoutineWorkoutWeekStart: currentWeekStart,
    consecutiveRoutineWeeks,
    longestRoutineWeeks,
  };
}

function evaluateRoutineCompletionBadges(
  checkAndUnlock: (badgeId: string, condition: boolean) => void,
  update: RoutineProgressUpdate
): void {
  const maxSameRoutineCycles = Math.max(
    0,
    ...Object.values(update.routineCyclesCompletedById)
  );
  checkAndUnlock("routine_full_circle", update.totalRoutineCyclesCompleted >= 1);
  checkAndUnlock("routine_mastery_5", maxSameRoutineCycles >= 5);
  checkAndUnlock("routine_mastery_10", maxSameRoutineCycles >= 10);
  checkAndUnlock("routine_mastery_25", maxSameRoutineCycles >= 25);
  checkAndUnlock("routine_mastery_50", maxSameRoutineCycles >= 50);
  checkAndUnlock("routine_consistency_2", update.consecutiveRoutineWeeks >= 2);
  checkAndUnlock("routine_consistency_4", update.consecutiveRoutineWeeks >= 4);
  checkAndUnlock("routine_consistency_8", update.consecutiveRoutineWeeks >= 8);
}

export async function getUserStats(): Promise<UserStats> {
  try {
    const raw = await AsyncStorage.getItem(USER_STATS_KEY);
    if (!raw) return DEFAULT_USER_STATS;
    return { ...DEFAULT_USER_STATS, ...JSON.parse(raw) };
  } catch (error) {
    recordNonFatalError(error, "storage.getUserStats");
    console.warn("Failed to load user stats:", error);
    return DEFAULT_USER_STATS;
  }
}

export async function saveUserStats(stats: UserStats): Promise<void> {
  try {
    await AsyncStorage.setItem(USER_STATS_KEY, JSON.stringify(stats));
  } catch (error) {
    recordNonFatalError(error, "storage.saveUserStats");
    console.warn("Failed to save user stats:", error);
  }
}

export async function getBadgeTimestamps(): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem(UNLOCKED_TIMESTAMPS_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (error) {
    recordNonFatalError(error, "storage.getBadgeTimestamps");
    return {};
  }
}

export async function saveBadgeTimestamps(timestamps: Record<string, number>): Promise<void> {
  try {
    await AsyncStorage.setItem(UNLOCKED_TIMESTAMPS_KEY, JSON.stringify(timestamps));
  } catch (error) {
    recordNonFatalError(error, "storage.saveBadgeTimestamps");
    console.warn("Failed to save badge timestamps:", error);
  }
}

function isValidUnpresentedEntry(entry: unknown): entry is UnpresentedBadgeUnlock {
  if (!entry || typeof entry !== "object") return false;
  const candidate = entry as Record<string, unknown>;
  return (
    typeof candidate.badgeId === "string" &&
    candidate.badgeId.length > 0 &&
    typeof candidate.unlockedAt === "number" &&
    Number.isFinite(candidate.unlockedAt)
  );
}

export async function getUnpresentedBadgeUnlocks(): Promise<UnpresentedBadgeUnlock[]> {
  try {
    const raw = await AsyncStorage.getItem(UNPRESENTED_BADGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidUnpresentedEntry);
  } catch (error) {
    recordNonFatalError(error, "storage.getUnpresentedBadgeUnlocks");
    return [];
  }
}

export async function enqueueUnpresentedBadgeUnlocks(
  entries: UnpresentedBadgeUnlock[]
): Promise<UnpresentedBadgeUnlock[]> {
  const validIncoming = entries.filter(isValidUnpresentedEntry);
  const existing = await getUnpresentedBadgeUnlocks();
  if (validIncoming.length === 0) {
    return existing;
  }

  const seen = new Set(existing.map((item) => item.badgeId));
  const merged = [...existing];
  for (const entry of validIncoming) {
    if (!seen.has(entry.badgeId)) {
      seen.add(entry.badgeId);
      merged.push({ badgeId: entry.badgeId, unlockedAt: entry.unlockedAt });
    }
  }

  try {
    await AsyncStorage.setItem(UNPRESENTED_BADGES_KEY, JSON.stringify(merged));
  } catch (error) {
    recordNonFatalError(error, "storage.enqueueUnpresentedBadgeUnlocks");
    console.warn("Failed to save unpresented badge unlocks:", error);
  }

  return merged;
}

export async function clearUnpresentedBadgeUnlocks(): Promise<void> {
  try {
    await AsyncStorage.removeItem(UNPRESENTED_BADGES_KEY);
  } catch (error) {
    recordNonFatalError(error, "storage.clearUnpresentedBadgeUnlocks");
    console.warn("Failed to clear unpresented badge unlocks:", error);
  }
}

export async function drainUnpresentedBadgeUnlocks(): Promise<UnpresentedBadgeUnlock[]> {
  const queued = await getUnpresentedBadgeUnlocks();
  if (queued.length > 0) {
    await clearUnpresentedBadgeUnlocks();
  }
  return queued;
}

interface StreakAndTimingUpdate {
  today: string;
  dayOfWeek: number;
  hour: number;
  completionTimestamp: number;
  currentStreak: number;
  longestStreak: number;
  workedOutSaturday: boolean;
  workedOutSunday: boolean;
  consecutiveQuickRepeatCount: number;
  todaySpacedWorkoutTimestamps: number[];
  lastTwoADayDate: string;
  consecutiveTwoADayDays: number;
  lastThreeADayDate: string;
  consecutiveThreeADayDays: number;
}

function computeStreakAndTimingUpdate(
  stats: UserStats,
  now: Date,
  workoutSeconds: number,
  startedAt?: number
): StreakAndTimingUpdate {
  const completionTimestamp = now.getTime();
  const derivedStartTimestamp = completionTimestamp - Math.max(0, workoutSeconds) * 1000;
  const startTimestamp =
    startedAt !== undefined && Number.isFinite(startedAt)
      ? Math.min(startedAt, completionTimestamp)
      : derivedStartTimestamp;
  const today = getFormattedDate(now);
  const yesterday = getYesterdayFormattedDate(now);
  const dayOfWeek = now.getDay(); // 0 = Sun, 6 = Sat
  const hour = now.getHours();

  // Rapid-repeat (5-minute window) tracking
  const FIVE_MINUTES_MS = 5 * 60 * 1000;
  let consecutiveQuickRepeatCount = 1;
  if (
    stats.lastWorkoutCompletionTimestamp !== undefined &&
    startTimestamp - stats.lastWorkoutCompletionTimestamp >= 0 &&
    startTimestamp - stats.lastWorkoutCompletionTimestamp <= FIVE_MINUTES_MS
  ) {
    consecutiveQuickRepeatCount = (stats.consecutiveQuickRepeatCount || 1) + 1;
  }

  // Same-day 1-hour rest-gap spaced workout & multi-day Two-a-Day / Three-a-Day streak tracking
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const todaySpacedWorkoutTimestamps =
    stats.todayDate === today ? [...(stats.todaySpacedWorkoutTimestamps || [])] : [];
  const lastSpacedCompletionTimestamp =
    todaySpacedWorkoutTimestamps.length > 0
      ? todaySpacedWorkoutTimestamps[todaySpacedWorkoutTimestamps.length - 1]
      : undefined;
  const prevCompletedAt =
    lastSpacedCompletionTimestamp !== undefined
      ? Math.max(
          lastSpacedCompletionTimestamp,
          stats.todayDate === today && stats.lastWorkoutCompletionTimestamp !== undefined
            ? stats.lastWorkoutCompletionTimestamp
            : lastSpacedCompletionTimestamp
        )
      : undefined;
  if (
    prevCompletedAt === undefined ||
    startTimestamp - prevCompletedAt >= ONE_HOUR_MS
  ) {
    todaySpacedWorkoutTimestamps.push(completionTimestamp);
  }

  let lastTwoADayDate = stats.lastTwoADayDate || "";
  let consecutiveTwoADayDays = stats.consecutiveTwoADayDays || 0;
  if (todaySpacedWorkoutTimestamps.length >= 2 && lastTwoADayDate !== today) {
    if (lastTwoADayDate === yesterday) {
      consecutiveTwoADayDays += 1;
    } else {
      consecutiveTwoADayDays = 1;
    }
    lastTwoADayDate = today;
  }

  let lastThreeADayDate = stats.lastThreeADayDate || "";
  let consecutiveThreeADayDays = stats.consecutiveThreeADayDays || 0;
  if (todaySpacedWorkoutTimestamps.length >= 3 && lastThreeADayDate !== today) {
    if (lastThreeADayDate === yesterday) {
      consecutiveThreeADayDays += 1;
    } else {
      consecutiveThreeADayDays = 1;
    }
    lastThreeADayDate = today;
  }

  // Daily streak calculations
  let currentStreak = stats.currentStreak;
  let workedOutSaturday = stats.workedOutSaturday;
  let workedOutSunday = stats.workedOutSunday;

  if (stats.lastWorkoutDate === today) {
    // Already worked out today; streak maintained
  } else if (stats.lastWorkoutDate === yesterday) {
    currentStreak += 1;
  } else {
    currentStreak = 1;
  }

  // Weekend tracking
  if (dayOfWeek === 6) {
    workedOutSaturday = true;
  } else if (dayOfWeek === 0) {
    workedOutSunday = true;
  } else if (dayOfWeek === 1) {
    // Weekday: reset weekend trackers for the upcoming weekend
    workedOutSaturday = false;
    workedOutSunday = false;
  }

  const longestStreak = Math.max(stats.longestStreak, currentStreak);

  return {
    today,
    dayOfWeek,
    hour,
    completionTimestamp,
    currentStreak,
    longestStreak,
    workedOutSaturday,
    workedOutSunday,
    consecutiveQuickRepeatCount,
    todaySpacedWorkoutTimestamps,
    lastTwoADayDate,
    consecutiveTwoADayDays,
    lastThreeADayDate,
    consecutiveThreeADayDays,
  };
}

function evaluateSharedStreakAndTimingBadges(
  checkAndUnlock: (badgeId: string, condition: boolean) => void,
  update: StreakAndTimingUpdate,
  totalWorkouts: number,
  totalSeconds: number
): void {
  checkAndUnlock("first_step_hero", totalWorkouts >= 1);
  checkAndUnlock("back_to_back_beast", update.currentStreak >= 2);
  checkAndUnlock("spaghetti_legs", update.currentStreak >= 3);
  checkAndUnlock("workweek_warrior", update.currentStreak >= 5);
  checkAndUnlock("sweat_monster", update.currentStreak >= 7);
  checkAndUnlock("fortnight_of_fire", update.currentStreak >= 14);
  checkAndUnlock("habit_machine", update.currentStreak >= 21);
  checkAndUnlock("unstoppable_dynamo", update.currentStreak >= 30);
  checkAndUnlock("iron_will", update.currentStreak >= 60);
  checkAndUnlock("quarterly_crusher", update.currentStreak >= 90);
  checkAndUnlock("half_year_hero", update.currentStreak >= 180);
  checkAndUnlock("sun_god_of_sweat", update.currentStreak >= 365);
  checkAndUnlock("weekend_warrior", update.workedOutSaturday && update.workedOutSunday);
  checkAndUnlock("ten_minute_tornado", totalSeconds >= 600);
  checkAndUnlock("hour_of_power", totalSeconds >= 3600);
  checkAndUnlock("early_bird", update.hour < 8);
  checkAndUnlock("night_owl", update.hour >= 20);
  checkAndUnlock("quick_double", update.consecutiveQuickRepeatCount >= 2);
  checkAndUnlock("quick_triple", update.consecutiveQuickRepeatCount >= 3);
  checkAndUnlock("two_a_day", update.todaySpacedWorkoutTimestamps.length >= 2);
  checkAndUnlock("three_a_day", update.todaySpacedWorkoutTimestamps.length >= 3);
  checkAndUnlock("two_a_day_streak_2", update.consecutiveTwoADayDays >= 2);
  checkAndUnlock("two_a_day_streak_3", update.consecutiveTwoADayDays >= 3);
  checkAndUnlock("three_a_day_streak_2", update.consecutiveThreeADayDays >= 2);
  checkAndUnlock("three_a_day_streak_3", update.consecutiveThreeADayDays >= 3);
}

export async function recordWorkoutCompletion(
  timer: Timer,
  workoutSeconds: number,
  options?: WorkoutCompletionOptions
): Promise<{ newlyUnlocked: Badge[]; stats: UserStats }> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();
  const now = options?.completedAt !== undefined ? new Date(options.completedAt) : new Date();
  const streakUpdate = computeStreakAndTimingUpdate(
    stats,
    now,
    workoutSeconds,
    options?.startedAt
  );
  const routineUpdate =
    options?.routineContext?.routineId && options?.routineContext?.routineSlotId
      ? await computeRoutineProgressUpdate(stats, options.routineContext, now)
      : null;

  const totalWorkouts = stats.totalWorkouts + 1;
  const totalSeconds = stats.totalSeconds + workoutSeconds;
  const totalIntervals = stats.totalIntervals + timer.intervals.length * timer.rounds;
  const isImportedTimer = Boolean(
    timer.id.startsWith("ai_shared_") ||
      (timer.id.startsWith("ai_") && !timer.createdAt)
  );
  const importedSharedWorkouts = stats.importedSharedWorkouts + (isImportedTimer ? 1 : 0);

  // Corrective calculations
  const correctiveIntervalCount = timer.intervals.filter((interval) => {
    if (interval.exerciseId) {
      const found = EXERCISE_CATALOG.find((e) => e.id === interval.exerciseId);
      if (found && found.category === "corrective") return true;
    }
    const foundByName = EXERCISE_CATALOG.find(
      (e) => e.name.toLowerCase() === interval.name.toLowerCase()
    );
    if (foundByName && foundByName.category === "corrective") return true;
    return false;
  }).length * timer.rounds;

  const isCorrectiveWorkout = correctiveIntervalCount > 0;
  const totalCorrectiveWorkouts = (stats.totalCorrectiveWorkouts || 0) + (isCorrectiveWorkout ? 1 : 0);
  const totalCorrectiveIntervals = (stats.totalCorrectiveIntervals || 0) + correctiveIntervalCount;
  const totalSearches = stats.totalSearches || 0;
  const exploredBodyParts = stats.exploredBodyParts || [];
  const inspectedExerciseIds = stats.inspectedExerciseIds || [];
  const completedTimerSet = new Set(stats.completedTimerIds || []);
  if (timer.id) {
    completedTimerSet.add(timer.id);
  }
  const completedTimerIds = Array.from(completedTimerSet);

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  // Helper to test and unlock
  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = Date.now();
      }
    }
  }

  // Evaluate Shared Streak, Volume & Timing Criteria
  evaluateSharedStreakAndTimingBadges(checkAndUnlock, streakUpdate, totalWorkouts, totalSeconds);

  // Timer-Specific Feats & Volume
  checkAndUnlock("century_club", totalIntervals >= 100);
  checkAndUnlock("iron_lungs", timer.rounds >= 5);
  checkAndUnlock("custom_creator", !timer.isAiGenerated);
  checkAndUnlock("imported_gains", importedSharedWorkouts >= 1);

  // Discovery Badges
  checkAndUnlock("curious_explorer", totalSearches >= 1 || exploredBodyParts.length >= 1);
  checkAndUnlock("anatomical_master", exploredBodyParts.length >= 5);
  checkAndUnlock("movement_scholar", inspectedExerciseIds.length >= 10);

  // Corrective Badges
  checkAndUnlock("rehab_rookie", totalCorrectiveWorkouts >= 1 || totalCorrectiveIntervals >= 1);
  checkAndUnlock("bulletproof_joints", totalCorrectiveWorkouts >= 5);
  checkAndUnlock("posture_perfectionist", totalCorrectiveIntervals >= 15);
  checkAndUnlock("iron_alignment", totalCorrectiveWorkouts >= 10);

  // Timer Variety Badges
  checkAndUnlock("variety_5", completedTimerIds.length >= 5);
  checkAndUnlock("variety_10", completedTimerIds.length >= 10);
  checkAndUnlock("variety_25", completedTimerIds.length >= 25);
  checkAndUnlock("variety_50", completedTimerIds.length >= 50);

  // Routine Achievements (when launched from a Routine slot)
  if (routineUpdate) {
    evaluateRoutineCompletionBadges(checkAndUnlock, routineUpdate);
  }

  const updatedStats: UserStats = {
    ...stats,
    ...(routineUpdate ?? {}),
    currentStreak: streakUpdate.currentStreak,
    longestStreak: streakUpdate.longestStreak,
    lastWorkoutDate: streakUpdate.today,
    lastWorkoutDayOfWeek: streakUpdate.dayOfWeek,
    workedOutSaturday: streakUpdate.workedOutSaturday,
    workedOutSunday: streakUpdate.workedOutSunday,
    totalWorkouts,
    totalSeconds,
    totalIntervals,
    importedSharedWorkouts,
    totalCorrectiveWorkouts,
    totalCorrectiveIntervals,
    totalSearches,
    exploredBodyParts,
    inspectedExerciseIds,
    completedTimerIds,
    unlockedBadgeIds: Array.from(currentUnlocked),
    lastWorkoutCompletionTimestamp: streakUpdate.completionTimestamp,
    consecutiveQuickRepeatCount: streakUpdate.consecutiveQuickRepeatCount,
    todayDate: streakUpdate.today,
    todaySpacedWorkoutTimestamps: streakUpdate.todaySpacedWorkoutTimestamps,
    lastTwoADayDate: streakUpdate.lastTwoADayDate,
    consecutiveTwoADayDays: streakUpdate.consecutiveTwoADayDays,
    lastThreeADayDate: streakUpdate.lastThreeADayDate,
    consecutiveThreeADayDays: streakUpdate.consecutiveThreeADayDays,
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export interface LiftingWorkoutCompletionInput {
  durationSeconds?: number;
  startedAt?: number;
  completedAt?: number;
  routineId?: string;
  routineSlotId?: string;
  routine?: Routine;
}

export async function recordLiftingWorkoutCompletion(
  input: LiftingWorkoutCompletionInput = {},
  options?: BadgeRecordOptions
): Promise<{ newlyUnlocked: Badge[]; stats: UserStats }> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();
  const workoutSeconds = Math.max(0, input.durationSeconds ?? 0);
  const now = input.completedAt !== undefined ? new Date(input.completedAt) : new Date();
  const streakUpdate = computeStreakAndTimingUpdate(
    stats,
    now,
    workoutSeconds,
    input.startedAt
  );
  const routineUpdate =
    input.routineId && input.routineSlotId
      ? await computeRoutineProgressUpdate(
          stats,
          {
            routineId: input.routineId,
            routineSlotId: input.routineSlotId,
            routine: input.routine,
          },
          now
        )
      : null;

  const totalWorkouts = stats.totalWorkouts + 1;
  const totalLiftingWorkouts = (stats.totalLiftingWorkouts || 0) + 1;
  const totalSeconds = stats.totalSeconds + workoutSeconds;

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = now.getTime();
      }
    }
  }

  // Shared daily & multi-session streaks, volume, timing
  evaluateSharedStreakAndTimingBadges(checkAndUnlock, streakUpdate, totalWorkouts, totalSeconds);

  // Lifting Sessions Completed Ladder
  checkAndUnlock("lifting_1", totalLiftingWorkouts >= 1);
  checkAndUnlock("lifting_10", totalLiftingWorkouts >= 10);
  checkAndUnlock("lifting_50", totalLiftingWorkouts >= 50);
  checkAndUnlock("lifting_100", totalLiftingWorkouts >= 100);

  // Routine Achievements (when launched from a Routine slot)
  if (routineUpdate) {
    evaluateRoutineCompletionBadges(checkAndUnlock, routineUpdate);
  }

  const updatedStats: UserStats = {
    ...stats,
    ...(routineUpdate ?? {}),
    currentStreak: streakUpdate.currentStreak,
    longestStreak: streakUpdate.longestStreak,
    lastWorkoutDate: streakUpdate.today,
    lastWorkoutDayOfWeek: streakUpdate.dayOfWeek,
    workedOutSaturday: streakUpdate.workedOutSaturday,
    workedOutSunday: streakUpdate.workedOutSunday,
    totalWorkouts,
    totalLiftingWorkouts,
    totalSeconds,
    unlockedBadgeIds: Array.from(currentUnlocked),
    lastWorkoutCompletionTimestamp: streakUpdate.completionTimestamp,
    consecutiveQuickRepeatCount: streakUpdate.consecutiveQuickRepeatCount,
    todayDate: streakUpdate.today,
    todaySpacedWorkoutTimestamps: streakUpdate.todaySpacedWorkoutTimestamps,
    lastTwoADayDate: streakUpdate.lastTwoADayDate,
    consecutiveTwoADayDays: streakUpdate.consecutiveTwoADayDays,
    lastThreeADayDate: streakUpdate.lastThreeADayDate,
    consecutiveThreeADayDays: streakUpdate.consecutiveThreeADayDays,
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export async function recordRoutineCreated(
  options?: BadgeRecordOptions
): Promise<{
  newlyUnlocked: Badge[];
  stats: UserStats;
}> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();

  const totalRoutinesCreated = (stats.totalRoutinesCreated || 0) + 1;

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = Date.now();
      }
    }
  }

  checkAndUnlock("routine_architect", totalRoutinesCreated >= 1);

  const updatedStats: UserStats = {
    ...stats,
    totalRoutinesCreated,
    unlockedBadgeIds: Array.from(currentUnlocked),
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export async function recordDeloadRecovery(
  options?: BadgeRecordOptions
): Promise<{
  newlyUnlocked: Badge[];
  stats: UserStats;
}> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();

  const totalDeloadRecoveries = (stats.totalDeloadRecoveries || 0) + 1;

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = Date.now();
      }
    }
  }

  checkAndUnlock("comeback_1", totalDeloadRecoveries >= 1);
  checkAndUnlock("comeback_3", totalDeloadRecoveries >= 3);
  checkAndUnlock("comeback_5", totalDeloadRecoveries >= 5);
  checkAndUnlock("comeback_10", totalDeloadRecoveries >= 10);

  const updatedStats: UserStats = {
    ...stats,
    totalDeloadRecoveries,
    unlockedBadgeIds: Array.from(currentUnlocked),
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export async function recordExerciseSearch(
  bodyPart?: string,
  options?: BadgeRecordOptions
): Promise<{ newlyUnlocked: Badge[]; stats: UserStats }> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();

  const totalSearches = (stats.totalSearches || 0) + 1;
  const exploredSet = new Set(stats.exploredBodyParts || []);
  if (bodyPart && bodyPart !== "all") {
    exploredSet.add(bodyPart);
  }
  const exploredBodyParts = Array.from(exploredSet);

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = Date.now();
      }
    }
  }

  checkAndUnlock("curious_explorer", totalSearches >= 1 || exploredBodyParts.length >= 1);
  checkAndUnlock("anatomical_master", exploredBodyParts.length >= 5);

  const updatedStats: UserStats = {
    ...stats,
    totalSearches,
    exploredBodyParts,
    unlockedBadgeIds: Array.from(currentUnlocked),
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export async function recordExerciseInspection(
  exerciseId: string,
  bodyParts?: string[],
  options?: BadgeRecordOptions
): Promise<{ newlyUnlocked: Badge[]; stats: UserStats }> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();

  const inspectedSet = new Set(stats.inspectedExerciseIds || []);
  inspectedSet.add(exerciseId);
  const inspectedExerciseIds = Array.from(inspectedSet);

  const exploredSet = new Set(stats.exploredBodyParts || []);
  if (bodyParts) {
    bodyParts.forEach((bp) => exploredSet.add(bp));
  }
  const exploredBodyParts = Array.from(exploredSet);

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = Date.now();
      }
    }
  }

  checkAndUnlock("curious_explorer", exploredBodyParts.length >= 1 || inspectedExerciseIds.length >= 1);
  checkAndUnlock("anatomical_master", exploredBodyParts.length >= 5);
  checkAndUnlock("movement_scholar", inspectedExerciseIds.length >= 10);

  const updatedStats: UserStats = {
    ...stats,
    exploredBodyParts,
    inspectedExerciseIds,
    unlockedBadgeIds: Array.from(currentUnlocked),
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export async function recordShare(
  activityType?: string | null,
  options?: BadgeRecordOptions
): Promise<{ newlyUnlocked: Badge[]; stats: UserStats }> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();

  const totalShares = (stats.totalShares || 0) + 1;
  let sharedViaSms = stats.sharedViaSms;
  let sharedViaEmailOrLink = stats.sharedViaEmailOrLink;

  const act = (activityType || "").toLowerCase();
  if (
    act.includes("message") ||
    act.includes("sms") ||
    act.includes("whatsapp") ||
    act.includes("telegram") ||
    act.includes("signal")
  ) {
    sharedViaSms = true;
  }
  if (
    act.includes("mail") ||
    act.includes("airdrop") ||
    act.includes("copy") ||
    act.includes("pasteboard")
  ) {
    sharedViaEmailOrLink = true;
  }

  const currentUnlocked = new Set(stats.unlockedBadgeIds || []);
  const newlyUnlocked: Badge[] = [];

  function checkAndUnlock(badgeId: string, condition: boolean) {
    if (condition && !currentUnlocked.has(badgeId)) {
      currentUnlocked.add(badgeId);
      const badgeDef = BADGE_CATALOG.find((b) => b.id === badgeId);
      if (badgeDef) {
        newlyUnlocked.push(badgeDef);
        timestamps[badgeId] = Date.now();
      }
    }
  }

  checkAndUnlock("megaphone_maestro", totalShares >= 1);
  checkAndUnlock("squad_recruiter", sharedViaSms);
  checkAndUnlock("chain_letter_of_gains", sharedViaEmailOrLink);
  checkAndUnlock("hype_machine", totalShares >= 5);
  checkAndUnlock("sweat_influencer", totalShares >= 10);
  checkAndUnlock("chief_fitness_officer", totalShares >= 25);
  checkAndUnlock("viral_phenomenon", totalShares >= 50);
  checkAndUnlock("cult_leader_of_cardio", totalShares >= 100);
  checkAndUnlock("galactic_ambassador", totalShares >= 1000);

  const updatedStats: UserStats = {
    ...stats,
    totalShares,
    sharedViaSms,
    sharedViaEmailOrLink,
    unlockedBadgeIds: Array.from(currentUnlocked),
  };

  await saveUserStats(updatedStats);
  if (newlyUnlocked.length > 0) {
    await saveBadgeTimestamps(timestamps);
    logUnlockedBadges(newlyUnlocked);
    emitBadgeUnlocks(newlyUnlocked, options);
  }

  return { newlyUnlocked, stats: updatedStats };
}

export async function getAllBadgesWithStatus(): Promise<Badge[]> {
  const stats = await getUserStats();
  const timestamps = await getBadgeTimestamps();
  const unlockedSet = new Set(stats.unlockedBadgeIds || []);

  return BADGE_CATALOG.map((badge) => ({
    ...badge,
    unlockedAt: unlockedSet.has(badge.id) ? timestamps[badge.id] || Date.now() : undefined,
  }));
}
