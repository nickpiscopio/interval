import {
  EXERCISE_CATALOG,
  getExerciseEquipment,
  getExerciseType,
  getLocalizedExercise,
} from "../constants/exerciseCatalog";
import { EquipmentType, Exercise } from "../model/Exercise";
import {
  BandColor,
  LiftingExercise,
  LiftingSet,
  LiftingWorkout,
  generateLiftingId,
} from "../model/LiftingWorkout";
import { t } from "../i18n";
import {
  generateWhimsicalLiftingName,
  type GenerateWhimsicalNameOptions,
} from "./timerNameService";

export type LiftingFocus =
  | "full_body"
  | "upper_body"
  | "lower_body"
  | "push"
  | "pull"
  | "core";

export type LiftingExperience = "beginner" | "intermediate" | "advanced";

export type LiftingWorkoutLength = "short" | "standard" | "extended";

export interface LiftingGeneratorParams {
  equipment: EquipmentType[];
  focus: LiftingFocus;
  experience: LiftingExperience;
  workoutLength: LiftingWorkoutLength;
  exerciseCount?: number;
}

export const WORKOUT_LENGTH_COUNTS: Record<LiftingWorkoutLength, number> = {
  short: 4,
  standard: 6,
  extended: 8,
};

const DIFFICULTY_RANK: Record<LiftingExperience, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

const BAND_COLOR_BY_EXPERIENCE: Record<LiftingExperience, BandColor> = {
  beginner: "yellow",
  intermediate: "red",
  advanced: "green",
};

const CATALOG_INDEX_MAP = new Map<string, number>(
  EXERCISE_CATALOG.map((ex, idx) => [ex.id, idx])
);

function isPushExercise(ex: Exercise): boolean {
  if (ex.bodyParts?.includes("chest")) {
    return true;
  }
  return /press|push|dip|tricep|lateral_raise|pike/i.test(ex.id);
}

function isPullExercise(ex: Exercise): boolean {
  return /row|pull|chin|curl|deadlift|face_pull/i.test(ex.id);
}

function isLowerExercise(ex: Exercise): boolean {
  return (
    ex.category === "lower" ||
    ex.id === "barbell_deadlift" ||
    ex.id === "kettlebell_swing"
  );
}

function isCoreExercise(ex: Exercise): boolean {
  return ex.category === "abs";
}

function isIsolationExercise(ex: Exercise): boolean {
  return /curl|lateral_raise|tricep|face_pull|calf_raise|leg_curl|woodchop|leg_raises/i.test(
    ex.id
  );
}

/**
 * Strictly filters the exercise catalog to non-corrective, non-cardio exercises
 * whose required equipment is a subset of the user's selected equipment.
 */
export function getEligibleLiftingExercises(
  equipment: EquipmentType[]
): Exercise[] {
  if (!Array.isArray(equipment) || equipment.length === 0) {
    return [];
  }

  const eqSet = new Set<EquipmentType>(equipment);

  return EXERCISE_CATALOG.filter((exercise) => {
    if (
      getExerciseType(exercise) === "corrective" ||
      exercise.category === "cardio"
    ) {
      return false;
    }
    const required = getExerciseEquipment(exercise);
    return required.every((eq) => eqSet.has(eq));
  });
}

function hasStrengthEquipmentSelected(equipment: EquipmentType[]): boolean {
  return equipment.some((eq) => eq !== "bodyweight");
}

function scoreCandidate(
  ex: Exercise,
  experience: LiftingExperience,
  preferStrength: boolean,
  preferCompound: boolean
): number {
  let score = 0;

  if (preferStrength && getExerciseType(ex) === "strength") {
    score += 100;
  }

  const diffDelta = Math.abs(
    DIFFICULTY_RANK[ex.difficulty] - DIFFICULTY_RANK[experience]
  );
  if (diffDelta === 0) {
    score += 30;
  } else if (diffDelta === 1) {
    score += 15;
  }

  const isolation = isIsolationExercise(ex);
  if (preferCompound && !isolation) {
    score += 20;
  } else if (!preferCompound && isolation) {
    score += 10;
  }

  // Favor multi-muscle compound movements slightly earlier
  score += Math.min(ex.bodyParts?.length ?? 1, 3) * 3;

  return score;
}

function sortDeterministically(
  candidates: Exercise[],
  experience: LiftingExperience,
  preferStrength: boolean,
  preferCompound: boolean
): Exercise[] {
  return [...candidates].sort((a, b) => {
    const scoreDiff =
      scoreCandidate(b, experience, preferStrength, preferCompound) -
      scoreCandidate(a, experience, preferStrength, preferCompound);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }
    return (
      (CATALOG_INDEX_MAP.get(a.id) ?? 0) - (CATALOG_INDEX_MAP.get(b.id) ?? 0)
    );
  });
}

type SlotPredicate = (ex: Exercise) => boolean;

function getFocusSlotPlan(focus: LiftingFocus): SlotPredicate[] {
  switch (focus) {
    case "full_body":
      return [
        isLowerExercise,
        isPushExercise,
        isPullExercise,
        isLowerExercise,
        (ex) => ex.category === "total" || ex.category === "upper",
        isCoreExercise,
        isPushExercise,
        isPullExercise,
      ];
    case "upper_body":
      return [
        isPushExercise,
        isPullExercise,
        isPushExercise,
        isPullExercise,
        (ex) => ex.category === "upper",
        (ex) => ex.category === "upper",
      ];
    case "lower_body":
      return [
        (ex) => ex.category === "lower",
        isLowerExercise,
        (ex) => ex.category === "lower",
        isLowerExercise,
        (ex) => ex.category === "lower" || ex.category === "total",
        isCoreExercise,
      ];
    case "push":
      return [isPushExercise, isPushExercise, (ex) => ex.category === "upper"];
    case "pull":
      return [isPullExercise, isPullExercise, (ex) => ex.category === "upper"];
    case "core":
      return [
        isCoreExercise,
        (ex) =>
          isCoreExercise(ex) ||
          Boolean(ex.bodyParts?.includes("abs_core")),
      ];
  }
}

function prescribeWeightLbs(
  ex: Exercise,
  experience: LiftingExperience
): number {
  const required = getExerciseEquipment(ex);
  const isUnweighted = required.every(
    (eq) =>
      eq === "bodyweight" ||
      eq === "pull_up_bar" ||
      eq === "bench" ||
      eq === "resistance_bands"
  );
  if (isUnweighted) {
    return 0;
  }

  const levelIdx = DIFFICULTY_RANK[experience];
  const isolation = isIsolationExercise(ex);
  const lowerOrTotal = isLowerExercise(ex) || ex.category === "total";

  if (required.includes("barbell")) {
    const table = lowerOrTotal ? [65, 115, 165] : [45, 85, 125];
    return table[levelIdx];
  }

  if (required.includes("machines")) {
    if (ex.id === "machine_leg_press") {
      return [90, 140, 200][levelIdx];
    }
    if (lowerOrTotal) {
      return [45, 70, 100][levelIdx];
    }
    return [50, 80, 115][levelIdx];
  }

  if (required.includes("cable_machine")) {
    const table = isolation || ex.category === "abs" ? [25, 40, 55] : [50, 80, 110];
    return table[levelIdx];
  }

  if (required.includes("kettlebells")) {
    return [20, 35, 50][levelIdx];
  }

  // Dumbbells
  if (lowerOrTotal) {
    return [20, 35, 50][levelIdx];
  }
  if (isolation) {
    return [10, 15, 25][levelIdx];
  }
  return [15, 25, 40][levelIdx];
}

function prescribeSetScheme(
  ex: Exercise,
  experience: LiftingExperience,
  slotIndex: number
): { setCount: number; reps: number } {
  const isolation = isIsolationExercise(ex);
  const core = isCoreExercise(ex);

  if (core) {
    if (experience === "beginner") return { setCount: 3, reps: 12 };
    if (experience === "intermediate") return { setCount: 3, reps: 15 };
    return { setCount: 4, reps: 15 };
  }

  if (experience === "beginner") {
    return { setCount: 3, reps: 10 };
  }

  if (experience === "intermediate") {
    return isolation || slotIndex >= 4
      ? { setCount: 3, reps: 10 }
      : { setCount: 4, reps: 8 };
  }

  // Advanced
  if (isolation) {
    return { setCount: 3, reps: 12 };
  }
  return slotIndex < 2 ? { setCount: 4, reps: 6 } : { setCount: 4, reps: 8 };
}

function buildLocalizedWorkoutName(
  focus: LiftingFocus,
  experience: LiftingExperience
): string {
  const focusMap: Record<LiftingFocus, string> = {
    full_body: t("liftingGenerator.focusFullBody", {
      defaultValue: "Full Body",
    }),
    upper_body: t("liftingGenerator.focusUpperBody", {
      defaultValue: "Upper Body",
    }),
    lower_body: t("liftingGenerator.focusLowerBody", {
      defaultValue: "Lower Body",
    }),
    push: t("liftingGenerator.focusPush", { defaultValue: "Push" }),
    pull: t("liftingGenerator.focusPull", { defaultValue: "Pull" }),
    core: t("liftingGenerator.focusCore", { defaultValue: "Core" }),
  };

  const levelMap: Record<LiftingExperience, string> = {
    beginner: t("liftingGenerator.levelBeginner", { defaultValue: "Beginner" }),
    intermediate: t("liftingGenerator.levelIntermediate", {
      defaultValue: "Intermediate",
    }),
    advanced: t("liftingGenerator.levelAdvanced", { defaultValue: "Advanced" }),
  };

  return t("liftingGenerator.workoutName", {
    level: levelMap[experience],
    focus: focusMap[focus],
    defaultValue: `${levelMap[experience]} ${focusMap[focus]} Strength`,
  });
}

/**
 * Deterministic, offline client-side rules engine for equipment-aware
 * Weight Lifting Workouts. Strictly enforces equipment subset filtering
 * and prescribes level-appropriate sets, reps, and canonical lbs weights.
 */
export function generateLiftingWorkout(
  params: LiftingGeneratorParams,
  overrideName?: string
): LiftingWorkout {
  const { equipment, focus, experience, workoutLength } = params;
  const targetCount = Math.max(
    1,
    params.exerciseCount ?? WORKOUT_LENGTH_COUNTS[workoutLength]
  );

  const eligible = getEligibleLiftingExercises(equipment);
  const preferStrength = hasStrengthEquipmentSelected(equipment);
  const slotPlan = getFocusSlotPlan(focus);

  const selected: Exercise[] = [];
  const usedIds = new Set<string>();
  const maxSelectable = Math.min(targetCount, eligible.length);

  for (let slotIndex = 0; slotIndex < maxSelectable; slotIndex++) {
    const predicate = slotPlan[slotIndex % slotPlan.length];
    const preferCompound = slotIndex < Math.ceil(maxSelectable / 2);

    const remaining = eligible.filter((ex) => !usedIds.has(ex.id));
    const focused = remaining.filter(predicate);
    const pool = focused.length > 0 ? focused : remaining;

    const ranked = sortDeterministically(
      pool,
      experience,
      preferStrength,
      preferCompound
    );
    const chosen = ranked[0];
    if (!chosen) {
      break;
    }
    selected.push(chosen);
    usedIds.add(chosen.id);
  }

  const exercises: LiftingExercise[] = selected.map((rawEx, idx) => {
    const localized = getLocalizedExercise(rawEx);
    const required = getExerciseEquipment(rawEx);
    const usesBand = required.includes("resistance_bands");
    const weightLbs = prescribeWeightLbs(rawEx, experience);
    const { setCount, reps } = prescribeSetScheme(rawEx, experience, idx);

    const bandColor = usesBand
      ? BAND_COLOR_BY_EXPERIENCE[experience]
      : undefined;
    const sets: LiftingSet[] = Array.from({ length: setCount }, () => ({
      id: generateLiftingId("set"),
      reps,
      weightLbs: usesBand ? 0 : weightLbs,
      resistanceType: usesBand ? "band" : "weight",
      ...(bandColor ? { bandColor, bandColors: [bandColor] } : {}),
    }));

    return {
      id: generateLiftingId("lex"),
      exerciseId: rawEx.id,
      name: localized.name,
      usedBand: usesBand,
      bandColor,
      sets,
    };
  });

  const now = Date.now();
  const workoutName =
    overrideName?.trim() || buildLocalizedWorkoutName(focus, experience);

  return {
    id: generateLiftingId("ai_lift"),
    name: workoutName,
    createdAt: now,
    updatedAt: now,
    isAiGenerated: true,
    exercises,
  };
}

/**
 * Generates an equipment-aware Weight Lifting Workout paired with a whimsical,
 * localized 2–4 word title from the shared on-device ExecuTorch LLM session
 * (falling back cleanly to a curated localized lifting pool within 2000ms).
 */
export async function generateLiftingWorkoutWithWhimsicalName(
  params: LiftingGeneratorParams,
  options?: GenerateWhimsicalNameOptions
): Promise<LiftingWorkout> {
  const whimsicalName = await generateWhimsicalLiftingName(params, options);
  return generateLiftingWorkout(params, whimsicalName);
}
