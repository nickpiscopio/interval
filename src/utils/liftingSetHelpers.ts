import {
  BandColor,
  DEFAULT_BAND_COLOR,
  LiftingExercise,
  LiftingSet,
  LiftingWorkout,
  SetResistanceType,
  generateLiftingId,
  isValidBandColor,
  normalizeBandColors,
} from "../model/LiftingWorkout";
import { formatWeight, formatWeightValue, toCanonicalLbs, WeightUnit } from "./weightUnits";
import { t } from "../i18n";

export interface EditableLiftingSet {
  id: string;
  resistanceType: SetResistanceType;
  weightText: string;
  bandColors: BandColor[];
  repsText: string;
}

export interface EditableExerciseDraft {
  id: string;
  exerciseId?: string;
  name: string;
  notes: string;
  sets: EditableLiftingSet[];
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

export function workoutToDraftExercises(
  workout: LiftingWorkout,
  unit: WeightUnit
): EditableExerciseDraft[] {
  return workout.exercises.map((ex) => ({
    id: ex.id,
    exerciseId: ex.exerciseId,
    name: ex.name,
    notes: ex.notes ?? "",
    sets: exerciseSetsToEditableSets(ex, unit),
  }));
}

export function serializeDraftExercise(
  draft: EditableExerciseDraft,
  unit: WeightUnit
): LiftingExercise {
  const sets = serializeEditableSets(draft.sets, unit);
  const firstBandSet = sets.find((s) => s.resistanceType === "band");
  return {
    id: draft.id,
    exerciseId: draft.exerciseId,
    name: draft.name.trim(),
    notes: draft.notes.trim() || undefined,
    usedBand: Boolean(firstBandSet),
    bandColor: firstBandSet?.bandColor,
    sets,
  };
}

function formatBandColorsSummary(colors: BandColor[]): string {
  const normalized = normalizeBandColors(colors);
  if (normalized.length === 1) {
    return t("lifting.bandSummary", {
      color: t(`lifting.bandColors.${normalized[0]}`),
    });
  }
  if (normalized.length === 2) {
    return `${t(`lifting.bandColors.${normalized[0]}`)} + ${t(
      `lifting.bandColors.${normalized[1]}`
    )}`;
  }
  return t("lifting.bandsCountSummary", { count: normalized.length });
}

function areBandColorArraysEqual(a: BandColor[], b: BandColor[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function formatExerciseSummary(
  sets: EditableLiftingSet[],
  weightUnit: WeightUnit
): string {
  const parsed = sets.map((s) => ({
    resistanceType: s.resistanceType,
    bandColors: normalizeBandColors(s.bandColors),
    reps: parseRepsInput(s.repsText),
    weightLbs:
      s.resistanceType === "band"
        ? 0
        : toCanonicalLbs(parseWeightInput(s.weightText), weightUnit),
  }));

  const count = parsed.length;
  const setsLabel =
    count === 1
      ? t("lifting.compactSetSingular")
      : t("lifting.compactSetsCount", { count });

  if (count === 0) {
    return setsLabel;
  }

  const allWeight = parsed.every((s) => s.resistanceType === "weight");
  const allBand = parsed.every((s) => s.resistanceType === "band");
  const sameReps = parsed.every((s) => s.reps === parsed[0].reps);

  if (allWeight && sameReps) {
    const sameWeight = parsed.every(
      (s) => Math.abs(s.weightLbs - parsed[0].weightLbs) < 0.01
    );
    if (sameWeight) {
      const weightLabel =
        parsed[0].weightLbs > 0
          ? formatWeight(parsed[0].weightLbs, weightUnit, 1)
          : t("lifting.bodyweightLabel");
      return `${count} × ${parsed[0].reps} • ${weightLabel}`;
    }
  }

  if (allBand && sameReps) {
    const sameBands = parsed.every((s) =>
      areBandColorArraysEqual(s.bandColors, parsed[0].bandColors)
    );
    if (sameBands) {
      return `${count} × ${parsed[0].reps} • ${formatBandColorsSummary(
        parsed[0].bandColors
      )}`;
    }
  }

  const weightedSets = parsed.filter((s) => s.resistanceType === "weight");
  const positiveWeights = weightedSets
    .filter((s) => s.weightLbs > 0)
    .map((s) => s.weightLbs);

  let weightPart: string | null = null;
  if (positiveWeights.length > 0) {
    const minW = Math.min(...positiveWeights);
    const maxW = Math.max(...positiveWeights);
    weightPart =
      Math.abs(minW - maxW) < 0.01
        ? formatWeight(minW, weightUnit, 1)
        : `${formatWeightValue(minW, weightUnit, 1)}–${formatWeight(
            maxW,
            weightUnit,
            1
          )}`;
  } else if (weightedSets.length > 0) {
    weightPart = t("lifting.bodyweightLabel");
  }

  const bandSets = parsed.filter((s) => s.resistanceType === "band");
  let bandPart: string | null = null;
  if (bandSets.length > 0) {
    const allColors = bandSets.flatMap((s) => s.bandColors);
    const uniqueColors = normalizeBandColors(allColors);
    bandPart = formatBandColorsSummary(uniqueColors);
  }

  if (weightPart && bandPart) {
    return `${setsLabel} • ${weightPart} + ${bandPart}`;
  }
  if (weightPart) {
    return `${setsLabel} • ${weightPart}`;
  }
  if (bandPart) {
    return `${setsLabel} • ${bandPart}`;
  }
  return setsLabel;
}
