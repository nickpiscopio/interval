import {
  LiftingSessionLog,
  LoggedLiftingExercise,
  calculateSessionVolumeLbs,
} from "../model/LiftingWorkout";
import { BodyFatLog } from "../services/bodyFatService";
import {
  BodyWeightLog,
  formatLocalDateKey,
  parseDateKeyToTimestamp,
} from "../services/bodyWeightService";
import { WeightUnit, fromCanonicalLbs } from "./weightUnits";

export type AnalyticsTimeRange = "1M" | "3M" | "6M" | "1Y" | "ALL";

export const ANALYTICS_TIME_RANGES: AnalyticsTimeRange[] = [
  "1M",
  "3M",
  "6M",
  "1Y",
  "ALL",
];

export interface ChartDataPoint {
  id: string;
  timestamp: number;
  dateKey: string;
  label: string;
  value: number;
}

export interface ExerciseProgressionPoint extends ChartDataPoint {
  maxWeight: number;
  dailyEst1RM: number | null;
  rollingAvgEst1RM: number | null;
}

export interface LoggedExerciseOption {
  key: string;
  name: string;
  exerciseId?: string;
  sessionCount: number;
  lastPerformedAt: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const RANGE_DAYS: Record<Exclude<AnalyticsTimeRange, "ALL">, number> = {
  "1M": 30,
  "3M": 90,
  "6M": 180,
  "1Y": 365,
};

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function getTimeRangeCutoffTimestamp(
  range: AnalyticsTimeRange,
  now: number = Date.now()
): number | null {
  if (range === "ALL") {
    return null;
  }
  return now - RANGE_DAYS[range] * DAY_MS;
}

export function filterByTimeRange<T extends { timestamp: number }>(
  items: T[],
  range: AnalyticsTimeRange,
  now: number = Date.now()
): T[] {
  const cutoff = getTimeRangeCutoffTimestamp(range, now);
  if (cutoff === null) {
    return items;
  }
  return items.filter((item) => item.timestamp >= cutoff);
}

export function formatShortDateLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${month}/${day}`;
}

export function getExerciseAnalyticsKey(
  exercise: Pick<LoggedLiftingExercise, "exerciseId" | "name">
): string {
  if (exercise.exerciseId && exercise.exerciseId.trim().length > 0) {
    return `id:${exercise.exerciseId.trim()}`;
  }
  return `name:${exercise.name.trim().toLowerCase()}`;
}

export function aggregateTotalVolumeSeries(
  sessions: LiftingSessionLog[],
  unit: WeightUnit,
  range: AnalyticsTimeRange,
  now: number = Date.now()
): ChartDataPoint[] {
  const cutoff = getTimeRangeCutoffTimestamp(range, now);
  const byDate = new Map<string, { timestamp: number; totalLbs: number }>();

  for (const session of sessions) {
    if (!Number.isFinite(session.completedAt)) continue;
    if (cutoff !== null && session.completedAt < cutoff) continue;

    const sessionVolumeLbs =
      typeof session.totalVolumeLbs === "number" &&
      Number.isFinite(session.totalVolumeLbs) &&
      session.totalVolumeLbs > 0
        ? session.totalVolumeLbs
        : calculateSessionVolumeLbs(session.exercises ?? []);

    if (sessionVolumeLbs <= 0) continue;

    const dateKey = formatLocalDateKey(new Date(session.completedAt));
    const existing = byDate.get(dateKey);
    if (existing) {
      existing.totalLbs += sessionVolumeLbs;
      existing.timestamp = Math.max(existing.timestamp, session.completedAt);
    } else {
      byDate.set(dateKey, {
        timestamp: session.completedAt,
        totalLbs: sessionVolumeLbs,
      });
    }
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([dateKey, entry]) => ({
      id: `vol_${dateKey}`,
      dateKey,
      timestamp: entry.timestamp,
      label: formatShortDateLabel(entry.timestamp),
      value: roundToOneDecimal(fromCanonicalLbs(entry.totalLbs, unit)),
    }));
}

export function getLoggedExerciseOptions(
  sessions: LiftingSessionLog[]
): LoggedExerciseOption[] {
  const optionMap = new Map<string, LoggedExerciseOption>();

  for (const session of sessions) {
    if (!Array.isArray(session.exercises)) continue;
    const seenInSession = new Set<string>();

    for (const exercise of session.exercises) {
      const hasCompletedWeight = exercise.sets?.some(
        (set) =>
          set.completed !== false &&
          set.resistanceType !== "band" &&
          Number.isFinite(set.weightLbs) &&
          set.weightLbs > 0
      );
      if (!hasCompletedWeight) continue;

      const key = getExerciseAnalyticsKey(exercise);
      const existing = optionMap.get(key);
      if (existing) {
        if (!seenInSession.has(key)) {
          existing.sessionCount += 1;
          seenInSession.add(key);
        }
        if (session.completedAt >= existing.lastPerformedAt) {
          existing.lastPerformedAt = session.completedAt;
          if (exercise.name.trim()) {
            existing.name = exercise.name.trim();
          }
        }
      } else {
        seenInSession.add(key);
        optionMap.set(key, {
          key,
          name: exercise.name.trim() || key,
          exerciseId: exercise.exerciseId,
          sessionCount: 1,
          lastPerformedAt: session.completedAt,
        });
      }
    }
  }

  return Array.from(optionMap.values()).sort((a, b) => {
    if (b.lastPerformedAt !== a.lastPerformedAt) {
      return b.lastPerformedAt - a.lastPerformedAt;
    }
    return a.name.localeCompare(b.name);
  });
}

const MAX_EPLEY_REPS = 15;
const EST_1RM_ROLLING_WINDOW = 3;

export function calculateEpleyEst1RM(
  weightLbs: number,
  reps: number
): number | null {
  if (
    !Number.isFinite(weightLbs) ||
    weightLbs <= 0 ||
    !Number.isFinite(reps) ||
    reps < 1 ||
    reps > MAX_EPLEY_REPS
  ) {
    return null;
  }
  if (reps === 1) {
    return weightLbs;
  }
  return weightLbs * (1 + reps / 30);
}

export function aggregateExerciseProgressionSeries(
  sessions: LiftingSessionLog[],
  exerciseKey: string,
  unit: WeightUnit,
  range: AnalyticsTimeRange,
  now: number = Date.now()
): ExerciseProgressionPoint[] {
  if (!exerciseKey) return [];
  const cutoff = getTimeRangeCutoffTimestamp(range, now);
  const byDate = new Map<
    string,
    { timestamp: number; maxWeightLbs: number; dailyEst1RMLbs: number | null }
  >();

  for (const session of sessions) {
    if (!Number.isFinite(session.completedAt)) continue;
    if (cutoff !== null && session.completedAt < cutoff) continue;

    let sessionMaxLbs = 0;
    let sessionEst1RMLbs: number | null = null;
    for (const exercise of session.exercises ?? []) {
      if (getExerciseAnalyticsKey(exercise) !== exerciseKey) continue;
      for (const set of exercise.sets ?? []) {
        if (set.completed === false || set.resistanceType === "band") continue;
        if (Number.isFinite(set.weightLbs) && set.weightLbs > sessionMaxLbs) {
          sessionMaxLbs = set.weightLbs;
        }
        const setEst1RM = calculateEpleyEst1RM(set.weightLbs, set.reps);
        if (
          setEst1RM !== null &&
          (sessionEst1RMLbs === null || setEst1RM > sessionEst1RMLbs)
        ) {
          sessionEst1RMLbs = setEst1RM;
        }
      }
    }

    if (sessionMaxLbs <= 0) continue;

    const dateKey = formatLocalDateKey(new Date(session.completedAt));
    const existing = byDate.get(dateKey);
    if (existing) {
      existing.maxWeightLbs = Math.max(existing.maxWeightLbs, sessionMaxLbs);
      if (sessionEst1RMLbs !== null) {
        existing.dailyEst1RMLbs =
          existing.dailyEst1RMLbs === null
            ? sessionEst1RMLbs
            : Math.max(existing.dailyEst1RMLbs, sessionEst1RMLbs);
      }
      existing.timestamp = Math.max(existing.timestamp, session.completedAt);
    } else {
      byDate.set(dateKey, {
        timestamp: session.completedAt,
        maxWeightLbs: sessionMaxLbs,
        dailyEst1RMLbs: sessionEst1RMLbs,
      });
    }
  }

  const sortedEntries = Array.from(byDate.entries()).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );

  const rollingWindow: number[] = [];

  return sortedEntries.map(([dateKey, entry]) => {
    let rollingAvgEst1RMLbs: number | null = null;
    if (entry.dailyEst1RMLbs !== null) {
      rollingWindow.push(entry.dailyEst1RMLbs);
      if (rollingWindow.length > EST_1RM_ROLLING_WINDOW) {
        rollingWindow.shift();
      }
      const sum = rollingWindow.reduce((acc, v) => acc + v, 0);
      rollingAvgEst1RMLbs = sum / rollingWindow.length;
    }

    const maxWeight = roundToOneDecimal(
      fromCanonicalLbs(entry.maxWeightLbs, unit)
    );
    const dailyEst1RM =
      entry.dailyEst1RMLbs !== null
        ? roundToOneDecimal(fromCanonicalLbs(entry.dailyEst1RMLbs, unit))
        : null;
    const rollingAvgEst1RM =
      rollingAvgEst1RMLbs !== null
        ? roundToOneDecimal(fromCanonicalLbs(rollingAvgEst1RMLbs, unit))
        : null;

    return {
      id: `ex_${exerciseKey}_${dateKey}`,
      dateKey,
      timestamp: entry.timestamp,
      label: formatShortDateLabel(entry.timestamp),
      value: maxWeight,
      maxWeight,
      dailyEst1RM,
      rollingAvgEst1RM,
    };
  });
}

export function aggregateBodyWeightSeries(
  logs: BodyWeightLog[],
  unit: WeightUnit,
  range: AnalyticsTimeRange,
  now: number = Date.now()
): ChartDataPoint[] {
  const withTimestamp = logs.map((log) => ({
    ...log,
    timestamp:
      Number.isFinite(log.timestamp) && log.timestamp > 0
        ? log.timestamp
        : parseDateKeyToTimestamp(log.date),
  }));

  const filtered = filterByTimeRange(withTimestamp, range, now);

  return [...filtered]
    .sort((a, b) => {
      if (a.date !== b.date) {
        return a.date < b.date ? -1 : 1;
      }
      return a.timestamp - b.timestamp;
    })
    .map((log) => ({
      id: log.id,
      dateKey: log.date,
      timestamp: log.timestamp,
      label: formatShortDateLabel(log.timestamp),
      value: roundToOneDecimal(fromCanonicalLbs(log.weightLbs, unit)),
    }));
}

export function aggregateBodyFatSeries(
  logs: BodyFatLog[],
  range: AnalyticsTimeRange,
  now: number = Date.now()
): ChartDataPoint[] {
  const withTimestamp = logs.map((log) => ({
    ...log,
    timestamp:
      Number.isFinite(log.timestamp) && log.timestamp > 0
        ? log.timestamp
        : parseDateKeyToTimestamp(log.date),
  }));

  const filtered = filterByTimeRange(withTimestamp, range, now);

  return [...filtered]
    .sort((a, b) => {
      if (a.date !== b.date) {
        return a.date < b.date ? -1 : 1;
      }
      return a.timestamp - b.timestamp;
    })
    .map((log) => ({
      id: log.id,
      dateKey: log.date,
      timestamp: log.timestamp,
      label: formatShortDateLabel(log.timestamp),
      value: roundToOneDecimal(log.bodyFatPercent),
    }));
}
