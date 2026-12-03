import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DEFAULT_SELECTED_EQUIPMENT,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_WORKOUT_LAYOUT,
  USER_PREFERENCES_KEY,
  getUserPreferences,
  saveUserPreferences,
  setSelectedEquipmentPreference,
  setWeightUnitPreference,
  setWorkoutLayoutPreference,
} from "../preferencesService";

describe("preferencesService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("returns default preferences (weightUnit: 'lbs', selectedEquipment: ['bodyweight', 'dumbbells'], workoutLayout: 'compact') when storage is absent", async () => {
    const prefs = await getUserPreferences();
    expect(prefs).toEqual(DEFAULT_USER_PREFERENCES);
    expect(prefs.weightUnit).toBe("lbs");
    expect(prefs.selectedEquipment).toEqual(["bodyweight", "dumbbells"]);
    expect(prefs.workoutLayout).toBe("compact");
    expect(DEFAULT_SELECTED_EQUIPMENT).toEqual(["bodyweight", "dumbbells"]);
    expect(DEFAULT_WORKOUT_LAYOUT).toBe("compact");
  });

  it("persists and reloads weightUnit, selectedEquipment, and workoutLayout preferences cleanly", async () => {
    await saveUserPreferences({
      weightUnit: "kg",
      selectedEquipment: ["barbell", "bench"],
      workoutLayout: "expanded",
    });

    const raw = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
    expect(raw).toBe(
      JSON.stringify({
        weightUnit: "kg",
        selectedEquipment: ["barbell", "bench"],
        workoutLayout: "expanded",
      })
    );

    const loaded = await getUserPreferences();
    expect(loaded).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["barbell", "bench"],
      workoutLayout: "expanded",
    });
  });

  it("updates weightUnit via setWeightUnitPreference while preserving selectedEquipment and workoutLayout", async () => {
    await setSelectedEquipmentPreference(["kettlebells", "pull_up_bar"]);
    await setWorkoutLayoutPreference("expanded");

    const updatedToKg = await setWeightUnitPreference("kg");
    expect(updatedToKg.weightUnit).toBe("kg");
    expect(updatedToKg.selectedEquipment).toEqual(["kettlebells", "pull_up_bar"]);
    expect(updatedToKg.workoutLayout).toBe("expanded");
    expect(await getUserPreferences()).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["kettlebells", "pull_up_bar"],
      workoutLayout: "expanded",
    });

    const updatedToLbs = await setWeightUnitPreference("lbs");
    expect(updatedToLbs.weightUnit).toBe("lbs");
    expect(updatedToLbs.selectedEquipment).toEqual(["kettlebells", "pull_up_bar"]);
    expect(updatedToLbs.workoutLayout).toBe("expanded");
  });

  it("updates selectedEquipment via setSelectedEquipmentPreference, supports empty selection, deduplicates, and preserves weightUnit and workoutLayout", async () => {
    await setWeightUnitPreference("kg");
    await setWorkoutLayoutPreference("expanded");

    const updated = await setSelectedEquipmentPreference([
      "barbell",
      "squat_rack",
      "barbell",
    ]);
    expect(updated).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["barbell", "squat_rack"],
      workoutLayout: "expanded",
    });

    const cleared = await setSelectedEquipmentPreference([]);
    expect(cleared).toEqual({
      weightUnit: "kg",
      selectedEquipment: [],
      workoutLayout: "expanded",
    });
    expect((await getUserPreferences()).selectedEquipment).toEqual([]);
  });

  it("updates workoutLayout via setWorkoutLayoutPreference while preserving weightUnit and selectedEquipment", async () => {
    await setWeightUnitPreference("kg");
    await setSelectedEquipmentPreference(["barbell"]);

    const expanded = await setWorkoutLayoutPreference("expanded");
    expect(expanded).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["barbell"],
      workoutLayout: "expanded",
    });
    expect((await getUserPreferences()).workoutLayout).toBe("expanded");

    const compact = await setWorkoutLayoutPreference("compact");
    expect(compact).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["barbell"],
      workoutLayout: "compact",
    });
    expect((await getUserPreferences()).workoutLayout).toBe("compact");
  });

  it("defaults selectedEquipment and workoutLayout for upgrading users with legacy preferences", async () => {
    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({ weightUnit: "kg" })
    );

    const loaded = await getUserPreferences();
    expect(loaded).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["bodyweight", "dumbbells"],
      workoutLayout: "compact",
    });
  });

  it("falls back to defaults when stored JSON is corrupted or contains invalid values", async () => {
    await AsyncStorage.setItem(USER_PREFERENCES_KEY, "{not-valid-json");
    expect(await getUserPreferences()).toEqual(DEFAULT_USER_PREFERENCES);

    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({
        weightUnit: "stone",
        selectedEquipment: ["not_real"],
        workoutLayout: "grid",
      })
    );
    expect(await getUserPreferences()).toEqual(DEFAULT_USER_PREFERENCES);

    await AsyncStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify({}));
    expect(await getUserPreferences()).toEqual(DEFAULT_USER_PREFERENCES);
  });

  it("handles AsyncStorage write failures gracefully without crashing", async () => {
    const setItemSpy = jest
      .spyOn(AsyncStorage, "setItem")
      .mockRejectedValueOnce(new Error("Disk full"));

    const result = await saveUserPreferences({
      weightUnit: "kg",
      selectedEquipment: ["dumbbells"],
      workoutLayout: "expanded",
    });
    expect(result).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["dumbbells"],
      workoutLayout: "expanded",
    });
    expect(setItemSpy).toHaveBeenCalled();

    setItemSpy.mockRestore();
  });
});
