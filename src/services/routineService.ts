import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ResolvedRoutineSlot,
  Routine,
  RoutineSlot,
  generateSlotId,
} from "../model/Routine";
import { Timer } from "../model/Timer";
import { LiftingWorkout } from "../model/LiftingWorkout";
import { logEvent } from "./analyticsService";
import { recordNonFatalError } from "./crashlyticsService";

export const ROUTINES_STORAGE_KEY = "@interval_routines";

export function normalizeHeadIndex(
  headIndex: number | undefined,
  slotCount: number
): number {
  if (slotCount <= 0) {
    return 0;
  }
  if (typeof headIndex !== "number" || !Number.isFinite(headIndex)) {
    return 0;
  }
  const intIndex = Math.trunc(headIndex);
  return ((intIndex % slotCount) + slotCount) % slotCount;
}

function normalizeSlot(slot: Partial<RoutineSlot>): RoutineSlot | null {
  if (
    !slot ||
    (slot.workoutType !== "timer" && slot.workoutType !== "lifting") ||
    typeof slot.workoutId !== "string" ||
    slot.workoutId.length === 0
  ) {
    return null;
  }
  return {
    slotId:
      typeof slot.slotId === "string" && slot.slotId.length > 0
        ? slot.slotId
        : generateSlotId(),
    workoutType: slot.workoutType,
    workoutId: slot.workoutId,
  };
}

export function normalizeRoutine(raw: Partial<Routine>): Routine | null {
  if (!raw || typeof raw.id !== "string" || typeof raw.name !== "string") {
    return null;
  }
  const slots = Array.isArray(raw.slots)
    ? raw.slots
        .map((s) => normalizeSlot(s))
        .filter((s): s is RoutineSlot => s !== null)
    : [];

  return {
    id: raw.id,
    name: raw.name,
    createdAt:
      typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now(),
    lastPerformedAt:
      typeof raw.lastPerformedAt === "number" &&
      Number.isFinite(raw.lastPerformedAt)
        ? raw.lastPerformedAt
        : undefined,
    headIndex: normalizeHeadIndex(raw.headIndex, slots.length),
    slots,
  };
}

export function getRotatedSlots(
  routine: Routine
): Array<{ slot: RoutineSlot; originalIndex: number }> {
  const count = routine.slots.length;
  if (count === 0) {
    return [];
  }
  const head = normalizeHeadIndex(routine.headIndex, count);
  const rotated: Array<{ slot: RoutineSlot; originalIndex: number }> = [];
  for (let offset = 0; offset < count; offset++) {
    const originalIndex = (head + offset) % count;
    rotated.push({
      slot: routine.slots[originalIndex],
      originalIndex,
    });
  }
  return rotated;
}

export function advanceRoutineHead(
  routine: Routine,
  completedSlotId: string,
  completedAt: number = Date.now()
): Routine {
  const count = routine.slots.length;
  if (count === 0) {
    return {
      ...routine,
      headIndex: 0,
      lastPerformedAt: completedAt,
    };
  }

  const slotIndex = routine.slots.findIndex(
    (s) => s.slotId === completedSlotId
  );
  const nextHead =
    slotIndex >= 0
      ? (slotIndex + 1) % count
      : normalizeHeadIndex(routine.headIndex, count);

  return {
    ...routine,
    headIndex: nextHead,
    lastPerformedAt: completedAt,
  };
}

export function sortRoutines(routines: Routine[]): Routine[] {
  return [...routines].sort((a, b) => {
    const aPerf = a.lastPerformedAt;
    const bPerf = b.lastPerformedAt;
    if (aPerf !== undefined && bPerf !== undefined) {
      if (bPerf !== aPerf) {
        return bPerf - aPerf;
      }
      return b.createdAt - a.createdAt;
    }
    if (aPerf !== undefined) {
      return -1;
    }
    if (bPerf !== undefined) {
      return 1;
    }
    return b.createdAt - a.createdAt;
  });
}

export function pruneDeletedWorkoutsFromRoutine(
  routine: Routine,
  existingTimerIds: Set<string>,
  existingLiftingIds: Set<string>
): Routine {
  const isSlotValid = (slot: RoutineSlot): boolean =>
    slot.workoutType === "timer"
      ? existingTimerIds.has(slot.workoutId)
      : existingLiftingIds.has(slot.workoutId);

  const allValid = routine.slots.every(isSlotValid);
  if (allValid) {
    return {
      ...routine,
      headIndex: normalizeHeadIndex(routine.headIndex, routine.slots.length),
    };
  }

  // Rotate from current headIndex, filter out deleted workouts, and reset headIndex to 0
  // so the next valid upcoming workout remains at the head of the circular list.
  const remainingSlots = getRotatedSlots(routine)
    .map((entry) => entry.slot)
    .filter(isSlotValid);

  return {
    ...routine,
    slots: remainingSlots,
    headIndex: 0,
  };
}

export function resolveRoutineSlots(
  routine: Routine,
  timers: Timer[],
  liftingWorkouts: LiftingWorkout[]
): ResolvedRoutineSlot[] {
  const timerMap = new Map<string, Timer>();
  for (const timer of timers) {
    timerMap.set(timer.id, timer);
  }
  const liftingMap = new Map<string, LiftingWorkout>();
  for (const workout of liftingWorkouts) {
    liftingMap.set(workout.id, workout);
  }

  const resolved: ResolvedRoutineSlot[] = [];
  for (const { slot, originalIndex } of getRotatedSlots(routine)) {
    if (slot.workoutType === "timer") {
      const timer = timerMap.get(slot.workoutId);
      if (timer) {
        resolved.push({
          slot,
          originalIndex,
          workoutType: "timer",
          timer,
        });
      }
    } else {
      const liftingWorkout = liftingMap.get(slot.workoutId);
      if (liftingWorkout) {
        resolved.push({
          slot,
          originalIndex,
          workoutType: "lifting",
          liftingWorkout,
        });
      }
    }
  }
  return resolved;
}

export async function getRoutines(): Promise<Routine[]> {
  try {
    const raw = await AsyncStorage.getItem(ROUTINES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((item) => normalizeRoutine(item))
      .filter((r): r is Routine => r !== null);
  } catch (e) {
    recordNonFatalError(e, "storage.getRoutines");
    return [];
  }
}

export async function saveRoutines(routines: Routine[]): Promise<void> {
  try {
    await AsyncStorage.setItem(ROUTINES_STORAGE_KEY, JSON.stringify(routines));
  } catch (e) {
    recordNonFatalError(e, "storage.saveRoutines");
    throw e;
  }
}

export async function getRoutineById(id: string): Promise<Routine | undefined> {
  const routines = await getRoutines();
  return routines.find((r) => r.id === id);
}

export async function upsertRoutine(routine: Routine): Promise<Routine[]> {
  const normalized = normalizeRoutine(routine);
  if (!normalized) {
    return getRoutines();
  }
  const existing = await getRoutines();
  const idx = existing.findIndex((r) => r.id === normalized.id);
  const updated =
    idx >= 0
      ? existing.map((r, i) => (i === idx ? normalized : r))
      : [...existing, normalized];
  await saveRoutines(updated);
  return updated;
}

export async function deleteRoutine(id: string): Promise<Routine[]> {
  return deleteRoutines([id]);
}

export async function deleteRoutines(ids: string[]): Promise<Routine[]> {
  const idSet = new Set(ids);
  const existing = await getRoutines();
  const remaining = existing.filter((r) => !idSet.has(r.id));
  await saveRoutines(remaining);
  return remaining;
}

export async function recordRoutineSlotCompletion(
  routineId: string,
  routineSlotId: string,
  completedAt: number = Date.now()
): Promise<Routine | undefined> {
  const routines = await getRoutines();
  const idx = routines.findIndex((r) => r.id === routineId);
  if (idx < 0) {
    return undefined;
  }
  const completedSlot = routines[idx].slots.find(
    (s) => s.slotId === routineSlotId
  );
  const updatedRoutine = advanceRoutineHead(
    routines[idx],
    routineSlotId,
    completedAt
  );
  const nextRoutines = routines.map((r, i) => (i === idx ? updatedRoutine : r));
  await saveRoutines(nextRoutines);

  if (completedSlot) {
    void logEvent("routine_slot_completed", {
      workout_type: completedSlot.workoutType,
      slot_count: updatedRoutine.slots.length,
      next_head_index: updatedRoutine.headIndex,
    });
  }

  return updatedRoutine;
}

export async function cleanupDeletedWorkoutsFromRoutines(
  deletedTimerIds: string[],
  deletedLiftingIds: string[]
): Promise<Routine[]> {
  if (deletedTimerIds.length === 0 && deletedLiftingIds.length === 0) {
    return getRoutines();
  }
  const deletedTimers = new Set(deletedTimerIds);
  const deletedLifting = new Set(deletedLiftingIds);

  const routines = await getRoutines();
  let changed = false;

  const updated = routines.map((routine) => {
    const isSlotKept = (slot: RoutineSlot): boolean =>
      slot.workoutType === "timer"
        ? !deletedTimers.has(slot.workoutId)
        : !deletedLifting.has(slot.workoutId);

    if (routine.slots.every(isSlotKept)) {
      return routine;
    }

    changed = true;
    const remainingSlots = getRotatedSlots(routine)
      .map((entry) => entry.slot)
      .filter(isSlotKept);

    return {
      ...routine,
      slots: remainingSlots,
      headIndex: 0,
    };
  });

  if (changed) {
    await saveRoutines(updated);
  }
  return updated;
}
