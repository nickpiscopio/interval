import { Badge } from "../model/Badge";

export interface EmitBadgeUnlocksOptions {
  suppressImmediateAlert?: boolean;
}

type BadgeUnlockListener = (badges: Badge[]) => void;
type SessionActiveListener = (active: boolean) => void;

let workoutSessionActive = false;
let suppressionDepth = 0;
let deferredBadges: Badge[] = [];
const unlockListeners = new Set<BadgeUnlockListener>();
const sessionActiveListeners = new Set<SessionActiveListener>();

export async function runWithSuppressedInstantAlerts<T>(
  fn: () => Promise<T>
): Promise<T> {
  suppressionDepth += 1;
  try {
    return await fn();
  } finally {
    suppressionDepth = Math.max(0, suppressionDepth - 1);
  }
}

export function isWorkoutSessionActive(): boolean {
  return workoutSessionActive;
}

export function setWorkoutSessionActive(active: boolean): void {
  if (workoutSessionActive === active) {
    return;
  }
  workoutSessionActive = active;
  sessionActiveListeners.forEach((listener) => listener(active));
}

export function subscribeWorkoutSessionActive(listener: SessionActiveListener): () => void {
  sessionActiveListeners.add(listener);
  return () => {
    sessionActiveListeners.delete(listener);
  };
}

export function subscribeBadgeUnlocks(listener: BadgeUnlockListener): () => void {
  unlockListeners.add(listener);
  return () => {
    unlockListeners.delete(listener);
  };
}

export function emitBadgeUnlocks(
  badges: Badge[],
  options?: EmitBadgeUnlocksOptions
): void {
  if (!badges || badges.length === 0) {
    return;
  }
  if (options?.suppressImmediateAlert || suppressionDepth > 0) {
    return;
  }

  if (workoutSessionActive) {
    const existingIds = new Set(deferredBadges.map((b) => b.id));
    for (const badge of badges) {
      if (!existingIds.has(badge.id)) {
        deferredBadges.push(badge);
        existingIds.add(badge.id);
      }
    }
    return;
  }

  const snapshot = [...badges];
  unlockListeners.forEach((listener) => listener(snapshot));
}

export function peekDeferredBadgeUnlocks(): Badge[] {
  return [...deferredBadges];
}

export function consumeDeferredBadgeUnlocks(): Badge[] {
  if (deferredBadges.length === 0) {
    return [];
  }
  const drained = [...deferredBadges];
  deferredBadges = [];
  return drained;
}

export function flushDeferredBadgeUnlocks(): Badge[] {
  if (workoutSessionActive || deferredBadges.length === 0) {
    return [];
  }
  const drained = consumeDeferredBadgeUnlocks();
  unlockListeners.forEach((listener) => listener(drained));
  return drained;
}

export function resetAchievementAlertState(): void {
  const wasActive = workoutSessionActive;
  workoutSessionActive = false;
  suppressionDepth = 0;
  deferredBadges = [];
  if (wasActive) {
    sessionActiveListeners.forEach((listener) => listener(false));
  }
}
