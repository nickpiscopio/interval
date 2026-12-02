export type WeightUnit = "lbs" | "kg";

/** Exact international avoirdupois pound definition: 1 lb = 0.45359237 kg. */
export const KG_PER_LB = 0.45359237;
export const LBS_PER_KG = 1 / KG_PER_LB;

export const PLATE_INCREMENT_LBS = 5;
export const PLATE_INCREMENT_KG = 2.5;

const FLOAT_EPSILON = 1e-9;

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

export function lbsToKg(lbs: number): number {
  if (!Number.isFinite(lbs)) return 0;
  return normalizeZero(lbs * KG_PER_LB);
}

export function kgToLbs(kg: number): number {
  if (!Number.isFinite(kg)) return 0;
  return normalizeZero(kg / KG_PER_LB);
}

export function fromCanonicalLbs(weightLbs: number, unit: WeightUnit): number {
  if (!Number.isFinite(weightLbs)) return 0;
  return unit === "kg" ? lbsToKg(weightLbs) : normalizeZero(weightLbs);
}

export function toCanonicalLbs(displayWeight: number, unit: WeightUnit): number {
  if (!Number.isFinite(displayWeight)) return 0;
  return unit === "kg" ? kgToLbs(displayWeight) : normalizeZero(displayWeight);
}

export function getPlateIncrement(unit: WeightUnit): number {
  return unit === "kg" ? PLATE_INCREMENT_KG : PLATE_INCREMENT_LBS;
}

/**
 * Floors a display weight to the nearest gym plate increment (5 lbs or 2.5 kg),
 * clamped at >= 0, with a tiny epsilon guard against IEEE 754 drift.
 */
export function roundDownToPlateIncrement(
  weight: number,
  unit: WeightUnit
): number {
  if (!Number.isFinite(weight) || weight <= 0) {
    return 0;
  }
  const increment = getPlateIncrement(unit);
  const steps = Math.floor((weight + FLOAT_EPSILON) / increment);
  const rounded = steps * increment;
  return normalizeZero(Math.max(0, Math.round(rounded * 100) / 100));
}

/**
 * Applies a percentage multiplier (e.g. 0.9 for a 10% deload) in the user's
 * active display unit, floors to the plate increment (5 lbs / 2.5 kg),
 * clamps at >= 0, and returns the resulting weight in canonical lbs.
 */
export function applyPercentageAndRoundDownLbs(
  canonicalLbs: number,
  multiplier: number,
  unit: WeightUnit
): number {
  if (
    !Number.isFinite(canonicalLbs) ||
    !Number.isFinite(multiplier) ||
    canonicalLbs <= 0 ||
    multiplier <= 0
  ) {
    return 0;
  }
  const displayWeight = fromCanonicalLbs(canonicalLbs, unit);
  const scaled = displayWeight * multiplier;
  const floored = roundDownToPlateIncrement(scaled, unit);
  return toCanonicalLbs(floored, unit);
}

/**
 * Formats a canonical lbs value into the requested display unit string,
 * trimming trailing fractional zeros (e.g. "135", "62.5").
 */
export function formatWeightValue(
  weightLbs: number,
  unit: WeightUnit,
  decimals = 1
): string {
  const displayValue = fromCanonicalLbs(weightLbs, unit);
  const factor = Math.pow(10, decimals);
  const rounded = normalizeZero(Math.round(displayValue * factor) / factor);
  if (decimals <= 0 || Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(decimals).replace(/\.?0+$/, "");
}

export function formatWeight(
  weightLbs: number,
  unit: WeightUnit,
  decimals = 1
): string {
  return `${formatWeightValue(weightLbs, unit, decimals)} ${unit}`;
}
