import { PLAY_STORE_LINK } from "../../constants/storeLinks";
import { getLocale, setLocale } from "../../i18n";
import { INTERVAL_COLORS } from "../../model/Interval";
import { Timer } from "../../model/Timer";
import { encodeBase64 } from "../base64";
import {
  buildAppShareMessage,
  buildBadgeShareMessage,
  buildPostWorkoutShareMessage,
  buildPreWorkoutShareMessage,
  buildTimerShareDeepLink,
  calculateTimerTotalSeconds,
  decodeSharedTimer,
  formatBadgeShareStreakSuffix,
  formatShareDuration,
  formatShareRounds,
  parseSharedTimerDeepLink,
  serializeTimerForShare,
} from "../timerSharing";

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
    it("exposes the live Google Play Store URL", () => {
      expect(PLAY_STORE_LINK).toBe(
        "https://play.google.com/store/apps/details?id=com.plyonest.interval"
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
      "builds complete pre-workout share messages in %s with zero missing placeholders and no iOS App Store URL",
      (locale) => {
        setLocale(locale);
        const singleRoundTimer: Timer = {
          ...sampleTimer,
          name: "Quick Burn",
          rounds: 1,
        };
        const multiRoundMsg = buildPreWorkoutShareMessage(sampleTimer);
        const singleRoundMsg = buildPreWorkoutShareMessage(singleRoundTimer);
        const expectedLink = buildTimerShareDeepLink(sampleTimer);

        for (const msg of [multiRoundMsg, singleRoundMsg]) {
          expect(msg).not.toContain("[missing");
          expect(msg).not.toContain("apps.apple.com");
          expect(msg).not.toContain("App Store");
          expect(msg).toContain(PLAY_STORE_LINK);
          expect(msg).toContain("interval://import?timer=");
        }

        expect(multiRoundMsg).toContain(sampleTimer.name);
        expect(multiRoundMsg).toContain("4m");
        expect(multiRoundMsg).toContain(expectedLink);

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
      "builds complete post-workout share messages in %s with streak, badges, and duration without missing placeholders",
      (locale) => {
        setLocale(locale);
        const msg = buildPostWorkoutShareMessage({
          timer: sampleTimer,
          durationSeconds: 3900,
          currentStreak: 7,
          newlyUnlockedBadgeNames: ["First Spark"],
        });

        expect(msg).not.toContain("[missing");
        expect(msg).not.toContain("apps.apple.com");
        expect(msg).not.toContain("App Store");
        expect(msg).toContain(sampleTimer.name);
        expect(msg).toContain("1h 5m");
        expect(msg).toContain("7");
        expect(msg).toContain("First Spark");
        expect(msg).toContain(PLAY_STORE_LINK);
        expect(msg).toContain(buildTimerShareDeepLink(sampleTimer));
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
      "builds badge and app share messages in %s with Play Store link only and zero missing placeholders",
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
          expect(msg).not.toContain("apps.apple.com");
          expect(msg).not.toContain("App Store");
          expect(msg).toContain(PLAY_STORE_LINK);
        }

        expect(badgeMsg).toContain("Iron Streak");
        expect(badgeMsg).toContain("7 consecutive days");
        expect(badgeMsg).toContain(formatBadgeShareStreakSuffix(7));
      }
    );
  });
});
