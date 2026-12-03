import AsyncStorage from "@react-native-async-storage/async-storage";
import { EquipmentType } from "../model/Exercise";
import { WeightUnit } from "../utils/weightUnits";
import { recordNonFatalError } from "./crashlyticsService";

export const USER_PREFERENCES_KEY = "@interval_user_preferences";

const VALID_EQUIPMENT_TYPES: ReadonlySet<string> = new Set<EquipmentType>([
  "bodyweight",
  "dumbbells",
  "barbell",
  "squat_rack",
  "bench",
  "cable_machine",
  "machines",
  "kettlebells",
  "pull_up_bar",
  "resistance_bands",
]);

export type WorkoutLayout = "compact" | "expanded";

export const DEFAULT_WORKOUT_LAYOUT: WorkoutLayout = "compact";

export const DEFAULT_SELECTED_EQUIPMENT: EquipmentType[] = [
  "bodyweight",
  "dumbbells",
];

export interface UserPreferences {
  weightUnit: WeightUnit;
  selectedEquipment: EquipmentType[];
  workoutLayout: WorkoutLayout;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  weightUnit: "lbs",
  selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
  workoutLayout: DEFAULT_WORKOUT_LAYOUT,
};

function normalizeWeightUnit(value: unknown): WeightUnit {
  return value === "kg" ? "kg" : "lbs";
}

function normalizeWorkoutLayout(value: unknown): WorkoutLayout {
  return value === "expanded" ? "expanded" : "compact";
}

function normalizeSelectedEquipment(value: unknown): EquipmentType[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_SELECTED_EQUIPMENT];
  }
  if (value.length === 0) {
    return [];
  }
  const seen = new Set<EquipmentType>();
  const normalized: EquipmentType[] = [];
  for (const item of value) {
    if (
      typeof item === "string" &&
      VALID_EQUIPMENT_TYPES.has(item) &&
      !seen.has(item as EquipmentType)
    ) {
      seen.add(item as EquipmentType);
      normalized.push(item as EquipmentType);
    }
  }
  return normalized.length > 0 ? normalized : [...DEFAULT_SELECTED_EQUIPMENT];
}

function normalizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== "object") {
    return {
      weightUnit: DEFAULT_USER_PREFERENCES.weightUnit,
      selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
      workoutLayout: DEFAULT_WORKOUT_LAYOUT,
    };
  }
  const candidate = raw as Partial<UserPreferences>;
  return {
    weightUnit: normalizeWeightUnit(candidate.weightUnit),
    selectedEquipment: normalizeSelectedEquipment(candidate.selectedEquipment),
    workoutLayout: normalizeWorkoutLayout(candidate.workoutLayout),
  };
}

export async function getUserPreferences(): Promise<UserPreferences> {
  try {
    const raw = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
    if (!raw) {
      return {
        weightUnit: DEFAULT_USER_PREFERENCES.weightUnit,
        selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
        workoutLayout: DEFAULT_WORKOUT_LAYOUT,
      };
    }
    return normalizePreferences(JSON.parse(raw));
  } catch (error) {
    recordNonFatalError(error, "storage.getUserPreferences");
    return {
      weightUnit: DEFAULT_USER_PREFERENCES.weightUnit,
      selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
      workoutLayout: DEFAULT_WORKOUT_LAYOUT,
    };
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

export async function setSelectedEquipmentPreference(
  selectedEquipment: EquipmentType[]
): Promise<UserPreferences> {
  const current = await getUserPreferences();
  return saveUserPreferences({
    ...current,
    selectedEquipment: normalizeSelectedEquipment(selectedEquipment),
  });
}

export async function setWorkoutLayoutPreference(
  workoutLayout: WorkoutLayout
): Promise<UserPreferences> {
  const current = await getUserPreferences();
  return saveUserPreferences({
    ...current,
    workoutLayout: normalizeWorkoutLayout(workoutLayout),
  });
}
