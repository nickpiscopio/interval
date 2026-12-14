import { useEffect, useRef } from "react";
import { AppState, AppStateStatus } from "react-native";

export interface UseEditorAutoSaveOnBackgroundOptions {
  hasUnsavedChanges: boolean;
  onAutoSave: () => Promise<boolean> | boolean | void;
}

export function useEditorAutoSaveOnBackground({
  hasUnsavedChanges,
  onAutoSave,
}: UseEditorAutoSaveOnBackgroundOptions) {
  const hasUnsavedChangesRef = useRef(hasUnsavedChanges);
  hasUnsavedChangesRef.current = hasUnsavedChanges;

  const onAutoSaveRef = useRef(onAutoSave);
  onAutoSaveRef.current = onAutoSave;

  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (
          (nextState === "background" || nextState === "inactive") &&
          hasUnsavedChangesRef.current
        ) {
          void onAutoSaveRef.current();
        }
      }
    );

    return () => {
      subscription?.remove();
    };
  }, []);
}
