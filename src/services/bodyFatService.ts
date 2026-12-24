import AsyncStorage from "@react-native-async-storage/async-storage";
import { WeightUnit } from "../utils/weightUnits";
import {
  isValidDateKey,
  parseDateKeyToTimestamp,
  parseDisplayDateToDateKey,
} from "./bodyWeightService";
import { recordNonFatalError } from "./crashlyticsService";

export const BODY_FAT_LOGS_STORAGE_KEY = "@interval_body_fat_logs";

export const CM_PER_INCH = 2.54;
const MIN_BODY_FAT_PERCENT = 1;
const MAX_BODY_FAT_PERCENT = 75;

export type BodyFatSex = "male" | "female";

export interface BodyFatLog {
  id: string;
  /** Local calendar date in YYYY-MM-DD format. */
  date: string;
  /** Millisecond timestamp corresponding to the entry's date (local noon). */
  timestamp: number;
  /** Biological sex used for the U.S. Navy equation. */
  sex: BodyFatSex;
  /** Height stored canonically in centimeters. */
  heightCm: number;
  /** Neck circumference stored canonically in centimeters. */
  neckCm: number;
  /** Waist circumference stored canonically in centimeters. */
  waistCm: number;
  /** Hip circumference stored canonically in centimeters (female only). */
  hipCm?: number;
  /** Computed U.S. Navy body fat percentage rounded to 1 decimal place. */
  bodyFatPercent: number;
}

export interface NavyBodyFatInput {
  sex: BodyFatSex;
  heightCm: number;
  neckCm: number;
  waistCm: number;
  hipCm?: number;
}

export type BodyFatValidationErrorCode =
  | "invalid_height"
  | "invalid_neck"
  | "invalid_waist"
  | "invalid_hip"
  | "waist_must_exceed_neck"
  | "waist_hip_must_exceed_neck"
  | "out_of_range";

export type BodyFatCalculationResult =
  | { ok: true; bodyFatPercent: number }
  | { ok: false; error: BodyFatValidationErrorCode };

export interface AddBodyFatLogInput extends NavyBodyFatInput {
  date: string;
  timestamp?: number;
}

export interface UpdateBodyFatLogInput {
  date?: string;
  sex?: BodyFatSex;
  heightCm?: number;
  neckCm?: number;
  waistCm?: number;
  hipCm?: number;
}

let bodyFatIdCounter = 0;

function generateBodyFatId(): string {
  bodyFatIdCounter += 1;
  return `bf_${Date.now()}_${bodyFatIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeToCanonicalDateKey(input: string): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (isValidDateKey(trimmed)) {
    return trimmed;
  }
  return parseDisplayDateToDateKey(trimmed);
}

/**
 * Computes body fat percentage using the U.S. Navy Circumference Method
 * with canonical centimeter inputs.
 */
export function calculateNavyBodyFat(
  input: NavyBodyFatInput
): BodyFatCalculationResult {
  const { sex, heightCm, neckCm, waistCm, hipCm } = input;

  if (!Number.isFinite(heightCm) || heightCm <= 0) {
    return { ok: false, error: "invalid_height" };
  }
  if (!Number.isFinite(neckCm) || neckCm <= 0) {
    return { ok: false, error: "invalid_neck" };
  }
  if (!Number.isFinite(waistCm) || waistCm <= 0) {
    return { ok: false, error: "invalid_waist" };
  }

  let denominator: number;
  if (sex === "female") {
    if (typeof hipCm !== "number" || !Number.isFinite(hipCm) || hipCm <= 0) {
      return { ok: false, error: "invalid_hip" };
    }
    const diff = waistCm + hipCm - neckCm;
    if (diff <= 0) {
      return { ok: false, error: "waist_hip_must_exceed_neck" };
    }
    denominator =
      1.29579 -
      0.35004 * Math.log10(diff) +
      0.221 * Math.log10(heightCm);
  } else {
    const diff = waistCm - neckCm;
    if (diff <= 0) {
      return { ok: false, error: "waist_must_exceed_neck" };
    }
    denominator =
      1.0324 -
      0.19077 * Math.log10(diff) +
      0.15456 * Math.log10(heightCm);
  }

  if (!Number.isFinite(denominator) || denominator <= 0) {
    return { ok: false, error: "out_of_range" };
  }

  const rawPercent = 495 / denominator - 450;
  if (
    !Number.isFinite(rawPercent) ||
    rawPercent < MIN_BODY_FAT_PERCENT ||
    rawPercent > MAX_BODY_FAT_PERCENT
  ) {
    return { ok: false, error: "out_of_range" };
  }

  return {
    ok: true,
    bodyFatPercent: roundOneDecimal(rawPercent),
  };
}

export function inchesToCm(inches: number): number {
  return roundTwoDecimals(inches * CM_PER_INCH);
}

export function cmToInches(cm: number): number {
  return cm / CM_PER_INCH;
}

export function feetAndInchesToCm(feet: number, inches: number): number {
  return roundTwoDecimals((feet * 12 + inches) * CM_PER_INCH);
}

export function cmToFeetAndInches(cm: number): { feet: number; inches: number } {
  const totalInches = cm / CM_PER_INCH;
  let feet = Math.floor(totalInches / 12);
  let inches = roundOneDecimal(totalInches - feet * 12);
  if (inches >= 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function formatMeasurementValue(
  cm: number,
  weightUnit: WeightUnit,
  decimals = 1
): string {
  const raw = weightUnit === "lbs" ? cmToInches(cm) : cm;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(raw * factor) / factor;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(decimals);
}

export function formatHeightDisplay(
  heightCm: number,
  weightUnit: WeightUnit
): string {
  if (weightUnit === "lbs") {
    const { feet, inches } = cmToFeetAndInches(heightCm);
    const inchesText = Number.isInteger(inches)
      ? String(inches)
      : inches.toFixed(1);
    return `${feet}'${inchesText}"`;
  }
  const rounded = roundOneDecimal(heightCm);
  const cmText = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${cmText} cm`;
}

export function formatBodyFatPercent(percent: number): string {
  return `${percent.toFixed(1)}%`;
}

function sortLogsChronologically(logs: BodyFatLog[]): BodyFatLog[] {
  return [...logs].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    return a.timestamp - b.timestamp;
  });
}

function normalizeBodyFatLog(raw: unknown): BodyFatLog | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Partial<BodyFatLog>;
  if (
    typeof entry.id !== "string" ||
    !entry.id ||
    typeof entry.date !== "string" ||
    !isValidDateKey(entry.date) ||
    (entry.sex !== "male" && entry.sex !== "female") ||
    typeof entry.heightCm !== "number" ||
    !Number.isFinite(entry.heightCm) ||
    entry.heightCm <= 0 ||
    typeof entry.neckCm !== "number" ||
    !Number.isFinite(entry.neckCm) ||
    entry.neckCm <= 0 ||
    typeof entry.waistCm !== "number" ||
    !Number.isFinite(entry.waistCm) ||
    entry.waistCm <= 0 ||
    typeof entry.bodyFatPercent !== "number" ||
    !Number.isFinite(entry.bodyFatPercent) ||
    entry.bodyFatPercent <= 0
  ) {
    return null;
  }

  if (
    entry.sex === "female" &&
    (typeof entry.hipCm !== "number" ||
      !Number.isFinite(entry.hipCm) ||
      entry.hipCm <= 0)
  ) {
    return null;
  }

  const timestamp =
    typeof entry.timestamp === "number" && Number.isFinite(entry.timestamp)
      ? entry.timestamp
      : parseDateKeyToTimestamp(entry.date);

  const normalized: BodyFatLog = {
    id: entry.id,
    date: entry.date.trim(),
    timestamp,
    sex: entry.sex,
    heightCm: roundTwoDecimals(entry.heightCm),
    neckCm: roundTwoDecimals(entry.neckCm),
    waistCm: roundTwoDecimals(entry.waistCm),
    bodyFatPercent: roundOneDecimal(entry.bodyFatPercent),
  };

  if (entry.sex === "female" && typeof entry.hipCm === "number") {
    normalized.hipCm = roundTwoDecimals(entry.hipCm);
  }

  return normalized;
}

async function saveBodyFatLogs(logs: BodyFatLog[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      BODY_FAT_LOGS_STORAGE_KEY,
      JSON.stringify(sortLogsChronologically(logs))
    );
  } catch (e) {
    recordNonFatalError(e, "storage.saveBodyFatLogs");
    throw e;
  }
}

export async function getBodyFatLogs(): Promise<BodyFatLog[]> {
  try {
    const raw = await AsyncStorage.getItem(BODY_FAT_LOGS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const normalized = parsed
      .map(normalizeBodyFatLog)
      .filter((item): item is BodyFatLog => item !== null);
    return sortLogsChronologically(normalized);
  } catch (e) {
    recordNonFatalError(e, "storage.getBodyFatLogs");
    return [];
  }
}

export async function addBodyFatLog(
  input: AddBodyFatLogInput
): Promise<BodyFatLog> {
  const date = normalizeToCanonicalDateKey(input.date);
  if (!date) {
    throw new Error(`Invalid body fat date: ${input.date}`);
  }

  const calc = calculateNavyBodyFat(input);
  if (!calc.ok) {
    throw new Error(`Invalid body fat measurements: ${calc.error}`);
  }

  const entry: BodyFatLog = {
    id: generateBodyFatId(),
    date,
    timestamp:
      typeof input.timestamp === "number" && Number.isFinite(input.timestamp)
        ? input.timestamp
        : parseDateKeyToTimestamp(date),
    sex: input.sex,
    heightCm: roundTwoDecimals(input.heightCm),
    neckCm: roundTwoDecimals(input.neckCm),
    waistCm: roundTwoDecimals(input.waistCm),
    ...(input.sex === "female" && typeof input.hipCm === "number"
      ? { hipCm: roundTwoDecimals(input.hipCm) }
      : {}),
    bodyFatPercent: calc.bodyFatPercent,
  };

  const existing = await getBodyFatLogs();
  await saveBodyFatLogs([...existing, entry]);
  return entry;
}

export async function updateBodyFatLog(
  id: string,
  updates: UpdateBodyFatLogInput
): Promise<BodyFatLog | undefined> {
  const existing = await getBodyFatLogs();
  const idx = existing.findIndex((item) => item.id === id);
  if (idx < 0) {
    return undefined;
  }

  const current = existing[idx];
  const nextDate =
    updates.date !== undefined
      ? normalizeToCanonicalDateKey(updates.date)
      : current.date;
  if (!nextDate) {
    throw new Error(`Invalid body fat date: ${updates.date}`);
  }

  const nextSex = updates.sex ?? current.sex;
  const nextHeightCm = updates.heightCm ?? current.heightCm;
  const nextNeckCm = updates.neckCm ?? current.neckCm;
  const nextWaistCm = updates.waistCm ?? current.waistCm;
  const nextHipCm =
    nextSex === "female" ? (updates.hipCm ?? current.hipCm) : undefined;

  const calc = calculateNavyBodyFat({
    sex: nextSex,
    heightCm: nextHeightCm,
    neckCm: nextNeckCm,
    waistCm: nextWaistCm,
    hipCm: nextHipCm,
  });
  if (!calc.ok) {
    throw new Error(`Invalid body fat measurements: ${calc.error}`);
  }

  const updatedEntry: BodyFatLog = {
    id: current.id,
    date: nextDate,
    timestamp:
      nextDate !== current.date
        ? parseDateKeyToTimestamp(nextDate)
        : current.timestamp,
    sex: nextSex,
    heightCm: roundTwoDecimals(nextHeightCm),
    neckCm: roundTwoDecimals(nextNeckCm),
    waistCm: roundTwoDecimals(nextWaistCm),
    ...(nextSex === "female" && typeof nextHipCm === "number"
      ? { hipCm: roundTwoDecimals(nextHipCm) }
      : {}),
    bodyFatPercent: calc.bodyFatPercent,
  };

  const nextLogs = existing.map((item, i) => (i === idx ? updatedEntry : item));
  await saveBodyFatLogs(nextLogs);
  return updatedEntry;
}

export async function deleteBodyFatLog(id: string): Promise<BodyFatLog[]> {
  const existing = await getBodyFatLogs();
  const remaining = existing.filter((item) => item.id !== id);
  await saveBodyFatLogs(remaining);
  return remaining;
}
