import { download, createLLMChatSession } from "react-native-executorch";
import {
  EXERCISE_CATALOG,
  getExerciseEquipment,
  getExerciseType,
} from "../../constants/exerciseCatalog";
import { EquipmentType } from "../../model/Exercise";
import {
  generateLiftingWorkout,
  generateLiftingWorkoutWithWhimsicalName,
  getEligibleLiftingExercises,
  LiftingFocus,
  LiftingGeneratorParams,
} from "../liftingGenerator";
import { resetTimerNameServiceForTests } from "../timerNameService";

function findCatalogExercise(exerciseId?: string) {
  return EXERCISE_CATALOG.find((ex) => ex.id === exerciseId);
}

describe("liftingGenerator", () => {
  describe("getEligibleLiftingExercises", () => {
    it("strictly includes only exercises whose required equipment is a subset of selected equipment", () => {
      const equipmentSets: EquipmentType[][] = [
        ["bodyweight"],
        ["dumbbells"],
        ["dumbbells", "bench"],
        ["barbell"],
        ["barbell", "squat_rack"],
        ["barbell", "bench", "squat_rack"],
        ["cable_machine"],
        ["machines"],
        ["kettlebells"],
        ["pull_up_bar"],
        ["resistance_bands"],
        ["bodyweight", "dumbbells", "pull_up_bar"],
      ];

      for (const selected of equipmentSets) {
        const selectedSet = new Set(selected);
        const eligible = getEligibleLiftingExercises(selected);

        expect(eligible.length).toBeGreaterThan(0);
        for (const exercise of eligible) {
          const required = getExerciseEquipment(exercise);
          for (const eq of required) {
            expect(selectedSet.has(eq)).toBe(true);
          }
          expect(getExerciseType(exercise)).not.toBe("corrective");
          expect(exercise.category).not.toBe("cardio");
        }
      }
    });

    it("returns an empty array when no equipment is selected or equipment cannot satisfy any exercise", () => {
      expect(getEligibleLiftingExercises([])).toEqual([]);
      expect(getEligibleLiftingExercises(["squat_rack"])).toEqual([]);
      expect(getEligibleLiftingExercises(["bench"])).toEqual([]);
    });

    it("excludes exercises requiring bench when only dumbbells are selected", () => {
      const eligible = getEligibleLiftingExercises(["dumbbells"]);
      const ids = eligible.map((ex) => ex.id);

      expect(ids).toContain("dumbbell_goblet_squat");
      expect(ids).toContain("dumbbell_bicep_curl");
      expect(ids).not.toContain("dumbbell_bench_press");
      expect(ids).not.toContain("dumbbell_incline_press");
      expect(ids).not.toContain("dumbbell_bulgarian_split_squat");
    });

    it("includes bench-dependent exercises once bench is added alongside dumbbells", () => {
      const eligible = getEligibleLiftingExercises(["dumbbells", "bench"]);
      const ids = eligible.map((ex) => ex.id);

      expect(ids).toContain("dumbbell_bench_press");
      expect(ids).toContain("dumbbell_incline_press");
    });
  });

  describe("generateLiftingWorkout", () => {
    it("is completely deterministic for identical inputs (same exercise IDs, order, sets, reps, weights, and title)", () => {
      const params: LiftingGeneratorParams = {
        equipment: ["barbell", "bench", "squat_rack", "dumbbells"],
        focus: "full_body",
        experience: "intermediate",
        workoutLength: "standard",
      };

      const first = generateLiftingWorkout(params);
      const second = generateLiftingWorkout(params);

      expect(first.name).toBe(second.name);
      expect(first.isAiGenerated).toBe(true);
      expect(first.exercises.map((e) => e.exerciseId)).toEqual(
        second.exercises.map((e) => e.exerciseId)
      );
      expect(
        first.exercises.map((e) =>
          e.sets.map((s) => ({ reps: s.reps, weightLbs: s.weightLbs }))
        )
      ).toEqual(
        second.exercises.map((e) =>
          e.sets.map((s) => ({ reps: s.reps, weightLbs: s.weightLbs }))
        )
      );
    });

    it("enforces strict equipment subset constraint on every generated exercise across all focus areas", () => {
      const focuses: LiftingFocus[] = [
        "full_body",
        "upper_body",
        "lower_body",
        "push",
        "pull",
        "core",
      ];
      const equipment: EquipmentType[] = ["dumbbells", "resistance_bands"];
      const eqSet = new Set(equipment);

      for (const focus of focuses) {
        const workout = generateLiftingWorkout({
          equipment,
          focus,
          experience: "intermediate",
          workoutLength: "standard",
        });

        expect(workout.isAiGenerated).toBe(true);
        expect(workout.exercises.length).toBeGreaterThan(0);
        expect(workout.exercises.length).toBeLessThanOrEqual(6);

        const uniqueIds = new Set<string>();
        for (const ex of workout.exercises) {
          expect(ex.exerciseId).toBeDefined();
          expect(uniqueIds.has(ex.exerciseId!)).toBe(false);
          uniqueIds.add(ex.exerciseId!);

          const catalogEx = findCatalogExercise(ex.exerciseId);
          expect(catalogEx).toBeDefined();
          const required = getExerciseEquipment(catalogEx!);
          for (const req of required) {
            expect(eqSet.has(req)).toBe(true);
          }
        }
      }
    });

    it("respects workoutLength presets (short=4, standard=6, extended=8) and optional exerciseCount", () => {
      const baseEquipment: EquipmentType[] = [
        "bodyweight",
        "dumbbells",
        "barbell",
        "bench",
        "squat_rack",
        "cable_machine",
      ];

      const shortWorkout = generateLiftingWorkout({
        equipment: baseEquipment,
        focus: "full_body",
        experience: "beginner",
        workoutLength: "short",
      });
      expect(shortWorkout.exercises).toHaveLength(4);

      const standardWorkout = generateLiftingWorkout({
        equipment: baseEquipment,
        focus: "full_body",
        experience: "intermediate",
        workoutLength: "standard",
      });
      expect(standardWorkout.exercises).toHaveLength(6);

      const extendedWorkout = generateLiftingWorkout({
        equipment: baseEquipment,
        focus: "full_body",
        experience: "advanced",
        workoutLength: "extended",
      });
      expect(extendedWorkout.exercises).toHaveLength(8);

      const customCountWorkout = generateLiftingWorkout({
        equipment: baseEquipment,
        focus: "upper_body",
        experience: "intermediate",
        workoutLength: "standard",
        exerciseCount: 5,
      });
      expect(customCountWorkout.exercises).toHaveLength(5);
    });

    it("prescribes progressively heavier canonical lbs weights and appropriate set/rep schemes by experience level", () => {
      const base: Omit<LiftingGeneratorParams, "experience"> = {
        equipment: ["barbell", "bench", "squat_rack"],
        focus: "full_body",
        workoutLength: "short",
      };

      const beginner = generateLiftingWorkout({
        ...base,
        experience: "beginner",
      });
      const intermediate = generateLiftingWorkout({
        ...base,
        experience: "intermediate",
      });
      const advanced = generateLiftingWorkout({
        ...base,
        experience: "advanced",
      });

      const avgWeight = (w: typeof beginner) =>
        w.exercises.reduce((sum, ex) => sum + (ex.sets[0]?.weightLbs ?? 0), 0) /
        w.exercises.length;

      expect(avgWeight(beginner)).toBeGreaterThan(0);
      expect(avgWeight(intermediate)).toBeGreaterThan(avgWeight(beginner));
      expect(avgWeight(advanced)).toBeGreaterThan(avgWeight(intermediate));

      // All prescribed weights should be canonical lbs in 5 lb increments
      for (const workout of [beginner, intermediate, advanced]) {
        for (const ex of workout.exercises) {
          expect(ex.sets.length).toBeGreaterThanOrEqual(3);
          for (const set of ex.sets) {
            expect(set.reps).toBeGreaterThan(0);
            expect(set.weightLbs % 5).toBe(0);
          }
        }
      }

      // Beginner uses 3 sets, intermediate/advanced compounds use 4 sets
      expect(beginner.exercises[0].sets).toHaveLength(3);
      expect(intermediate.exercises[0].sets).toHaveLength(4);
      expect(advanced.exercises[0].sets).toHaveLength(4);
    });

    it("prescribes 0 weightLbs for bodyweight and pull-up bar exercises, and enables usedBand with bandColor for resistance band exercises", () => {
      const bwWorkout = generateLiftingWorkout({
        equipment: ["bodyweight"],
        focus: "upper_body",
        experience: "beginner",
        workoutLength: "short",
      });
      expect(bwWorkout.exercises).toHaveLength(4);
      for (const ex of bwWorkout.exercises) {
        expect(ex.usedBand).toBe(false);
        for (const set of ex.sets) {
          expect(set.weightLbs).toBe(0);
        }
      }

      const bandWorkout = generateLiftingWorkout({
        equipment: ["resistance_bands"],
        focus: "full_body",
        experience: "intermediate",
        workoutLength: "short",
      });
      expect(bandWorkout.exercises.length).toBeGreaterThan(0);
      for (const ex of bandWorkout.exercises) {
        expect(ex.usedBand).toBe(true);
        expect(ex.bandColor).toBe("red");
        for (const set of ex.sets) {
          expect(set.weightLbs).toBe(0);
        }
      }
    });

    it("prioritizes strength exercises over bodyweight when strength equipment is selected alongside bodyweight", () => {
      const workout = generateLiftingWorkout({
        equipment: ["bodyweight", "dumbbells", "bench"],
        focus: "upper_body",
        experience: "intermediate",
        workoutLength: "short",
      });

      const strengthCount = workout.exercises.filter((ex) => {
        const cat = findCatalogExercise(ex.exerciseId);
        return cat && getExerciseType(cat) === "strength";
      }).length;

      expect(strengthCount).toBe(4);
    });

    it("supports an optional overrideName and handles empty eligible pool cleanly", () => {
      const named = generateLiftingWorkout(
        {
          equipment: ["dumbbells"],
          focus: "lower_body",
          experience: "beginner",
          workoutLength: "short",
        },
        "Custom Leg Day"
      );
      expect(named.name).toBe("Custom Leg Day");

      const empty = generateLiftingWorkout({
        equipment: ["squat_rack"],
        focus: "lower_body",
        experience: "beginner",
        workoutLength: "short",
      });
      expect(empty.exercises).toEqual([]);
      expect(empty.isAiGenerated).toBe(true);
    });

    it("prescribes appropriate starting weights for machines, cable machines, kettlebells, and pull-up bars", () => {
      const machines = generateLiftingWorkout({
        equipment: ["machines"],
        focus: "lower_body",
        experience: "intermediate",
        workoutLength: "short",
      });
      expect(machines.exercises.length).toBeGreaterThan(0);
      expect(machines.exercises.every((ex) => ex.sets[0].weightLbs > 0)).toBe(true);

      const cables = generateLiftingWorkout({
        equipment: ["cable_machine"],
        focus: "core",
        experience: "advanced",
        workoutLength: "short",
      });
      expect(cables.exercises.length).toBeGreaterThan(0);
      expect(cables.exercises.every((ex) => ex.sets[0].weightLbs > 0)).toBe(true);

      const kettlebells = generateLiftingWorkout({
        equipment: ["kettlebells"],
        focus: "full_body",
        experience: "beginner",
        workoutLength: "short",
      });
      expect(kettlebells.exercises.length).toBeGreaterThan(0);
      expect(kettlebells.exercises.every((ex) => ex.sets[0].weightLbs === 20)).toBe(true);

      const pullUpBar = generateLiftingWorkout({
        equipment: ["pull_up_bar"],
        focus: "pull",
        experience: "intermediate",
        workoutLength: "short",
      });
      expect(pullUpBar.exercises.length).toBeGreaterThan(0);
      expect(pullUpBar.exercises.every((ex) => ex.sets[0].weightLbs === 0)).toBe(true);
    });
  });

  describe("generateLiftingWorkoutWithWhimsicalName", () => {
    beforeEach(() => {
      resetTimerNameServiceForTests();
      jest.clearAllMocks();
    });

    afterEach(() => {
      resetTimerNameServiceForTests();
    });

    it("generates a lifting workout with a whimsical on-device LLM title", async () => {
      (download as jest.Mock).mockResolvedValueOnce({
        modelPath: "/mock/cache/smollm2_135m.pte",
        tokenizerPath: "/mock/cache/tokenizer.json",
        tokenizerConfigPath: "/mock/cache/tokenizer_config.json",
      });
      (createLLMChatSession as jest.Mock).mockResolvedValueOnce({
        sendMessage: jest.fn(async () => ({
          messages: [{ role: "assistant", content: "Dumbbell Dragon Quest" }],
          stats: [],
          finishReason: "stop",
        })),
        stop: jest.fn(),
        dispose: jest.fn(),
      });

      const workout = await generateLiftingWorkoutWithWhimsicalName({
        equipment: ["dumbbells", "bench"],
        focus: "upper_body",
        experience: "intermediate",
        workoutLength: "short",
      });

      expect(workout.name).toBe("Dumbbell Dragon Quest");
      expect(workout.isAiGenerated).toBe(true);
      expect(workout.exercises).toHaveLength(4);
    });

    it("falls back to a curated whimsical lifting name when offline", async () => {
      (download as jest.Mock).mockRejectedValueOnce(new Error("Offline"));

      const workout = await generateLiftingWorkoutWithWhimsicalName({
        equipment: ["bodyweight", "dumbbells"],
        focus: "lower_body",
        experience: "beginner",
        workoutLength: "short",
      });

      expect(workout.name.split(" ").length).toBeGreaterThanOrEqual(2);
      expect(workout.name.split(" ").length).toBeLessThanOrEqual(4);
      expect(workout.isAiGenerated).toBe(true);
      expect(workout.exercises).toHaveLength(4);
    });
  });
});
