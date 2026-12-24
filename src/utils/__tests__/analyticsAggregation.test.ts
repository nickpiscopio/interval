import { LiftingSessionLog } from "../../model/LiftingWorkout";
import { BodyWeightLog } from "../../services/bodyWeightService";
import {
  aggregateBodyWeightSeries,
  aggregateExerciseProgressionSeries,
  aggregateTotalVolumeSeries,
  calculateEpleyEst1RM,
  getLoggedExerciseOptions,
  getTimeRangeCutoffTimestamp,
} from "../analyticsAggregation";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 5, 15, 12, 0, 0, 0).getTime(); // June 15, 2026

function makeSession(
  id: string,
  daysAgo: number,
  exercises: LiftingSessionLog["exercises"],
  totalVolumeLbs?: number
): LiftingSessionLog {
  const completedAt = NOW - daysAgo * DAY_MS;
  return {
    id,
    workoutId: "w1",
    workoutName: "Upper Body",
    completedAt,
    durationSeconds: 1800,
    exercises,
    totalVolumeLbs: totalVolumeLbs ?? 0,
  };
}

describe("analyticsAggregation", () => {
  const sessions: LiftingSessionLog[] = [
    // 200 days ago (outside 1M/3M/6M, inside 1Y/ALL)
    makeSession(
      "s1",
      200,
      [
        {
          id: "ex1",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "set1", reps: 10, weightLbs: 135, completed: true },
            { id: "set2", reps: 8, weightLbs: 155, completed: true },
          ],
        },
      ],
      10 * 135 + 8 * 155 // 2590
    ),
    // 45 days ago (outside 1M, inside 3M/6M/1Y/ALL)
    makeSession(
      "s2",
      45,
      [
        {
          id: "ex2",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [
            { id: "set3", reps: 5, weightLbs: 185, completed: true },
            { id: "set4", reps: 5, weightLbs: 205, completed: false }, // incomplete set ignored
          ],
        },
        {
          id: "ex3",
          name: "Custom Cable Row",
          usedBand: false,
          sets: [{ id: "set5", reps: 12, weightLbs: 100, completed: true }],
        },
      ],
      5 * 185 + 12 * 100 // 2125
    ),
    // 5 days ago (inside 1M) — two sessions on the same day should aggregate volume
    makeSession(
      "s3a",
      5,
      [
        {
          id: "ex4",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          usedBand: false,
          sets: [{ id: "set6", reps: 5, weightLbs: 200, completed: true }],
        },
      ],
      1000
    ),
    makeSession(
      "s3b",
      5,
      [
        {
          id: "ex5",
          name: "custom cable row",
          usedBand: false,
          sets: [{ id: "set7", reps: 10, weightLbs: 110, completed: true }],
        },
      ],
      1100
    ),
  ];

  it("computes time range cutoffs accurately for 1M, 3M, 6M, 1Y, and ALL", () => {
    expect(getTimeRangeCutoffTimestamp("ALL", NOW)).toBeNull();
    expect(getTimeRangeCutoffTimestamp("1M", NOW)).toBe(NOW - 30 * DAY_MS);
    expect(getTimeRangeCutoffTimestamp("3M", NOW)).toBe(NOW - 90 * DAY_MS);
    expect(getTimeRangeCutoffTimestamp("6M", NOW)).toBe(NOW - 180 * DAY_MS);
    expect(getTimeRangeCutoffTimestamp("1Y", NOW)).toBe(NOW - 365 * DAY_MS);
  });

  it("aggregates total lifting volume per day in lbs and kg across time ranges", () => {
    const allLbs = aggregateTotalVolumeSeries(sessions, "lbs", "ALL", NOW);
    expect(allLbs).toHaveLength(3);
    expect(allLbs.map((p) => p.value)).toEqual([2590, 2125, 2100]);

    const oneMonthLbs = aggregateTotalVolumeSeries(sessions, "lbs", "1M", NOW);
    expect(oneMonthLbs).toHaveLength(1);
    expect(oneMonthLbs[0].value).toBe(2100);

    const threeMonthKg = aggregateTotalVolumeSeries(sessions, "kg", "3M", NOW);
    expect(threeMonthKg).toHaveLength(2);
    // 2125 lbs * 0.45359237 = 963.88 -> 963.9 kg
    expect(threeMonthKg[0].value).toBeCloseTo(963.9, 1);
    // 2100 lbs * 0.45359237 = 952.54 -> 952.5 kg
    expect(threeMonthKg[1].value).toBeCloseTo(952.5, 1);
  });

  it("extracts unique logged exercise options sorted by most recently performed", () => {
    const options = getLoggedExerciseOptions(sessions);
    expect(options).toHaveLength(2);
    expect(options.map((o) => o.key)).toEqual([
      "id:barbell-bench-press",
      "name:custom cable row",
    ]);
    expect(options[0].sessionCount).toBe(3);
    expect(options[1].sessionCount).toBe(2);
  });

  it("aggregates per-exercise max working weight progression ignoring incomplete sets", () => {
    const benchLbs = aggregateExerciseProgressionSeries(
      sessions,
      "id:barbell-bench-press",
      "lbs",
      "ALL",
      NOW
    );
    expect(benchLbs).toHaveLength(3);
    // s1 max=155, s2 max=185 (205 was incomplete), s3a max=200
    expect(benchLbs.map((p) => p.value)).toEqual([155, 185, 200]);

    const benchKg = aggregateExerciseProgressionSeries(
      sessions,
      "id:barbell-bench-press",
      "kg",
      "3M",
      NOW
    );
    expect(benchKg).toHaveLength(2);
    expect(benchKg[0].value).toBeCloseTo(83.9, 1);
    expect(benchKg[1].value).toBeCloseTo(90.7, 1);

    const rowLbs = aggregateExerciseProgressionSeries(
      sessions,
      "name:custom cable row",
      "lbs",
      "ALL",
      NOW
    );
    expect(rowLbs.map((p) => p.value)).toEqual([100, 110]);
  });

  it("aggregates body weight series with unit conversion and time-range filtering", () => {
    const logs: BodyWeightLog[] = [
      {
        id: "bw1",
        date: "2025-01-10",
        timestamp: NOW - 520 * DAY_MS,
        weightLbs: 190,
      },
      {
        id: "bw2",
        date: "2026-05-01",
        timestamp: NOW - 45 * DAY_MS,
        weightLbs: 184,
      },
      {
        id: "bw3",
        date: "2026-06-10",
        timestamp: NOW - 5 * DAY_MS,
        weightLbs: 180,
      },
    ];

    const allLbs = aggregateBodyWeightSeries(logs, "lbs", "ALL", NOW);
    expect(allLbs.map((p) => p.value)).toEqual([190, 184, 180]);

    const oneYearLbs = aggregateBodyWeightSeries(logs, "lbs", "1Y", NOW);
    expect(oneYearLbs.map((p) => p.value)).toEqual([184, 180]);

    const oneMonthKg = aggregateBodyWeightSeries(logs, "kg", "1M", NOW);
    expect(oneMonthKg).toHaveLength(1);
    expect(oneMonthKg[0].value).toBeCloseTo(81.6, 1);
  });

  it("evaluates only weighted sets in volume and exercise progression charts while ignoring band sets", () => {
    const bandOnlySession: LiftingSessionLog = {
      id: "sess_band_only",
      workoutId: "w_band",
      workoutName: "Band Mobility",
      completedAt: NOW - 4 * DAY_MS,
      durationSeconds: 900,
      totalVolumeLbs: 0,
      exercises: [
        {
          id: "ex_pull_apart",
          exerciseId: "band_pull_apart",
          name: "Band Pull-Apart",
          sets: [
            {
              id: "b1",
              reps: 15,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "red",
              completed: true,
            },
            {
              id: "b2",
              reps: 15,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "blue",
              completed: true,
            },
          ],
        },
      ],
    };

    const mixedSession: LiftingSessionLog = {
      id: "sess_mixed",
      workoutId: "w_mixed",
      workoutName: "Mixed Pull",
      completedAt: NOW - 2 * DAY_MS,
      durationSeconds: 1800,
      totalVolumeLbs: 0, // force recomputation from sets
      exercises: [
        {
          id: "ex_lat",
          exerciseId: "lat_pulldown",
          name: "Lat Pulldown",
          sets: [
            {
              id: "m1",
              reps: 10,
              weightLbs: 120,
              resistanceType: "weight",
              completed: true,
            },
            {
              id: "m2",
              reps: 12,
              weightLbs: 50, // stale non-zero value on band set must still be excluded
              resistanceType: "band",
              bandColor: "green",
              completed: true,
            },
          ],
        },
      ],
    };

    const volumeSeries = aggregateTotalVolumeSeries(
      [bandOnlySession, mixedSession],
      "lbs",
      "ALL",
      NOW
    );
    expect(volumeSeries).toHaveLength(1);
    expect(volumeSeries[0].value).toBe(1200);

    const options = getLoggedExerciseOptions([bandOnlySession, mixedSession]);
    expect(options.map((o) => o.key)).toEqual(["id:lat_pulldown"]);

    const progression = aggregateExerciseProgressionSeries(
      [bandOnlySession, mixedSession],
      "id:lat_pulldown",
      "lbs",
      "ALL",
      NOW
    );
    expect(progression.map((p) => p.value)).toEqual([120]);
  });

  it("computes Epley Estimated 1RM with 1-rep exact weight and 15-rep cap", () => {
    // 1-rep set returns exact lifted weight
    expect(calculateEpleyEst1RM(225, 1)).toBe(225);
    // Standard weighted set: 200 * (1 + 5/30) = 233.3333...
    expect(calculateEpleyEst1RM(200, 5)).toBeCloseTo(233.3333, 3);
    // 15-rep cap is inclusive: 150 * (1 + 15/30) = 225
    expect(calculateEpleyEst1RM(150, 15)).toBeCloseTo(225, 3);
    // Sets over 15 reps are excluded
    expect(calculateEpleyEst1RM(150, 16)).toBeNull();
    expect(calculateEpleyEst1RM(100, 25)).toBeNull();
    // Invalid weight or reps return null
    expect(calculateEpleyEst1RM(0, 5)).toBeNull();
    expect(calculateEpleyEst1RM(-10, 5)).toBeNull();
    expect(calculateEpleyEst1RM(135, 0)).toBeNull();
    expect(calculateEpleyEst1RM(Number.NaN, 5)).toBeNull();
  });

  it("computes daily Estimated 1RM and 3-session trailing rolling average in lbs and kg", () => {
    const progSessions: LiftingSessionLog[] = [
      // Day 1 (40 days ago): 135x10 (180), 155x8 (196.333...), 205x5 incomplete (ignored), 250x5 band (ignored)
      makeSession("p1", 40, [
        {
          id: "ex-p1",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          sets: [
            { id: "s1", reps: 10, weightLbs: 135, completed: true },
            { id: "s2", reps: 8, weightLbs: 155, completed: true },
            { id: "s3", reps: 5, weightLbs: 205, completed: false },
            {
              id: "s4",
              reps: 5,
              weightLbs: 250,
              resistanceType: "band",
              bandColor: "red",
              completed: true,
            },
          ],
        },
      ]),
      // Day 2 (30 days ago): 185x5 (215.833...)
      makeSession("p2", 30, [
        {
          id: "ex-p2",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          sets: [{ id: "s5", reps: 5, weightLbs: 185, completed: true }],
        },
      ]),
      // Day 3 (20 days ago): 225x1 (225 exact)
      makeSession("p3", 20, [
        {
          id: "ex-p3",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          sets: [{ id: "s6", reps: 1, weightLbs: 225, completed: true }],
        },
      ]),
      // Day 4 (10 days ago): 100x20 (>15 reps only -> maxWeight 100, Est. 1RM null)
      makeSession("p4", 10, [
        {
          id: "ex-p4",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          sets: [{ id: "s7", reps: 20, weightLbs: 100, completed: true }],
        },
      ]),
      // Day 5 (5 days ago): 210x5 (245)
      makeSession("p5", 5, [
        {
          id: "ex-p5",
          exerciseId: "barbell-bench-press",
          name: "Barbell Bench Press",
          sets: [{ id: "s8", reps: 5, weightLbs: 210, completed: true }],
        },
      ]),
    ];

    const lbsSeries = aggregateExerciseProgressionSeries(
      progSessions,
      "id:barbell-bench-press",
      "lbs",
      "ALL",
      NOW
    );

    expect(lbsSeries).toHaveLength(5);
    expect(lbsSeries.map((p) => p.maxWeight)).toEqual([155, 185, 225, 100, 210]);
    expect(lbsSeries.map((p) => p.dailyEst1RM)).toEqual([
      196.3,
      215.8,
      225,
      null,
      245,
    ]);

    // Trailing 3-session rolling averages (in canonical lbs):
    // Day 1: 196.333 -> 196.3
    // Day 2: (196.333 + 215.833) / 2 = 206.083 -> 206.1
    // Day 3: (196.333 + 215.833 + 225) / 3 = 212.389 -> 212.4
    // Day 4: >15 reps only -> null
    // Day 5: (215.833 + 225 + 245) / 3 = 228.611 -> 228.6
    expect(lbsSeries.map((p) => p.rollingAvgEst1RM)).toEqual([
      196.3,
      206.1,
      212.4,
      null,
      228.6,
    ]);

    // Verify canonical lbs -> kg conversion at display boundary
    const kgSeries = aggregateExerciseProgressionSeries(
      progSessions,
      "id:barbell-bench-press",
      "kg",
      "ALL",
      NOW
    );
    // 225 lbs * 0.45359237 = 102.058 -> 102.1 kg
    expect(kgSeries[2].dailyEst1RM).toBeCloseTo(102.1, 1);
    // 228.611 lbs * 0.45359237 = 103.696 -> 103.7 kg
    expect(kgSeries[4].rollingAvgEst1RM).toBeCloseTo(103.7, 1);
    expect(kgSeries[3].dailyEst1RM).toBeNull();
    expect(kgSeries[3].rollingAvgEst1RM).toBeNull();
  });
});
