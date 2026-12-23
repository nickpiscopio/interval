import { APP_STORE_LINK, PLAY_STORE_LINK } from "../constants/storeLinks";
import { t } from "../i18n";
import { normalizeInterval, normalizeWorkoutColor } from "../model/Interval";
import {
  BandColor,
  LiftingExercise,
  LiftingSet,
  LiftingWorkout,
  SetResistanceType,
  generateLiftingId,
  isValidBandColor,
  isValidResistanceType,
  normalizeBandColors,
} from "../model/LiftingWorkout";
import {
  Routine,
  RoutineWorkoutType,
  generateSlotId,
} from "../model/Routine";
import { Timer } from "../model/Timer";
import {
  decodeBase64,
  decodeBase64Url,
  encodeBase64,
  encodeBase64Url,
} from "./base64";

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
  color?: string;
}

const SHARED_TIMER_DEEP_LINK_BASE = "interval://import?timer=";
const STORE_LINK_PARAMS = {
  appStoreLink: APP_STORE_LINK,
  playStoreLink: PLAY_STORE_LINK,
};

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

  const normalizedColor = normalizeWorkoutColor(timer.color);
  if (normalizedColor !== undefined) {
    payload.color = normalizedColor;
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

    const normalizedColor = normalizeWorkoutColor(parsed.color);

    return {
      id: `ai_shared_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: typeof parsed.name === "string" ? parsed.name : "",
      rounds: parsed.rounds,
      intervals: normalizedIntervals,
      createdAt: 0,
      isAiGenerated:
        typeof parsed.isAiGenerated === "boolean" ? parsed.isAiGenerated : undefined,
      ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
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
  const totalSeconds = calculateTimerTotalSeconds(timer);

  return t("selectTimer.shareMessage", {
    name: timer.name,
    roundsLabel: formatShareRounds(timer.rounds),
    duration: formatShareDuration(totalSeconds),
    ...STORE_LINK_PARAMS,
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
    ...STORE_LINK_PARAMS,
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

// --- Weight Lifting Workout Sharing ---

export interface SharedLiftingSetPayload {
  reps: number;
  weightLbs: number;
  resistanceType?: SetResistanceType;
  bandColor?: BandColor;
  bandColors?: BandColor[];
}

export interface SharedLiftingExercisePayload {
  name: string;
  exerciseId?: string;
  notes?: string;
  sets: SharedLiftingSetPayload[];
}

export interface SharedLiftingWorkoutPayload {
  v: 1;
  name: string;
  isAiGenerated?: boolean;
  color?: string;
  exercises: SharedLiftingExercisePayload[];
}

const SHARED_LIFTING_DEEP_LINK_BASE = "interval://import?lifting=";
const SHARED_ROUTINE_DEEP_LINK_BASE = "interval://import?routine=";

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

function decodeBase64UrlJson(encodedData: string): unknown {
  if (!encodedData || typeof encodedData !== "string") {
    return undefined;
  }
  let urlDecoded = encodedData;
  try {
    urlDecoded = decodeURIComponent(encodedData);
  } catch {
    urlDecoded = encodedData;
  }
  const jsonStr = decodeBase64Url(urlDecoded);
  return JSON.parse(jsonStr);
}

export function serializeLiftingWorkoutForShare(
  workout: LiftingWorkout
): SharedLiftingWorkoutPayload {
  const payload: SharedLiftingWorkoutPayload = {
    v: 1,
    name: workout.name,
    exercises: workout.exercises.map((exercise) => {
      const serializedEx: SharedLiftingExercisePayload = {
        name: exercise.name,
        sets: exercise.sets.map((set) => {
          const isBand = set.resistanceType === "band";
          const serializedSet: SharedLiftingSetPayload = {
            reps: Number.isFinite(set.reps) ? set.reps : 0,
            weightLbs: isBand ? 0 : Number.isFinite(set.weightLbs) ? set.weightLbs : 0,
            resistanceType: isBand ? "band" : "weight",
          };
          if (isBand) {
            const colors = normalizeBandColors(set.bandColors, set.bandColor);
            serializedSet.bandColor = colors[0];
            serializedSet.bandColors = colors;
          }
          return serializedSet;
        }),
      };
      if (exercise.exerciseId !== undefined) {
        serializedEx.exerciseId = exercise.exerciseId;
      }
      if (exercise.notes !== undefined && exercise.notes.trim().length > 0) {
        serializedEx.notes = exercise.notes;
      }
      return serializedEx;
    }),
  };

  if (workout.isAiGenerated !== undefined) {
    payload.isAiGenerated = workout.isAiGenerated;
  }

  const normalizedColor = normalizeWorkoutColor(workout.color);
  if (normalizedColor !== undefined) {
    payload.color = normalizedColor;
  }

  return payload;
}

function hydrateSharedLiftingPayload(
  parsed: unknown
): LiftingWorkout | undefined {
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray((parsed as Record<string, unknown>).exercises)
  ) {
    return undefined;
  }

  const record = parsed as Record<string, unknown>;
  const rawExercises = record.exercises as Array<Record<string, unknown>>;

  const exercises: LiftingExercise[] = rawExercises
    .filter((ex) => ex && typeof ex === "object")
    .map((ex, exIndex) => {
      const rawSets = Array.isArray(ex.sets)
        ? (ex.sets as Array<Record<string, unknown>>)
        : [];
      const sets: LiftingSet[] = rawSets
        .filter((s) => s && typeof s === "object")
        .map((s) => {
          const reps =
            typeof s.reps === "number" && Number.isFinite(s.reps) && s.reps >= 0
              ? s.reps
              : 0;
          const weightLbs =
            typeof s.weightLbs === "number" &&
            Number.isFinite(s.weightLbs) &&
            s.weightLbs >= 0
              ? s.weightLbs
              : 0;
          const resistanceType: SetResistanceType = isValidResistanceType(
            s.resistanceType
          )
            ? s.resistanceType
            : "weight";

          if (resistanceType === "band") {
            const colors = normalizeBandColors(
              s.bandColors,
              isValidBandColor(s.bandColor) ? s.bandColor : undefined
            );
            return {
              id: generateLiftingId("lset"),
              reps,
              weightLbs: 0,
              resistanceType: "band",
              bandColor: colors[0],
              bandColors: colors,
            };
          }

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
        exerciseId:
          typeof ex.exerciseId === "string" ? ex.exerciseId : undefined,
        name:
          typeof ex.name === "string" && ex.name.trim().length > 0
            ? ex.name
            : `Exercise ${exIndex + 1}`,
        notes: typeof ex.notes === "string" ? ex.notes : undefined,
        usedBand: Boolean(firstBandSet),
        bandColor: firstBandSet?.bandColor,
        sets,
      };
    });

  const normalizedColor = normalizeWorkoutColor(record.color);

  return {
    id: generateLiftingId("shared_lift"),
    name: typeof record.name === "string" ? record.name : "",
    createdAt: 0,
    updatedAt: 0,
    isAiGenerated:
      typeof record.isAiGenerated === "boolean"
        ? record.isAiGenerated
        : undefined,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
    exercises,
  };
}

export function buildLiftingWorkoutShareDeepLink(
  workout: LiftingWorkout
): string {
  const payload = serializeLiftingWorkoutForShare(workout);
  const encoded = encodeBase64Url(JSON.stringify(payload));
  return `${SHARED_LIFTING_DEEP_LINK_BASE}${encoded}`;
}

export function decodeSharedLiftingWorkout(
  encodedData: string
): LiftingWorkout | undefined {
  try {
    const parsed = decodeBase64UrlJson(encodedData);
    return hydrateSharedLiftingPayload(parsed);
  } catch {
    return undefined;
  }
}

export function extractSharedLiftingParam(rawQuery: string): string | undefined {
  return extractQueryParam(rawQuery, "lifting");
}

export function parseSharedLiftingWorkoutDeepLink(
  url: string
): LiftingWorkout | undefined {
  if (!url || typeof url !== "string") {
    return undefined;
  }
  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) {
    return undefined;
  }
  const rawParam = extractSharedLiftingParam(url.slice(queryIndex + 1));
  return rawParam !== undefined ? decodeSharedLiftingWorkout(rawParam) : undefined;
}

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
    ...STORE_LINK_PARAMS,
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
    ...STORE_LINK_PARAMS,
  });
}

// --- Self-Contained Routine Sharing ---

export interface SharedRoutineSlotPayload {
  workoutType: RoutineWorkoutType;
  refIndex: number;
}

export interface SharedRoutinePayload {
  v: 1;
  name: string;
  slots: SharedRoutineSlotPayload[];
  timers: SharedTimerPayload[];
  lifting: SharedLiftingWorkoutPayload[];
}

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

export function serializeRoutineForShare(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): SharedRoutinePayload {
  const timerMap = new Map(timers.map((item) => [item.id, item]));
  const liftingMap = new Map(liftingWorkouts.map((item) => [item.id, item]));

  const timerRefIndex = new Map<string, number>();
  const liftingRefIndex = new Map<string, number>();

  const bundledTimers: SharedTimerPayload[] = [];
  const bundledLifting: SharedLiftingWorkoutPayload[] = [];
  const slots: SharedRoutineSlotPayload[] = [];

  for (const slot of routine.slots) {
    if (slot.workoutType === "timer") {
      const timer = timerMap.get(slot.workoutId);
      if (!timer) continue;
      let refIndex = timerRefIndex.get(timer.id);
      if (refIndex === undefined) {
        refIndex = bundledTimers.length;
        bundledTimers.push(serializeTimerForShare(timer));
        timerRefIndex.set(timer.id, refIndex);
      }
      slots.push({ workoutType: "timer", refIndex });
    } else {
      const lifting = liftingMap.get(slot.workoutId);
      if (!lifting) continue;
      let refIndex = liftingRefIndex.get(lifting.id);
      if (refIndex === undefined) {
        refIndex = bundledLifting.length;
        bundledLifting.push(serializeLiftingWorkoutForShare(lifting));
        liftingRefIndex.set(lifting.id, refIndex);
      }
      slots.push({ workoutType: "lifting", refIndex });
    }
  }

  return {
    v: 1,
    name: routine.name,
    slots,
    timers: bundledTimers,
    lifting: bundledLifting,
  };
}

function hydrateSharedTimerPayload(parsed: unknown): Timer | undefined {
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray((parsed as Record<string, unknown>).intervals) ||
    typeof (parsed as Record<string, unknown>).rounds !== "number"
  ) {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  const rawIntervals = record.intervals as Array<Record<string, unknown>>;
  const normalizedIntervals = rawIntervals.map((interval, index) =>
    normalizeInterval(
      {
        id: typeof interval?.id === "string" ? interval.id : undefined,
        name:
          typeof interval?.name === "string"
            ? interval.name
            : `Interval ${index + 1}`,
        duration: Number(interval?.duration) || 0,
        color: typeof interval?.color === "string" ? interval.color : "",
        sound: typeof interval?.sound === "string" ? interval.sound : undefined,
        exerciseId:
          typeof interval?.exerciseId === "string"
            ? interval.exerciseId
            : undefined,
      },
      index
    )
  );

  const normalizedColor = normalizeWorkoutColor(record.color);

  return {
    id: `ai_shared_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: typeof record.name === "string" ? record.name : "",
    rounds: record.rounds as number,
    intervals: normalizedIntervals,
    createdAt: 0,
    isAiGenerated:
      typeof record.isAiGenerated === "boolean"
        ? record.isAiGenerated
        : undefined,
    ...(normalizedColor !== undefined ? { color: normalizedColor } : {}),
  };
}

export function buildRoutineShareDeepLink(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): string {
  const payload = serializeRoutineForShare(routine, timers, liftingWorkouts);
  const encoded = encodeBase64Url(JSON.stringify(payload));
  return `${SHARED_ROUTINE_DEEP_LINK_BASE}${encoded}`;
}

function hydrateSharedRoutinePayload(
  parsed: unknown
): DecodedSharedRoutine | undefined {
  if (!parsed || typeof parsed !== "object") {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  if (
    typeof record.name !== "string" ||
    !Array.isArray(record.slots) ||
    !Array.isArray(record.timers) ||
    !Array.isArray(record.lifting)
  ) {
    return undefined;
  }

  const bundledTimers: Timer[] = [];
  for (const rawTimer of record.timers) {
    const hydrated = hydrateSharedTimerPayload(rawTimer);
    if (!hydrated) {
      return undefined;
    }
    bundledTimers.push(hydrated);
  }

  const bundledLiftingWorkouts: LiftingWorkout[] = [];
  for (const rawLifting of record.lifting) {
    const hydrated = hydrateSharedLiftingPayload(rawLifting);
    if (!hydrated) {
      return undefined;
    }
    bundledLiftingWorkouts.push(hydrated);
  }

  const slots: DecodedSharedRoutineSlot[] = [];
  for (const rawSlot of record.slots as Array<Record<string, unknown>>) {
    if (!rawSlot || typeof rawSlot !== "object") continue;
    const workoutType = rawSlot.workoutType;
    const refIndex = rawSlot.refIndex;
    if (
      (workoutType !== "timer" && workoutType !== "lifting") ||
      typeof refIndex !== "number" ||
      !Number.isInteger(refIndex) ||
      refIndex < 0
    ) {
      continue;
    }
    if (workoutType === "timer" && refIndex >= bundledTimers.length) {
      continue;
    }
    if (
      workoutType === "lifting" &&
      refIndex >= bundledLiftingWorkouts.length
    ) {
      continue;
    }
    slots.push({
      slotId: generateSlotId(),
      workoutType,
      refIndex,
    });
  }

  return {
    name: record.name,
    slots,
    bundledTimers,
    bundledLiftingWorkouts,
  };
}

export function decodeSharedRoutine(
  encodedData: string
): DecodedSharedRoutine | undefined {
  try {
    const parsed = decodeBase64UrlJson(encodedData);
    return hydrateSharedRoutinePayload(parsed);
  } catch {
    return undefined;
  }
}

export function extractSharedRoutineParam(rawQuery: string): string | undefined {
  return extractQueryParam(rawQuery, "routine");
}

export function parseSharedRoutineDeepLink(
  url: string
): DecodedSharedRoutine | undefined {
  if (!url || typeof url !== "string") {
    return undefined;
  }
  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) {
    return undefined;
  }
  const rawParam = extractSharedRoutineParam(url.slice(queryIndex + 1));
  return rawParam !== undefined ? decodeSharedRoutine(rawParam) : undefined;
}

export function buildRoutineShareMessage(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): string {
  const payload = serializeRoutineForShare(routine, timers, liftingWorkouts);
  const slotCount = payload.slots.length;
  const workoutCountLabel =
    slotCount === 1
      ? t("routines.workoutCountSingular")
      : t("routines.workoutCount", { count: slotCount });

  return t("selectTimer.shareRoutineMessage", {
    name: routine.name,
    workoutCountLabel,
    ...STORE_LINK_PARAMS,
  });
}

// --- Offline .interval File Format ---

export const INTERVAL_FILE_FORMAT = "interval" as const;
export const INTERVAL_FILE_FORMAT_VERSION = 1 as const;
export const INTERVAL_FILE_EXTENSION = ".interval";
export const INTERVAL_FILE_MIME_TYPE = "application/vnd.plyonest.interval+json";
export const INTERVAL_FILE_UTI = "com.plyonest.interval.workout";

export type IntervalFileEnvelope =
  | {
      format: typeof INTERVAL_FILE_FORMAT;
      version: typeof INTERVAL_FILE_FORMAT_VERSION;
      type: "timer";
      payload: SharedTimerPayload;
    }
  | {
      format: typeof INTERVAL_FILE_FORMAT;
      version: typeof INTERVAL_FILE_FORMAT_VERSION;
      type: "lifting";
      payload: SharedLiftingWorkoutPayload;
    }
  | {
      format: typeof INTERVAL_FILE_FORMAT;
      version: typeof INTERVAL_FILE_FORMAT_VERSION;
      type: "routine";
      payload: SharedRoutinePayload;
    };

export type DecodedIntervalImport =
  | { type: "timer"; timer: Timer }
  | { type: "lifting"; workout: LiftingWorkout }
  | { type: "routine"; routine: DecodedSharedRoutine };

export function buildIntervalFileName(
  name: string,
  fallback = "Workout"
): string {
  const raw = typeof name === "string" ? name : "";
  const withoutExtension = raw.replace(/\.interval$/i, "");
  const sanitized = withoutExtension
    .replace(/[/\\:*?"<>|\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 64)
    .trim();
  const baseName = sanitized.length > 0 ? sanitized : fallback;
  return `${baseName}${INTERVAL_FILE_EXTENSION}`;
}

export function encodeTimerIntervalFile(timer: Timer): string {
  const envelope: IntervalFileEnvelope = {
    format: INTERVAL_FILE_FORMAT,
    version: INTERVAL_FILE_FORMAT_VERSION,
    type: "timer",
    payload: serializeTimerForShare(timer),
  };
  return JSON.stringify(envelope);
}

export function encodeLiftingIntervalFile(workout: LiftingWorkout): string {
  const envelope: IntervalFileEnvelope = {
    format: INTERVAL_FILE_FORMAT,
    version: INTERVAL_FILE_FORMAT_VERSION,
    type: "lifting",
    payload: serializeLiftingWorkoutForShare(workout),
  };
  return JSON.stringify(envelope);
}

export function encodeRoutineIntervalFile(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): string {
  const envelope: IntervalFileEnvelope = {
    format: INTERVAL_FILE_FORMAT,
    version: INTERVAL_FILE_FORMAT_VERSION,
    type: "routine",
    payload: serializeRoutineForShare(routine, timers, liftingWorkouts),
  };
  return JSON.stringify(envelope);
}

export function decodeIntervalFile(
  jsonText: string
): DecodedIntervalImport | undefined {
  if (!jsonText || typeof jsonText !== "string") {
    return undefined;
  }

  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object") {
      return undefined;
    }

    const record = parsed as Record<string, unknown>;
    if (
      record.format !== INTERVAL_FILE_FORMAT ||
      record.version !== INTERVAL_FILE_FORMAT_VERSION
    ) {
      return undefined;
    }

    if (record.type === "timer") {
      const timer = hydrateSharedTimerPayload(record.payload);
      return timer ? { type: "timer", timer } : undefined;
    }

    if (record.type === "lifting") {
      const workout = hydrateSharedLiftingPayload(record.payload);
      return workout ? { type: "lifting", workout } : undefined;
    }

    if (record.type === "routine") {
      const routine = hydrateSharedRoutinePayload(record.payload);
      return routine ? { type: "routine", routine } : undefined;
    }

    return undefined;
  } catch {
    return undefined;
  }
}
