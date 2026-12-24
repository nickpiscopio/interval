import AsyncStorage from "@react-native-async-storage/async-storage";
import { logEvent as firebaseLogEvent } from "@react-native-firebase/analytics";
import { recordError as firebaseRecordError } from "@react-native-firebase/crashlytics";
import { SHARE_BASE_URL } from "../../constants/shareLinks";
import {
  decodeImportFromUri,
  importFromUri,
  isImportUri,
} from "../importService";
import { getLiftingWorkouts } from "../liftingService";
import { getRoutines } from "../routineService";
import {
  buildLiftingWorkoutShareLink,
  buildRoutineShareLink,
  buildTimerShareLink,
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
    (global as any).__DEV__ = false;
  });

  afterEach(() => {
    (global as any).__DEV__ = originalDev;
  });

  describe("isImportUri", () => {
    it("matches HTTPS Share Links and interval://<type> URLs (including extra slashes) while rejecting legacy interval://import, %23, file://, content://, and unrelated URLs", () => {
      expect(isImportUri(`${SHARE_BASE_URL}/timer/?d=v2.abc`)).toBe(true);
      expect(isImportUri(`${SHARE_BASE_URL}/workout/?d=v2.abc`)).toBe(true);
      expect(isImportUri(`${SHARE_BASE_URL}/routine/?d=v2.abc`)).toBe(true);
      expect(isImportUri(`${SHARE_BASE_URL}/timer?d=v2.abc`)).toBe(true);
      expect(isImportUri(`${SHARE_BASE_URL}/timer?fbclid=123&d=v2.abc`)).toBe(
        true
      );
      expect(
        isImportUri(`${SHARE_BASE_URL}/workout/?utm_source=ig&d=v2.abc`)
      ).toBe(true);
      expect(isImportUri(`${SHARE_BASE_URL}/timer`)).toBe(true);
      expect(isImportUri(`${SHARE_BASE_URL}/timer/`)).toBe(true);
      expect(isImportUri("interval://timer?d=v2.abc")).toBe(true);
      expect(
        isImportUri("interval://workout/?utm_source=chrome&d=v2.abc")
      ).toBe(true);
      expect(isImportUri("interval://routine?d=v2.abc&fbclid=123")).toBe(true);
      expect(isImportUri("interval:///timer?d=v2.abc")).toBe(true);
      expect(isImportUri("interval:///workout/?d=v2.abc")).toBe(true);
      expect(isImportUri("interval://timer")).toBe(true);
      expect(isImportUri("interval://workout/")).toBe(true);
      expect(isImportUri("interval://routine?utm_source=ig")).toBe(true);
      expect(isImportUri("INTERVAL://WORKOUT/")).toBe(true);

      // Removed legacy formats must NOT match as import URIs
      expect(isImportUri("interval://import?timer=abc")).toBe(false);
      expect(isImportUri("interval://import?lifting=abc")).toBe(false);
      expect(isImportUri("interval://import?routine=abc")).toBe(false);
      expect(isImportUri("exp://127.0.0.1:8081/--/import?timer=abc")).toBe(
        false
      );
      expect(isImportUri("interval://timer%23v2.abc")).toBe(false);
      expect(isImportUri("interval://workout/%23v2.abc")).toBe(false);
      expect(isImportUri("interval://timer%23")).toBe(false);

      // Unrelated URLs
      expect(isImportUri("file:///tmp/Workout.interval")).toBe(false);
      expect(
        isImportUri("content://com.android.providers.downloads/document/42")
      ).toBe(false);
      expect(isImportUri("https://evil.example.com/timer/?d=v2.abc")).toBe(
        false
      );
      expect(isImportUri(null)).toBe(false);
      expect(isImportUri(undefined)).toBe(false);
      expect(isImportUri("")).toBe(false);
      expect(isImportUri("interval://")).toBe(false);
      expect(isImportUri("interval:///")).toBe(false);
      expect(isImportUri("interval://selecttimer")).toBe(false);
      expect(isImportUri("interval://unknown")).toBe(false);
      expect(isImportUri("interval://timer/extra")).toBe(false);
      expect(isImportUri("exp://127.0.0.1:8081")).toBe(false);
    });
  });

  describe("importFromUri (canonical ?d=v2.<payload> HTTPS and custom-scheme links)", () => {
    it("auto-saves a HIIT Timer from a canonical trailing-slash HTTPS Share Link and logs timer_imported", async () => {
      const shareLink = buildTimerShareLink(sampleTimer);
      expect(shareLink.startsWith(`${SHARE_BASE_URL}/timer/?d=v2.`)).toBe(true);
      const result = await importFromUri(shareLink);
      expect(result.ok).toBe(true);
      if (!result.ok || result.type !== "timer") return;

      expect(result.timer.name).toBe("Tabata Blast");
      expect(result.timer.id).not.toBe(sampleTimer.id);
      expect(result.timer.createdAt).toBeGreaterThan(0);
      expect(result.timer.color).toBe(INTERVAL_COLORS.orange);
      expect(Object.values(INTERVAL_COLORS)).toContain(
        result.timer.intervals[0].color
      );

      const stored = JSON.parse(
        (await AsyncStorage.getItem(TIMERS_STORAGE_KEY)) || "[]"
      );
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe(result.timer.id);

      expect(firebaseLogEvent).toHaveBeenCalledWith(
        expect.anything(),
        "timer_imported",
        { interval_count: 2, rounds: 4, total_seconds: 120 }
      );
    });

    it("imports HTTPS Share Links cleanly when omitting the trailing slash or including tracking query params", async () => {
      const timerShareLink = buildTimerShareLink(sampleTimer);
      const timerPayload = timerShareLink.split("?d=")[1];
      const httpsNoSlashWithTracking = `${SHARE_BASE_URL}/timer?fbclid=123&d=${timerPayload}&utm_source=fb`;

      const httpsResult = await importFromUri(httpsNoSlashWithTracking);
      expect(httpsResult.ok).toBe(true);
      if (httpsResult.ok && httpsResult.type === "timer") {
        expect(httpsResult.timer.name).toBe("Tabata Blast");
      }

      const liftingShareLink = buildLiftingWorkoutShareLink(sampleLifting);
      const liftingPayload = liftingShareLink.split("?d=")[1];
      const httpsSlashWithTracking = `${SHARE_BASE_URL}/workout/?utm_medium=sms&d=${liftingPayload}&fbclid=456`;

      const liftingResult = await importFromUri(httpsSlashWithTracking);
      expect(liftingResult.ok).toBe(true);
      if (liftingResult.ok && liftingResult.type === "lifting") {
        expect(liftingResult.workout.name).toBe("Push Power");
      }
    });

    it("auto-saves a Weight Lifting Workout from a canonical HTTPS Share Link and logs lifting_workout_imported", async () => {
      const shareLink = buildLiftingWorkoutShareLink(sampleLifting);
      expect(shareLink.startsWith(`${SHARE_BASE_URL}/workout/?d=v2.`)).toBe(
        true
      );

      const result = await importFromUri(shareLink);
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

    it("auto-saves a Routine and its deduplicated bundled workouts from a canonical HTTPS Share Link", async () => {
      const shareLink = buildRoutineShareLink(
        sampleRoutine,
        [sampleTimer],
        [sampleLifting]
      );
      expect(shareLink.startsWith(`${SHARE_BASE_URL}/routine/?d=v2.`)).toBe(
        true
      );

      const result = await importFromUri(shareLink);
      expect(result.ok).toBe(true);
      if (!result.ok || result.type !== "routine") return;

      expect(result.routine.name).toBe("Weekly Split");
      expect(result.routine.headIndex).toBe(0);
      expect(result.routine.slots).toHaveLength(3);
      // Slots 0 and 2 reference the same deduplicated lifting workout
      expect(result.routine.slots[0].workoutId).toBe(
        result.routine.slots[2].workoutId
      );

      const storedTimers = JSON.parse(
        (await AsyncStorage.getItem(TIMERS_STORAGE_KEY)) || "[]"
      );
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

    it("auto-saves Timer, Weight Lifting Workout, and Routine from interval://<type>?d=v2.<payload> links (including extra leading/trailing slashes and tracking params)", async () => {
      const timerPayload = buildTimerShareLink(sampleTimer).split("?d=")[1];
      const timerResult = await importFromUri(
        `interval:///timer?d=${timerPayload}`
      );
      expect(timerResult.ok).toBe(true);
      if (timerResult.ok && timerResult.type === "timer") {
        expect(timerResult.timer.name).toBe("Tabata Blast");
      }

      const liftingPayload =
        buildLiftingWorkoutShareLink(sampleLifting).split("?d=")[1];
      const liftingResult = await importFromUri(
        `interval:///workout/?utm_source=chrome&d=${encodeURIComponent(liftingPayload)}&fbclid=999`
      );
      expect(liftingResult.ok).toBe(true);
      if (liftingResult.ok && liftingResult.type === "lifting") {
        expect(liftingResult.workout.name).toBe("Push Power");
      }

      const routinePayload = buildRoutineShareLink(
        sampleRoutine,
        [sampleTimer],
        [sampleLifting]
      ).split("?d=")[1];
      const routineResult = await importFromUri(
        `interval://routine?d=${routinePayload}&utm_medium=share`
      );
      expect(routineResult.ok).toBe(true);
      if (routineResult.ok && routineResult.type === "routine") {
        expect(routineResult.routine.name).toBe("Weekly Split");
        expect(routineResult.routine.slots).toHaveLength(3);
      }
    });

    it("rejects removed legacy #v2., %23v2., and interval://import?... links", async () => {
      const timerPayload = buildTimerShareLink(sampleTimer).split("?d=")[1];

      const httpsHash = await importFromUri(
        `${SHARE_BASE_URL}/timer#${timerPayload}`
      );
      expect(httpsHash.ok).toBe(false);

      const schemeHash = await importFromUri(`interval://timer#${timerPayload}`);
      expect(schemeHash.ok).toBe(false);

      const schemeEncodedHash = await importFromUri(
        `interval://timer%23${timerPayload}`
      );
      expect(schemeEncodedHash.ok).toBe(false);

      const legacyImport = await importFromUri("interval://import?timer=abc");
      expect(legacyImport.ok).toBe(false);
      expect(await decodeImportFromUri("interval://import?lifting=abc")).toBeNull();
    });

    it("returns ok: false and records non-fatal error for truncated, malformed, or empty share links", async () => {
      const validLink = buildTimerShareLink(sampleTimer);
      const truncatedLink = validLink.slice(
        0,
        Math.floor(validLink.length * 0.6)
      );

      const truncatedResult = await importFromUri(truncatedLink);
      expect(truncatedResult.ok).toBe(false);

      const missingQuery = await importFromUri(`${SHARE_BASE_URL}/timer/`);
      expect(missingQuery.ok).toBe(false);

      jest.clearAllMocks();
      const emptySchemeTimer = await importFromUri("interval://timer");
      expect(emptySchemeTimer.ok).toBe(false);
      expect(firebaseRecordError).toHaveBeenCalledTimes(1);

      const emptySchemeQuery = await importFromUri("interval://routine?d=");
      expect(emptySchemeQuery.ok).toBe(false);

      const corruptSchemeQuery = await importFromUri(
        "interval://timer?d=v2.!!!corrupt!!!"
      );
      expect(corruptSchemeQuery.ok).toBe(false);

      expect(firebaseRecordError).toHaveBeenCalled();
    });
  });
});
