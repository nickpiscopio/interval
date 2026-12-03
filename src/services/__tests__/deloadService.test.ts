import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DELOAD_PERCENT_OPTIONS,
  SEVEN_DAYS_MS,
  applyDeloadToAllWorkouts,
  applyDeloadToWorkout,
  computeStepUpWorkout,
  dismissDeloadPromptForGap,
  getLastActivityTimestamp,
  hasReachedBaseline,
  keepCurrentWeightsAndClearDeload,
  resolveDeloadAfterSession,
  restoreBaselineWeights,
  shouldPromptInactivityDeload,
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

  describe("cross-workout 7-day inactivity detection", () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const NOW = 1700000000000 + 20 * DAY_MS;

    it("does not prompt when user has no completed workouts of any kind", async () => {
      await saveLiftingWorkouts([makeWorkout()]);
      const result = await shouldPromptInactivityDeload(NOW);
      expect(result.shouldPrompt).toBe(false);
      expect(result.lastActivityTimestamp).toBeUndefined();
    });

    it("does not prompt when user has zero weight lifting workouts even after 7+ days inactive", async () => {
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: NOW - 10 * DAY_MS,
      });

      const result = await shouldPromptInactivityDeload(NOW);
      expect(result.shouldPrompt).toBe(false);
    });

    it("does not prompt when last HIIT workout was fewer than 7 days ago", async () => {
      await saveLiftingWorkouts([makeWorkout()]);
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: NOW - (SEVEN_DAYS_MS - 1000),
      });

      const result = await shouldPromptInactivityDeload(NOW);
      expect(result.shouldPrompt).toBe(false);
    });

    it("does not prompt when lifting session is recent even if HIIT timestamp is old", async () => {
      await saveLiftingWorkouts([makeWorkout()]);
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: NOW - 14 * DAY_MS,
      });
      await appendLiftingSession({
        id: "lsess_1",
        workoutId: "lift_1",
        workoutName: "Upper Push",
        completedAt: NOW - 2 * DAY_MS,
        durationSeconds: 1800,
        exercises: [],
        totalVolumeLbs: 0,
      });

      const lastTs = await getLastActivityTimestamp();
      expect(lastTs).toBe(NOW - 2 * DAY_MS);

      const result = await shouldPromptInactivityDeload(NOW);
      expect(result.shouldPrompt).toBe(false);
    });

    it("prompts when both HIIT and lifting activity are >= 7 days old and user has >= 1 lifting workout", async () => {
      await saveLiftingWorkouts([makeWorkout()]);
      const lastActivity = NOW - 8 * DAY_MS;
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: lastActivity,
      });

      const result = await shouldPromptInactivityDeload(NOW);
      expect(result.shouldPrompt).toBe(true);
      expect(result.daysInactive).toBe(8);
      expect(result.lastActivityTimestamp).toBe(lastActivity);
    });

    it("snoozes prompt for the dismissed inactivity gap and re-prompts only after a newer workout + 7 more days", async () => {
      await saveLiftingWorkouts([makeWorkout()]);
      const firstGapTs = NOW - 9 * DAY_MS;
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: firstGapTs,
      });

      expect((await shouldPromptInactivityDeload(NOW)).shouldPrompt).toBe(true);

      await dismissDeloadPromptForGap(firstGapTs);
      expect((await shouldPromptInactivityDeload(NOW)).shouldPrompt).toBe(false);
      // Even 20 days later for the SAME gap, still snoozed
      expect(
        (await shouldPromptInactivityDeload(NOW + 20 * DAY_MS)).shouldPrompt
      ).toBe(false);

      // User completes a workout, then goes inactive for 7+ days again
      const secondActivityTs = NOW + 21 * DAY_MS;
      await saveUserStats({
        ...DEFAULT_USER_STATS,
        lastWorkoutCompletionTimestamp: secondActivityTs,
      });
      expect(
        (await shouldPromptInactivityDeload(secondActivityTs + 7 * DAY_MS))
          .shouldPrompt
      ).toBe(true);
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

  describe("applyDeloadToAllWorkouts", () => {
    it("deloads all persisted lifting workouts, snoozes the gap, and logs deload_applied", async () => {
      const logSpy = jest.spyOn(analyticsService, "logEvent");
      await saveLiftingWorkouts([
        makeWorkout({ id: "lift_1" }),
        makeWorkout({ id: "lift_2", name: "Lower" }),
      ]);

      const updated = await applyDeloadToAllWorkouts(
        10,
        "lbs",
        1700000000000,
        1700800000000
      );

      expect(updated).toHaveLength(2);
      expect(updated[0].exercises[0].sets[0].weightLbs).toBe(120);
      expect(updated[1].exercises[0].sets[1].weightLbs).toBe(180);

      const persisted = await getLiftingWorkoutById("lift_2");
      expect(persisted?.deloadState?.deloadPercent).toBe(10);
      expect(logSpy).toHaveBeenCalledWith("deload_applied", {
        source: "inactivity_prompt",
        deload_percent: 10,
        workout_count: 2,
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
