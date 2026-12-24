import AsyncStorage from "@react-native-async-storage/async-storage";
import { EquipmentType } from "../model/Exercise";
import { WeightUnit } from "../utils/weightUnits";
import { BodyFatSex } from "./bodyFatService";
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

export const DEFAULT_SELECTED_EQUIPMENT: EquipmentType[] = [
  "bodyweight",
  "dumbbells",
];

export interface UserPreferences {
  weightUnit: WeightUnit;
  selectedEquipment: EquipmentType[];
  bodyFatSex?: BodyFatSex;
  heightCm?: number;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  weightUnit: "lbs",
  selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
};

function normalizeWeightUnit(value: unknown): WeightUnit {
  return value === "kg" ? "kg" : "lbs";
}

function normalizeBodyFatSex(value: unknown): BodyFatSex | undefined {
  return value === "male" || value === "female" ? value : undefined;
}

function normalizeHeightCm(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.round(value * 100) / 100;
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
    };
  }
  const candidate = raw as Partial<UserPreferences>;
  const bodyFatSex = normalizeBodyFatSex(candidate.bodyFatSex);
  const heightCm = normalizeHeightCm(candidate.heightCm);
  return {
    weightUnit: normalizeWeightUnit(candidate.weightUnit),
    selectedEquipment: normalizeSelectedEquipment(candidate.selectedEquipment),
    ...(bodyFatSex !== undefined ? { bodyFatSex } : {}),
    ...(heightCm !== undefined ? { heightCm } : {}),
  };
}

export async function getUserPreferences(): Promise<UserPreferences> {
  try {
    const raw = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
    if (!raw) {
      return {
        weightUnit: DEFAULT_USER_PREFERENCES.weightUnit,
        selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
      };
    }
    return normalizePreferences(JSON.parse(raw));
  } catch (error) {
    recordNonFatalError(error, "storage.getUserPreferences");
    return {
      weightUnit: DEFAULT_USER_PREFERENCES.weightUnit,
      selectedEquipment: [...DEFAULT_SELECTED_EQUIPMENT],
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

export async function setBodyFatSexPreference(
  bodyFatSex: BodyFatSex | undefined
): Promise<UserPreferences> {
  const current = await getUserPreferences();
  return saveUserPreferences({
    ...current,
    bodyFatSex: normalizeBodyFatSex(bodyFatSex),
  });
}

export async function setHeightCmPreference(
  heightCm: number | undefined
): Promise<UserPreferences> {
  const current = await getUserPreferences();
  return saveUserPreferences({
    ...current,
    heightCm: normalizeHeightCm(heightCm),
  });
}

export async function setBodyFatProfilePreference(profile: {
  bodyFatSex?: BodyFatSex;
  heightCm?: number;
}): Promise<UserPreferences> {
  const current = await getUserPreferences();
  return saveUserPreferences({
    ...current,
    ...(profile.bodyFatSex !== undefined
      ? { bodyFatSex: normalizeBodyFatSex(profile.bodyFatSex) }
      : {}),
    ...(profile.heightCm !== undefined
      ? { heightCm: normalizeHeightCm(profile.heightCm) }
      : {}),
  });
}
