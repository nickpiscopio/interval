import AsyncStorage from "@react-native-async-storage/async-storage";
import { WeightUnit } from "../utils/weightUnits";
import { recordNonFatalError } from "./crashlyticsService";

export const USER_PREFERENCES_KEY = "@interval_user_preferences";

export interface UserPreferences {
  weightUnit: WeightUnit;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  weightUnit: "lbs",
};

function normalizeWeightUnit(value: unknown): WeightUnit {
  return value === "kg" ? "kg" : "lbs";
}

function normalizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_USER_PREFERENCES };
  }
  const candidate = raw as Partial<UserPreferences>;
  return {
    weightUnit: normalizeWeightUnit(candidate.weightUnit),
  };
}

export async function getUserPreferences(): Promise<UserPreferences> {
  try {
    const raw = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
    if (!raw) {
      return { ...DEFAULT_USER_PREFERENCES };
    }
    return normalizePreferences(JSON.parse(raw));
  } catch (error) {
    recordNonFatalError(error, "storage.getUserPreferences");
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

export async function saveUserPreferences(
  preferences: UserPreferences
): Promise<UserPreferences> {
  const normalized = normalizePreferences(preferences);
  try {
    await AsyncStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify(normalized));
  } catch (error) {
    recordNonFatalError(error, "storage.saveUserPreferences");
  }
  return normalized;
}

export async function setWeightUnitPreference(
  weightUnit: WeightUnit
): Promise<UserPreferences> {
  const current = await getUserPreferences();
  return saveUserPreferences({
    ...current,
    weightUnit: normalizeWeightUnit(weightUnit),
  });
}
