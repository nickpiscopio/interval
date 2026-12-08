import AsyncStorage from "@react-native-async-storage/async-storage";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import {
  ROUTINES_STORAGE_KEY,
  advanceRoutineHead,
  cleanupDeletedWorkoutsFromRoutines,
  deleteRoutine,
  deleteRoutines,
  getRoutineById,
  getRotatedSlots,
  getRoutines,
  pruneDeletedWorkoutsFromRoutine,
  recordRoutineSlotCompletion,
  resolveRoutineSlots,
  sortRoutines,
  upsertRoutine,
} from "../routineService";

const makeTimer = (id: string, name: string): Timer => ({
  id,
  name,
  rounds: 3,
  intervals: [{ id: "i1", name: "Work", duration: 30, color: "#1A6CCC" }],
  createdAt: 1000,
});

const makeLifting = (id: string, name: string): LiftingWorkout => ({
  id,
  name,
  createdAt: 1000,
  updatedAt: 1000,
  exercises: [
    {
      id: "ex1",
      name: "Bench Press",
      usedBand: false,
      sets: [{ id: "s1", reps: 10, weightLbs: 135 }],
    },
  ],
});

describe("routineService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  describe("circular linked-list rotation", () => {
    it("returns slots rotated starting at headIndex", () => {
      const routine: Routine = {
        id: "r1",
        name: "PPL",
        createdAt: 1000,
        headIndex: 1,
        slots: [
          { slotId: "sA", workoutType: "lifting", workoutId: "wA" },
          { slotId: "sB", workoutType: "timer", workoutId: "wB" },
          { slotId: "sC", workoutType: "lifting", workoutId: "wC" },
        ],
      };

      const rotated = getRotatedSlots(routine);
      expect(rotated.map((r) => r.slot.slotId)).toEqual(["sB", "sC", "sA"]);
      expect(rotated.map((r) => r.originalIndex)).toEqual([1, 2, 0]);
    });

    it("rotates headIndex to (i + 1) % slots.length and updates lastPerformedAt when slot i is completed", () => {
      const routine: Routine = {
        id: "r1",
        name: "ABC",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "sA", workoutType: "lifting", workoutId: "wA" },
          { slotId: "sB", workoutType: "timer", workoutId: "wB" },
          { slotId: "sC", workoutType: "lifting", workoutId: "wC" },
        ],
      };

      // Completing B (index 1) yields [C, A, B] (headIndex = 2)
      const afterB = advanceRoutineHead(routine, "sB", 5000);
      expect(afterB.headIndex).toBe(2);
      expect(afterB.lastPerformedAt).toBe(5000);
      expect(getRotatedSlots(afterB).map((r) => r.slot.slotId)).toEqual([
        "sC",
        "sA",
        "sB",
      ]);

      // Completing C (index 2) wraps headIndex around to 0 -> [A, B, C]
      const afterC = advanceRoutineHead(afterB, "sC", 6000);
      expect(afterC.headIndex).toBe(0);
      expect(afterC.lastPerformedAt).toBe(6000);
      expect(getRotatedSlots(afterC).map((r) => r.slot.slotId)).toEqual([
        "sA",
        "sB",
        "sC",
      ]);
    });

    it("advances specifically past the completed slotId when a routine contains duplicate workouts", () => {
      const routine: Routine = {
        id: "r_dup",
        name: "Push Pull Push Legs",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "slot_A1", workoutType: "lifting", workoutId: "w_push" },
          { slotId: "slot_B", workoutType: "lifting", workoutId: "w_pull" },
          { slotId: "slot_A2", workoutType: "lifting", workoutId: "w_push" },
          { slotId: "slot_C", workoutType: "timer", workoutId: "w_hiit" },
        ],
      };

      const afterA1 = advanceRoutineHead(routine, "slot_A1", 2000);
      expect(afterA1.headIndex).toBe(1);
      expect(getRotatedSlots(afterA1).map((r) => r.slot.slotId)).toEqual([
        "slot_B",
        "slot_A2",
        "slot_C",
        "slot_A1",
      ]);

      const afterA2 = advanceRoutineHead(afterA1, "slot_A2", 3000);
      expect(afterA2.headIndex).toBe(3);
      expect(getRotatedSlots(afterA2).map((r) => r.slot.slotId)).toEqual([
        "slot_C",
        "slot_A1",
        "slot_B",
        "slot_A2",
      ]);
    });
  });

  describe("sorting", () => {
    it("sorts routines by lastPerformedAt descending with never-performed routines below by createdAt descending", () => {
      const rNeverOld: Routine = {
        id: "never_old",
        name: "Never Old",
        createdAt: 100,
        headIndex: 0,
        slots: [],
      };
      const rNeverNew: Routine = {
        id: "never_new",
        name: "Never New",
        createdAt: 500,
        headIndex: 0,
        slots: [],
      };
      const rPerfOld: Routine = {
        id: "perf_old",
        name: "Perf Old",
        createdAt: 200,
        lastPerformedAt: 1000,
        headIndex: 0,
        slots: [],
      };
      const rPerfRecent: Routine = {
        id: "perf_recent",
        name: "Perf Recent",
        createdAt: 50,
        lastPerformedAt: 3000,
        headIndex: 0,
        slots: [],
      };

      const sorted = sortRoutines([rNeverOld, rPerfOld, rNeverNew, rPerfRecent]);
      expect(sorted.map((r) => r.id)).toEqual([
        "perf_recent",
        "perf_old",
        "never_new",
        "never_old",
      ]);
    });
  });

  describe("deleted workout cleanup & resolution", () => {
    it("prunes deleted workouts while keeping the next valid slot at head", () => {
      const routine: Routine = {
        id: "r1",
        name: "Hybrid",
        createdAt: 1000,
        headIndex: 1, // B is next, then C, then A
        slots: [
          { slotId: "sA", workoutType: "lifting", workoutId: "wA" },
          { slotId: "sB", workoutType: "timer", workoutId: "t_deleted" },
          { slotId: "sC", workoutType: "lifting", workoutId: "wC" },
        ],
      };

      const pruned = pruneDeletedWorkoutsFromRoutine(
        routine,
        new Set<string>(),
        new Set<string>(["wA", "wC"])
      );
      expect(pruned.headIndex).toBe(0);
      expect(pruned.slots.map((s) => s.slotId)).toEqual(["sC", "sA"]);
    });

    it("resolves slots gracefully skipping missing workouts without crashing", () => {
      const routine: Routine = {
        id: "r1",
        name: "Hybrid",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "s1", workoutType: "timer", workoutId: "t1" },
          { slotId: "s2", workoutType: "lifting", workoutId: "missing" },
          { slotId: "s3", workoutType: "lifting", workoutId: "l1" },
        ],
      };

      const resolved = resolveRoutineSlots(
        routine,
        [makeTimer("t1", "HIIT")],
        [makeLifting("l1", "Upper")]
      );
      expect(resolved).toHaveLength(2);
      expect(resolved[0].slot.slotId).toBe("s1");
      expect(resolved[0].timer?.name).toBe("HIIT");
      expect(resolved[1].slot.slotId).toBe("s3");
      expect(resolved[1].liftingWorkout?.name).toBe("Upper");
    });
  });

  describe("AsyncStorage persistence", () => {
    it("saves, reads, updates, rotates, cleans up, and deletes routines", async () => {
      const r1: Routine = {
        id: "r1",
        name: "Split A",
        createdAt: 1000,
        headIndex: 0,
        slots: [
          { slotId: "s1", workoutType: "timer", workoutId: "t1" },
          { slotId: "s2", workoutType: "lifting", workoutId: "l1" },
        ],
      };

      await upsertRoutine(r1);
      const loaded = await getRoutines();
      expect(loaded).toHaveLength(1);
      expect(loaded[0].name).toBe("Split A");

      const rotated = await recordRoutineSlotCompletion("r1", "s1", 9999);
      expect(rotated?.headIndex).toBe(1);
      expect(rotated?.lastPerformedAt).toBe(9999);

      const fetched = await getRoutineById("r1");
      expect(fetched?.headIndex).toBe(1);

      await cleanupDeletedWorkoutsFromRoutines(["t1"], []);
      const afterCleanup = await getRoutineById("r1");
      expect(afterCleanup?.slots.map((s) => s.slotId)).toEqual(["s2"]);
      expect(afterCleanup?.headIndex).toBe(0);

      await deleteRoutine("r1");
      expect(await getRoutines()).toEqual([]);
    });

    it("deletes multiple routines in a single batch via deleteRoutines", async () => {
      const r1: Routine = {
        id: "r1",
        name: "Split A",
        createdAt: 1000,
        headIndex: 0,
        slots: [{ slotId: "s1", workoutType: "timer", workoutId: "t1" }],
      };
      const r2: Routine = {
        id: "r2",
        name: "Split B",
        createdAt: 2000,
        headIndex: 0,
        slots: [{ slotId: "s2", workoutType: "lifting", workoutId: "l1" }],
      };
      const r3: Routine = {
        id: "r3",
        name: "Split C",
        createdAt: 3000,
        headIndex: 0,
        slots: [{ slotId: "s3", workoutType: "timer", workoutId: "t1" }],
      };
      await upsertRoutine(r1);
      await upsertRoutine(r2);
      await upsertRoutine(r3);

      const remaining = await deleteRoutines(["r1", "r3"]);
      expect(remaining.map((r) => r.id)).toEqual(["r2"]);
      expect((await getRoutines()).map((r) => r.id)).toEqual(["r2"]);
    });

    it("returns empty array on malformed JSON in storage", async () => {
      await AsyncStorage.setItem(ROUTINES_STORAGE_KEY, "{bad-json");
      expect(await getRoutines()).toEqual([]);
    });

    it("emits routine_slot_completed analytics event when recording a valid routine slot completion", async () => {
      const originalDev = (global as any).__DEV__;
      (global as any).__DEV__ = false;
      (firebaseLogEvent as jest.Mock).mockClear();
      try {
        const routine: Routine = {
          id: "r_analytics",
          name: "Private Split Name",
          createdAt: 1000,
          headIndex: 0,
          slots: [
            { slotId: "s1", workoutType: "timer", workoutId: "t1" },
            { slotId: "s2", workoutType: "lifting", workoutId: "l1" },
          ],
        };
        await upsertRoutine(routine);

        await recordRoutineSlotCompletion("r_analytics", "s1", 5000);

        expect(firebaseLogEvent).toHaveBeenCalledWith(
          expect.anything(),
          "routine_slot_completed",
          {
            workout_type: "timer",
            slot_count: 2,
            next_head_index: 1,
          }
        );
      } finally {
        (global as any).__DEV__ = originalDev;
      }
    });
  });
});
