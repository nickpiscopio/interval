import { useCallback, useRef, useState } from "react";

export const DEFAULT_UNDO_COALESCE_MS = 800;
export const DEFAULT_MAX_UNDO_HISTORY = 50;

export interface UseEditorUndoHistoryOptions {
  maxHistory?: number;
  coalesceMs?: number;
}

export interface PushSnapshotOptions {
  coalesceKey?: string;
  actionLabel?: string;
}

export interface UndoSnapshotEntry<T> {
  snapshot: T;
  actionLabel?: string;
}

export interface EditorUndoHistory<T> {
  canUndo: boolean;
  undoCount: number;
  pushSnapshot: (snapshot: T, options?: PushSnapshotOptions) => void;
  popSnapshot: () => UndoSnapshotEntry<T> | undefined;
  resetHistory: () => void;
}

export function useEditorUndoHistory<T>(
  options?: UseEditorUndoHistoryOptions
): EditorUndoHistory<T> {
  const maxHistory = options?.maxHistory ?? DEFAULT_MAX_UNDO_HISTORY;
  const coalesceMs = options?.coalesceMs ?? DEFAULT_UNDO_COALESCE_MS;

  const stackRef = useRef<UndoSnapshotEntry<T>[]>([]);
  const lastCoalesceRef = useRef<{ key: string; timestamp: number } | null>(
    null
  );
  const [undoCount, setUndoCount] = useState(0);

  const pushSnapshot = useCallback(
    (snapshot: T, pushOptions?: PushSnapshotOptions) => {
      const coalesceKey = pushOptions?.coalesceKey;
      const actionLabel = pushOptions?.actionLabel;
      const now = Date.now();

      if (
        coalesceKey &&
        lastCoalesceRef.current &&
        lastCoalesceRef.current.key === coalesceKey &&
        now - lastCoalesceRef.current.timestamp <= coalesceMs &&
        stackRef.current.length > 0
      ) {
        const topEntry = stackRef.current[stackRef.current.length - 1];
        if (!topEntry.actionLabel && actionLabel) {
          topEntry.actionLabel = actionLabel;
        }
        lastCoalesceRef.current = { key: coalesceKey, timestamp: now };
        return;
      }

      const nextStack: UndoSnapshotEntry<T>[] = [
        ...stackRef.current,
        { snapshot, actionLabel },
      ];
      if (nextStack.length > maxHistory) {
        nextStack.splice(0, nextStack.length - maxHistory);
      }
      stackRef.current = nextStack;
      lastCoalesceRef.current = coalesceKey
        ? { key: coalesceKey, timestamp: now }
        : null;
      setUndoCount(nextStack.length);
    },
    [coalesceMs, maxHistory]
  );

  const popSnapshot = useCallback((): UndoSnapshotEntry<T> | undefined => {
    if (stackRef.current.length === 0) {
      return undefined;
    }
    const nextStack = stackRef.current.slice(0, -1);
    const popped = stackRef.current[stackRef.current.length - 1];
    stackRef.current = nextStack;
    lastCoalesceRef.current = null;
    setUndoCount(nextStack.length);
    return popped;
  }, []);

  const resetHistory = useCallback(() => {
    stackRef.current = [];
    lastCoalesceRef.current = null;
    setUndoCount(0);
  }, []);

  return {
    canUndo: undoCount > 0,
    undoCount,
    pushSnapshot,
    popSnapshot,
    resetHistory,
  };
}
