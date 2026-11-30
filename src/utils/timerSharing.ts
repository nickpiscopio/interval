import { PLAY_STORE_LINK } from "../constants/storeLinks";
import { t } from "../i18n";
import { normalizeInterval } from "../model/Interval";
import { Timer } from "../model/Timer";
import { decodeBase64, encodeBase64 } from "./base64";

export interface SharedIntervalPayload {
  name: string;
  duration: number;
  color: string;
  sound?: string;
  exerciseId?: string;
}

export interface SharedTimerPayload {
  name: string;
  rounds: number;
  intervals: SharedIntervalPayload[];
  isAiGenerated?: boolean;
}

const SHARED_TIMER_DEEP_LINK_BASE = "interval://import?timer=";

export function serializeTimerForShare(timer: Timer): SharedTimerPayload {
  const payload: SharedTimerPayload = {
    name: timer.name,
    rounds: timer.rounds,
    intervals: timer.intervals.map((interval) => {
      const serialized: SharedIntervalPayload = {
        name: interval.name,
        duration: interval.duration,
        color: interval.color,
      };
      if (interval.sound !== undefined) {
        serialized.sound = interval.sound;
      }
      if (interval.exerciseId !== undefined) {
        serialized.exerciseId = interval.exerciseId;
      }
      return serialized;
    }),
  };

  if (timer.isAiGenerated !== undefined) {
    payload.isAiGenerated = timer.isAiGenerated;
  }

  return payload;
}

export function buildTimerShareDeepLink(timer: Timer): string {
  const payload = serializeTimerForShare(timer);
  const base64Str = encodeBase64(JSON.stringify(payload));
  return `${SHARED_TIMER_DEEP_LINK_BASE}${encodeURIComponent(base64Str)}`;
}

export function decodeSharedTimer(encodedData: string): Timer | undefined {
  if (!encodedData || typeof encodedData !== "string") {
    return undefined;
  }

  try {
    let urlDecoded = encodedData;
    try {
      urlDecoded = decodeURIComponent(encodedData);
    } catch {
      urlDecoded = encodedData;
    }

    const jsonStr = decodeBase64(urlDecoded);
    const parsed = JSON.parse(jsonStr);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.intervals) ||
      typeof parsed.rounds !== "number"
    ) {
      return undefined;
    }

    const normalizedIntervals = parsed.intervals.map(
      (interval: Record<string, any>, index: number) =>
        normalizeInterval(
          {
            id: typeof interval?.id === "string" ? interval.id : undefined,
            name: typeof interval?.name === "string" ? interval.name : `Interval ${index + 1}`,
            duration: Number(interval?.duration) || 0,
            color: typeof interval?.color === "string" ? interval.color : "",
            sound: typeof interval?.sound === "string" ? interval.sound : undefined,
            exerciseId:
              typeof interval?.exerciseId === "string" ? interval.exerciseId : undefined,
          },
          index
        )
    );

    return {
      id: `ai_shared_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: typeof parsed.name === "string" ? parsed.name : "",
      rounds: parsed.rounds,
      intervals: normalizedIntervals,
      createdAt: 0,
      isAiGenerated:
        typeof parsed.isAiGenerated === "boolean" ? parsed.isAiGenerated : undefined,
    };
  } catch {
    return undefined;
  }
}

export function extractSharedTimerParam(rawQuery: string): string | undefined {
  if (!rawQuery || typeof rawQuery !== "string") {
    return undefined;
  }

  const withoutHash = rawQuery.split("#")[0];
  const params = withoutHash.split("&");
  let legacyData: string | undefined;
  let legacyShort: string | undefined;

  for (const param of params) {
    const eqIndex = param.indexOf("=");
    if (eqIndex === -1) continue;
    const key = param.slice(0, eqIndex);
    const value = param.slice(eqIndex + 1);
    if (key === "timer") {
      return value;
    }
    if (key === "data" && legacyData === undefined) {
      legacyData = value;
    } else if (key === "t" && legacyShort === undefined) {
      legacyShort = value;
    }
  }

  return legacyData ?? legacyShort;
}

export function parseSharedTimerDeepLink(url: string): Timer | undefined {
  if (!url || typeof url !== "string") {
    return undefined;
  }

  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) {
    return undefined;
  }

  const rawParam = extractSharedTimerParam(url.slice(queryIndex + 1));
  return rawParam !== undefined ? decodeSharedTimer(rawParam) : undefined;
}

export function calculateTimerTotalSeconds(timer: Timer): number {
  const intervalsDuration = timer.intervals.reduce(
    (sum, interval) => sum + (Number(interval.duration) || 0),
    0
  );
  return intervalsDuration * timer.rounds;
}

export function formatShareDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(
    0,
    Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0)
  );
  const hours = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  if (hours > 0) {
    return [
      `${hours}h`,
      mins > 0 ? `${mins}m` : "",
      secs > 0 ? `${secs}s` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (mins > 0) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }

  return `${secs}s`;
}

export function formatShareRounds(rounds: number): string {
  return rounds === 1
    ? t("common.roundSingular", { count: rounds })
    : t("common.roundPlural", { count: rounds });
}

export function formatBadgeShareStreakSuffix(
  currentStreak?: number | null
): string {
  if (!currentStreak || currentStreak <= 0) {
    return "";
  }
  return t("completion.shareBadgeStreakSuffix", { streak: currentStreak });
}

export function buildPreWorkoutShareMessage(timer: Timer): string {
  const deepLink = buildTimerShareDeepLink(timer);
  const totalSeconds = calculateTimerTotalSeconds(timer);

  return t("selectTimer.shareMessage", {
    name: timer.name,
    roundsLabel: formatShareRounds(timer.rounds),
    duration: formatShareDuration(totalSeconds),
    playStoreLink: PLAY_STORE_LINK,
    deepLink,
  });
}

export interface PostWorkoutShareOptions {
  timer: Timer;
  durationSeconds?: number;
  currentStreak?: number | null;
  newlyUnlockedBadgeNames?: string[];
}

export function buildPostWorkoutShareMessage({
  timer,
  durationSeconds,
  currentStreak,
  newlyUnlockedBadgeNames,
}: PostWorkoutShareOptions): string {
  const deepLink = buildTimerShareDeepLink(timer);
  const effectiveDuration =
    durationSeconds ?? calculateTimerTotalSeconds(timer);
  const streakText =
    currentStreak && currentStreak > 0
      ? t("completion.shareStreakText", { streak: currentStreak })
      : "";
  const badgeText =
    newlyUnlockedBadgeNames && newlyUnlockedBadgeNames.length > 0
      ? t("completion.shareBadgeText", {
          badges: newlyUnlockedBadgeNames.join(", "),
        })
      : "";

  return t("completion.shareMessage", {
    name: timer.name,
    roundsLabel: formatShareRounds(timer.rounds),
    duration: formatShareDuration(effectiveDuration),
    streakText,
    badgeText,
    playStoreLink: PLAY_STORE_LINK,
    deepLink,
  });
}

export interface BadgeShareOptions {
  name: string;
  description: string;
  currentStreak?: number | null;
}

export function buildBadgeShareMessage({
  name,
  description,
  currentStreak,
}: BadgeShareOptions): string {
  return t("completion.shareBadgeMessage", {
    name,
    description,
    streakText: formatBadgeShareStreakSuffix(currentStreak),
    playStoreLink: PLAY_STORE_LINK,
  });
}

export function buildAppShareMessage(): string {
  return t("awards.shareAppMessage", {
    playStoreLink: PLAY_STORE_LINK,
  });
}
