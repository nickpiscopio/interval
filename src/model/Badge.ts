export type BadgeShape =
  | "shield"
  | "hexagon"
  | "diamond"
  | "starburst"
  | "pentagon"
  | "octagon"
  | "crest";

export type BadgeTier = "bronze" | "silver" | "gold" | "mythic";

export interface Badge {
  id: string;
  name: string;
  emoji: string;
  iconName: string;
  tagline: string;
  description: string;
  category:
    | "streak"
    | "volume"
    | "feat"
    | "timing"
    | "sharing"
    | "discovery"
    | "corrective"
    | "variety"
    | "lifting"
    | "comeback"
    | "routine";
  gradientColors: [string, string];
  medalShape: BadgeShape;
  medalTier: BadgeTier;
  emblem: string;
  tierLabel?: string;
  unlockedAt?: number;
}

export interface UserStats {
  currentStreak: number;
  longestStreak: number;
  lastWorkoutDate: string; // YYYY-MM-DD
  lastWorkoutDayOfWeek: number; // 0 = Sun, 6 = Sat
  workedOutSaturday: boolean;
  workedOutSunday: boolean;
  totalWorkouts: number;
  totalSeconds: number;
  totalIntervals: number;
  totalShares: number;
  sharedViaSms: boolean;
  sharedViaEmailOrLink: boolean;
  importedSharedWorkouts: number;
  totalCorrectiveWorkouts: number;
  totalCorrectiveIntervals: number;
  totalSearches: number;
  exploredBodyParts: string[];
  inspectedExerciseIds: string[];
  completedTimerIds: string[];
  unlockedBadgeIds: string[];
  lastWorkoutCompletionTimestamp?: number;
  consecutiveQuickRepeatCount?: number;
  todayDate?: string;
  todaySpacedWorkoutTimestamps?: number[];
  lastTwoADayDate?: string;
  consecutiveTwoADayDays?: number;
  lastThreeADayDate?: string;
  consecutiveThreeADayDays?: number;
  totalLiftingWorkouts?: number;
  totalDeloadRecoveries?: number;
  totalRoutinesCreated?: number;
  routineCycleProgress?: Record<string, string[]>;
  routineCyclesCompletedById?: Record<string, number>;
  totalRoutineCyclesCompleted?: number;
  lastRoutineWorkoutWeekStart?: string;
  consecutiveRoutineWeeks?: number;
  longestRoutineWeeks?: number;
}
