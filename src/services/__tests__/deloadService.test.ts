import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DELOAD_PERCENT_OPTIONS,
  SEVEN_DAYS_MS,
  applyDeloadToWorkout,
  applyManualDeloadToWorkout,
  computeStepUpWorkout,
  dismissWorkoutDeloadPromptForToday,
  evaluateWorkoutDeloadStaleness,
  hasReachedBaseline,
  isWorkoutDeloadSnoozedToday,
  keepCurrentWeightsAndClearDeload,
  resolveDeloadAfterSession,
  restoreBaselineWeights,
} from "../deloadService";
import {
  appendLiftingSession,
  getLiftingWorkoutById,
  saveLiftingWorkouts,
} from "../liftingService";
import { DEFAULT_USER_STATS, saveUserStats } from "../badgeService";
import { LiftingWorkout, LoggedLiftingExercise } from "../../model/LiftingWorkout";
import { kgToLbs, lbsToKg } from "../../utils/weightUnits";
import * as analyticsService from "../analyticsService";

function makeWorkout(overrides: Partial<LiftingWorkout> = {}): LiftingWorkout {
  return {
    id: "lift_1",
    name: "Upper Push",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    exercises: [
      {
        id: "ex_bench",
        name: "Barbell Bench Press",
        usedBand: false,
        sets: [
          { id: "s1", reps: 8, weightLbs: 135 },
          { id: "s2", reps: 8, weightLbs: 200 },
        ],
      },
    ],
    ...overrides,
  };
}

describe("deloadService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  describe("per-exercise 7-day staleness detection", () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const NOW = new Date("2026-12-23T14:00:00.000Z").getTime();

    it("never prompts first-time lifters with zero prior lifting sessions even if HIIT activity is old", async () => {
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: NOW - 14 * DAY_MS,
      });

      const workout = makeWorkout({
        exercises: [
          {
            id: "ex_bench",
            exerciseId: "barbell_bench_press",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 185 }],
          },
        ],
      });

      const result = await evaluateWorkoutDeloadStaleness(workout, NOW);
      expect(result.shouldPrompt).toBe(false);
      expect(result.staleExerciseIds).toEqual([]);
    });

    it("ignores recent HIIT Timer completions when evaluating lifting staleness", async () => {
      // User has a lifting session 10 days ago, and a HIIT Timer yesterday
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: NOW - 1 * DAY_MS,
      });
      await appendLiftingSession({
        id: "lsess_old",
        workoutId: "lift_1",
        workoutName: "Upper Push",
        completedAt: NOW - 10 * DAY_MS,
        durationSeconds: 1800,
        exercises: [
          {
            id: "ex_bench",
            exerciseId: "barbell_bench_press",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 185, completed: true }],
          },
        ],
        totalVolumeLbs: 1480,
      });

      const workout = makeWorkout({
        exercises: [
          {
            id: "ex_bench",
            exerciseId: "barbell_bench_press",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 185 }],
          },
        ],
      });

      const result = await evaluateWorkoutDeloadStaleness(workout, NOW);
      expect(result.shouldPrompt).toBe(true);
      expect(result.staleExerciseIds).toEqual(["ex_bench"]);
    });

    it("marks exercises recently trained by exact exerciseId, similar targetMuscles/bodyParts, or custom normalized name, and flags only stale ones", async () => {
      // Logged 3 days ago: Dumbbell Bench Press (chest / Pectoralis Major) + Custom Cable Fly
      await appendLiftingSession({
        id: "lsess_recent",
        workoutId: "lift_other",
        workoutName: "Push Day",
        completedAt: NOW - 3 * DAY_MS,
        durationSeconds: 1800,
        exercises: [
          {
            id: "logged_db_bench",
            exerciseId: "dumbbell_bench_press",
            name: "Dumbbell Bench Press",
            sets: [{ id: "s1", reps: 10, weightLbs: 70, completed: true }],
          },
          {
            id: "logged_custom",
            name: "  My Custom   Curl ",
            sets: [{ id: "s2", reps: 12, weightLbs: 35, completed: true }],
          },
        ],
        totalVolumeLbs: 1120,
      });

      const workout = makeWorkout({
        exercises: [
          // Similar via catalog chest / Pectoralis Major -> recently trained
          {
            id: "ex_bb_bench",
            exerciseId: "barbell_bench_press",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 185 }],
          },
          // Custom exercise matching normalized name -> recently trained
          {
            id: "ex_custom_match",
            name: "my custom curl",
            sets: [{ id: "s2", reps: 12, weightLbs: 35 }],
          },
          // Legs not trained in last 7 days -> STALE
          {
            id: "ex_squat",
            exerciseId: "barbell_back_squat",
            name: "Barbell Back Squat",
            sets: [{ id: "s3", reps: 5, weightLbs: 225 }],
          },
          // Unmatched custom exercise -> STALE
          {
            id: "ex_custom_stale",
            name: "My Custom Calf Press",
            sets: [{ id: "s4", reps: 15, weightLbs: 90 }],
          },
          // Band-only exercise -> ignored (not weighted)
          {
            id: "ex_band_only",
            name: "Band Pull Aparts",
            sets: [
              {
                id: "s5",
                reps: 15,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "red",
              },
            ],
          },
        ],
      });

      const result = await evaluateWorkoutDeloadStaleness(workout, NOW);
      expect(result.shouldPrompt).toBe(true);
      expect(result.staleExerciseIds).toEqual(["ex_squat", "ex_custom_stale"]);
      expect(result.weightedExerciseIds).toEqual([
        "ex_bb_bench",
        "ex_custom_match",
        "ex_squat",
        "ex_custom_stale",
      ]);
    });

    it("excludes exercises already under an active deload state from staleExerciseIds", async () => {
      await appendLiftingSession({
        id: "lsess_old",
        workoutId: "lift_1",
        workoutName: "Upper Push",
        completedAt: NOW - 10 * DAY_MS,
        durationSeconds: 1800,
        exercises: [
          {
            id: "ex_bench",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 185, completed: true }],
          },
        ],
        totalVolumeLbs: 1480,
      });

      const workout = makeWorkout({
        exercises: [
          {
            id: "ex_bench",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 165 }],
          },
          {
            id: "ex_squat",
            name: "Barbell Back Squat",
            sets: [{ id: "s2", reps: 5, weightLbs: 225 }],
          },
        ],
        deloadState: {
          deloadPercent: 10,
          currentStepPercent: 90,
          startedAt: NOW - DAY_MS,
          baselineWeightsLbs: {
            ex_bench: [185],
          },
        },
      });

      const result = await evaluateWorkoutDeloadStaleness(workout, NOW);
      expect(result.shouldPrompt).toBe(true);
      expect(result.staleExerciseIds).toEqual(["ex_squat"]);
    });

    it("snoozes the automatic prompt for that workout for the rest of the local calendar day and re-enables the next day", async () => {
      await appendLiftingSession({
        id: "lsess_old",
        workoutId: "lift_1",
        workoutName: "Upper Push",
        completedAt: NOW - 10 * DAY_MS,
        durationSeconds: 1800,
        exercises: [
          {
            id: "ex_bench",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 185, completed: true }],
          },
        ],
        totalVolumeLbs: 1480,
      });

      const workout1 = makeWorkout({ id: "lift_1" });
      const workout2 = makeWorkout({ id: "lift_2", name: "Other Workout" });

      expect((await evaluateWorkoutDeloadStaleness(workout1, NOW)).shouldPrompt).toBe(true);

      await dismissWorkoutDeloadPromptForToday("lift_1", NOW);
      expect(await isWorkoutDeloadSnoozedToday("lift_1", NOW)).toBe(true);
      expect(await isWorkoutDeloadSnoozedToday("lift_2", NOW)).toBe(false);

      // Same day: lift_1 snoozed, lift_2 still prompts
      const sameDayCheck = await evaluateWorkoutDeloadStaleness(workout1, NOW + 60 * 60 * 1000);
      expect(sameDayCheck.shouldPrompt).toBe(false);
      expect(sameDayCheck.snoozedToday).toBe(true);
      expect((await evaluateWorkoutDeloadStaleness(workout2, NOW)).shouldPrompt).toBe(true);

      // Next calendar day: lift_1 prompts again
      const nextDay = NOW + DAY_MS;
      expect(await isWorkoutDeloadSnoozedToday("lift_1", nextDay)).toBe(false);
      expect((await evaluateWorkoutDeloadStaleness(workout1, nextDay)).shouldPrompt).toBe(true);
    });
  });

  describe("applyDeloadToWorkout rounding & baseline snapshotting", () => {
    it("exposes 5%, 10%, and 15% options", () => {
      expect(DELOAD_PERCENT_OPTIONS).toEqual([5, 10, 15]);
    });

    it("applies 10% deload in lbs rounded down to nearest 5 lbs and snapshots baselineWeightsLbs", () => {
      const workout = makeWorkout();
      // 135 * 0.90 = 121.5 -> floors to 120 lbs
      // 200 * 0.90 = 180 -> 180 lbs
      const deloaded = applyDeloadToWorkout(workout, 10, "lbs", 1700001000000);

      expect(deloaded.exercises[0].sets[0].weightLbs).toBe(120);
      expect(deloaded.exercises[0].sets[1].weightLbs).toBe(180);
      expect(deloaded.deloadState).toEqual({
        deloadPercent: 10,
        currentStepPercent: 90,
        startedAt: 1700001000000,
        baselineWeightsLbs: {
          ex_bench: [135, 200],
        },
      });
    });

    it("applies deload in kg rounded down to nearest 2.5 kg and stores canonically in lbs", () => {
      // 60 kg * 0.90 = 54 kg -> floors to 52.5 kg
      // 100 kg * 0.85 = 85 kg -> 85 kg
      const workout = makeWorkout({
        exercises: [
          {
            id: "ex_squat",
            name: "Back Squat",
            usedBand: false,
            sets: [
              { id: "s1", reps: 5, weightLbs: kgToLbs(60) },
              { id: "s2", reps: 5, weightLbs: kgToLbs(100) },
            ],
          },
        ],
      });

      const deloaded10 = applyDeloadToWorkout(workout, 10, "kg", 1700002000000);
      expect(lbsToKg(deloaded10.exercises[0].sets[0].weightLbs)).toBeCloseTo(
        52.5,
        4
      );
      expect(lbsToKg(deloaded10.exercises[0].sets[1].weightLbs)).toBeCloseTo(
        90,
        4
      );
      expect(
        lbsToKg(deloaded10.deloadState!.baselineWeightsLbs.ex_squat[0])
      ).toBeCloseTo(60, 4);
    });

    it("clamps zero or tiny weights at >= 0", () => {
      const workout = makeWorkout({
        exercises: [
          {
            id: "ex_bw",
            name: "Bodyweight Squat",
            usedBand: false,
            sets: [
              { id: "s1", reps: 15, weightLbs: 0 },
              { id: "s2", reps: 15, weightLbs: 4 },
            ],
          },
        ],
      });

      const deloaded = applyDeloadToWorkout(workout, 15, "lbs", 1700003000000);
      expect(deloaded.exercises[0].sets[0].weightLbs).toBe(0);
      expect(deloaded.exercises[0].sets[1].weightLbs).toBe(0);
    });

    it("preserves original baselineWeightsLbs when re-deloaded while already deloading", () => {
      const workout = makeWorkout();
      const first = applyDeloadToWorkout(workout, 10, "lbs", 1700001000000);
      expect(first.exercises[0].sets[1].weightLbs).toBe(180);

      // Re-deload 10%: 180 * 0.90 = 162 -> floors to 160; baseline remains [135, 200]
      const second = applyDeloadToWorkout(first, 10, "lbs", 1700002000000);
      expect(second.exercises[0].sets[1].weightLbs).toBe(160);
      expect(second.deloadState?.baselineWeightsLbs.ex_bench).toEqual([
        135, 200,
      ]);
      expect(second.deloadState?.currentStepPercent).toBe(81);
    });
  });

  describe("partial-workout per-exercise deload", () => {
    it("reduces weights and records baselines strictly for selectedExerciseIds while leaving unselected exercises untouched", async () => {
      const logSpy = jest.spyOn(analyticsService, "logEvent");
      const multiWorkout = makeWorkout({
        id: "lift_partial",
        exercises: [
          {
            id: "ex_bench",
            name: "Barbell Bench Press",
            sets: [{ id: "s1", reps: 8, weightLbs: 200 }],
          },
          {
            id: "ex_squat",
            name: "Barbell Back Squat",
            sets: [{ id: "s2", reps: 5, weightLbs: 300 }],
          },
        ],
      });
      await saveLiftingWorkouts([multiWorkout]);

      const deloaded = await applyManualDeloadToWorkout(
        multiWorkout,
        10,
        "lbs",
        1700800000000,
        ["ex_squat"],
        "staleness_prompt"
      );

      // Bench untouched; Squat reduced 300 -> 270
      expect(deloaded.exercises[0].sets[0].weightLbs).toBe(200);
      expect(deloaded.exercises[1].sets[0].weightLbs).toBe(270);
      expect(deloaded.deloadState?.baselineWeightsLbs).toEqual({
        ex_squat: [300],
      });

      // Step-up only steps up ex_squat, leaving ex_bench untouched
      const stepped = computeStepUpWorkout(deloaded, "lbs", 1700850000000);
      expect(stepped.exercises[0].sets[0].weightLbs).toBe(200);
      expect(stepped.exercises[1].sets[0].weightLbs).toBe(285);

      // Baseline recovery checks only ex_squat
      expect(
        hasReachedBaseline(
          [
            {
              id: "ex_bench",
              name: "Barbell Bench Press",
              sets: [{ id: "s1", reps: 8, weightLbs: 150, completed: true }],
            },
            {
              id: "ex_squat",
              name: "Barbell Back Squat",
              sets: [{ id: "s2", reps: 5, weightLbs: 300, completed: true }],
            },
          ],
          deloaded.deloadState!
        )
      ).toBe(true);

      const persisted = await getLiftingWorkoutById("lift_partial");
      expect(persisted?.deloadState?.baselineWeightsLbs).toEqual({
        ex_squat: [300],
      });
      expect(logSpy).toHaveBeenCalledWith("deload_applied", {
        source: "staleness_prompt",
        deload_percent: 10,
        workout_count: 1,
        unit: "lbs",
      });
    });
  });

  describe("comeback step-up, restore, keep-current & session resolution", () => {
    it("steps up +5% of baseline rounded down to plate increment until 100%", () => {
      const workout = makeWorkout();
      const deloaded = applyDeloadToWorkout(workout, 10, "lbs", 1700000000000);
      // currentStepPercent = 90 -> next = 95
      // 135 * 0.95 = 128.25 -> 125; 200 * 0.95 = 190
      const step1 = computeStepUpWorkout(deloaded, "lbs", 1700001000000);
      expect(step1.deloadState?.currentStepPercent).toBe(95);
      expect(step1.exercises[0].sets[0].weightLbs).toBe(125);
      expect(step1.exercises[0].sets[1].weightLbs).toBe(190);

      // next = 100 -> restores exact baselines [135, 200]
      const step2 = computeStepUpWorkout(step1, "lbs", 1700002000000);
      expect(step2.deloadState?.currentStepPercent).toBe(100);
      expect(step2.exercises[0].sets[0].weightLbs).toBe(135);
      expect(step2.exercises[0].sets[1].weightLbs).toBe(200);
    });

    it("restores original baseline weights in one tap while keeping deloadState at 100% until session completes", () => {
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        15,
        "lbs",
        1700000000000
      );
      const restored = restoreBaselineWeights(deloaded, 1700001000000);

      expect(restored.exercises[0].sets[0].weightLbs).toBe(135);
      expect(restored.exercises[0].sets[1].weightLbs).toBe(200);
      expect(restored.deloadState?.currentStepPercent).toBe(100);
      expect(restored.deloadState?.baselineWeightsLbs.ex_bench).toEqual([
        135, 200,
      ]);
    });

    it("keeps current weights and clears deloadState when user opts to keep current weights", () => {
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        10,
        "lbs",
        1700000000000
      );
      const kept = keepCurrentWeightsAndClearDeload(deloaded, 1700001000000);

      expect(kept.exercises[0].sets[0].weightLbs).toBe(120);
      expect(kept.exercises[0].sets[1].weightLbs).toBe(180);
      expect(kept.deloadState).toBeUndefined();
    });

    it("evaluates hasReachedBaseline accurately", () => {
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        10,
        "lbs",
        1700000000000
      );
      const belowBaseline: LoggedLiftingExercise[] = [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 120, completed: true },
            { id: "s2", reps: 8, weightLbs: 180, completed: true },
          ],
        },
      ];
      expect(hasReachedBaseline(belowBaseline, deloaded.deloadState!)).toBe(
        false
      );

      const atBaseline: LoggedLiftingExercise[] = [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, completed: true },
            { id: "s2", reps: 8, weightLbs: 205, completed: true },
          ],
        },
      ];
      expect(hasReachedBaseline(atBaseline, deloaded.deloadState!)).toBe(true);
    });

    it("advances template by +5% after completing a deloaded session below baseline", async () => {
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        10,
        "lbs",
        1700000000000
      );
      await saveLiftingWorkouts([deloaded]);

      const logged: LoggedLiftingExercise[] = [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 120, completed: true },
            { id: "s2", reps: 8, weightLbs: 180, completed: true },
          ],
        },
      ];

      const result = await resolveDeloadAfterSession(
        deloaded.id,
        logged,
        deloaded.deloadState!,
        "lbs",
        1700100000000
      );

      expect(result.recovered).toBe(false);
      expect(result.nextStepPercent).toBe(95);

      const persisted = await getLiftingWorkoutById(deloaded.id);
      expect(persisted?.deloadState?.currentStepPercent).toBe(95);
      expect(persisted?.exercises[0].sets[0].weightLbs).toBe(125);
      expect(persisted?.exercises[0].sets[1].weightLbs).toBe(190);
    });

    it("clears deloadState and logs deload_recovered when session reaches >= 100% baseline", async () => {
      const logSpy = jest.spyOn(analyticsService, "logEvent");
      const startedAt = 1700000000000;
      const completedAt = startedAt + 5 * 24 * 60 * 60 * 1000;
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        10,
        "lbs",
        startedAt
      );
      await saveLiftingWorkouts([deloaded]);

      const logged: LoggedLiftingExercise[] = [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, completed: true },
            { id: "s2", reps: 8, weightLbs: 200, completed: true },
          ],
        },
      ];

      const result = await resolveDeloadAfterSession(
        deloaded.id,
        logged,
        deloaded.deloadState!,
        "lbs",
        completedAt
      );

      expect(result.recovered).toBe(true);
      const persisted = await getLiftingWorkoutById(deloaded.id);
      expect(persisted?.deloadState).toBeUndefined();
      expect(logSpy).toHaveBeenCalledWith("deload_recovered", {
        workout_id: deloaded.id,
        deload_percent: 10,
        days_to_recover: 5,
      });
    });

    it("does NOT resolve deload, step up, or trigger recovery for a 0-completed-set session", async () => {
      const logSpy = jest.spyOn(analyticsService, "logEvent");
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        10,
        "lbs",
        1700000000000
      );
      await saveLiftingWorkouts([deloaded]);

      const uncompletedAtBaseline: LoggedLiftingExercise[] = [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 135, completed: false },
            { id: "s2", reps: 8, weightLbs: 200, completed: false },
          ],
        },
      ];

      expect(
        hasReachedBaseline(uncompletedAtBaseline, deloaded.deloadState!)
      ).toBe(false);

      const result = await resolveDeloadAfterSession(
        deloaded.id,
        uncompletedAtBaseline,
        deloaded.deloadState!,
        "lbs",
        1700100000000
      );

      expect(result.recovered).toBe(false);
      expect(result.nextStepPercent).toBe(90);

      const persisted = await getLiftingWorkoutById(deloaded.id);
      expect(persisted?.deloadState?.currentStepPercent).toBe(90);
      expect(persisted?.exercises[0].sets[0].weightLbs).toBe(120);
      expect(logSpy).not.toHaveBeenCalledWith(
        "deload_recovered",
        expect.anything()
      );
    });

    it("does NOT apply a second +5% auto-bump when alreadySteppedUp is true", async () => {
      const deloaded = applyDeloadToWorkout(
        makeWorkout(),
        10,
        "lbs",
        1700000000000
      );
      // Simulate user manually tapping +5% step-up (90% -> 95%) during the session
      const manuallyStepped = computeStepUpWorkout(
        deloaded,
        "lbs",
        1700050000000
      );
      await saveLiftingWorkouts([manuallyStepped]);

      const logged: LoggedLiftingExercise[] = [
        {
          id: "ex_bench",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 125, completed: true },
            { id: "s2", reps: 8, weightLbs: 190, completed: true },
          ],
        },
      ];

      const result = await resolveDeloadAfterSession(
        manuallyStepped.id,
        logged,
        manuallyStepped.deloadState!,
        "lbs",
        1700100000000,
        true
      );

      expect(result.recovered).toBe(false);
      expect(result.nextStepPercent).toBe(95);

      const persisted = await getLiftingWorkoutById(manuallyStepped.id);
      expect(persisted?.deloadState?.currentStepPercent).toBe(95);
      expect(persisted?.exercises[0].sets[0].weightLbs).toBe(125);
      expect(persisted?.exercises[0].sets[1].weightLbs).toBe(190);
    });
  });

  describe("per-set band resistance compatibility", () => {
    it("scales only weighted sets and leaves band sets untouched across deload, step-up, restore, and baseline recovery", () => {
      const mixedWorkout: LiftingWorkout = {
        id: "lift_mixed_deload",
        name: "Mixed Resistance",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_mixed",
            name: "Pull-Ups & Rows",
            sets: [
              { id: "s1", reps: 8, weightLbs: 200, resistanceType: "weight" },
              {
                id: "s2",
                reps: 12,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "purple",
              },
              {
                id: "s3",
                reps: 15,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "yellow",
              },
            ],
          },
        ],
      };

      const deloaded = applyDeloadToWorkout(mixedWorkout, 10, "lbs", 1700000000000);
      expect(deloaded.exercises[0].sets[0]).toEqual({
        id: "s1",
        reps: 8,
        weightLbs: 180,
        resistanceType: "weight",
      });
      expect(deloaded.exercises[0].sets[1]).toEqual({
        id: "s2",
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "purple",
      });
      expect(deloaded.exercises[0].sets[2]).toEqual({
        id: "s3",
        reps: 15,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "yellow",
      });
      expect(deloaded.deloadState?.baselineWeightsLbs.ex_mixed).toEqual([200, 0, 0]);

      const stepped = computeStepUpWorkout(deloaded, "lbs", 1700050000000);
      expect(stepped.exercises[0].sets[0].weightLbs).toBe(190);
      expect(stepped.exercises[0].sets[1]).toEqual({
        id: "s2",
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "purple",
      });

      // Even if a user switches set 1 to band during deload, restoreBaselineWeights leaves band sets untouched
      const switchedToBand: LiftingWorkout = {
        ...deloaded,
        exercises: [
          {
            ...deloaded.exercises[0],
            sets: [
              {
                id: "s1",
                reps: 8,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "red",
              },
              ...deloaded.exercises[0].sets.slice(1),
            ],
          },
        ],
      };
      const restoredBand = restoreBaselineWeights(switchedToBand, 1700060000000);
      expect(restoredBand.exercises[0].sets[0]).toEqual({
        id: "s1",
        reps: 8,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "red",
      });

      const restoredWeighted = restoreBaselineWeights(deloaded, 1700060000000);
      expect(restoredWeighted.exercises[0].sets[0].weightLbs).toBe(200);
      expect(restoredWeighted.exercises[0].sets[1].weightLbs).toBe(0);
      expect(restoredWeighted.exercises[0].sets[1].bandColor).toBe("purple");

      // Baseline recovery evaluates only weighted sets
      expect(
        hasReachedBaseline(
          [
            {
              id: "ex_mixed",
              name: "Pull-Ups & Rows",
              sets: [
                {
                  id: "s1",
                  reps: 8,
                  weightLbs: 200,
                  resistanceType: "weight",
                  completed: true,
                },
                {
                  id: "s2",
                  reps: 12,
                  weightLbs: 0,
                  resistanceType: "band",
                  bandColor: "purple",
                  completed: true,
                },
              ],
            },
          ],
          deloaded.deloadState!
        )
      ).toBe(true);
    });
  });
});
