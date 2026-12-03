import { EXERCISE_CATALOG, getLocalizedExercise } from "../constants/exerciseCatalog";
import { Timer } from "../model/Timer";
import { INTERVAL_COLORS, Interval, generateIntervalId } from "../model/Interval";
import { Exercise } from "../model/Exercise";
import { t } from "../i18n";
import {
  generateWhimsicalTimerName,
  type GenerateWhimsicalNameOptions,
} from "./timerNameService";

export const ACTIVE_EXERCISE_COLORS: readonly string[] = [
  INTERVAL_COLORS.green,
  INTERVAL_COLORS.emerald,
  INTERVAL_COLORS.purple,
  INTERVAL_COLORS.red,
  INTERVAL_COLORS.orange,
  INTERVAL_COLORS.yellow,
];

export interface GeneratorParams {
  goal: "weight_loss" | "tone" | "bulk";
  area: "total" | "abs" | "lower" | "cardio" | "upper" | "surprise";
  experience: "beginner" | "intermediate" | "advanced";
}

/**
 * Intelligent client-side athletic rules engine.
 * Generates balanced, progressive bodyweight HIIT routines.
 */
export function generateWorkout(params: GeneratorParams, overrideName?: string): Timer {
  const { goal, area, experience } = params;

  // 1. Structure configuration by experience level
  let activeDuration = 30; // seconds
  let restDuration = 15;   // seconds
  let rounds = 3;
  let workoutCount = 4;    // exercises per circuit

  if (experience === "intermediate") {
    activeDuration = 40;
    restDuration = 15;
    rounds = 4;
    workoutCount = 5;
  } else if (experience === "advanced") {
    activeDuration = 45;
    restDuration = 15;
    rounds = 4;
    workoutCount = 6;
  }

  // 2. Select balanced bodyweight exercises with Antagonist Sequencing
  const hiitCatalog = EXERCISE_CATALOG.filter((ex) => ex.exerciseType !== "strength");
  const selectedExercises: Exercise[] = [];

  if (area === "total" || area === "surprise" || goal === "weight_loss") {
    // Balanced Antagonist Flow: Cardio -> Lower -> Upper -> Abs -> Explosive -> Lower
    const categoryFlow: Array<Exercise["category"]> = ["cardio", "lower", "upper", "abs", "total", "lower"];
    const usedIds = new Set<string>();

    for (let i = 0; i < workoutCount; i++) {
      const targetCat = categoryFlow[i % categoryFlow.length];
      const pool = hiitCatalog.filter(
        (ex) => ex.category === targetCat && !usedIds.has(ex.id) && (ex.difficulty === experience || ex.difficulty === "beginner" || ex.difficulty === "intermediate")
      );

      const candidate = pool.length > 0
        ? pool[Math.floor(Math.random() * pool.length)]
        : hiitCatalog.find((ex) => !usedIds.has(ex.id)) || hiitCatalog[0];

      selectedExercises.push(candidate);
      usedIds.add(candidate.id);
    }
  } else {
    // Targeted focus area with difficulty matching
    const primaryPool = hiitCatalog.filter((ex) => ex.category === area);
    const matchedDifficulty = primaryPool.filter((ex) => ex.difficulty === experience);
    const candidatePool = matchedDifficulty.length >= workoutCount ? matchedDifficulty : primaryPool;
    const shuffled = [...candidatePool].sort(() => 0.5 - Math.random());
    const picked = shuffled.slice(0, Math.min(workoutCount, shuffled.length));

    selectedExercises.push(...picked);

    // Fallback if needed
    while (selectedExercises.length < workoutCount) {
      const fallback = hiitCatalog[Math.floor(Math.random() * hiitCatalog.length)];
      if (!selectedExercises.some((ex) => ex.id === fallback.id)) {
        selectedExercises.push(fallback);
      } else {
        selectedExercises.push(selectedExercises[0]);
        break;
      }
    }
  }

  // 3. Construct intervals list
  // Reserve INTERVAL_COLORS.blue exclusively for Rest intervals and assign
  // unique remaining palette colors per distinct exercise (duplicates reuse the same color).
  const intervals: Interval[] = [];
  const exerciseColorMap = new Map<string, string>();
  let nextColorIndex = 0;

  selectedExercises.forEach((rawEx, idx) => {
    const ex = getLocalizedExercise(rawEx);
    let exerciseColor = exerciseColorMap.get(rawEx.id);
    if (!exerciseColor) {
      exerciseColor =
        ACTIVE_EXERCISE_COLORS[nextColorIndex % ACTIVE_EXERCISE_COLORS.length];
      exerciseColorMap.set(rawEx.id, exerciseColor);
      nextColorIndex += 1;
    }

    intervals.push({
      id: generateIntervalId(),
      name: ex.name,
      duration: activeDuration,
      color: exerciseColor,
      exerciseId: rawEx.id,
    });

    // Add rest interval between exercises
    if (idx < selectedExercises.length - 1) {
      intervals.push({
        id: generateIntervalId(),
        name: t("timerGenerator.rest", { defaultValue: "Rest" }),
        duration: restDuration,
        color: INTERVAL_COLORS.blue,
      });
    }
  });

  // 4. Generate motivating localized title
  const goalNames: Record<string, string> = {
    weight_loss: t("timerGenerator.goalWeightLoss", { defaultValue: "Fat Burn" }),
    toned: t("timerGenerator.goalTone", { defaultValue: "Tone & Sculpt" }),
    tone: t("timerGenerator.goalTone", { defaultValue: "Tone & Sculpt" }),
    bulk: t("timerGenerator.goalBulk", { defaultValue: "Strength Boost" })
  };

  const areaNames: Record<string, string> = {
    total: t("timerGenerator.areaTotal", { defaultValue: "Full Body" }),
    abs: t("timerGenerator.areaAbs", { defaultValue: "Core" }),
    lower: t("timerGenerator.areaLower", { defaultValue: "Legs & Glutes" }),
    upper: t("timerGenerator.areaUpper", { defaultValue: "Upper Body" }),
    cardio: t("timerGenerator.areaCardio", { defaultValue: "HIIT Cardio" }),
    surprise: t("timerGenerator.areaSurprise", { defaultValue: "Power Circuit" })
  };

  const difficultyNames: Record<string, string> = {
    beginner: t("timerGenerator.diffBeginner", { defaultValue: "Beginner" }),
    intermediate: t("timerGenerator.diffIntermediate", { defaultValue: "Int." }),
    advanced: t("timerGenerator.diffAdvanced", { defaultValue: "Pro" })
  };

  const timerName =
    overrideName?.trim() ||
    t("timerGenerator.timerName", {
      difficulty: difficultyNames[experience],
      area: areaNames[area],
      goal: goalNames[goal],
      defaultValue: `${difficultyNames[experience]} ${areaNames[area]} ${goalNames[goal]}`
    });

  return {
    id: `ai_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: timerName,
    rounds,
    intervals,
    createdAt: Date.now(),
    isAiGenerated: true
  };
}

/**
 * Generates a balanced bodyweight HIIT routine paired with a whimsical,
 * localized 2–4 word title generated on-device via ExecuTorch (falling back
 * cleanly to a curated whimsical pool within the 2000ms loading budget).
 */
export async function generateWorkoutWithWhimsicalName(
  params: GeneratorParams,
  options?: GenerateWhimsicalNameOptions
): Promise<Timer> {
  const whimsicalName = await generateWhimsicalTimerName(params, options);
  return generateWorkout(params, whimsicalName);
}
