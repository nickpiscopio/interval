import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";
import { EquipmentType } from "../model/Exercise";
import { WeightUnit } from "../utils/weightUnits";
import {
  DEFAULT_USER_PREFERENCES,
  UserPreferences,
  WorkoutLayout,
  getUserPreferences,
  setSelectedEquipmentPreference,
  setWeightUnitPreference,
  setWorkoutLayoutPreference,
} from "../services/preferencesService";

export interface PreferencesContextValue {
  preferences: UserPreferences;
  weightUnit: WeightUnit;
  selectedEquipment: EquipmentType[];
  workoutLayout: WorkoutLayout;
  isLoaded: boolean;
  setWeightUnit: (unit: WeightUnit) => Promise<void>;
  setSelectedEquipment: (equipment: EquipmentType[]) => Promise<void>;
  setWorkoutLayout: (layout: WorkoutLayout) => Promise<void>;
  refreshPreferences: () => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(
  undefined
);

function usePreferencesState(enabled: boolean): PreferencesContextValue {
  const [preferences, setPreferences] = useState<UserPreferences>(
    DEFAULT_USER_PREFERENCES
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const isMountedRef = useRef(true);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const writeSeqRef = useRef(0);

  const refreshPreferences = useCallback(async () => {
    const loaded = await getUserPreferences();
    if (isMountedRef.current) {
      setPreferences(loaded);
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    if (!enabled) {
      return () => {
        isMountedRef.current = false;
      };
    }
    let active = true;
    void getUserPreferences().then((loaded) => {
      if (active && isMountedRef.current && writeSeqRef.current === 0) {
        setPreferences(loaded);
        setIsLoaded(true);
      }
    });
    return () => {
      active = false;
      isMountedRef.current = false;
    };
  }, [enabled]);

  const enqueueUpdate = useCallback(
    (
      optimisticUpdater: (prev: UserPreferences) => UserPreferences,
      persistFn: () => Promise<UserPreferences>
    ): Promise<void> => {
      const seq = ++writeSeqRef.current;
      setPreferences(optimisticUpdater);

      const task = writeQueueRef.current.then(async () => {
        const saved = await persistFn();
        if (isMountedRef.current && seq === writeSeqRef.current) {
          setPreferences(saved);
        }
      });

      writeQueueRef.current = task.then(
        () => undefined,
        () => undefined
      );
      return task;
    },
    []
  );

  const setWeightUnit = useCallback(
    (unit: WeightUnit) =>
      enqueueUpdate(
        (prev) => ({ ...prev, weightUnit: unit }),
        () => setWeightUnitPreference(unit)
      ),
    [enqueueUpdate]
  );

  const setSelectedEquipment = useCallback(
    (equipment: EquipmentType[]) =>
      enqueueUpdate(
        (prev) => ({ ...prev, selectedEquipment: [...equipment] }),
        () => setSelectedEquipmentPreference(equipment)
      ),
    [enqueueUpdate]
  );

  const setWorkoutLayout = useCallback(
    (layout: WorkoutLayout) =>
      enqueueUpdate(
        (prev) => ({ ...prev, workoutLayout: layout }),
        () => setWorkoutLayoutPreference(layout)
      ),
    [enqueueUpdate]
  );

  return {
    preferences,
    weightUnit: preferences.weightUnit,
    selectedEquipment: preferences.selectedEquipment,
    workoutLayout: preferences.workoutLayout,
    isLoaded,
    setWeightUnit,
    setSelectedEquipment,
    setWorkoutLayout,
    refreshPreferences,
  };
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const value = usePreferencesState(true);
  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  const fallback = usePreferencesState(context === undefined);
  return context ?? fallback;
}
