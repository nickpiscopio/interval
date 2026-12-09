import AsyncStorage from "@react-native-async-storage/async-storage";
import { getRoutineById, upsertRoutine } from "../routineService";
import {
  BAND_COLORS,
  BAND_COLOR_HEX,
  LiftingWorkout,
  LiftingSessionLog,
  calculateExerciseVolumeLbs,
  calculateSessionVolumeLbs,
  isValidBandColor,
  normalizeBandColors,
} from "../../model/LiftingWorkout";
import {
  LIFTING_WORKOUTS_STORAGE_KEY,
  LIFTING_SESSIONS_STORAGE_KEY,
  UNIFIED_WORKOUT_ORDER_STORAGE_KEY,
  getLiftingWorkouts,
  saveLiftingWorkouts,
  getLiftingWorkoutById,
  upsertLiftingWorkout,
  deleteLiftingWorkouts,
  getLiftingSessions,
  getLiftingSessionsForWorkout,
  appendLiftingSession,
  completeLiftingSession,
  getUnifiedWorkoutOrder,
  saveUnifiedWorkoutOrder,
  mergeUnifiedWorkouts,
} from "../liftingService";
import { Timer } from "../../model/Timer";

function makeWorkout(overrides: Partial<LiftingWorkout> = {}): LiftingWorkout {
  return {
    id: "lift_1",
    name: "Upper Push",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    exercises: [
      {
        id: "ex_1",
        exerciseId: "barbell_bench_press",
        name: "Barbell Bench Press",
        notes: "Pause on chest",
        usedBand: false,
        sets: [
          { id: "s1", reps: 8, weightLbs: 135 },
          { id: "s2", reps: 8, weightLbs: 155 },
        ],
      },
    ],
    ...overrides,
  };
}

function makeTimer(id: string, name: string): Timer {
  return {
    id,
    name,
    rounds: 3,
    intervals: [{ id: "i1", name: "Work", duration: 30, color: "#1ACC6C" }],
    createdAt: 1700000000000,
  };
}

describe("LiftingWorkout model helpers", () => {
  it("defines the 7 resistance band colors ordered light-to-heavy including orange (#F97316)", () => {
    expect(BAND_COLORS).toEqual([
      "yellow",
      "orange",
      "red",
      "green",
      "blue",
      "purple",
      "black",
    ]);
    expect(BAND_COLOR_HEX.orange).toBe("#F97316");
    for (const color of BAND_COLORS) {
      expect(BAND_COLOR_HEX[color]).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(isValidBandColor(color)).toBe(true);
    }
    expect(isValidBandColor("pink")).toBe(false);
    expect(isValidBandColor(undefined)).toBe(false);
  });

  it("normalizes bandColors by deduplicating, filtering invalid entries, and sorting light-to-heavy", () => {
    expect(
      normalizeBandColors(["black", "yellow", "orange", "yellow", "invalid"])
    ).toEqual(["yellow", "orange", "black"]);
    expect(normalizeBandColors([], "purple")).toEqual(["purple"]);
    expect(normalizeBandColors(undefined, "orange")).toEqual(["orange"]);
    expect(normalizeBandColors(undefined, undefined)).toEqual(["red"]);
  });

  it("calculates exercise and session volume in lbs across completed sets only", () => {
    const sets = [
      { id: "s1", reps: 10, weightLbs: 100, completed: true },
      { id: "s2", reps: 8, weightLbs: 120, completed: true },
      { id: "s3", reps: 8, weightLbs: 120, completed: false },
    ];
    expect(calculateExerciseVolumeLbs(sets)).toBe(10 * 100 + 8 * 120);

    expect(
      calculateSessionVolumeLbs([
        {
          id: "ex_1",
          name: "Bench Press",
          usedBand: false,
          sets,
        },
        {
          id: "ex_2",
          name: "Band Pull-Apart",
          usedBand: true,
          bandColor: "red",
          sets: [{ id: "s4", reps: 15, weightLbs: 0, completed: true }],
        },
      ])
    ).toBe(1960);
  });
});

describe("liftingService persistence", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("returns empty arrays when storage is empty or corrupted", async () => {
    expect(await getLiftingWorkouts()).toEqual([]);
    expect(await getLiftingSessions()).toEqual([]);
    expect(await getUnifiedWorkoutOrder()).toEqual([]);

    await AsyncStorage.setItem(LIFTING_WORKOUTS_STORAGE_KEY, "{not-json");
    await AsyncStorage.setItem(LIFTING_SESSIONS_STORAGE_KEY, "null");
    await AsyncStorage.setItem(UNIFIED_WORKOUT_ORDER_STORAGE_KEY, "invalid");

    expect(await getLiftingWorkouts()).toEqual([]);
    expect(await getLiftingSessions()).toEqual([]);
    expect(await getUnifiedWorkoutOrder()).toEqual([]);
  });

  it("upserts, fetches by id, and deletes lifting workout templates", async () => {
    const w1 = makeWorkout({ id: "lift_1", name: "Push Day" });
    const w2 = makeWorkout({ id: "lift_2", name: "Pull Day" });

    await upsertLiftingWorkout(w1);
    await upsertLiftingWorkout(w2);

    const stored = await getLiftingWorkouts();
    expect(stored).toHaveLength(2);
    expect((await getLiftingWorkoutById("lift_2"))?.name).toBe("Pull Day");

    // Update existing template in place
    await upsertLiftingWorkout({ ...w1, name: "Push Day v2" });
    const updated = await getLiftingWorkouts();
    expect(updated).toHaveLength(2);
    expect(updated[0].name).toBe("Push Day v2");

    // Delete one template
    const afterDelete = await deleteLiftingWorkouts(["lift_1"]);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe("lift_2");
  });

  it("appends timestamped session logs and filters by workoutId", async () => {
    const session1: LiftingSessionLog = {
      id: "sess_1",
      workoutId: "lift_1",
      workoutName: "Push Day",
      completedAt: 1700001000000,
      durationSeconds: 1800,
      exercises: [
        {
          id: "ex_1",
          name: "Bench Press",
          usedBand: false,
          sets: [{ id: "s1", reps: 10, weightLbs: 135, completed: true }],
        },
      ],
      totalVolumeLbs: 1350,
    };
    const session2: LiftingSessionLog = {
      ...session1,
      id: "sess_2",
      workoutId: "lift_2",
      workoutName: "Pull Day",
      completedAt: 1700002000000,
    };

    await appendLiftingSession(session1);
    await appendLiftingSession(session2);

    const all = await getLiftingSessions();
    expect(all).toHaveLength(2);

    const onlyLift1 = await getLiftingSessionsForWorkout("lift_1");
    expect(onlyLift1).toHaveLength(1);
    expect(onlyLift1[0].id).toBe("sess_1");
  });

  it("completeLiftingSession appends session with totalVolumeLbs and updates template last-performed values", async () => {
    const template = makeWorkout({
      id: "lift_push",
      name: "Push",
      exercises: [
        {
          id: "ex_1",
          exerciseId: "barbell_bench_press",
          name: "Bench Press",
          notes: "Old note",
          usedBand: false,
          sets: [
            { id: "s1", reps: 8, weightLbs: 135 },
            { id: "s2", reps: 8, weightLbs: 135 },
          ],
        },
      ],
    });
    await saveLiftingWorkouts([template]);

    const completedAt = 1700050000000;
    const { session, updatedWorkout } = await completeLiftingSession({
      workoutId: "lift_push",
      workoutName: "Push",
      routineId: "routine_1",
      routineSlotId: "slot_2",
      completedAt,
      durationSeconds: 2400,
      exercises: [
        {
          id: "ex_1",
          exerciseId: "barbell_bench_press",
          name: "Bench Press",
          notes: "Felt strong, add 5 lbs next time",
          usedBand: true,
          bandColor: "purple",
          sets: [
            { id: "s1", reps: 10, weightLbs: 145, completed: true },
            { id: "s2", reps: 9, weightLbs: 145, completed: true },
            { id: "s3", reps: 8, weightLbs: 145, completed: false },
          ],
        },
      ],
    });

    // Session log persisted with exact volume of completed sets only: (10 + 9) * 145 = 2755
    expect(session.totalVolumeLbs).toBe(2755);
    expect(session.routineId).toBe("routine_1");
    expect(session.routineSlotId).toBe("slot_2");
    expect(session.completedAt).toBe(completedAt);

    const sessions = await getLiftingSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].totalVolumeLbs).toBe(2755);

    // Template updated with lastPerformedAt and new sets/notes; deprecated band fields derived from canonical sets
    expect(updatedWorkout?.lastPerformedAt).toBe(completedAt);
    expect(updatedWorkout?.exercises[0].notes).toBe(
      "Felt strong, add 5 lbs next time"
    );
    expect(updatedWorkout?.exercises[0].usedBand).toBe(false);
    expect(updatedWorkout?.exercises[0].bandColor).toBeUndefined();
    expect(updatedWorkout?.exercises[0].sets).toEqual([
      { id: "s1", reps: 10, weightLbs: 145, resistanceType: "weight" },
      { id: "s2", reps: 9, weightLbs: 145, resistanceType: "weight" },
      { id: "s3", reps: 8, weightLbs: 145, resistanceType: "weight" },
    ]);

    const reloaded = await getLiftingWorkoutById("lift_push");
    expect(reloaded?.lastPerformedAt).toBe(completedAt);
  });

  it("idempotently migrates legacy exercise-level band workouts and session logs on load", async () => {
    const legacyWorkouts = [
      {
        id: "legacy_band_workout",
        name: "Band & Weights",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_band_blue",
            name: "Band Pull-Apart",
            usedBand: true,
            bandColor: "blue",
            sets: [
              { id: "s1", reps: 15, weightLbs: 0 },
              { id: "s2", reps: 12, weightLbs: 25 },
            ],
          },
          {
            id: "ex_band_default_color",
            name: "Band Face Pull",
            usedBand: true,
            sets: [{ id: "s3", reps: 20, weightLbs: 0 }],
          },
        ],
      },
    ];

    const legacySessions = [
      {
        id: "legacy_sess_1",
        workoutId: "legacy_band_workout",
        workoutName: "Band & Weights",
        completedAt: 1700005000000,
        durationSeconds: 900,
        totalVolumeLbs: 300,
        exercises: [
          {
            id: "ex_band_blue",
            name: "Band Pull-Apart",
            usedBand: true,
            bandColor: "green",
            sets: [
              { id: "s1", reps: 15, weightLbs: 0, completed: true },
              { id: "s2", reps: 12, weightLbs: 25, completed: true },
            ],
          },
        ],
      },
    ];

    await AsyncStorage.setItem(
      LIFTING_WORKOUTS_STORAGE_KEY,
      JSON.stringify(legacyWorkouts)
    );
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(legacySessions)
    );

    const migratedWorkouts = await getLiftingWorkouts();
    expect(migratedWorkouts[0].exercises[0].sets).toEqual([
      {
        id: "s1",
        reps: 15,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "blue",
        bandColors: ["blue"],
      },
      {
        id: "s2",
        reps: 12,
        weightLbs: 25,
        resistanceType: "weight",
      },
    ]);
    expect(migratedWorkouts[0].exercises[1].sets).toEqual([
      {
        id: "s3",
        reps: 20,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "red",
        bandColors: ["red"],
      },
    ]);

    // Saving and loading again is idempotent
    await saveLiftingWorkouts(migratedWorkouts);
    const reloadedWorkouts = await getLiftingWorkouts();
    expect(reloadedWorkouts).toEqual(migratedWorkouts);

    const migratedSessions = await getLiftingSessions();
    expect(migratedSessions[0].exercises[0].sets).toEqual([
      {
        id: "s1",
        reps: 15,
        weightLbs: 0,
        completed: true,
        resistanceType: "band",
        bandColor: "green",
        bandColors: ["green"],
      },
      {
        id: "s2",
        reps: 12,
        weightLbs: 25,
        completed: true,
        resistanceType: "weight",
      },
    ]);
  });

  it("clears deprecated usedBand and bandColor when a legacy exercise has usedBand: true but all sets are weighted", async () => {
    const legacyWeightedWorkouts = [
      {
        id: "legacy_weighted_band_flag",
        name: "Weighted Only",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_weighted",
            name: "Barbell Squat",
            usedBand: true,
            bandColor: "purple",
            sets: [
              { id: "s1", reps: 5, weightLbs: 185 },
              { id: "s2", reps: 5, weightLbs: 205 },
            ],
          },
        ],
      },
    ];

    const legacyWeightedSessions = [
      {
        id: "legacy_weighted_sess",
        workoutId: "legacy_weighted_band_flag",
        workoutName: "Weighted Only",
        completedAt: 1700005000000,
        durationSeconds: 1200,
        totalVolumeLbs: 1950,
        exercises: [
          {
            id: "ex_weighted",
            name: "Barbell Squat",
            usedBand: true,
            bandColor: "purple",
            sets: [
              { id: "s1", reps: 5, weightLbs: 185, completed: true },
              { id: "s2", reps: 5, weightLbs: 205, completed: true },
            ],
          },
        ],
      },
    ];

    await AsyncStorage.setItem(
      LIFTING_WORKOUTS_STORAGE_KEY,
      JSON.stringify(legacyWeightedWorkouts)
    );
    await AsyncStorage.setItem(
      LIFTING_SESSIONS_STORAGE_KEY,
      JSON.stringify(legacyWeightedSessions)
    );

    const [workout] = await getLiftingWorkouts();
    expect(workout.exercises[0].usedBand).toBe(false);
    expect(workout.exercises[0].bandColor).toBeUndefined();
    expect(workout.exercises[0].sets).toEqual([
      { id: "s1", reps: 5, weightLbs: 185, resistanceType: "weight" },
      { id: "s2", reps: 5, weightLbs: 205, resistanceType: "weight" },
    ]);

    const [session] = await getLiftingSessions();
    expect(session.exercises[0].usedBand).toBe(false);
    expect(session.exercises[0].bandColor).toBeUndefined();
    expect(session.exercises[0].sets).toEqual([
      {
        id: "s1",
        reps: 5,
        weightLbs: 185,
        completed: true,
        resistanceType: "weight",
      },
      {
        id: "s2",
        reps: 5,
        weightLbs: 205,
        completed: true,
        resistanceType: "weight",
      },
    ]);
  });

  it("persists mixed per-set weight and band colors across upsert and completeLiftingSession", async () => {
    const workout = makeWorkout({
      id: "lift_mixed",
      name: "Mixed Resistance",
      exercises: [
        {
          id: "ex_1",
          name: "Lat Pulldown",
          sets: [
            { id: "s1", reps: 10, weightLbs: 100, resistanceType: "weight" },
            {
              id: "s2",
              reps: 12,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "yellow",
            },
            {
              id: "s3",
              reps: 12,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: "purple",
            },
          ],
        },
      ],
    });

    await upsertLiftingWorkout(workout);
    const loaded = await getLiftingWorkoutById("lift_mixed");
    expect(loaded?.exercises[0].sets).toEqual([
      { id: "s1", reps: 10, weightLbs: 100, resistanceType: "weight" },
      {
        id: "s2",
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "yellow",
        bandColors: ["yellow"],
      },
      {
        id: "s3",
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "purple",
        bandColors: ["purple"],
      },
    ]);

    const { session, updatedWorkout } = await completeLiftingSession({
      workoutId: "lift_mixed",
      workoutName: "Mixed Resistance",
      completedAt: 1700060000000,
      durationSeconds: 1200,
      exercises: [
        {
          id: "ex_1",
          name: "Lat Pulldown",
          sets: [
            {
              id: "s1",
              reps: 10,
              weightLbs: 110,
              resistanceType: "weight",
              completed: true,
            },
            {
              id: "s2",
              reps: 15,
              weightLbs: 0,
              resistanceType: "band",
              bandColors: ["black", "orange", "orange"],
              completed: true,
            },
          ],
        },
      ],
    });

    expect(session.totalVolumeLbs).toBe(1100);
    expect(updatedWorkout?.exercises[0].sets).toEqual([
      { id: "s1", reps: 10, weightLbs: 110, resistanceType: "weight" },
      {
        id: "s2",
        reps: 15,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "orange",
        bandColors: ["orange", "black"],
      },
    ]);
  });

  it("merges timers and lifting workouts respecting saved unified order and appending new items", async () => {
    const timers = [makeTimer("t1", "HIIT 1"), makeTimer("t2", "HIIT 2")];
    const workouts = [
      makeWorkout({ id: "l1", name: "Lift 1" }),
      makeWorkout({ id: "l2", name: "Lift 2" }),
    ];

    const savedOrder = [
      { type: "lifting" as const, id: "l2" },
      { type: "timer" as const, id: "t1" },
      { type: "timer" as const, id: "stale_deleted" },
    ];
    await saveUnifiedWorkoutOrder(savedOrder);
    const loadedOrder = await getUnifiedWorkoutOrder();

    const merged = mergeUnifiedWorkouts(timers, workouts, loadedOrder);
    expect(merged.map((item) => item.key)).toEqual([
      "lifting:l2",
      "timer:t1",
      "timer:t2",
      "lifting:l1",
    ]);
  });

  it("does NOT advance routine headIndex when a Routine-launched lifting session has 0 sets with reps > 0", async () => {
    await upsertRoutine({
      id: "r_zero_reps",
      name: "PPL",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_push", workoutType: "lifting", workoutId: "lift_push" },
        { slotId: "s_pull", workoutType: "lifting", workoutId: "lift_pull" },
      ],
    });

    await completeLiftingSession({
      workoutId: "lift_push",
      workoutName: "Push",
      routineId: "r_zero_reps",
      routineSlotId: "s_push",
      completedAt: 1700050000000,
      durationSeconds: 30,
      exercises: [
        {
          id: "ex_1",
          name: "Bench Press",
          usedBand: false,
          sets: [
            { id: "s1", reps: 0, weightLbs: 135, completed: false },
            { id: "s2", reps: 0, weightLbs: 135, completed: false },
          ],
        },
      ],
    });

    const routine = await getRoutineById("r_zero_reps");
    expect(routine?.headIndex).toBe(0);
    expect(routine?.lastPerformedAt).toBeUndefined();
  });

  it("advances routine headIndex when a Routine-launched lifting session has at least 1 set with reps > 0 (even with 0 lbs bodyweight/band)", async () => {
    await upsertRoutine({
      id: "r_band_qual",
      name: "Band Split",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_push", workoutType: "lifting", workoutId: "lift_push" },
        { slotId: "s_pull", workoutType: "lifting", workoutId: "lift_pull" },
      ],
    });

    await completeLiftingSession({
      workoutId: "lift_push",
      workoutName: "Push",
      routineId: "r_band_qual",
      routineSlotId: "s_push",
      completedAt: 1700050000000,
      durationSeconds: 600,
      exercises: [
        {
          id: "ex_1",
          name: "Band Pull-Apart",
          usedBand: true,
          bandColor: "red",
          sets: [{ id: "s1", reps: 15, weightLbs: 0, completed: true }],
        },
      ],
    });

    const routine = await getRoutineById("r_band_qual");
    expect(routine?.headIndex).toBe(1);
    expect(routine?.lastPerformedAt).toBe(1700050000000);
  });

  it("never advances any routine headIndex when completing an ad-hoc lifting session without routineId/routineSlotId", async () => {
    await upsertRoutine({
      id: "r_adhoc_lift",
      name: "Scheduled PPL",
      createdAt: 1000,
      headIndex: 0,
      slots: [
        { slotId: "s_push", workoutType: "lifting", workoutId: "lift_push" },
        { slotId: "s_pull", workoutType: "lifting", workoutId: "lift_pull" },
      ],
    });

    await completeLiftingSession({
      workoutId: "lift_push",
      workoutName: "Push",
      completedAt: 1700050000000,
      durationSeconds: 1800,
      exercises: [
        {
          id: "ex_1",
          name: "Bench Press",
          usedBand: false,
          sets: [{ id: "s1", reps: 8, weightLbs: 135, completed: true }],
        },
      ],
    });

    const routine = await getRoutineById("r_adhoc_lift");
    expect(routine?.headIndex).toBe(0);
    expect(routine?.lastPerformedAt).toBeUndefined();
  });

  it("normalizes Workout Color on upsert, read from storage, and completeLiftingSession", async () => {
    const validLower = makeWorkout({
      id: "lift_color_valid",
      name: "Color Valid",
      color: "  #3b82f6  ",
    });
    const offPalette = makeWorkout({
      id: "lift_color_invalid",
      name: "Color Invalid",
      color: "#123456",
    });
    const unset = makeWorkout({
      id: "lift_color_unset",
      name: "Color Unset",
    });

    await upsertLiftingWorkout(validLower);
    await upsertLiftingWorkout(offPalette);
    await upsertLiftingWorkout(unset);

    const loadedValid = await getLiftingWorkoutById("lift_color_valid");
    const loadedInvalid = await getLiftingWorkoutById("lift_color_invalid");
    const loadedUnset = await getLiftingWorkoutById("lift_color_unset");

    expect(loadedValid?.color).toBe("#3B82F6");
    expect(loadedInvalid?.color).toBeUndefined();
    expect("color" in (loadedInvalid ?? {})).toBe(false);
    expect(loadedUnset?.color).toBeUndefined();
    expect("color" in (loadedUnset ?? {})).toBe(false);

    // Raw storage read normalization (including legacy/non-string/off-palette values)
    await AsyncStorage.setItem(
      LIFTING_WORKOUTS_STORAGE_KEY,
      JSON.stringify([
        { ...makeWorkout({ id: "raw_valid" }), color: " #8338ec " },
        { ...makeWorkout({ id: "raw_off_palette" }), color: "#4B5563" },
        { ...makeWorkout({ id: "raw_non_string" }), color: 42 },
      ])
    );

    const fromRaw = await getLiftingWorkouts();
    expect(fromRaw.find((w) => w.id === "raw_valid")?.color).toBe("#8338EC");
    expect(fromRaw.find((w) => w.id === "raw_off_palette")?.color).toBeUndefined();
    expect(fromRaw.find((w) => w.id === "raw_non_string")?.color).toBeUndefined();

    // completeLiftingSession preserves normalized color on updated template
    const { updatedWorkout } = await completeLiftingSession({
      workoutId: "raw_valid",
      workoutName: "Upper Push",
      completedAt: 1700060000000,
      durationSeconds: 900,
      exercises: [
        {
          id: "ex_1",
          name: "Barbell Bench Press",
          sets: [{ id: "s1", reps: 8, weightLbs: 140, completed: true }],
        },
      ],
    });
    expect(updatedWorkout?.color).toBe("#8338EC");
  });
});
