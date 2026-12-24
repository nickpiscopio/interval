import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import {
  CUSTOM_SCHEME_PREFIX,
  SHARE_BASE_URL,
  SHARE_DOMAIN,
  SHARE_LINK_TYPES,
  SHARE_PAYLOAD_VERSION_PREFIX,
  ShareLinkType,
} from "../constants/shareLinks";
import { APP_STORE_LINK, PLAY_STORE_LINK } from "../constants/storeLinks";
import { t } from "../i18n";
import {
  normalizeInterval,
  normalizeIntervalColor,
  normalizeWorkoutColor,
} from "../model/Interval";
import {
  BandColor,
  LiftingExercise,
  LiftingSet,
  LiftingWorkout,
  generateLiftingId,
  normalizeBandColors,
} from "../model/LiftingWorkout";
import {
  Routine,
  RoutineWorkoutType,
  generateSlotId,
} from "../model/Routine";
import { Timer } from "../model/Timer";
import { decodeBytesBase64Url, encodeBytesBase64Url } from "./base64";

const STORE_LINK_PARAMS = {
  appStoreLink: APP_STORE_LINK,
  playStoreLink: PLAY_STORE_LINK,
};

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
  const totalSeconds = calculateTimerTotalSeconds(timer);

  return t("selectTimer.shareMessage", {
    name: timer.name,
    roundsLabel: formatShareRounds(timer.rounds),
    duration: formatShareDuration(totalSeconds),
    shareLink: buildTimerShareLink(timer),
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
    shareLink: buildTimerShareLink(timer),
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
    ...STORE_LINK_PARAMS,
  });
}

export function buildAppShareMessage(): string {
  return t("awards.shareAppMessage", {
    ...STORE_LINK_PARAMS,
  });
}

function extractQueryParam(rawQuery: string, targetKey: string): string | undefined {
  if (!rawQuery || typeof rawQuery !== "string") {
    return undefined;
  }
  const withoutHash = rawQuery.split("#")[0];
  const params = withoutHash.split("&");
  for (const param of params) {
    const eqIndex = param.indexOf("=");
    if (eqIndex === -1) continue;
    const key = param.slice(0, eqIndex);
    const value = param.slice(eqIndex + 1);
    if (key === targetKey) {
      return value;
    }
  }
  return undefined;
}

// --- Weight Lifting Workout Share Messages ---

export function buildLiftingWorkoutShareMessage(
  workout: LiftingWorkout
): string {
  const exerciseCount = workout.exercises.length;
  const totalSets = workout.exercises.reduce(
    (sum, ex) => sum + ex.sets.length,
    0
  );
  const exerciseLabel =
    exerciseCount === 1
      ? t("selectTimer.exerciseCountSingular")
      : t("selectTimer.exerciseCount", { count: exerciseCount });
  const setLabel =
    totalSets === 1
      ? t("selectTimer.setCountSingular")
      : t("selectTimer.setCount", { count: totalSets });

  return t("selectTimer.shareLiftingMessage", {
    name: workout.name,
    exerciseLabel,
    setLabel,
    shareLink: buildLiftingWorkoutShareLink(workout),
  });
}

export interface PostLiftingShareOptions {
  workout: LiftingWorkout;
  completedSets: number;
  formattedVolume: string;
  currentStreak?: number | null;
  newlyUnlockedBadgeNames?: string[];
}

export function buildPostLiftingShareMessage({
  workout,
  completedSets,
  formattedVolume,
  currentStreak,
  newlyUnlockedBadgeNames,
}: PostLiftingShareOptions): string {
  const setLabel =
    completedSets === 1
      ? t("selectTimer.setCountSingular")
      : t("selectTimer.setCount", { count: completedSets });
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

  return t("completion.shareLiftingMessage", {
    name: workout.name,
    setLabel,
    volume: formattedVolume,
    streakText,
    badgeText,
    shareLink: buildLiftingWorkoutShareLink(workout),
  });
}

// --- Self-Contained Routine Share Messages & Types ---

export interface DecodedSharedRoutineSlot {
  slotId: string;
  workoutType: RoutineWorkoutType;
  refIndex: number;
}

export interface DecodedSharedRoutine {
  name: string;
  slots: DecodedSharedRoutineSlot[];
  bundledTimers: Timer[];
  bundledLiftingWorkouts: LiftingWorkout[];
}

export function buildRoutineShareMessage(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): string {
  const compact = serializeRoutineV2(routine, timers, liftingWorkouts);
  const slotCount = compact.sl.length;
  const workoutCountLabel =
    slotCount === 1
      ? t("routines.workoutCountSingular")
      : t("routines.workoutCount", { count: slotCount });

  return t("selectTimer.shareRoutineMessage", {
    name: routine.name,
    workoutCountLabel,
    shareLink: formatShareLink("routine", compressV2Payload(compact)),
  });
}

// --- Compressed v2 Query-Parameter Share Link Codec (fflate raw deflate + unpadded base64url) ---

export interface CompactIntervalV2 {
  n: string;
  d: number;
  c: string;
  s?: string;
  e?: string;
}

export interface CompactTimerV2 {
  n: string;
  r: number;
  c?: string;
  ai?: 1;
  i: CompactIntervalV2[];
}

export interface CompactLiftingSetV2 {
  r: number;
  w?: number;
  b?: BandColor[];
}

export interface CompactLiftingExerciseV2 {
  n: string;
  e?: string;
  nt?: string;
  s: CompactLiftingSetV2[];
}

export interface CompactLiftingV2 {
  n: string;
  c?: string;
  ai?: 1;
  x: CompactLiftingExerciseV2[];
}

export interface CompactRoutineV2 {
  n: string;
  sl: Array<[0 | 1, number]>;
  t?: CompactTimerV2[];
  l?: CompactLiftingV2[];
}

export type DecodedIntervalImport =
  | { type: "timer"; timer: Timer }
  | { type: "lifting"; workout: LiftingWorkout }
  | { type: "routine"; routine: DecodedSharedRoutine };

function serializeTimerV2(timer: Timer): CompactTimerV2 {
  const compact: CompactTimerV2 = {
    n: timer.name,
    r: timer.rounds,
    i: timer.intervals.map((interval) => {
      const item: CompactIntervalV2 = {
        n: interval.name,
        d: interval.duration,
        c: normalizeIntervalColor(interval.color),
      };
      if (interval.sound) {
        item.s = interval.sound;
      }
      if (interval.exerciseId) {
        item.e = interval.exerciseId;
      }
      return item;
    }),
  };

  const normalizedColor = normalizeWorkoutColor(timer.color);
  if (normalizedColor !== undefined) {
    compact.c = normalizedColor;
  }
  if (timer.isAiGenerated) {
    compact.ai = 1;
  }

  return compact;
}

function serializeLiftingV2(workout: LiftingWorkout): CompactLiftingV2 {
  const compact: CompactLiftingV2 = {
    n: workout.name,
    x: workout.exercises.map((exercise) => {
      const ex: CompactLiftingExerciseV2 = {
        n: exercise.name,
        s: exercise.sets.map((set) => {
          const reps = Number.isFinite(set.reps) && set.reps >= 0 ? set.reps : 0;
          if (set.resistanceType === "band") {
            return {
              r: reps,
              b: normalizeBandColors(set.bandColors, set.bandColor),
            };
          }
          const weightLbs =
            Number.isFinite(set.weightLbs) && set.weightLbs > 0
              ? set.weightLbs
              : 0;
          return weightLbs > 0 ? { r: reps, w: weightLbs } : { r: reps };
        }),
      };
      if (exercise.exerciseId) {
        ex.e = exercise.exerciseId;
      }
      if (exercise.notes && exercise.notes.trim().length > 0) {
        ex.nt = exercise.notes;
      }
      return ex;
    }),
  };

  const normalizedColor = normalizeWorkoutColor(workout.color);
  if (normalizedColor !== undefined) {
    compact.c = normalizedColor;
  }
  if (workout.isAiGenerated) {
    compact.ai = 1;
  }

  return compact;
}

function serializeRoutineV2(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): CompactRoutineV2 {
  const timerMap = new Map(timers.map((item) => [item.id, item]));
  const liftingMap = new Map(liftingWorkouts.map((item) => [item.id, item]));

  const timerRefIndex = new Map<string, number>();
  const liftingRefIndex = new Map<string, number>();

  const bundledTimers: CompactTimerV2[] = [];
  const bundledLifting: CompactLiftingV2[] = [];
  const slots: Array<[0 | 1, number]> = [];

  for (const slot of routine.slots) {
    if (slot.workoutType === "timer") {
      const timer = timerMap.get(slot.workoutId);
      if (!timer) continue;
      let refIndex = timerRefIndex.get(timer.id);
      if (refIndex === undefined) {
        refIndex = bundledTimers.length;
        bundledTimers.push(serializeTimerV2(timer));
        timerRefIndex.set(timer.id, refIndex);
      }
      slots.push([0, refIndex]);
    } else {
      const lifting = liftingMap.get(slot.workoutId);
      if (!lifting) continue;
      let refIndex = liftingRefIndex.get(lifting.id);
      if (refIndex === undefined) {
        refIndex = bundledLifting.length;
        bundledLifting.push(serializeLiftingV2(lifting));
        liftingRefIndex.set(lifting.id, refIndex);
      }
      slots.push([1, refIndex]);
    }
  }

  const compact: CompactRoutineV2 = {
    n: routine.name,
    sl: slots,
  };
  if (bundledTimers.length > 0) {
    compact.t = bundledTimers;
  }
  if (bundledLifting.length > 0) {
    compact.l = bundledLifting;
  }

  return compact;
}

function compressV2Payload(data: unknown): string {
  const jsonBytes = strToU8(JSON.stringify(data));
  const compressed = deflateSync(jsonBytes, { level: 9 });
  return `${SHARE_PAYLOAD_VERSION_PREFIX}${encodeBytesBase64Url(compressed)}`;
}

function decompressV2Payload(payload: string): unknown {
  if (
    !payload ||
    typeof payload !== "string" ||
    !payload.startsWith(SHARE_PAYLOAD_VERSION_PREFIX)
  ) {
    return undefined;
  }
  const encoded = payload.slice(SHARE_PAYLOAD_VERSION_PREFIX.length);
  const bytes = decodeBytesBase64Url(encoded);
  if (!bytes || bytes.length === 0) {
    return undefined;
  }
  const inflated = inflateSync(bytes);
  return JSON.parse(strFromU8(inflated));
}

function hydrateTimerV2(parsed: unknown): Timer | undefined {
  if (!parsed || typeof parsed !== "object") {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.r !== "number" || !Array.isArray(record.i)) {
    return undefined;
  }

  const rawIntervals = record.i as Array<Record<string, unknown>>;
  const normalizedIntervals = rawIntervals.map((interval, index) =>
    normalizeInterval(
      {
        name:
          typeof interval?.n === "string"
            ? interval.n
            : `Interval ${index + 1}`,
        duration: Number(interval?.d) || 0,
        color: typeof interval?.c === "string" ? interval.c : "",
        sound: typeof interval?.s === "string" ? interval.s : undefined,
        exerciseId: typeof interval?.e === "string" ? interval.e : undefined,
      },
      index
    )
  );

  const normalizedColor = normalizeWorkoutColor(record.c);

  return {
    id: `ai_shared_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: typeof record.n === "string" ? record.n : "",
    rounds: record.r,
    intervals: normalizedIntervals,
    createdAt: 0,
    isAiGenerated: record.ai === 1 || record.ai === true ? true : undefined,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
  };
}

function hydrateLiftingV2(parsed: unknown): LiftingWorkout | undefined {
  if (!parsed || typeof parsed !== "object") {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.x)) {
    return undefined;
  }

  const rawExercises = record.x as Array<Record<string, unknown>>;
  const exercises: LiftingExercise[] = rawExercises
    .filter((ex) => ex && typeof ex === "object")
    .map((ex, exIndex) => {
      const rawSets = Array.isArray(ex.s)
        ? (ex.s as Array<Record<string, unknown>>)
        : [];
      const sets: LiftingSet[] = rawSets
        .filter((s) => s && typeof s === "object")
        .map((s) => {
          const reps =
            typeof s.r === "number" && Number.isFinite(s.r) && s.r >= 0
              ? s.r
              : 0;
          if (Array.isArray(s.b)) {
            const colors = normalizeBandColors(s.b);
            return {
              id: generateLiftingId("lset"),
              reps,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: colors[0],
              bandColors: colors,
            };
          }
          const weightLbs =
            typeof s.w === "number" && Number.isFinite(s.w) && s.w >= 0
              ? s.w
              : 0;
          return {
            id: generateLiftingId("lset"),
            reps,
            weightLbs,
            resistanceType: "weight",
          };
        });

      const firstBandSet = sets.find((s) => s.resistanceType === "band");
      return {
        id: generateLiftingId("lex"),
        exerciseId: typeof ex.e === "string" ? ex.e : undefined,
        name:
          typeof ex.n === "string" && ex.n.trim().length > 0
            ? ex.n
            : `Exercise ${exIndex + 1}`,
        notes: typeof ex.nt === "string" ? ex.nt : undefined,
        usedBand: Boolean(firstBandSet),
        bandColor: firstBandSet?.bandColor,
        sets,
      };
    });

  const normalizedColor = normalizeWorkoutColor(record.c);

  return {
    id: generateLiftingId("shared_lift"),
    name: typeof record.n === "string" ? record.n : "",
    createdAt: 0,
    updatedAt: 0,
    isAiGenerated: record.ai === 1 || record.ai === true ? true : undefined,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
    exercises,
  };
}

function hydrateRoutineV2(parsed: unknown): DecodedSharedRoutine | undefined {
  if (!parsed || typeof parsed !== "object") {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.n !== "string" || !Array.isArray(record.sl)) {
    return undefined;
  }

  const rawTimers = record.t === undefined ? [] : record.t;
  const rawLifting = record.l === undefined ? [] : record.l;
  if (!Array.isArray(rawTimers) || !Array.isArray(rawLifting)) {
    return undefined;
  }

  const bundledTimers: Timer[] = [];
  for (const rawTimer of rawTimers) {
    const hydrated = hydrateTimerV2(rawTimer);
    if (!hydrated) {
      return undefined;
    }
    bundledTimers.push(hydrated);
  }

  const bundledLiftingWorkouts: LiftingWorkout[] = [];
  for (const rawLift of rawLifting) {
    const hydrated = hydrateLiftingV2(rawLift);
    if (!hydrated) {
      return undefined;
    }
    bundledLiftingWorkouts.push(hydrated);
  }

  const slots: DecodedSharedRoutineSlot[] = [];
  for (const rawSlot of record.sl) {
    if (!Array.isArray(rawSlot) || rawSlot.length < 2) continue;
    const [typeCode, refIndex] = rawSlot;
    if (
      typeof refIndex !== "number" ||
      !Number.isInteger(refIndex) ||
      refIndex < 0
    ) {
      continue;
    }
    if (typeCode === 0 && refIndex < bundledTimers.length) {
      slots.push({
        slotId: generateSlotId(),
        workoutType: "timer",
        refIndex,
      });
    } else if (typeCode === 1 && refIndex < bundledLiftingWorkouts.length) {
      slots.push({
        slotId: generateSlotId(),
        workoutType: "lifting",
        refIndex,
      });
    }
  }

  return {
    name: record.n,
    slots,
    bundledTimers,
    bundledLiftingWorkouts,
  };
}

function formatShareLink(type: ShareLinkType, payload: string): string {
  return `${SHARE_BASE_URL}/${type}/?d=${payload}`;
}

export function buildTimerShareLink(timer: Timer): string {
  const payload = compressV2Payload(serializeTimerV2(timer));
  return formatShareLink("timer", payload);
}

export function buildLiftingWorkoutShareLink(workout: LiftingWorkout): string {
  const payload = compressV2Payload(serializeLiftingV2(workout));
  return formatShareLink("workout", payload);
}

export function buildRoutineShareLink(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): string {
  const payload = compressV2Payload(
    serializeRoutineV2(routine, timers, liftingWorkouts)
  );
  return formatShareLink("routine", payload);
}

function isShareLinkType(value: string): value is ShareLinkType {
  return (SHARE_LINK_TYPES as readonly string[]).includes(value);
}

function extractHttpsShareType(prefix: string): ShareLinkType | null {
  const lower = prefix.replace(/\/+$/, "").toLowerCase();
  const httpsPrefix = `https://${SHARE_DOMAIN.toLowerCase()}/`;
  if (!lower.startsWith(httpsPrefix)) {
    return null;
  }
  const candidateType = lower.slice(httpsPrefix.length);
  return isShareLinkType(candidateType) ? candidateType : null;
}

function extractCustomSchemeType(prefix: string): ShareLinkType | null {
  const lower = prefix.toLowerCase();
  if (!lower.startsWith(CUSTOM_SCHEME_PREFIX)) {
    return null;
  }
  const candidateType = lower
    .slice(CUSTOM_SCHEME_PREFIX.length)
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  return isShareLinkType(candidateType) ? candidateType : null;
}

export function isHttpsShareUrl(url: string): boolean {
  if (!url || typeof url !== "string") {
    return false;
  }
  const withoutHashAndQuery = url.trim().split("#")[0].split("?")[0];
  return extractHttpsShareType(withoutHashAndQuery) !== null;
}

export function isCustomSchemeShareUrl(url: string): boolean {
  if (!url || typeof url !== "string") {
    return false;
  }
  const withoutHashAndQuery = url.trim().split("#")[0].split("?")[0];
  return extractCustomSchemeType(withoutHashAndQuery) !== null;
}

export function parseShareLinkParts(
  url: string
): { linkType: ShareLinkType; payload: string } | undefined {
  if (!url || typeof url !== "string") {
    return undefined;
  }
  const trimmed = url.trim();
  const queryIndex = trimmed.indexOf("?");
  if (queryIndex === -1) {
    return undefined;
  }

  const beforeQuery = trimmed.slice(0, queryIndex);
  const linkType =
    extractHttpsShareType(beforeQuery) ?? extractCustomSchemeType(beforeQuery);
  if (linkType === null) {
    return undefined;
  }

  const rawData = extractQueryParam(trimmed.slice(queryIndex + 1), "d");
  if (!rawData) {
    return undefined;
  }

  let decodedData = rawData;
  try {
    decodedData = decodeURIComponent(rawData);
  } catch {
    decodedData = rawData;
  }

  if (!decodedData) {
    return undefined;
  }

  return { linkType, payload: decodedData };
}

export function decodeShareLink(
  url: string
): DecodedIntervalImport | undefined {
  const parts = parseShareLinkParts(url);
  if (!parts) {
    return undefined;
  }

  try {
    const parsed = decompressV2Payload(parts.payload);
    if (parsed === undefined) {
      return undefined;
    }

    if (parts.linkType === "timer") {
      const timer = hydrateTimerV2(parsed);
      return timer ? { type: "timer", timer } : undefined;
    }

    if (parts.linkType === "workout") {
      const workout = hydrateLiftingV2(parsed);
      return workout ? { type: "lifting", workout } : undefined;
    }

    const routine = hydrateRoutineV2(parsed);
    return routine ? { type: "routine", routine } : undefined;
  } catch {
    return undefined;
  }
}
