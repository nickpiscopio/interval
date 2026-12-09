import {
  resolveSaveAsNewName,
  cloneTimerAsNew,
  cloneLiftingWorkoutAsNew,
  cloneRoutineAsNew,
} from "../workoutCopyHelpers";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";

describe("workoutCopyHelpers", () => {
  describe("resolveSaveAsNewName", () => {
    it("uses the edited name when the user changed it from the original", () => {
      const result = resolveSaveAsNewName(
        "Upper Push Heavy",
        "Upper Push",
        ["Upper Push", "Leg Day"],
        "(Copy)"
      );
      expect(result).toBe("Upper Push Heavy");
    });

    it("appends copy suffix when the name is unchanged", () => {
      const result = resolveSaveAsNewName(
        "Upper Push",
        "Upper Push",
        ["Upper Push"],
        "(Copy)"
      );
      expect(result).toBe("Upper Push (Copy)");
    });

    it("increments copy suffix when (Copy) already exists (case-insensitive)", () => {
      const result = resolveSaveAsNewName(
        "Upper Push",
        "Upper Push",
        ["Upper Push", "upper push (copy)", "Upper Push (Copy 2)"],
        "(Copy)"
      );
      expect(result).toBe("Upper Push (Copy 3)");
    });

    it("supports localized copy suffixes like (Copia) and (Copie)", () => {
      expect(
        resolveSaveAsNewName(
          "Fuerza",
          "Fuerza",
          ["Fuerza", "Fuerza (Copia)"],
          "(Copia)"
        )
      ).toBe("Fuerza (Copia 2)");

      expect(
        resolveSaveAsNewName(
          "Force",
          "Force",
          ["Force", "Force (Copie)"],
          "(Copie)"
        )
      ).toBe("Force (Copie 2)");
    });
  });

  describe("cloneTimerAsNew", () => {
    it("clones a Timer with fresh top-level and interval IDs while preserving interval fields", () => {
      const original: Timer = {
        id: "timer_orig_1",
        name: "HIIT Circuit",
        rounds: 4,
        createdAt: 1700000000000,
        isAiGenerated: true,
        intervals: [
          {
            id: "int_1",
            name: "Sprint",
            duration: 30,
            color: "#1ACC6C",
            sound: "whistle",
            exerciseId: "burpees",
          },
          {
            id: "int_2",
            name: "Rest",
            duration: 15,
            color: "#3B82F6",
            sound: "none",
          },
        ],
      };

      const cloned = cloneTimerAsNew(original, {
        name: "HIIT Circuit (Copy)",
        now: 1700000999000,
      });

      expect(cloned.id).not.toBe(original.id);
      expect(cloned.name).toBe("HIIT Circuit (Copy)");
      expect(cloned.rounds).toBe(4);
      expect(cloned.createdAt).toBe(1700000999000);
      expect(cloned.isAiGenerated).toBe(true);
      expect(cloned.intervals).toHaveLength(2);
      expect(cloned.intervals[0].id).not.toBe("int_1");
      expect(cloned.intervals[1].id).not.toBe("int_2");
      expect(cloned.intervals[0].id).not.toBe(cloned.intervals[1].id);
      expect(cloned.intervals[0]).toMatchObject({
        name: "Sprint",
        duration: 30,
        color: "#1ACC6C",
        sound: "whistle",
        exerciseId: "burpees",
      });
      expect(cloned.intervals[1]).toMatchObject({
        name: "Rest",
        duration: 15,
        color: "#3B82F6",
        sound: "none",
      });
    });

    it("preserves normalized Workout Color and omits color when unset or off-palette", () => {
      const baseTimer: Timer = {
        id: "timer_color_1",
        name: "Conditioning",
        rounds: 3,
        createdAt: 1700000000000,
        intervals: [{ id: "int_1", name: "Work", duration: 30, color: "#1ACC6C" }],
      };

      const coloredClone = cloneTimerAsNew(
        { ...baseTimer, color: "  #e63946  " },
        { name: "Conditioning (Copy)", now: 1700001000000 }
      );
      expect(coloredClone.color).toBe("#E63946");

      const unsetClone = cloneTimerAsNew(baseTimer, {
        name: "Conditioning (Copy 2)",
        now: 1700001000000,
      });
      expect(unsetClone.color).toBeUndefined();
      expect("color" in unsetClone).toBe(false);

      const offPaletteClone = cloneTimerAsNew(
        { ...baseTimer, color: "#123456" },
        { name: "Conditioning (Copy 3)", now: 1700001000000 }
      );
      expect(offPaletteClone.color).toBeUndefined();
      expect("color" in offPaletteClone).toBe(false);
    });
  });

  describe("cloneLiftingWorkoutAsNew", () => {
    it("clones a Weight Lifting Workout with fresh IDs, clears lastPerformedAt and deloadState, and preserves all set resistance fields including array copies", () => {
      const bandColorsArray = ["red", "yellow"];
      const original: LiftingWorkout = {
        id: "lift_orig_1",
        name: "Push Day",
        createdAt: 1700000000000,
        updatedAt: 1700000500000,
        lastPerformedAt: 1700000400000,
        isAiGenerated: false,
        deloadState: {
          deloadPercent: 10,
          currentStepPercent: 90,
          startedAt: 1700000300000,
          baselineWeightsLbs: { ex_1: [135, 135] },
        },
        exercises: [
          {
            id: "ex_1",
            exerciseId: "barbell_bench_press",
            name: "Barbell Bench Press",
            notes: "Pause on chest",
            usedBand: true,
            bandColor: "red",
            sets: [
              {
                id: "set_1",
                reps: 8,
                weightLbs: 135,
                resistanceType: "weight",
              },
              {
                id: "set_2",
                reps: 12,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "red",
                // Simulate future/parallel multi-band array field
                ...({ bandColors: bandColorsArray } as Record<string, unknown>),
              },
            ],
          },
        ],
      };

      const cloned = cloneLiftingWorkoutAsNew(original, {
        name: "Push Day (Copy)",
        now: 1700001000000,
      });

      expect(cloned.id).not.toBe(original.id);
      expect(cloned.name).toBe("Push Day (Copy)");
      expect(cloned.createdAt).toBe(1700001000000);
      expect(cloned.updatedAt).toBe(1700001000000);
      expect(cloned.lastPerformedAt).toBeUndefined();
      expect(cloned.deloadState).toBeUndefined();
      expect(cloned.isAiGenerated).toBe(false);

      expect(cloned.exercises).toHaveLength(1);
      expect(cloned.exercises[0].id).not.toBe("ex_1");
      expect(cloned.exercises[0].exerciseId).toBe("barbell_bench_press");
      expect(cloned.exercises[0].name).toBe("Barbell Bench Press");
      expect(cloned.exercises[0].notes).toBe("Pause on chest");

      const clonedSets = cloned.exercises[0].sets;
      expect(clonedSets).toHaveLength(2);
      expect(clonedSets[0].id).not.toBe("set_1");
      expect(clonedSets[1].id).not.toBe("set_2");
      expect(clonedSets[0].id).not.toBe(clonedSets[1].id);
      expect(clonedSets[0]).toMatchObject({
        reps: 8,
        weightLbs: 135,
        resistanceType: "weight",
      });
      expect(clonedSets[1]).toMatchObject({
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "red",
        bandColors: ["red", "yellow"],
      });
      // Array field must be shallow-copied, not same reference
      expect((clonedSets[1] as Record<string, unknown>).bandColors).not.toBe(
        bandColorsArray
      );
    });

    it("preserves normalized Workout Color and omits color when unset or off-palette", () => {
      const baseWorkout: LiftingWorkout = {
        id: "lift_color_1",
        name: "Pull Day",
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: [
          {
            id: "ex_1",
            name: "Pull-Up",
            sets: [{ id: "set_1", reps: 8, weightLbs: 0, resistanceType: "weight" }],
          },
        ],
      };

      const coloredClone = cloneLiftingWorkoutAsNew(
        { ...baseWorkout, color: " #f95738 " },
        { name: "Pull Day (Copy)", now: 1700001000000 }
      );
      expect(coloredClone.color).toBe("#F95738");

      const unsetClone = cloneLiftingWorkoutAsNew(baseWorkout, {
        name: "Pull Day (Copy 2)",
        now: 1700001000000,
      });
      expect(unsetClone.color).toBeUndefined();
      expect("color" in unsetClone).toBe(false);

      const offPaletteClone = cloneLiftingWorkoutAsNew(
        { ...baseWorkout, color: "#ABCDEF" },
        { name: "Pull Day (Copy 3)", now: 1700001000000 }
      );
      expect(offPaletteClone.color).toBeUndefined();
      expect("color" in offPaletteClone).toBe(false);
    });
  });

  describe("cloneRoutineAsNew", () => {
    it("clones a Routine with a fresh ID, fresh slotIds, identical workout references, headIndex reset to 0, and cleared lastPerformedAt", () => {
      const original: Routine = {
        id: "rt_orig_1",
        name: "Push Pull Legs",
        createdAt: 1700000000000,
        lastPerformedAt: 1700000500000,
        headIndex: 2,
        slots: [
          { slotId: "slot_1", workoutType: "lifting", workoutId: "lift_push" },
          { slotId: "slot_2", workoutType: "timer", workoutId: "timer_hiit" },
          { slotId: "slot_3", workoutType: "lifting", workoutId: "lift_push" },
        ],
      };

      const cloned = cloneRoutineAsNew(original, {
        name: "Push Pull Legs (Copy)",
        now: 1700002000000,
      });

      expect(cloned.id).not.toBe(original.id);
      expect(cloned.name).toBe("Push Pull Legs (Copy)");
      expect(cloned.createdAt).toBe(1700002000000);
      expect(cloned.lastPerformedAt).toBeUndefined();
      expect(cloned.headIndex).toBe(0);
      expect(cloned.slots).toHaveLength(3);

      // Same workout references in the same order
      expect(
        cloned.slots.map((s) => ({
          workoutType: s.workoutType,
          workoutId: s.workoutId,
        }))
      ).toEqual([
        { workoutType: "lifting", workoutId: "lift_push" },
        { workoutType: "timer", workoutId: "timer_hiit" },
        { workoutType: "lifting", workoutId: "lift_push" },
      ]);

      // Fresh, distinct slotIds
      const originalSlotIds = new Set(original.slots.map((s) => s.slotId));
      const clonedSlotIds = cloned.slots.map((s) => s.slotId);
      for (const slotId of clonedSlotIds) {
        expect(originalSlotIds.has(slotId)).toBe(false);
      }
      expect(new Set(clonedSlotIds).size).toBe(3);
    });
  });
});
