import { LiftingExercise, LiftingWorkout } from "../../model/LiftingWorkout";
import {
  appendEditableSet,
  createDefaultEditableSet,
  exerciseSetsToEditableSets,
  formatExerciseSummary,
  serializeDraftExercise,
  serializeEditableSet,
  serializeEditableSets,
  toggleEditableSetBandColor,
  toggleEditableSetResistanceType,
  updateEditableSetField,
  workoutToDraftExercises,
} from "../liftingSetHelpers";

describe("liftingSetHelpers", () => {
  it("hydrates legacy single bandColor and multi-band bandColors consistently", () => {
    const exercise: LiftingExercise = {
      id: "ex_1",
      name: "Band Pull-Apart",
      usedBand: true,
      bandColor: "orange",
      sets: [
        { id: "s1", reps: 15, weightLbs: 0 },
        {
          id: "s2",
          reps: 12,
          weightLbs: 0,
          resistanceType: "band",
          bandColor: "blue",
        },
        {
          id: "s3",
          reps: 10,
          weightLbs: 0,
          resistanceType: "band",
          bandColors: ["purple", "yellow", "orange"],
        },
      ],
    };

    const editable = exerciseSetsToEditableSets(exercise, "lbs");
    expect(editable[0]).toMatchObject({
      id: "s1",
      resistanceType: "band",
      bandColors: ["orange"],
      repsText: "15",
      weightText: "",
    });
    expect(editable[1]).toMatchObject({
      id: "s2",
      resistanceType: "band",
      bandColors: ["blue"],
      repsText: "12",
    });
    expect(editable[2]).toMatchObject({
      id: "s3",
      resistanceType: "band",
      bandColors: ["yellow", "orange", "purple"],
      repsText: "10",
    });
  });

  it("toggles distinct band colors on and off in light-to-heavy order while enforcing at least 1 selected color", () => {
    const initial = [
      {
        ...createDefaultEditableSet(["red"]),
        resistanceType: "band" as const,
      },
    ];

    // Add orange -> ordered ["orange", "red"]
    const withOrange = toggleEditableSetBandColor(initial, 0, "orange");
    expect(withOrange[0].bandColors).toEqual(["orange", "red"]);

    // Add black -> ordered ["orange", "red", "black"]
    const withBlack = toggleEditableSetBandColor(withOrange, 0, "black");
    expect(withBlack[0].bandColors).toEqual(["orange", "red", "black"]);

    // Toggle red off -> ["orange", "black"]
    const withoutRed = toggleEditableSetBandColor(withBlack, 0, "red");
    expect(withoutRed[0].bandColors).toEqual(["orange", "black"]);

    // Toggle black off -> ["orange"]
    const onlyOrange = toggleEditableSetBandColor(withoutRed, 0, "black");
    expect(onlyOrange[0].bandColors).toEqual(["orange"]);

    // Attempt to toggle last remaining color off -> stays ["orange"]
    const stillOrange = toggleEditableSetBandColor(onlyOrange, 0, "orange");
    expect(stillOrange[0].bandColors).toEqual(["orange"]);
  });

  it("preserves both typed weight and selected bandColors independently when toggling modes back and forth", () => {
    let sets = [createDefaultEditableSet(["red"])];
    sets = updateEditableSetField(sets, 0, "weightText", "135");

    // Weight -> Band: preserves weightText
    sets = toggleEditableSetResistanceType(sets, 0);
    expect(sets[0].resistanceType).toBe("band");
    expect(sets[0].weightText).toBe("135");
    expect(sets[0].bandColors).toEqual(["red"]);

    // Select additional band colors in band mode
    sets = toggleEditableSetBandColor(sets, 0, "yellow");
    expect(sets[0].bandColors).toEqual(["yellow", "red"]);

    // Band -> Weight: restores typed weight and keeps selected bandColors
    sets = toggleEditableSetResistanceType(sets, 0);
    expect(sets[0].resistanceType).toBe("weight");
    expect(sets[0].weightText).toBe("135");
    expect(sets[0].bandColors).toEqual(["yellow", "red"]);

    // Weight -> Band again: previously selected bandColors are still intact
    sets = toggleEditableSetResistanceType(sets, 0);
    expect(sets[0].resistanceType).toBe("band");
    expect(sets[0].bandColors).toEqual(["yellow", "red"]);
    expect(sets[0].weightText).toBe("135");
  });

  it("inherits previous set resistance mode and bandColors when appending a new set", () => {
    const sets = [
      {
        ...createDefaultEditableSet(["yellow", "orange"]),
        resistanceType: "band" as const,
        repsText: "15",
      },
    ];

    const next = appendEditableSet(sets);
    expect(next).toHaveLength(2);
    expect(next[1].resistanceType).toBe("band");
    expect(next[1].bandColors).toEqual(["yellow", "orange"]);
    expect(next[1].repsText).toBe("15");
    // Ensure array is cloned, not shared by reference
    expect(next[1].bandColors).not.toBe(next[0].bandColors);
  });

  it("serializes editable weight and band sets into canonical LiftingSet values", () => {
    const sets = [
      {
        id: "s_weight",
        resistanceType: "weight" as const,
        weightText: "100",
        bandColors: ["red" as const],
        repsText: "8",
      },
      {
        id: "s_band",
        resistanceType: "band" as const,
        weightText: "999",
        bandColors: ["blue" as const, "yellow" as const],
        repsText: "12",
      },
    ];

    const lbsResult = serializeEditableSets(sets, "lbs");
    expect(lbsResult).toEqual([
      {
        id: "s_weight",
        weightLbs: 100,
        reps: 8,
        resistanceType: "weight",
      },
      {
        id: "s_band",
        weightLbs: 0,
        reps: 12,
        resistanceType: "band",
        bandColor: "yellow",
        bandColors: ["yellow", "blue"],
      },
    ]);

    const kgWeight = serializeEditableSet(sets[0], "kg");
    expect(kgWeight.resistanceType).toBe("weight");
    expect(kgWeight.reps).toBe(8);
    expect(kgWeight.weightLbs).toBeCloseTo(220.46, 1);
  });

  it("formats exercise summaries for uniform weight, bodyweight, uniform band, and mixed sets", () => {
    expect(
      formatExerciseSummary(
        [
          { id: "1", resistanceType: "weight", weightText: "185", bandColors: ["red"], repsText: "10" },
          { id: "2", resistanceType: "weight", weightText: "185", bandColors: ["red"], repsText: "10" },
          { id: "3", resistanceType: "weight", weightText: "185", bandColors: ["red"], repsText: "10" },
        ],
        "lbs"
      )
    ).toBe("3 × 10 • 185 lbs");

    expect(
      formatExerciseSummary(
        [
          { id: "1", resistanceType: "weight", weightText: "", bandColors: ["red"], repsText: "10" },
          { id: "2", resistanceType: "weight", weightText: "0", bandColors: ["red"], repsText: "10" },
        ],
        "lbs"
      )
    ).toBe("2 × 10 • Bodyweight");

    expect(
      formatExerciseSummary(
        [
          { id: "1", resistanceType: "band", weightText: "", bandColors: ["red"], repsText: "15" },
          { id: "2", resistanceType: "band", weightText: "", bandColors: ["red"], repsText: "15" },
        ],
        "lbs"
      )
    ).toBe("2 × 15 • Red Band");

    expect(
      formatExerciseSummary(
        [
          { id: "1", resistanceType: "weight", weightText: "25", bandColors: ["red"], repsText: "10" },
          { id: "2", resistanceType: "band", weightText: "", bandColors: ["blue"], repsText: "12" },
        ],
        "lbs"
      )
    ).toBe("2 sets • 25 lbs + Blue Band");
  });

  it("converts workouts to editable exercise drafts and serializes drafts back to LiftingExercise", () => {
    const workout: LiftingWorkout = {
      id: "lift_1",
      name: "Upper Body",
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      exercises: [
        {
          id: "ex_1",
          exerciseId: "bench_press",
          name: "Bench Press",
          notes: "Control eccentric",
          sets: [
            { id: "s1", weightLbs: 185, reps: 8, resistanceType: "weight" },
            {
              id: "s2",
              weightLbs: 0,
              reps: 12,
              resistanceType: "band",
              bandColor: "orange",
              bandColors: ["orange", "blue"],
            },
          ],
        },
      ],
    };

    const drafts = workoutToDraftExercises(workout, "lbs");
    expect(drafts).toEqual([
      {
        id: "ex_1",
        exerciseId: "bench_press",
        name: "Bench Press",
        notes: "Control eccentric",
        sets: [
          {
            id: "s1",
            resistanceType: "weight",
            weightText: "185",
            bandColors: ["red"],
            repsText: "8",
          },
          {
            id: "s2",
            resistanceType: "band",
            weightText: "",
            bandColors: ["orange", "blue"],
            repsText: "12",
          },
        ],
      },
    ]);

    const serialized = serializeDraftExercise(
      {
        ...drafts[0],
        name: "  Bench Press  ",
        notes: "   ",
      },
      "lbs"
    );
    expect(serialized).toEqual({
      id: "ex_1",
      exerciseId: "bench_press",
      name: "Bench Press",
      notes: undefined,
      usedBand: true,
      bandColor: "orange",
      sets: [
        { id: "s1", weightLbs: 185, reps: 8, resistanceType: "weight" },
        {
          id: "s2",
          weightLbs: 0,
          reps: 12,
          resistanceType: "band",
          bandColor: "orange",
          bandColors: ["orange", "blue"],
        },
      ],
    });
  });
});
