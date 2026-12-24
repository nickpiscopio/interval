import {
  SHARE_BASE_URL,
  SHARE_DOMAIN,
  SHARE_PAYLOAD_VERSION_PREFIX,
} from "../../constants/shareLinks";
import { APP_STORE_LINK, PLAY_STORE_LINK } from "../../constants/storeLinks";
import { getLocale, setLocale } from "../../i18n";
import { INTERVAL_COLORS } from "../../model/Interval";
import { LiftingWorkout } from "../../model/LiftingWorkout";
import { Routine } from "../../model/Routine";
import { Timer } from "../../model/Timer";
import {
  buildAppShareMessage,
  buildBadgeShareMessage,
  buildLiftingWorkoutShareLink,
  buildLiftingWorkoutShareMessage,
  buildPostLiftingShareMessage,
  buildPostWorkoutShareMessage,
  buildPreWorkoutShareMessage,
  buildRoutineShareLink,
  buildRoutineShareMessage,
  buildTimerShareLink,
  calculateTimerTotalSeconds,
  decodeShareLink,
  formatBadgeShareStreakSuffix,
  formatShareDuration,
  formatShareRounds,
  isCustomSchemeShareUrl,
  isHttpsShareUrl,
  parseShareLinkParts,
} from "../timerSharing";

function expectLocalizedStoreLinks(msg: string, locale: string) {
  const expectedStoreBlock =
    locale === "fr"
      ? `App Store : ${APP_STORE_LINK}\nPlay Store : ${PLAY_STORE_LINK}`
      : `App Store: ${APP_STORE_LINK}\nPlay Store: ${PLAY_STORE_LINK}`;
  expect(msg).toContain(expectedStoreBlock);
  expect(msg.indexOf(APP_STORE_LINK)).toBeLessThan(
    msg.indexOf(PLAY_STORE_LINK)
  );
}

describe("timerSharing utility", () => {
  const sampleTimer: Timer = {
    id: "timer_123",
    name: "Core & Mobility ??+/>",
    rounds: 4,
    createdAt: 1700000000000,
    isAiGenerated: true,
    intervals: [
      {
        id: "int_1",
        name: "Pushups",
        duration: 45,
        color: INTERVAL_COLORS.green,
        sound: "whistle",
        exerciseId: "pushups",
      },
      {
        id: "int_2",
        name: "Rest",
        duration: 15,
        color: INTERVAL_COLORS.blue,
        sound: "none",
      },
    ],
  };

  const sampleLiftingWorkout: LiftingWorkout = {
    id: "lift_orig_1",
    name: "Upper Push >>>???+++///",
    createdAt: 1700000000000,
    updatedAt: 1700000500000,
    lastPerformedAt: 1700000900000,
    isAiGenerated: true,
    deloadState: {
      deloadPercent: 20,
      currentStepPercent: 10,
      startedAt: 1700000100000,
      baselineWeightsLbs: { lex_1: [185, 185] },
    },
    exercises: [
      {
        id: "lex_1",
        exerciseId: "bench_press",
        name: "Bench Press",
        notes: "Pause 1s at chest",
        sets: [
          { id: "set_1", reps: 8, weightLbs: 185, resistanceType: "weight" },
          { id: "set_2", reps: 6, weightLbs: 205, resistanceType: "weight" },
        ],
      },
      {
        id: "lex_2",
        name: "Band Pull-Aparts",
        sets: [
          {
            id: "set_3",
            reps: 15,
            weightLbs: 0,
            resistanceType: "band",
            bandColor: "red",
            bandColors: ["red", "black"],
          },
        ],
      },
    ],
  };

  const sampleRoutineLifting: LiftingWorkout = {
    id: "lift_push_1",
    name: "Push Day",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    exercises: [
      {
        id: "ex_1",
        name: "Overhead Press",
        sets: [{ id: "s_1", reps: 10, weightLbs: 95, resistanceType: "weight" }],
      },
    ],
  };

  const sampleRoutine: Routine = {
    id: "routine_orig_1",
    name: "Hybrid Weekly Split",
    createdAt: 1700000000000,
    lastPerformedAt: 1700000900000,
    headIndex: 2,
    slots: [
      { slotId: "slot_1", workoutType: "lifting", workoutId: "lift_push_1" },
      { slotId: "slot_2", workoutType: "timer", workoutId: "timer_123" },
      { slotId: "slot_3", workoutType: "lifting", workoutId: "lift_push_1" },
      { slotId: "slot_4", workoutType: "timer", workoutId: "deleted_missing_timer" },
    ],
  };

  describe("store links", () => {
    it("exposes the live Google Play Store and Apple App Store URLs", () => {
      expect(PLAY_STORE_LINK).toBe(
        "https://play.google.com/store/apps/details?id=com.plyonest.interval"
      );
      expect(APP_STORE_LINK).toBe(
        "https://apps.apple.com/app/id6478241901"
      );
    });
  });

  describe("Total Time & Round formatting", () => {
    const originalLocale = getLocale();

    afterEach(() => {
      setLocale(originalLocale);
    });

    it("calculates Total Time across all Intervals and Rounds", () => {
      // (45 + 15) * 4 = 240 seconds
      expect(calculateTimerTotalSeconds(sampleTimer)).toBe(240);
    });

    it("formats sub-minute, minutes+seconds, exact minutes, and over-1-hour durations consistently", () => {
      expect(formatShareDuration(0)).toBe("0s");
      expect(formatShareDuration(45)).toBe("45s");
      expect(formatShareDuration(60)).toBe("1m");
      expect(formatShareDuration(90)).toBe("1m 30s");
      expect(formatShareDuration(3600)).toBe("1h");
      expect(formatShareDuration(3900)).toBe("1h 5m");
      expect(formatShareDuration(3665)).toBe("1h 1m 5s");
    });

    it("formats singular and plural Round counts across en, es, and fr", () => {
      setLocale("en");
      expect(formatShareRounds(1)).toBe("1 round");
      expect(formatShareRounds(4)).toBe("4 rounds");

      setLocale("es");
      expect(formatShareRounds(1)).toBe("1 ronda");
      expect(formatShareRounds(4)).toBe("4 rondas");

      setLocale("fr");
      expect(formatShareRounds(1)).toBe("1 tour");
      expect(formatShareRounds(4)).toBe("4 tours");
    });
  });

  describe("localized share messages & badge streak suffixes", () => {
    const originalLocale = getLocale();

    afterEach(() => {
      setLocale(originalLocale);
    });

    it.each(["en", "es", "fr"] as const)(
      "builds concise pre-workout share messages in %s with the canonical trailing-slash ?d=v2. HTTPS Share Link and no inline store links",
      (locale) => {
        setLocale(locale);
        const singleRoundTimer: Timer = {
          ...sampleTimer,
          name: "Quick Burn",
          rounds: 1,
        };
        const multiRoundMsg = buildPreWorkoutShareMessage(sampleTimer);
        const singleRoundMsg = buildPreWorkoutShareMessage(singleRoundTimer);
        const expectedLink = buildTimerShareLink(sampleTimer);

        for (const msg of [multiRoundMsg, singleRoundMsg]) {
          expect(msg).not.toContain("[missing");
          expect(msg).not.toContain(APP_STORE_LINK);
          expect(msg).not.toContain(PLAY_STORE_LINK);
          expect(msg).not.toContain("interval://");
          expect(msg).not.toContain(".interval");
          expect(msg).not.toContain("#");
          expect(msg).toContain(
            `${SHARE_BASE_URL}/timer/?d=${SHARE_PAYLOAD_VERSION_PREFIX}`
          );
        }

        expect(multiRoundMsg).toContain(expectedLink);
        expect(multiRoundMsg).toContain(sampleTimer.name);
        expect(multiRoundMsg).toContain("4m");

        if (locale === "en") {
          expect(singleRoundMsg).toContain("1 round");
          expect(singleRoundMsg).not.toContain("1 rounds");
          expect(multiRoundMsg).toContain("4 rounds");
        } else if (locale === "es") {
          expect(singleRoundMsg).toContain("1 ronda");
          expect(singleRoundMsg).not.toContain("1 rondas");
          expect(multiRoundMsg).toContain("4 rondas");
        } else {
          expect(singleRoundMsg).toContain("1 tour");
          expect(singleRoundMsg).not.toContain("1 tours");
          expect(multiRoundMsg).toContain("4 tours");
        }
      }
    );

    it.each(["en", "es", "fr"] as const)(
      "builds concise post-workout share messages in %s with streak, badges, duration, and canonical HTTPS Share Link",
      (locale) => {
        setLocale(locale);
        const msg = buildPostWorkoutShareMessage({
          timer: sampleTimer,
          durationSeconds: 3900,
          currentStreak: 7,
          newlyUnlockedBadgeNames: ["First Spark"],
        });

        expect(msg).not.toContain("[missing");
        expect(msg).not.toContain(APP_STORE_LINK);
        expect(msg).not.toContain(PLAY_STORE_LINK);
        expect(msg).toContain(sampleTimer.name);
        expect(msg).toContain("1h 5m");
        expect(msg).toContain("7");
        expect(msg).toContain("First Spark");
        expect(msg).not.toContain("interval://");
        expect(msg).not.toContain(".interval");
        expect(msg).not.toContain("#");
        expect(msg).toContain(buildTimerShareLink(sampleTimer));
      }
    );

    it("formats localized badge-share streak suffix across en, es, and fr and returns empty string when streak is 0", () => {
      setLocale("en");
      expect(formatBadgeShareStreakSuffix(0)).toBe("");
      expect(formatBadgeShareStreakSuffix(undefined)).toBe("");
      expect(formatBadgeShareStreakSuffix(5)).toBe(" (🔥 5-Day Streak!)");

      setLocale("es");
      expect(formatBadgeShareStreakSuffix(0)).toBe("");
      expect(formatBadgeShareStreakSuffix(5)).toBe(" (🔥 ¡Racha de 5 Días!)");
      expect(formatBadgeShareStreakSuffix(5)).not.toContain("Day Streak");

      setLocale("fr");
      expect(formatBadgeShareStreakSuffix(0)).toBe("");
      expect(formatBadgeShareStreakSuffix(5)).toBe(" (🔥 Série de 5 Jours !)");
      expect(formatBadgeShareStreakSuffix(5)).not.toContain("Day Streak");
    });

    it.each(["en", "es", "fr"] as const)(
      "builds badge and app share messages in %s with both store links and zero missing placeholders",
      (locale) => {
        setLocale(locale);
        const badgeMsg = buildBadgeShareMessage({
          name: "Iron Streak",
          description: "7 consecutive days",
          currentStreak: 7,
        });
        const appMsg = buildAppShareMessage();

        for (const msg of [badgeMsg, appMsg]) {
          expect(msg).not.toContain("[missing");
          expectLocalizedStoreLinks(msg, locale);
        }

        expect(badgeMsg).toContain("Iron Streak");
        expect(badgeMsg).toContain("7 consecutive days");
        expect(badgeMsg).toContain(formatBadgeShareStreakSuffix(7));
      }
    );

    it.each(["en", "es", "fr"] as const)(
      "builds concise localized Weight Lifting Workout share messages in %s with the canonical trailing-slash ?d=v2. HTTPS Share Link",
      (locale) => {
        setLocale(locale);
        const msg = buildLiftingWorkoutShareMessage(sampleLiftingWorkout);
        expect(msg).not.toContain("[missing");
        expect(msg).not.toContain(APP_STORE_LINK);
        expect(msg).not.toContain(PLAY_STORE_LINK);
        expect(msg).not.toContain("interval://");
        expect(msg).not.toContain(".interval");
        expect(msg).not.toContain("#");
        expect(msg).toContain(sampleLiftingWorkout.name);
        expect(msg).toContain(
          `${SHARE_BASE_URL}/workout/?d=${SHARE_PAYLOAD_VERSION_PREFIX}`
        );
        expect(msg).toContain(
          buildLiftingWorkoutShareLink(sampleLiftingWorkout)
        );
      }
    );

    it.each(["en", "es", "fr"] as const)(
      "builds concise localized post-lifting workout share messages in %s with the canonical HTTPS Share Link",
      (locale) => {
        setLocale(locale);
        const msg = buildPostLiftingShareMessage({
          workout: sampleLiftingWorkout,
          completedSets: 4,
          formattedVolume: "4,500 lbs",
          currentStreak: 3,
          newlyUnlockedBadgeNames: ["Iron Mover"],
        });
        expect(msg).not.toContain("[missing");
        expect(msg).not.toContain(APP_STORE_LINK);
        expect(msg).not.toContain(PLAY_STORE_LINK);
        expect(msg).not.toContain("interval://");
        expect(msg).not.toContain(".interval");
        expect(msg).not.toContain("#");
        expect(msg).toContain(sampleLiftingWorkout.name);
        expect(msg).toContain("4,500 lbs");
        expect(msg).toContain("Iron Mover");
        expect(msg).toContain(
          buildLiftingWorkoutShareLink(sampleLiftingWorkout)
        );
      }
    );

    it.each(["en", "es", "fr"] as const)(
      "builds concise localized Routine share messages in %s with the canonical trailing-slash ?d=v2. HTTPS Share Link and valid slot count",
      (locale) => {
        setLocale(locale);
        const msg = buildRoutineShareMessage(
          sampleRoutine,
          [sampleTimer],
          [sampleRoutineLifting]
        );
        expect(msg).not.toContain("[missing");
        expect(msg).not.toContain(APP_STORE_LINK);
        expect(msg).not.toContain(PLAY_STORE_LINK);
        expect(msg).not.toContain("interval://");
        expect(msg).not.toContain(".interval");
        expect(msg).not.toContain("#");
        expect(msg).toContain(sampleRoutine.name);
        // Orphaned slot_4 is excluded, so 3 valid workouts are counted
        expect(msg).toContain("3");
        expect(msg).toContain(
          `${SHARE_BASE_URL}/routine/?d=${SHARE_PAYLOAD_VERSION_PREFIX}`
        );
        expect(msg).toContain(
          buildRoutineShareLink(
            sampleRoutine,
            [sampleTimer],
            [sampleRoutineLifting]
          )
        );
      }
    );
  });

  describe("Canonical ?d=v2.<payload> Share Link codec (fflate raw deflate + base64url)", () => {
    it("emits canonical trailing-slash ?d=v2. HTTPS Share Links with no # and decodes HTTPS and interval:// variants", () => {
      const timerWithOffPaletteInterval: Timer = {
        ...sampleTimer,
        color: INTERVAL_COLORS.orange,
        intervals: [
          {
            id: "i1",
            name: "Sprint",
            duration: 30,
            color: "#123456",
            sound: "whistle",
            exerciseId: "burpees",
          },
          {
            id: "i2",
            name: "Recover",
            duration: 15,
            color: INTERVAL_COLORS.blue,
          },
        ],
      };

      const shareLink = buildTimerShareLink(timerWithOffPaletteInterval);
      expect(shareLink.startsWith(`https://${SHARE_DOMAIN}/timer/?d=v2.`)).toBe(
        true
      );
      expect(shareLink).not.toContain("#");
      const rawPayload = shareLink.split("?d=v2.")[1];
      expect(rawPayload).toMatch(/^[A-Za-z0-9_-]+$/);

      const decodedHttps = decodeShareLink(shareLink);
      expect(decodedHttps?.type).toBe("timer");
      if (decodedHttps?.type !== "timer") return;
      expect(decodedHttps.timer.name).toBe(timerWithOffPaletteInterval.name);
      expect(decodedHttps.timer.rounds).toBe(
        timerWithOffPaletteInterval.rounds
      );
      expect(decodedHttps.timer.color).toBe(INTERVAL_COLORS.orange);
      expect(decodedHttps.timer.isAiGenerated).toBe(true);
      expect(decodedHttps.timer.intervals).toHaveLength(2);
      expect(decodedHttps.timer.intervals[0].color).not.toBe("#123456");
      expect(Object.values(INTERVAL_COLORS)).toContain(
        decodedHttps.timer.intervals[0].color
      );
      expect(decodedHttps.timer.intervals[0].sound).toBe("whistle");
      expect(decodedHttps.timer.intervals[0].exerciseId).toBe("burpees");
      expect(decodedHttps.timer.intervals[1].color).toBe(INTERVAL_COLORS.blue);

      // No trailing slash, tracking params, custom scheme, and extra leading/trailing slashes
      const variants = [
        `https://${SHARE_DOMAIN}/timer?d=v2.${rawPayload}`,
        `https://${SHARE_DOMAIN}/timer?fbclid=123&d=v2.${rawPayload}&utm_source=share`,
        `https://${SHARE_DOMAIN}/timer/?utm_medium=sms&d=v2.${rawPayload}`,
        `interval://timer?d=v2.${rawPayload}`,
        `interval://timer/?fbclid=123&d=v2.${rawPayload}`,
        `interval:///timer?d=v2.${rawPayload}`,
        `interval:///timer/?utm_source=chrome&d=v2.${rawPayload}`,
        `INTERVAL:///Timer/?d=${encodeURIComponent(`v2.${rawPayload}`)}`,
      ];

      for (const variant of variants) {
        expect(parseShareLinkParts(variant)).toEqual({
          linkType: "timer",
          payload: `v2.${rawPayload}`,
        });
        const decoded = decodeShareLink(variant);
        expect(decoded?.type).toBe("timer");
        if (decoded?.type === "timer") {
          expect(decoded.timer.name).toBe(timerWithOffPaletteInterval.name);
        }
      }
    });

    it("recognizes valid HTTPS and custom-scheme share URLs while rejecting unknown paths, %23, and legacy import paths", () => {
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/timer/?d=v2.abc`)).toBe(
        true
      );
      expect(
        isHttpsShareUrl(`https://${SHARE_DOMAIN}/workout?fbclid=123&d=v2.abc`)
      ).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/routine/`)).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/timer`)).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/unknown?d=v2.abc`)).toBe(
        false
      );
      expect(isHttpsShareUrl("https://evil.example.com/timer/?d=v2.abc")).toBe(
        false
      );
      expect(isHttpsShareUrl("interval://timer?d=v2.abc")).toBe(false);
      expect(isHttpsShareUrl("")).toBe(false);

      expect(isCustomSchemeShareUrl("interval://timer?d=v2.abc")).toBe(true);
      expect(isCustomSchemeShareUrl("interval:///timer?d=v2.abc")).toBe(true);
      expect(isCustomSchemeShareUrl("interval:///workout/?d=v2.abc")).toBe(
        true
      );
      expect(isCustomSchemeShareUrl("INTERVAL://ROUTINE/")).toBe(true);
      expect(isCustomSchemeShareUrl("interval://timer")).toBe(true);
      expect(isCustomSchemeShareUrl("interval://timer%23v2.abc")).toBe(false);
      expect(isCustomSchemeShareUrl("interval://import?timer=abc")).toBe(false);
      expect(isCustomSchemeShareUrl("interval://")).toBe(false);
      expect(isCustomSchemeShareUrl("interval:///")).toBe(false);
      expect(isCustomSchemeShareUrl("interval://unknown?d=v2.abc")).toBe(false);
      expect(isCustomSchemeShareUrl("interval://timer/extra?d=v2.abc")).toBe(
        false
      );
      expect(isCustomSchemeShareUrl("")).toBe(false);
    });

    it("encodes and decodes a Weight Lifting Workout Share Link preserving Workout Color, weight sets, zero-weight sets, and band sets while stripping ephemeral fields", () => {
      const lifting: LiftingWorkout = {
        ...sampleLiftingWorkout,
        id: "lift_local_99",
        name: "Upper Strength",
        color: INTERVAL_COLORS.purple,
        exercises: [
          {
            id: "ex_1",
            exerciseId: "bench_press",
            name: "Bench Press",
            notes: "Pause 1s",
            sets: [
              { id: "s_1", reps: 5, weightLbs: 185, resistanceType: "weight" },
              { id: "s_2", reps: 10, weightLbs: 0, resistanceType: "weight" },
              {
                id: "s_3",
                reps: 12,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "red",
                bandColors: ["red", "black"],
              },
            ],
          },
        ],
      };

      const shareLink = buildLiftingWorkoutShareLink(lifting);
      expect(
        shareLink.startsWith(`https://${SHARE_DOMAIN}/workout/?d=v2.`)
      ).toBe(true);
      expect(shareLink).not.toContain("#");
      const rawPayload = shareLink.split("?d=v2.")[1];
      expect(rawPayload).toMatch(/^[A-Za-z0-9_-]+$/);

      const decoded = decodeShareLink(shareLink);
      expect(decoded?.type).toBe("lifting");
      if (decoded?.type !== "lifting") return;
      expect(decoded.workout.name).toBe("Upper Strength");
      expect(decoded.workout.color).toBe(INTERVAL_COLORS.purple);
      expect(decoded.workout.id).not.toBe(lifting.id);
      expect(decoded.workout.deloadState).toBeUndefined();
      expect(decoded.workout.lastPerformedAt).toBeUndefined();
      expect(decoded.workout.exercises).toHaveLength(1);
      expect(decoded.workout.exercises[0].exerciseId).toBe("bench_press");
      expect(decoded.workout.exercises[0].notes).toBe("Pause 1s");
      expect(decoded.workout.exercises[0].sets[0]).toMatchObject({
        reps: 5,
        weightLbs: 185,
        resistanceType: "weight",
      });
      expect(decoded.workout.exercises[0].sets[1]).toMatchObject({
        reps: 10,
        weightLbs: 0,
        resistanceType: "weight",
      });
      expect(decoded.workout.exercises[0].sets[2]).toMatchObject({
        reps: 12,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "red",
        bandColors: ["red", "black"],
      });

      const schemeDecoded = decodeShareLink(
        `interval:///workout?d=v2.${rawPayload}`
      );
      expect(schemeDecoded?.type).toBe("lifting");
    });

    it("sanitizes off-palette Workout Color on Timers and Lifting Workouts during v2 round-trip", () => {
      const offPaletteTimer: Timer = {
        ...sampleTimer,
        color: "#123456",
      };
      const decodedTimer = decodeShareLink(
        buildTimerShareLink(offPaletteTimer)
      );
      expect(decodedTimer?.type).toBe("timer");
      if (decodedTimer?.type === "timer") {
        expect(decodedTimer.timer.color).toBeUndefined();
      }

      const offPaletteLifting: LiftingWorkout = {
        ...sampleLiftingWorkout,
        color: "#000000",
      };
      const decodedLifting = decodeShareLink(
        buildLiftingWorkoutShareLink(offPaletteLifting)
      );
      expect(decodedLifting?.type).toBe("lifting");
      if (decodedLifting?.type === "lifting") {
        expect(decodedLifting.workout.color).toBeUndefined();
      }
    });

    it("encodes and decodes a Routine Share Link with deduplicated workouts, color preservation, and large Routine support", () => {
      const timer: Timer = {
        ...sampleTimer,
        id: "timer_r1",
        color: INTERVAL_COLORS.green,
        intervals: [{ id: "i1", name: "Go", duration: 20, color: "#999999" }],
      };
      const lifting: LiftingWorkout = {
        id: "lift_r1",
        name: "Lower Day",
        color: INTERVAL_COLORS.red,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        exercises: Array.from({ length: 8 }, (_, idx) => ({
          id: `ex_${idx}`,
          name: `Compound Movement ${idx + 1}`,
          notes: "Controlled eccentric tempo",
          sets: Array.from({ length: 4 }, (_, sIdx) => ({
            id: `s_${idx}_${sIdx}`,
            reps: 8,
            weightLbs: 135 + idx * 10,
            resistanceType: "weight" as const,
          })),
        })),
      };
      const routine: Routine = {
        id: "rt_1",
        name: "Full Split",
        createdAt: 1700000000000,
        headIndex: 1,
        slots: [
          { slotId: "sl_1", workoutType: "lifting", workoutId: "lift_r1" },
          { slotId: "sl_2", workoutType: "timer", workoutId: "timer_r1" },
          { slotId: "sl_3", workoutType: "lifting", workoutId: "lift_r1" },
        ],
      };

      const shareLink = buildRoutineShareLink(routine, [timer], [lifting]);
      expect(
        shareLink.startsWith(`https://${SHARE_DOMAIN}/routine/?d=v2.`)
      ).toBe(true);
      expect(shareLink).not.toContain("#");

      const decoded = decodeShareLink(shareLink);
      expect(decoded?.type).toBe("routine");
      if (decoded?.type !== "routine") return;
      expect(decoded.routine.name).toBe("Full Split");
      expect(decoded.routine.slots).toHaveLength(3);
      expect(decoded.routine.bundledTimers).toHaveLength(1);
      expect(decoded.routine.bundledLiftingWorkouts).toHaveLength(1);
      expect(decoded.routine.bundledTimers[0].color).toBe(
        INTERVAL_COLORS.green
      );
      expect(Object.values(INTERVAL_COLORS)).toContain(
        decoded.routine.bundledTimers[0].intervals[0].color
      );
      expect(decoded.routine.bundledLiftingWorkouts[0].color).toBe(
        INTERVAL_COLORS.red
      );

      const rawPayload = shareLink.split("?d=v2.")[1];
      expect(
        decodeShareLink(`interval:///routine?d=v2.${rawPayload}`)?.type
      ).toBe("routine");
    });

    it("rejects fragment (#v2.), percent-encoded (%23v2.), legacy interval://import, truncated, corrupted, wrong-version, and wrong-host links", () => {
      const validLink = buildTimerShareLink(sampleTimer);
      const rawPayload = validLink.split("?d=v2.")[1];
      const truncatedLink = validLink.slice(
        0,
        Math.floor(validLink.length * 0.65)
      );

      // Legacy #v2. and %23v2. formats must be rejected
      expect(
        parseShareLinkParts(`https://${SHARE_DOMAIN}/timer#v2.${rawPayload}`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`https://${SHARE_DOMAIN}/timer#v2.${rawPayload}`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`https://${SHARE_DOMAIN}/timer/#v2.${rawPayload}`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`interval://timer#v2.${rawPayload}`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`interval://timer%23v2.${rawPayload}`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`interval://workout/%23v2.${rawPayload}`)
      ).toBeUndefined();

      // Legacy interval://import?... must be rejected
      expect(
        parseShareLinkParts("interval://import?timer=abc")
      ).toBeUndefined();
      expect(decodeShareLink("interval://import?timer=abc")).toBeUndefined();

      // Truncated, corrupted, empty, wrong-version, wrong-host
      expect(decodeShareLink("")).toBeUndefined();
      expect(decodeShareLink(truncatedLink)).toBeUndefined();
      expect(
        decodeShareLink(`https://${SHARE_DOMAIN}/timer/?d=v1.abc`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`https://${SHARE_DOMAIN}/timer/?d=v2.!!!invalid!!!`)
      ).toBeUndefined();
      expect(decodeShareLink(`https://${SHARE_DOMAIN}/timer/`)).toBeUndefined();
      expect(
        decodeShareLink(`https://${SHARE_DOMAIN}/unknown/?d=v2.${rawPayload}`)
      ).toBeUndefined();
      expect(
        decodeShareLink(`https://evil.example.com/timer/?d=v2.${rawPayload}`)
      ).toBeUndefined();
    });
  });
});
