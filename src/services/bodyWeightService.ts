import AsyncStorage from "@react-native-async-storage/async-storage";
import { recordNonFatalError } from "./crashlyticsService";

export const BODY_WEIGHT_LOGS_STORAGE_KEY = "@interval_body_weight_logs";

export interface BodyWeightLog {
  id: string;
  /** Local calendar date in YYYY-MM-DD format. */
  date: string;
  /** Millisecond timestamp corresponding to the entry's date (local noon). */
  timestamp: number;
  /** Body weight stored canonically in lbs. */
  weightLbs: number;
}

export interface AddBodyWeightLogInput {
  date: string;
  weightLbs: number;
  timestamp?: number;
}

export interface UpdateBodyWeightLogInput {
  date?: string;
  weightLbs?: number;
}

let bodyWeightIdCounter = 0;

function generateBodyWeightId(): string {
  bodyWeightIdCounter += 1;
  return `bw_${Date.now()}_${bodyWeightIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidDateKey(dateKey: string): boolean {
  if (typeof dateKey !== "string") return false;
  const match = DATE_KEY_PATTERN.exec(dateKey.trim());
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const constructed = new Date(year, month - 1, day, 12, 0, 0, 0);
  return (
    constructed.getFullYear() === year &&
    constructed.getMonth() === month - 1 &&
    constructed.getDate() === day
  );
}

export function parseDateKeyToTimestamp(dateKey: string): number {
  const match = DATE_KEY_PATTERN.exec(dateKey.trim());
  if (!match) {
    return NaN;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(year, month - 1, day, 12, 0, 0, 0).getTime();
}

function sortLogsChronologically(logs: BodyWeightLog[]): BodyWeightLog[] {
  return [...logs].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    return a.timestamp - b.timestamp;
  });
}

function normalizeBodyWeightLog(raw: unknown): BodyWeightLog | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Partial<BodyWeightLog>;
  if (
    typeof entry.id !== "string" ||
    !entry.id ||
    typeof entry.date !== "string" ||
    !isValidDateKey(entry.date) ||
    typeof entry.weightLbs !== "number" ||
    !Number.isFinite(entry.weightLbs) ||
    entry.weightLbs <= 0
  ) {
    return null;
  }

  const timestamp =
    typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp)
      ? entry.timestamp
      : parseDateKeyToTimestamp(entry.date);

  return {
    id: entry.id,
    date: entry.date.trim(),
    timestamp,
    weightLbs: Math.round(entry.weightLbs * 100) / 100,
  };
}

async function saveBodyWeightLogs(logs: BodyWeightLog[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      BODY_WEIGHT_LOGS_STORAGE_KEY,
      JSON.stringify(sortLogsChronologically(logs))
    );
  } catch (e) {
    recordNonFatalError(e, "storage.saveBodyWeightLogs");
    throw e;
  }
}

export async function getBodyWeightLogs(): Promise<BodyWeightLog[]> {
  try {
    const raw = await AsyncStorage.getItem(BODY_WEIGHT_LOGS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const normalized = parsed
      .map(normalizeBodyWeightLog)
      .filter((item): item is BodyWeightLog => item !== null);
    return sortLogsChronologically(normalized);
  } catch (e) {
    recordNonFatalError(e, "storage.getBodyWeightLogs");
    return [];
  }
}

export async function addBodyWeightLog(
  input: AddBodyWeightLogInput
): Promise<BodyWeightLog> {
  const date = input.date.trim();
  if (!isValidDateKey(date)) {
    throw new Error(`Invalid body weight date: ${input.date}`);
  }
  if (!Number.isFinite(input.weightLbs) || input.weightLbs <= 0) {
    throw new Error(`Invalid body weight: ${input.weightLbs}`);
  }

  const entry: BodyWeightLog = {
    id: generateBodyWeightId(),
    date,
    timestamp:
      typeof input.timestamp === "number" && Number.isFinite(input.timestamp)
        ? input.timestamp
        : parseDateKeyToTimestamp(date),
    weightLbs: Math.round(input.weightLbs * 100) / 100,
  };

  const existing = await getBodyWeightLogs();
  await saveBodyWeightLogs([...existing, entry]);
  return entry;
}

export async function updateBodyWeightLog(
  id: string,
  updates: UpdateBodyWeightLogInput
): Promise<BodyWeightLog | undefined> {
  const existing = await getBodyWeightLogs();
  const idx = existing.findIndex((item) => item.id === id);
  if (idx < 0) {
    return undefined;
  }

  const current = existing[idx];
  const nextDate = updates.date !== undefined ? updates.date.trim() : current.date;
  if (!isValidDateKey(nextDate)) {
    throw new Error(`Invalid body weight date: ${updates.date}`);
  }

  const nextWeight =
    updates.weightLbs !== undefined ? updates.weightLbs : current.weightLbs;
  if (!Number.isFinite(nextWeight) || nextWeight <= 0) {
    throw new Error(`Invalid body weight: ${updates.weightLbs}`);
  }

  const updatedEntry: BodyWeightLog = {
    ...current,
    date: nextDate,
    timestamp:
      nextDate !== current.date
        ? parseDateKeyToTimestamp(nextDate)
        : current.timestamp,
    weightLbs: Math.round(nextWeight * 100) / 100,
  };

  const nextLogs = existing.map((item, i) => (i === idx ? updatedEntry : item));
  await saveBodyWeightLogs(nextLogs);
  return updatedEntry;
}

export async function deleteBodyWeightLog(id: string): Promise<BodyWeightLog[]> {
  const existing = await getBodyWeightLogs();
  const remaining = existing.filter((item) => item.id !== id);
  await saveBodyWeightLogs(remaining);
  return remaining;
}
