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
import { BodyFatSex } from "../services/bodyFatService";
import { WeightUnit } from "../utils/weightUnits";
import {
  DEFAULT_USER_PREFERENCES,
  UserPreferences,
  getUserPreferences,
  setBodyFatProfilePreference,
  setBodyFatSexPreference,
  setHeightCmPreference,
  setSelectedEquipmentPreference,
  setWeightUnitPreference,
} from "../services/preferencesService";

export interface PreferencesContextValue {
  preferences: UserPreferences;
  weightUnit: WeightUnit;
  selectedEquipment: EquipmentType[];
  bodyFatSex: BodyFatSex | undefined;
  heightCm: number | undefined;
  isLoaded: boolean;
  setWeightUnit: (unit: WeightUnit) => Promise<void>;
  setSelectedEquipment: (equipment: EquipmentType[]) => Promise<void>;
  setBodyFatSex: (sex: BodyFatSex) => Promise<void>;
  setHeightCm: (heightCm: number | undefined) => Promise<void>;
  setBodyFatProfile: (profile: {
    bodyFatSex?: BodyFatSex;
    heightCm?: number;
  }) => Promise<void>;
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

  const setBodyFatSex = useCallback(
    (sex: BodyFatSex) =>
      enqueueUpdate(
        (prev) => ({ ...prev, bodyFatSex: sex }),
        () => setBodyFatSexPreference(sex)
      ),
    [enqueueUpdate]
  );

  const setHeightCm = useCallback(
    (heightCm: number | undefined) =>
      enqueueUpdate(
        (prev) => ({ ...prev, heightCm }),
        () => setHeightCmPreference(heightCm)
      ),
    [enqueueUpdate]
  );

  const setBodyFatProfile = useCallback(
    (profile: { bodyFatSex?: BodyFatSex; heightCm?: number }) =>
      enqueueUpdate(
        (prev) => ({
          ...prev,
          ...(profile.bodyFatSex !== undefined
            ? { bodyFatSex: profile.bodyFatSex }
            : {}),
          ...(profile.heightCm !== undefined
            ? { heightCm: profile.heightCm }
            : {}),
        }),
        () => setBodyFatProfilePreference(profile)
      ),
    [enqueueUpdate]
  );

  return {
    preferences,
    weightUnit: preferences.weightUnit,
    selectedEquipment: preferences.selectedEquipment,
    bodyFatSex: preferences.bodyFatSex,
    heightCm: preferences.heightCm,
    isLoaded,
    setWeightUnit,
    setSelectedEquipment,
    setBodyFatSex,
    setHeightCm,
    setBodyFatProfile,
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
