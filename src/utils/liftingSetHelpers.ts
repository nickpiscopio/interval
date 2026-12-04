import {
  BandColor,
  DEFAULT_BAND_COLOR,
  LiftingExercise,
  LiftingSet,
  SetResistanceType,
  generateLiftingId,
  isValidBandColor,
  normalizeBandColors,
} from "../model/LiftingWorkout";
import { formatWeightValue, toCanonicalLbs, WeightUnit } from "./weightUnits";

export interface EditableLiftingSet {
  id: string;
  resistanceType: SetResistanceType;
  weightText: string;
  bandColors: BandColor[];
  repsText: string;
}

export function parseWeightInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function parseRepsInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, "");
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function createDefaultEditableSet(
  bandColors: BandColor[] = [DEFAULT_BAND_COLOR]
): EditableLiftingSet {
  return {
    id: generateLiftingId("set"),
    resistanceType: "weight",
    weightText: "",
    bandColors: normalizeBandColors(bandColors),
    repsText: "10",
  };
}

export function exerciseSetsToEditableSets(
  exercise: LiftingExercise,
  unit: WeightUnit
): EditableLiftingSet[] {
  const legacyUsedBand = Boolean(exercise.usedBand);
  const legacyBandColor: BandColor = isValidBandColor(exercise.bandColor)
    ? exercise.bandColor
    : DEFAULT_BAND_COLOR;

  if (exercise.sets.length === 0) {
    return [createDefaultEditableSet([legacyBandColor])];
  }

  return exercise.sets.map((s) => {
    const resistanceType: SetResistanceType =
      s.resistanceType === "band" || s.resistanceType === "weight"
        ? s.resistanceType
        : legacyUsedBand && s.weightLbs === 0
          ? "band"
          : "weight";
    const fallbackColor = isValidBandColor(s.bandColor)
      ? s.bandColor
      : legacyBandColor;
    const bandColors = normalizeBandColors(s.bandColors, fallbackColor);
    return {
      id: s.id,
      resistanceType,
      weightText:
        resistanceType === "weight" && s.weightLbs > 0
          ? formatWeightValue(s.weightLbs, unit, 1)
          : "",
      bandColors,
      repsText: s.reps > 0 ? String(s.reps) : "",
    };
  });
}

export function appendEditableSet(
  sets: EditableLiftingSet[]
): EditableLiftingSet[] {
  const lastSet = sets[sets.length - 1];
  const resistanceType: SetResistanceType = lastSet?.resistanceType ?? "weight";
  return [
    ...sets,
    {
      id: generateLiftingId("set"),
      resistanceType,
      weightText: resistanceType === "band" ? "" : (lastSet?.weightText ?? ""),
      bandColors: normalizeBandColors(lastSet?.bandColors),
      repsText: lastSet?.repsText ?? "10",
    },
  ];
}

export function removeEditableSet(
  sets: EditableLiftingSet[],
  setIndex: number
): EditableLiftingSet[] {
  if (sets.length <= 1) return sets;
  return sets.filter((_, idx) => idx !== setIndex);
}

export function updateEditableSetField(
  sets: EditableLiftingSet[],
  setIndex: number,
  field: "weightText" | "repsText",
  value: string
): EditableLiftingSet[] {
  return sets.map((s, idx) => (idx === setIndex ? { ...s, [field]: value } : s));
}

export function toggleEditableSetResistanceType(
  sets: EditableLiftingSet[],
  setIndex: number
): EditableLiftingSet[] {
  return sets.map((s, idx) => {
    if (idx !== setIndex) return s;
    const nextType: SetResistanceType =
      s.resistanceType === "band" ? "weight" : "band";
    return {
      ...s,
      resistanceType: nextType,
      weightText: s.weightText,
      bandColors: normalizeBandColors(s.bandColors),
    };
  });
}

export function toggleEditableSetBandColor(
  sets: EditableLiftingSet[],
  setIndex: number,
  color: BandColor
): EditableLiftingSet[] {
  return sets.map((s, idx) => {
    if (idx !== setIndex) return s;
    const current = normalizeBandColors(s.bandColors);
    if (current.includes(color)) {
      if (current.length <= 1) {
        return { ...s, bandColors: current };
      }
      return {
        ...s,
        bandColors: current.filter((c) => c !== color),
      };
    }
    return {
      ...s,
      bandColors: normalizeBandColors([...current, color]),
    };
  });
}

export function serializeEditableSet(
  set: EditableLiftingSet,
  unit: WeightUnit
): LiftingSet {
  const reps = parseRepsInput(set.repsText);
  if (set.resistanceType === "band") {
    const normalizedBands = normalizeBandColors(set.bandColors);
    return {
      id: set.id,
      weightLbs: 0,
      reps,
      resistanceType: "band",
      bandColor: normalizedBands[0],
      bandColors: normalizedBands,
    };
  }
  return {
    id: set.id,
    weightLbs: toCanonicalLbs(parseWeightInput(set.weightText), unit),
    reps,
    resistanceType: "weight",
  };
}

export function serializeEditableSets(
  sets: EditableLiftingSet[],
  unit: WeightUnit
): LiftingSet[] {
  return sets.map((set) => serializeEditableSet(set, unit));
}
