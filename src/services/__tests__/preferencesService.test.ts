import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DEFAULT_SELECTED_EQUIPMENT,
  DEFAULT_USER_PREFERENCES,
  USER_PREFERENCES_KEY,
  getUserPreferences,
  saveUserPreferences,
  setSelectedEquipmentPreference,
  setBodyFatProfilePreference,
  setBodyFatSexPreference,
  setHeightCmPreference,
  setWeightUnitPreference,
} from "../preferencesService";

describe("preferencesService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("returns default preferences (weightUnit: 'lbs', selectedEquipment: ['bodyweight', 'dumbbells']) when storage is absent", async () => {
    const prefs = await getUserPreferences();
    expect(prefs).toEqual(DEFAULT_USER_PREFERENCES);
    expect(prefs.weightUnit).toBe("lbs");
    expect(prefs.selectedEquipment).toEqual(["bodyweight", "dumbbells"]);
    expect(DEFAULT_SELECTED_EQUIPMENT).toEqual(["bodyweight", "dumbbells"]);
  });

  it("persists and reloads weightUnit and selectedEquipment preferences cleanly", async () => {
    await saveUserPreferences({
      weightUnit: "kg",
      selectedEquipment: ["barbell", "bench"],
    });

    const raw = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
    expect(raw).toBe(
      JSON.stringify({
        weightUnit: "kg",
        selectedEquipment: ["barbell", "bench"],
      })
    );

    const loaded = await getUserPreferences();
    expect(loaded).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["barbell", "bench"],
    });
  });

  it("updates weightUnit via setWeightUnitPreference while preserving selectedEquipment", async () => {
    await setSelectedEquipmentPreference(["kettlebells", "pull_up_bar"]);

    const updatedToKg = await setWeightUnitPreference("kg");
    expect(updatedToKg.weightUnit).toBe("kg");
    expect(updatedToKg.selectedEquipment).toEqual(["kettlebells", "pull_up_bar"]);
    expect(await getUserPreferences()).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["kettlebells", "pull_up_bar"],
    });

    const updatedToLbs = await setWeightUnitPreference("lbs");
    expect(updatedToLbs.weightUnit).toBe("lbs");
    expect(updatedToLbs.selectedEquipment).toEqual(["kettlebells", "pull_up_bar"]);
  });

  it("updates selectedEquipment via setSelectedEquipmentPreference, supports empty selection, deduplicates, and preserves weightUnit", async () => {
    await setWeightUnitPreference("kg");

    const updated = await setSelectedEquipmentPreference([
      "barbell",
      "squat_rack",
      "barbell",
    ]);
    expect(updated).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["barbell", "squat_rack"],
    });

    const cleared = await setSelectedEquipmentPreference([]);
    expect(cleared).toEqual({
      weightUnit: "kg",
      selectedEquipment: [],
    });
    expect((await getUserPreferences()).selectedEquipment).toEqual([]);
  });

  it("defaults selectedEquipment and cleanly ignores legacy workoutLayout field for upgrading users", async () => {
    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({ weightUnit: "kg", workoutLayout: "expanded" })
    );

    const loaded = await getUserPreferences();
    expect(loaded).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["bodyweight", "dumbbells"],
    });
    expect("workoutLayout" in loaded).toBe(false);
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

  it("persists and reloads bodyFatSex and heightCm while preserving other preferences", async () => {
    await setWeightUnitPreference("kg");
    const withSex = await setBodyFatSexPreference("female");
    expect(withSex.bodyFatSex).toBe("female");
    expect(withSex.weightUnit).toBe("kg");

    const withHeight = await setHeightCmPreference(168.5);
    expect(withHeight.bodyFatSex).toBe("female");
    expect(withHeight.heightCm).toBe(168.5);

    const updatedBoth = await setBodyFatProfilePreference({
      bodyFatSex: "male",
      heightCm: 177.8,
    });
    expect(updatedBoth.bodyFatSex).toBe("male");
    expect(updatedBoth.heightCm).toBe(177.8);
    expect(updatedBoth.weightUnit).toBe("kg");

    const reloaded = await getUserPreferences();
    expect(reloaded.bodyFatSex).toBe("male");
    expect(reloaded.heightCm).toBe(177.8);
  });

  it("ignores invalid bodyFatSex and non-positive heightCm values on load", async () => {
    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({
        weightUnit: "lbs",
        selectedEquipment: ["bodyweight"],
        bodyFatSex: "other",
        heightCm: -5,
      })
    );

    const loaded = await getUserPreferences();
    expect(loaded.bodyFatSex).toBeUndefined();
    expect(loaded.heightCm).toBeUndefined();
  });

  it("handles AsyncStorage write failures gracefully without crashing", async () => {
    const setItemSpy = jest
      .spyOn(AsyncStorage, "setItem")
      .mockRejectedValueOnce(new Error("Disk full"));

    const result = await saveUserPreferences({
      weightUnit: "kg",
      selectedEquipment: ["dumbbells"],
    });
    expect(result).toEqual({
      weightUnit: "kg",
      selectedEquipment: ["dumbbells"],
    });
    expect(setItemSpy).toHaveBeenCalled();

    setItemSpy.mockRestore();
  });

});
