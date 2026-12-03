import {
  BandColor,
  DEFAULT_BAND_COLOR,
  LiftingExercise,
  SetResistanceType,
  generateLiftingId,
  isValidBandColor,
} from "../model/LiftingWorkout";
import { formatWeightValue, WeightUnit } from "./weightUnits";

export interface EditableLiftingSet {
  id: string;
  resistanceType: SetResistanceType;
  weightText: string;
  bandColor: BandColor;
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
  bandColor: BandColor = DEFAULT_BAND_COLOR
): EditableLiftingSet {
  return {
    id: generateLiftingId("set"),
    resistanceType: "weight",
    weightText: "",
    bandColor,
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
    return [createDefaultEditableSet(legacyBandColor)];
  }

  return exercise.sets.map((s) => {
    const resistanceType: SetResistanceType =
      s.resistanceType === "band" || s.resistanceType === "weight"
        ? s.resistanceType
        : legacyUsedBand && s.weightLbs === 0
          ? "band"
          : "weight";
    const bandColor: BandColor = isValidBandColor(s.bandColor)
      ? s.bandColor
      : legacyBandColor;
    return {
      id: s.id,
      resistanceType,
      weightText:
        resistanceType === "weight" && s.weightLbs > 0
          ? formatWeightValue(s.weightLbs, unit, 1)
          : "",
      bandColor,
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
      bandColor: lastSet?.bandColor ?? DEFAULT_BAND_COLOR,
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
      weightText: nextType === "band" ? "" : s.weightText,
      bandColor: s.bandColor || DEFAULT_BAND_COLOR,
    };
  });
}

export function selectEditableSetBandColor(
  sets: EditableLiftingSet[],
  setIndex: number,
  color: BandColor
): EditableLiftingSet[] {
  return sets.map((s, idx) =>
    idx === setIndex ? { ...s, bandColor: color } : s
  );
}
