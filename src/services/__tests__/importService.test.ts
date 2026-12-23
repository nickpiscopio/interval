import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import {
  decodeImportFromUri,
  importFromUri,
  isImportUri,
} from "../importService";
import { getLiftingWorkouts } from "../liftingService";
import { getRoutines } from "../routineService";
import {
  buildLiftingWorkoutShareDeepLink,
  buildRoutineShareDeepLink,
  buildTimerShareDeepLink,
  encodeLiftingIntervalFile,
  encodeRoutineIntervalFile,
  encodeTimerIntervalFile,
} from "../../utils/timerSharing";
import { INTERVAL_COLORS } from "../../model/Interval";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";

const TIMERS_STORAGE_KEY = "@hiit_timers";

const sampleTimer: Timer = {
  id: "orig_timer_1",
  name: "Tabata Blast",
  rounds: 4,
  createdAt: 1700000000000,
  color: INTERVAL_COLORS.orange,
  intervals: [
    { id: "i1", name: "Work", duration: 20, color: "#123456", sound: "whistle" },
    { id: "i2", name: "Rest", duration: 10, color: INTERVAL_COLORS.blue },
  ],
};

const sampleLifting: LiftingWorkout = {
  id: "orig_lift_1",
  name: "Push Power",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  color: INTERVAL_COLORS.purple,
  exercises: [
    {
      id: "ex_1",
      name: "Bench Press",
      sets: [
        { id: "s_1", reps: 5, weightLbs: 185, resistanceType: "weight" },
        { id: "s_2", reps: 5, weightLbs: 195, resistanceType: "weight" },
      ],
    },
  ],
};

const sampleRoutine: Routine = {
  id: "orig_rt_1",
  name: "Weekly Split",
  createdAt: 1700000000000,
  headIndex: 1,
  slots: [
    { slotId: "sl_1", workoutType: "lifting", workoutId: "orig_lift_1" },
    { slotId: "sl_2", workoutType: "timer", workoutId: "orig_timer_1" },
    { slotId: "sl_3", workoutType: "lifting", workoutId: "orig_lift_1" },
  ],
};

describe("importService", () => {
  const originalDev = (global as any).__DEV__;

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    (ReactNativeBlobUtil.fs as any).__reset?.();
    (global as any).__DEV__ = false;
  });

  afterEach(() => {
    (global as any).__DEV__ = originalDev;
  });

  describe("isImportUri", () => {
    it("matches file://, content://, and interval://import URLs and rejects unrelated URLs", () => {
      expect(isImportUri("file:///tmp/Workout.interval")).toBe(true);
      expect(isImportUri("content://com.android.providers.downloads/document/42")).toBe(true);
      expect(isImportUri("interval://import?timer=abc")).toBe(true);
      expect(isImportUri("interval://import?lifting=abc")).toBe(true);
      expect(isImportUri("interval://import?routine=abc")).toBe(true);
      expect(isImportUri("exp://127.0.0.1:8081/--/import?timer=abc")).toBe(true);

      expect(isImportUri(null)).toBe(false);
      expect(isImportUri(undefined)).toBe(false);
      expect(isImportUri("")).toBe(false);
      expect(isImportUri("interval://")).toBe(false);
      expect(isImportUri("interval://selecttimer")).toBe(false);
      expect(isImportUri("exp://127.0.0.1:8081")).toBe(false);
    });
  });

  describe("importFromUri (.interval files & interval:// deep links)", () => {
    it("auto-saves a HIIT Timer from a file:// .interval file and logs timer_imported", async () => {
      const fileContent = encodeTimerIntervalFile(sampleTimer);
      await ReactNativeBlobUtil.fs.writeFile(
        "/mock/cache/Tabata Blast.interval",
        fileContent,
        "utf8"
      );

      const result = await importFromUri("file:///mock/cache/Tabata%20Blast.interval");
      expect(result.ok).toBe(true);
      if (!result.ok || result.type !== "timer") return;

      expect(result.timer.name).toBe("Tabata Blast");
      expect(result.timer.id).not.toBe(sampleTimer.id);
      expect(result.timer.createdAt).toBeGreaterThan(0);
      expect(result.timer.color).toBe(INTERVAL_COLORS.orange);
      expect(Object.values(INTERVAL_COLORS)).toContain(result.timer.intervals[0].color);

      const stored = JSON.parse((await AsyncStorage.getItem(TIMERS_STORAGE_KEY)) || "[]");
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe(result.timer.id);

      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "timer_imported",
        { interval_count: 2, rounds: 4, total_seconds: 120 }
      );
    });

    it("auto-saves a Weight Lifting Workout from an Android content:// .interval file and logs lifting_workout_imported", async () => {
      const fileContent = encodeLiftingIntervalFile(sampleLifting);
      await ReactNativeBlobUtil.fs.writeFile(
        "content://com.whatsapp.provider.media/item/99",
        fileContent,
        "utf8"
      );

      const result = await importFromUri("content://com.whatsapp.provider.media/item/99");
      expect(result.ok).toBe(true);
      if (!result.ok || result.type !== "lifting") return;

      expect(result.workout.name).toBe("Push Power");
      expect(result.workout.id).not.toBe(sampleLifting.id);
      expect(result.workout.createdAt).toBeGreaterThan(0);
      expect(result.workout.color).toBe(INTERVAL_COLORS.purple);

      const stored = await getLiftingWorkouts();
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe(result.workout.id);

      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "lifting_workout_imported",
        { exercise_count: 1, total_sets: 2 }
      );
    });

    it("auto-saves a Routine and its deduplicated bundled workouts from a .interval file", async () => {
      const fileContent = encodeRoutineIntervalFile(
        sampleRoutine,
        [sampleTimer],
        [sampleLifting]
      );
      await ReactNativeBlobUtil.fs.writeFile(
        "/mock/cache/Weekly Split.interval",
        fileContent,
        "utf8"
      );

      const result = await importFromUri("file:///mock/cache/Weekly%20Split.interval");
      expect(result.ok).toBe(true);
      if (!result.ok || result.type !== "routine") return;

      expect(result.routine.name).toBe("Weekly Split");
      expect(result.routine.headIndex).toBe(0);
      expect(result.routine.slots).toHaveLength(3);
      // Slots 0 and 2 reference the same deduplicated lifting workout
      expect(result.routine.slots[0].workoutId).toBe(result.routine.slots[2].workoutId);

      const storedTimers = JSON.parse((await AsyncStorage.getItem(TIMERS_STORAGE_KEY)) || "[]");
      const storedLifting = await getLiftingWorkouts();
      const storedRoutines = await getRoutines();
      expect(storedTimers).toHaveLength(1);
      expect(storedLifting).toHaveLength(1);
      expect(storedRoutines).toHaveLength(1);
      expect(storedRoutines[0].id).toBe(result.routine.id);

      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "routine_imported",
        { slot_count: 3, timer_count: 1, lifting_count: 1 }
      );
    });

    it("supports legacy interval://import?timer=, ?lifting=, and ?routine= deep links", async () => {
      const timerResult = await importFromUri(buildTimerShareDeepLink(sampleTimer));
      expect(timerResult.ok).toBe(true);
      expect(timerResult.ok && timerResult.type).toBe("timer");

      const liftingResult = await importFromUri(
        buildLiftingWorkoutShareDeepLink(sampleLifting)
      );
      expect(liftingResult.ok).toBe(true);
      expect(liftingResult.ok && liftingResult.type).toBe("lifting");

      const routineResult = await importFromUri(
        buildRoutineShareDeepLink(sampleRoutine, [sampleTimer], [sampleLifting])
      );
      expect(routineResult.ok).toBe(true);
      expect(routineResult.ok && routineResult.type).toBe("routine");
    });

    it("returns ok: false and records non-fatal error for malformed or unreadable files and links", async () => {
      await ReactNativeBlobUtil.fs.writeFile("/mock/cache/corrupt.interval", "{bad json", "utf8");

      const corruptFile = await importFromUri("file:///mock/cache/corrupt.interval");
      expect(corruptFile.ok).toBe(false);

      const missingFile = await importFromUri("file:///mock/cache/missing.interval");
      expect(missingFile.ok).toBe(false);

      const badLink = await importFromUri("interval://import?timer=!!!corrupt!!!");
      expect(badLink.ok).toBe(false);

      const decodedNull = await decodeImportFromUri("interval://import?lifting=!!!corrupt!!!");
      expect(decodedNull).toBeNull();

      expect(firebaseRecordError).toHaveBeenCalled();
    });
  });
});
