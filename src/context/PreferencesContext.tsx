import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { WeightUnit } from "../utils/weightUnits";
import {
  DEFAULT_USER_PREFERENCES,
  UserPreferences,
  getUserPreferences,
  setWeightUnitPreference,
} from "../services/preferencesService";

export interface PreferencesContextValue {
  preferences: UserPreferences;
  weightUnit: WeightUnit;
  isLoaded: boolean;
  setWeightUnit: (unit: WeightUnit) => Promise<void>;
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

  const refreshPreferences = useCallback(async () => {
    const loaded = await getUserPreferences();
    setPreferences(loaded);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getUserPreferences().then((loaded) => {
      if (active) {
        setPreferences(loaded);
        setIsLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  const setWeightUnit = useCallback(async (unit: WeightUnit) => {
    setPreferences((prev) => ({ ...prev, weightUnit: unit }));
    const saved = await setWeightUnitPreference(unit);
    setPreferences(saved);
  }, []);

  return {
    preferences,
    weightUnit: preferences.weightUnit,
    isLoaded,
    setWeightUnit,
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
