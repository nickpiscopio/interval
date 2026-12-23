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
import { encodeBase64, encodeBase64Url } from "../base64";
import {
  buildAppShareMessage,
  buildBadgeShareMessage,
  buildLiftingWorkoutShareDeepLink,
  buildLiftingWorkoutShareLink,
  buildLiftingWorkoutShareMessage,
  buildPostLiftingShareMessage,
  buildPostWorkoutShareMessage,
  buildPreWorkoutShareMessage,
  buildRoutineShareDeepLink,
  buildRoutineShareLink,
  buildRoutineShareMessage,
  buildTimerShareDeepLink,
  buildTimerShareLink,
  calculateTimerTotalSeconds,
  decodeShareLink,
  decodeSharedLiftingWorkout,
  decodeSharedRoutine,
  decodeSharedTimer,
  formatBadgeShareStreakSuffix,
  formatShareDuration,
  formatShareRounds,
  isHttpsShareUrl,
  parseShareLinkParts,
  parseSharedLiftingWorkoutDeepLink,
  parseSharedRoutineDeepLink,
  parseSharedTimerDeepLink,
  serializeLiftingWorkoutForShare,
  serializeRoutineForShare,
  serializeTimerForShare,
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

  describe("payload serialization & URL-safe deep-link round-trip", () => {
    it("serializes canonical Timer payload preserving name, rounds, isAiGenerated, and full Interval metadata", () => {
      const payload = serializeTimerForShare(sampleTimer);
      expect(payload).toEqual({
        name: "Core & Mobility ??+/>",
        rounds: 4,
        isAiGenerated: true,
        intervals: [
          {
            name: "Pushups",
            duration: 45,
            color: INTERVAL_COLORS.green,
            sound: "whistle",
            exerciseId: "pushups",
          },
          {
            name: "Rest",
            duration: 15,
            color: INTERVAL_COLORS.blue,
            sound: "none",
          },
        ],
      });
    });

    it("round-trips a Timer whose Base64 payload contains +, /, and = characters", () => {
      // Craft a timer whose serialized JSON Base64 definitely contains +, /, and =
      const specialTimer: Timer = {
        ...sampleTimer,
        name: "HIIT >>>???~~~+++///",
      };
      const rawBase64 = encodeBase64(
        JSON.stringify(serializeTimerForShare(specialTimer))
      );
      expect(rawBase64).toMatch(/\+/);
      expect(rawBase64).toMatch(/\//);
      expect(rawBase64).toMatch(/=/);

      const deepLink = buildTimerShareDeepLink(specialTimer);
      expect(deepLink.startsWith("interval://import?timer=")).toBe(true);
      const queryValue = deepLink.slice("interval://import?timer=".length);
      // Must be URL-encoded so +, /, = do not appear raw in the query string
      expect(queryValue).not.toContain("+");
      expect(queryValue).not.toContain("/");
      expect(queryValue).not.toContain("=");

      const decoded = parseSharedTimerDeepLink(deepLink);
      expect(decoded).toBeDefined();
      expect(decoded?.id.startsWith("ai_shared_")).toBe(true);
      expect(decoded?.createdAt).toBe(0);
      expect(decoded?.name).toBe(specialTimer.name);
      expect(decoded?.rounds).toBe(specialTimer.rounds);
      expect(decoded?.isAiGenerated).toBe(true);
      expect(decoded?.intervals).toHaveLength(2);
      expect(decoded?.intervals[0]).toMatchObject({
        name: "Pushups",
        duration: 45,
        color: INTERVAL_COLORS.green,
        sound: "whistle",
        exerciseId: "pushups",
      });
      expect(decoded?.intervals[0].id).toBeTruthy();
      expect(decoded?.intervals[1]).toMatchObject({
        name: "Rest",
        duration: 15,
        color: INTERVAL_COLORS.blue,
        sound: "none",
      });
      expect(decoded?.intervals[1].id).toBeTruthy();
    });

    it("supports legacy ?data= and ?t= query parameters, #hash stripping, and ?timer= precedence", () => {
      const rawBase64 = encodeBase64(
        JSON.stringify(serializeTimerForShare(sampleTimer))
      );

      const fromData = parseSharedTimerDeepLink(
        `interval://import?data=${rawBase64}#section`
      );
      const fromT = parseSharedTimerDeepLink(
        `interval://import?t=${encodeURIComponent(rawBase64)}#top`
      );
      const timerOverridesLegacy = parseSharedTimerDeepLink(
        `interval://import?data=badpayload&timer=${encodeURIComponent(rawBase64)}`
      );

      expect(fromData?.name).toBe(sampleTimer.name);
      expect(fromData?.id.startsWith("ai_shared_")).toBe(true);
      expect(fromT?.name).toBe(sampleTimer.name);
      expect(fromT?.id.startsWith("ai_shared_")).toBe(true);
      expect(timerOverridesLegacy?.name).toBe(sampleTimer.name);
    });

    it("returns undefined for malformed or incomplete payloads without throwing", () => {
      expect(decodeSharedTimer("not-valid-base64!!!")).toBeUndefined();
      expect(decodeSharedTimer(encodeBase64("{}"))).toBeUndefined();
      expect(parseSharedTimerDeepLink("interval://import")).toBeUndefined();
    });

    it("optionally serializes and round-trips Workout Color on Timers, remains backward-compatible without color, and sanitizes off-palette values", () => {
      const coloredTimer: Timer = {
        ...sampleTimer,
        color: "  #8338ec ",
      };
      const payload = serializeTimerForShare(coloredTimer);
      expect(payload.color).toBe("#8338EC");

      const unsetPayload = serializeTimerForShare(sampleTimer);
      expect("color" in unsetPayload).toBe(false);

      const offPalettePayload = serializeTimerForShare({
        ...sampleTimer,
        color: "#123456",
      });
      expect("color" in offPalettePayload).toBe(false);

      const decodedColored = parseSharedTimerDeepLink(
        buildTimerShareDeepLink(coloredTimer)
      );
      expect(decodedColored?.color).toBe("#8338EC");

      // Legacy payload omitting color
      const legacyEncoded = encodeBase64(
        JSON.stringify({
          name: "Legacy Timer",
          rounds: 2,
          intervals: [{ name: "Work", duration: 30, color: "#1ACC6C" }],
        })
      );
      const decodedLegacy = decodeSharedTimer(legacyEncoded);
      expect(decodedLegacy?.name).toBe("Legacy Timer");
      expect(decodedLegacy?.color).toBeUndefined();

      // Incoming payload with off-palette color is sanitized to undefined
      const badColorEncoded = encodeBase64(
        JSON.stringify({
          name: "Bad Color Timer",
          rounds: 2,
          color: "#4B5563",
          intervals: [{ name: "Work", duration: 30, color: "#1ACC6C" }],
        })
      );
      const decodedBadColor = decodeSharedTimer(badColorEncoded);
      expect(decodedBadColor?.color).toBeUndefined();

      // Incoming payload with lowercase valid color is canonicalized
      const lowerColorEncoded = encodeBase64(
        JSON.stringify({
          name: "Lower Color Timer",
          rounds: 2,
          color: " #f9c74f ",
          intervals: [{ name: "Work", duration: 30, color: "#1ACC6C" }],
        })
      );
      const decodedLowerColor = decodeSharedTimer(lowerColorEncoded);
      expect(decodedLowerColor?.color).toBe("#F9C74F");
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
      "builds concise pre-workout share messages in %s with the HTTPS Share Link and no inline store links",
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
          expect(msg).toContain(`${SHARE_BASE_URL}/timer#${SHARE_PAYLOAD_VERSION_PREFIX}`);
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
      "builds concise post-workout share messages in %s with streak, badges, duration, and HTTPS Share Link",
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
  });

  describe("Weight Lifting Workout sharing & URL-safe base64 round-trip", () => {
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

    it("serializes a Weight Lifting Workout stripping ephemeral IDs, timestamps, and deloadState", () => {
      const payload = serializeLiftingWorkoutForShare(sampleLiftingWorkout);
      expect(payload).toEqual({
        v: 1,
        name: "Upper Push >>>???+++///",
        isAiGenerated: true,
        exercises: [
          {
            name: "Bench Press",
            exerciseId: "bench_press",
            notes: "Pause 1s at chest",
            sets: [
              { reps: 8, weightLbs: 185, resistanceType: "weight" },
              { reps: 6, weightLbs: 205, resistanceType: "weight" },
            ],
          },
          {
            name: "Band Pull-Aparts",
            sets: [
              {
                reps: 15,
                weightLbs: 0,
                resistanceType: "band",
                bandColor: "red",
                bandColors: ["red", "black"],
              },
            ],
          },
        ],
      });
      expect((payload as any).id).toBeUndefined();
      expect((payload as any).deloadState).toBeUndefined();
      expect((payload as any).lastPerformedAt).toBeUndefined();
    });

    it("encodes a URL-safe base64 interval://import?lifting=... deep link and round-trips cleanly", () => {
      const deepLink = buildLiftingWorkoutShareDeepLink(sampleLiftingWorkout);
      expect(deepLink.startsWith("interval://import?lifting=")).toBe(true);
      const queryValue = deepLink.slice("interval://import?lifting=".length);
      expect(queryValue).not.toContain("+");
      expect(queryValue).not.toContain("/");
      expect(queryValue).not.toContain("=");
      expect(queryValue).not.toContain("%");

      const decoded = parseSharedLiftingWorkoutDeepLink(deepLink);
      expect(decoded).toBeDefined();
      expect(decoded!.id.startsWith("shared_lift_")).toBe(true);
      expect(decoded!.id).not.toBe(sampleLiftingWorkout.id);
      expect(decoded!.createdAt).toBe(0);
      expect(decoded!.updatedAt).toBe(0);
      expect(decoded!.deloadState).toBeUndefined();
      expect(decoded!.lastPerformedAt).toBeUndefined();
      expect(decoded!.name).toBe(sampleLiftingWorkout.name);
      expect(decoded!.isAiGenerated).toBe(true);
      expect(decoded!.exercises).toHaveLength(2);
      expect(decoded!.exercises[0]).toMatchObject({
        name: "Bench Press",
        exerciseId: "bench_press",
        notes: "Pause 1s at chest",
      });
      expect(decoded!.exercises[0].id).not.toBe("lex_1");
      expect(decoded!.exercises[0].sets[0]).toMatchObject({
        reps: 8,
        weightLbs: 185,
        resistanceType: "weight",
      });
      expect(decoded!.exercises[1].sets[0]).toMatchObject({
        reps: 15,
        weightLbs: 0,
        resistanceType: "band",
        bandColor: "red",
        bandColors: ["red", "black"],
      });
    });

    it("returns undefined for malformed Weight Lifting Workout payloads without throwing", () => {
      expect(decodeSharedLiftingWorkout("!!!bad!!!")).toBeUndefined();
      expect(decodeSharedLiftingWorkout(encodeBase64("{}"))).toBeUndefined();
      expect(parseSharedLiftingWorkoutDeepLink("interval://import")).toBeUndefined();
    });

    it("optionally serializes and round-trips Workout Color on Lifting Workouts, remains v:1 backward-compatible, and sanitizes off-palette values", () => {
      const coloredLifting: LiftingWorkout = {
        ...sampleLiftingWorkout,
        color: " #e63946 ",
      };
      const payload = serializeLiftingWorkoutForShare(coloredLifting);
      expect(payload.v).toBe(1);
      expect(payload.color).toBe("#E63946");

      const unsetPayload = serializeLiftingWorkoutForShare(sampleLiftingWorkout);
      expect("color" in unsetPayload).toBe(false);

      const offPalettePayload = serializeLiftingWorkoutForShare({
        ...sampleLiftingWorkout,
        color: "#000000",
      });
      expect("color" in offPalettePayload).toBe(false);

      const decodedColored = parseSharedLiftingWorkoutDeepLink(
        buildLiftingWorkoutShareDeepLink(coloredLifting)
      );
      expect(decodedColored?.color).toBe("#E63946");

      // Legacy v:1 payload omitting color
      const legacyEncoded = encodeBase64Url(
        JSON.stringify({
          v: 1,
          name: "Legacy Push",
          exercises: [
            { name: "Bench", sets: [{ reps: 8, weightLbs: 135, resistanceType: "weight" }] },
          ],
        })
      );
      const decodedLegacy = decodeSharedLiftingWorkout(legacyEncoded);
      expect(decodedLegacy?.name).toBe("Legacy Push");
      expect(decodedLegacy?.color).toBeUndefined();

      // Incoming payload with off-palette color is sanitized to undefined
      const badColorEncoded = encodeBase64Url(
        JSON.stringify({
          v: 1,
          name: "Bad Color Push",
          color: "#F59E0B",
          exercises: [
            { name: "Bench", sets: [{ reps: 8, weightLbs: 135, resistanceType: "weight" }] },
          ],
        })
      );
      expect(decodeSharedLiftingWorkout(badColorEncoded)?.color).toBeUndefined();

      // Incoming payload with lowercase valid color is canonicalized
      const lowerColorEncoded = encodeBase64Url(
        JSON.stringify({
          v: 1,
          name: "Lower Color Push",
          color: " #10b981 ",
          exercises: [
            { name: "Bench", sets: [{ reps: 8, weightLbs: 135, resistanceType: "weight" }] },
          ],
        })
      );
      expect(decodeSharedLiftingWorkout(lowerColorEncoded)?.color).toBe("#10B981");
    });

    it.each(["en", "es", "fr"] as const)(
      "builds concise localized Weight Lifting Workout share messages in %s with the HTTPS Share Link",
      (locale) => {
        const originalLocale = getLocale();
        setLocale(locale);
        try {
          const msg = buildLiftingWorkoutShareMessage(sampleLiftingWorkout);
          expect(msg).not.toContain("[missing");
          expect(msg).not.toContain(APP_STORE_LINK);
          expect(msg).not.toContain(PLAY_STORE_LINK);
          expect(msg).not.toContain("interval://");
          expect(msg).not.toContain(".interval");
          expect(msg).toContain(sampleLiftingWorkout.name);
          expect(msg).toContain(buildLiftingWorkoutShareLink(sampleLiftingWorkout));
        } finally {
          setLocale(originalLocale);
        }
      }
    );

    it.each(["en", "es", "fr"] as const)(
      "builds concise localized post-lifting workout share messages in %s with the HTTPS Share Link",
      (locale) => {
        const originalLocale = getLocale();
        setLocale(locale);
        try {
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
          expect(msg).toContain(sampleLiftingWorkout.name);
          expect(msg).toContain("4,500 lbs");
          expect(msg).toContain("Iron Mover");
          expect(msg).toContain(buildLiftingWorkoutShareLink(sampleLiftingWorkout));
        } finally {
          setLocale(originalLocale);
        }
      }
    );
  });

  describe("Self-contained Routine sharing & URL-safe base64 round-trip", () => {
    const sampleLifting: LiftingWorkout = {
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

    it("bundles Routine metadata, slot order, and deduplicated snapshots of referenced Timers & Lifting Workouts", () => {
      const payload = serializeRoutineForShare(
        sampleRoutine,
        [sampleTimer],
        [sampleLifting]
      );
      expect(payload.v).toBe(1);
      expect(payload.name).toBe("Hybrid Weekly Split");
      // Orphaned slot_4 is skipped; lift_push_1 referenced twice is bundled once
      expect(payload.timers).toHaveLength(1);
      expect(payload.lifting).toHaveLength(1);
      expect(payload.slots).toEqual([
        { workoutType: "lifting", refIndex: 0 },
        { workoutType: "timer", refIndex: 0 },
        { workoutType: "lifting", refIndex: 0 },
      ]);
    });

    it("encodes a URL-safe base64 interval://import?routine=... deep link and round-trips all bundled workouts", () => {
      const deepLink = buildRoutineShareDeepLink(
        sampleRoutine,
        [sampleTimer],
        [sampleLifting]
      );
      expect(deepLink.startsWith("interval://import?routine=")).toBe(true);
      const queryValue = deepLink.slice("interval://import?routine=".length);
      expect(queryValue).not.toContain("+");
      expect(queryValue).not.toContain("/");
      expect(queryValue).not.toContain("=");
      expect(queryValue).not.toContain("%");

      const decoded = parseSharedRoutineDeepLink(deepLink);
      expect(decoded).toBeDefined();
      expect(decoded!.name).toBe("Hybrid Weekly Split");
      expect(decoded!.bundledTimers).toHaveLength(1);
      expect(decoded!.bundledTimers[0].name).toBe(sampleTimer.name);
      expect(decoded!.bundledTimers[0].id).not.toBe(sampleTimer.id);
      expect(decoded!.bundledLiftingWorkouts).toHaveLength(1);
      expect(decoded!.bundledLiftingWorkouts[0].name).toBe("Push Day");
      expect(decoded!.bundledLiftingWorkouts[0].id).not.toBe(sampleLifting.id);
      expect(decoded!.slots).toHaveLength(3);
      expect(decoded!.slots.map((s) => ({ workoutType: s.workoutType, refIndex: s.refIndex }))).toEqual([
        { workoutType: "lifting", refIndex: 0 },
        { workoutType: "timer", refIndex: 0 },
        { workoutType: "lifting", refIndex: 0 },
      ]);
    });

    it("returns undefined for malformed Routine payloads without throwing", () => {
      expect(decodeSharedRoutine("not-valid")).toBeUndefined();
      expect(decodeSharedRoutine(encodeBase64("{}"))).toBeUndefined();
      expect(parseSharedRoutineDeepLink("interval://import")).toBeUndefined();
    });

    it("round-trips Workout Color on bundled Timers and Lifting Workouts in shared Routines, remains v:1 backward-compatible, and sanitizes off-palette values", () => {
      const coloredTimer: Timer = {
        ...sampleTimer,
        color: INTERVAL_COLORS.orange,
      };
      const coloredLifting: LiftingWorkout = {
        ...sampleLifting,
        color: INTERVAL_COLORS.blue,
      };

      const payload = serializeRoutineForShare(
        sampleRoutine,
        [coloredTimer],
        [coloredLifting]
      );
      expect(payload.v).toBe(1);
      expect(payload.timers[0].color).toBe("#F95738");
      expect(payload.lifting[0].color).toBe("#3B82F6");

      const deepLink = buildRoutineShareDeepLink(
        sampleRoutine,
        [coloredTimer],
        [coloredLifting]
      );
      const decoded = parseSharedRoutineDeepLink(deepLink);
      expect(decoded?.bundledTimers[0].color).toBe("#F95738");
      expect(decoded?.bundledLiftingWorkouts[0].color).toBe("#3B82F6");

      // Legacy v:1 routine payload without color + off-palette sanitization on decode
      const rawEncoded = encodeBase64Url(
        JSON.stringify({
          v: 1,
          name: "Legacy + Sanitized Routine",
          slots: [
            { workoutType: "timer", refIndex: 0 },
            { workoutType: "timer", refIndex: 1 },
            { workoutType: "lifting", refIndex: 0 },
            { workoutType: "lifting", refIndex: 1 },
          ],
          timers: [
            {
              name: "Legacy Timer",
              rounds: 2,
              intervals: [{ name: "Work", duration: 30, color: "#1ACC6C" }],
            },
            {
              name: "Off-Palette Timer",
              rounds: 2,
              color: "#999999",
              intervals: [{ name: "Work", duration: 30, color: "#1ACC6C" }],
            },
          ],
          lifting: [
            {
              v: 1,
              name: "Legacy Lift",
              exercises: [
                { name: "Squat", sets: [{ reps: 5, weightLbs: 225, resistanceType: "weight" }] },
              ],
            },
            {
              v: 1,
              name: "Off-Palette Lift",
              color: "#4B5563",
              exercises: [
                { name: "Deadlift", sets: [{ reps: 5, weightLbs: 315, resistanceType: "weight" }] },
              ],
            },
          ],
        })
      );

      const decodedRaw = decodeSharedRoutine(rawEncoded);
      expect(decodedRaw?.bundledTimers[0].color).toBeUndefined();
      expect(decodedRaw?.bundledTimers[1].color).toBeUndefined();
      expect(decodedRaw?.bundledLiftingWorkouts[0].color).toBeUndefined();
      expect(decodedRaw?.bundledLiftingWorkouts[1].color).toBeUndefined();
    });

    it.each(["en", "es", "fr"] as const)(
      "builds concise localized Routine share messages in %s with the HTTPS Share Link",
      (locale) => {
        const originalLocale = getLocale();
        setLocale(locale);
        try {
          const msg = buildRoutineShareMessage(
            sampleRoutine,
            [sampleTimer],
            [sampleLifting]
          );
          expect(msg).not.toContain("[missing");
          expect(msg).not.toContain(APP_STORE_LINK);
          expect(msg).not.toContain(PLAY_STORE_LINK);
          expect(msg).not.toContain("interval://");
          expect(msg).not.toContain(".interval");
          expect(msg).toContain(sampleRoutine.name);
          expect(msg).toContain(
            buildRoutineShareLink(sampleRoutine, [sampleTimer], [sampleLifting])
          );
        } finally {
          setLocale(originalLocale);
        }
      }
    );
  });

  describe("Compressed v2 Universal Link codec (fflate raw deflate + base64url)", () => {
    it("encodes and decodes a HIIT Timer HTTPS Share Link and interval://timer#v2 link, preserving Workout Color and normalizing Interval colors", () => {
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
      expect(shareLink.startsWith(`https://${SHARE_DOMAIN}/timer#v2.`)).toBe(true);
      const fragmentPayload = shareLink.split("#v2.")[1];
      expect(fragmentPayload).toMatch(/^[A-Za-z0-9_-]+$/);

      const decodedHttps = decodeShareLink(shareLink);
      expect(decodedHttps?.type).toBe("timer");
      if (decodedHttps?.type !== "timer") return;
      expect(decodedHttps.timer.name).toBe(timerWithOffPaletteInterval.name);
      expect(decodedHttps.timer.rounds).toBe(timerWithOffPaletteInterval.rounds);
      expect(decodedHttps.timer.color).toBe(INTERVAL_COLORS.orange);
      expect(decodedHttps.timer.isAiGenerated).toBe(true);
      expect(decodedHttps.timer.intervals).toHaveLength(2);
      expect(decodedHttps.timer.intervals[0].color).not.toBe("#123456");
      expect(Object.values(INTERVAL_COLORS)).toContain(decodedHttps.timer.intervals[0].color);
      expect(decodedHttps.timer.intervals[0].sound).toBe("whistle");
      expect(decodedHttps.timer.intervals[0].exerciseId).toBe("burpees");
      expect(decodedHttps.timer.intervals[1].color).toBe(INTERVAL_COLORS.blue);

      // Also decodes trailing-slash HTTPS and custom scheme interval://timer#v2.<payload>
      const schemeLink = `interval://timer#v2.${fragmentPayload}`;
      const decodedScheme = decodeShareLink(schemeLink);
      expect(decodedScheme?.type).toBe("timer");
      if (decodedScheme?.type === "timer") {
        expect(decodedScheme.timer.name).toBe(timerWithOffPaletteInterval.name);
      }

      const trailingSlashLink = `https://${SHARE_DOMAIN}/timer/#v2.${fragmentPayload}`;
      expect(decodeShareLink(trailingSlashLink)?.type).toBe("timer");

      // Tracking query params appended before # (e.g., Facebook/Messenger ?fbclid=123)
      const httpsQueryLink = `https://${SHARE_DOMAIN}/timer?fbclid=123&utm_source=share#v2.${fragmentPayload}`;
      const httpsTrailingSlashQueryLink = `https://${SHARE_DOMAIN}/timer/?fbclid=123#v2.${fragmentPayload}`;
      const schemeQueryLink = `interval://timer?fbclid=123#v2.${fragmentPayload}`;
      const schemeTrailingSlashQueryLink = `interval://timer/?utm_medium=sms#v2.${fragmentPayload}`;

      expect(parseShareLinkParts(httpsQueryLink)).toEqual({
        linkType: "timer",
        fragment: `v2.${fragmentPayload}`,
      });
      expect(parseShareLinkParts(httpsTrailingSlashQueryLink)).toEqual({
        linkType: "timer",
        fragment: `v2.${fragmentPayload}`,
      });
      expect(parseShareLinkParts(schemeQueryLink)).toEqual({
        linkType: "timer",
        fragment: `v2.${fragmentPayload}`,
      });
      expect(parseShareLinkParts(schemeTrailingSlashQueryLink)).toEqual({
        linkType: "timer",
        fragment: `v2.${fragmentPayload}`,
      });

      expect(decodeShareLink(httpsQueryLink)?.type).toBe("timer");
      expect(decodeShareLink(httpsTrailingSlashQueryLink)?.type).toBe("timer");
      expect(decodeShareLink(schemeQueryLink)?.type).toBe("timer");
      expect(decodeShareLink(schemeTrailingSlashQueryLink)?.type).toBe("timer");
    });

    it("recognizes valid HTTPS Share URLs via isHttpsShareUrl (with or without query params, trailing slash, or fragment)", () => {
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/timer#v2.abc`)).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/workout/?fbclid=123#v2.abc`)).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/routine?utm_source=ig`)).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/timer`)).toBe(true);
      expect(isHttpsShareUrl(`https://${SHARE_DOMAIN}/unknown#v2.abc`)).toBe(false);
      expect(isHttpsShareUrl("https://evil.example.com/timer#v2.abc")).toBe(false);
      expect(isHttpsShareUrl("interval://timer#v2.abc")).toBe(false);
      expect(isHttpsShareUrl("")).toBe(false);
    });

    it("encodes and decodes a Weight Lifting Workout Share Link preserving Workout Color, weight sets, zero-weight sets, and band sets", () => {
      const lifting: LiftingWorkout = {
        id: "lift_local_99",
        name: "Upper Strength",
        color: INTERVAL_COLORS.purple,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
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
      expect(shareLink.startsWith(`https://${SHARE_DOMAIN}/workout#v2.`)).toBe(true);
      const fragmentPayload = shareLink.split("#v2.")[1];
      expect(fragmentPayload).toMatch(/^[A-Za-z0-9_-]+$/);

      const decoded = decodeShareLink(shareLink);
      expect(decoded?.type).toBe("lifting");
      if (decoded?.type !== "lifting") return;
      expect(decoded.workout.name).toBe("Upper Strength");
      expect(decoded.workout.color).toBe(INTERVAL_COLORS.purple);
      expect(decoded.workout.id).not.toBe(lifting.id);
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

      const schemeDecoded = decodeShareLink(`interval://workout#v2.${fragmentPayload}`);
      expect(schemeDecoded?.type).toBe("lifting");
    });

    it("encodes and decodes a Routine Share Link with deduplicated workouts, color preservation, compression savings, and large Routine support", () => {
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
      const legacyDeepLink = buildRoutineShareDeepLink(routine, [timer], [lifting]);
      expect(shareLink.startsWith(`https://${SHARE_DOMAIN}/routine#v2.`)).toBe(true);
      // Compressed v2 URL should be substantially shorter than legacy uncompressed base64url
      expect(shareLink.length).toBeLessThan(legacyDeepLink.length);

      const decoded = decodeShareLink(shareLink);
      expect(decoded?.type).toBe("routine");
      if (decoded?.type !== "routine") return;
      expect(decoded.routine.name).toBe("Full Split");
      expect(decoded.routine.slots).toHaveLength(3);
      expect(decoded.routine.bundledTimers).toHaveLength(1);
      expect(decoded.routine.bundledLiftingWorkouts).toHaveLength(1);
      expect(decoded.routine.bundledTimers[0].color).toBe(INTERVAL_COLORS.green);
      expect(Object.values(INTERVAL_COLORS)).toContain(
        decoded.routine.bundledTimers[0].intervals[0].color
      );
      expect(decoded.routine.bundledLiftingWorkouts[0].color).toBe(INTERVAL_COLORS.red);

      const fragmentPayload = shareLink.split("#v2.")[1];
      expect(decodeShareLink(`interval://routine#v2.${fragmentPayload}`)?.type).toBe("routine");
    });

    it("returns undefined for truncated, corrupted, wrong-version, or wrong-host Share Links", () => {
      const validLink = buildTimerShareLink(sampleTimer);
      const truncatedLink = validLink.slice(0, Math.floor(validLink.length * 0.65));

      expect(decodeShareLink("")).toBeUndefined();
      expect(decodeShareLink(truncatedLink)).toBeUndefined();
      expect(decodeShareLink(`https://${SHARE_DOMAIN}/timer#v1.abc`)).toBeUndefined();
      expect(decodeShareLink(`https://${SHARE_DOMAIN}/timer#v2.!!!invalid!!!`)).toBeUndefined();
      expect(decodeShareLink(`https://${SHARE_DOMAIN}/timer`)).toBeUndefined();
      expect(decodeShareLink(`https://${SHARE_DOMAIN}/unknown#v2.abc`)).toBeUndefined();
      expect(decodeShareLink("https://evil.example.com/timer#v2.abc")).toBeUndefined();
    });
  });
});
