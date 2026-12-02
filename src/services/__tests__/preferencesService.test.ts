import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DEFAULT_USER_PREFERENCES,
  USER_PREFERENCES_KEY,
  getUserPreferences,
  saveUserPreferences,
  setWeightUnitPreference,
} from "../preferencesService";

describe("preferencesService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("returns default preferences (weightUnit: 'lbs') when storage is absent", async () => {
    const prefs = await getUserPreferences();
    expect(prefs).toEqual(DEFAULT_USER_PREFERENCES);
    expect(prefs.weightUnit).toBe("lbs");
  });

  it("persists and reloads weightUnit preference cleanly", async () => {
    await saveUserPreferences({ weightUnit: "kg" });

    const raw = await AsyncStorage.getItem(USER_PREFERENCES_KEY);
    expect(raw).toBe(JSON.stringify({ weightUnit: "kg" }));

    const loaded = await getUserPreferences();
    expect(loaded).toEqual({ weightUnit: "kg" });
  });

  it("updates weightUnit via setWeightUnitPreference and supports toggling back to lbs", async () => {
    const updatedToKg = await setWeightUnitPreference("kg");
    expect(updatedToKg.weightUnit).toBe("kg");
    expect((await getUserPreferences()).weightUnit).toBe("kg");

    const updatedToLbs = await setWeightUnitPreference("lbs");
    expect(updatedToLbs.weightUnit).toBe("lbs");
    expect((await getUserPreferences()).weightUnit).toBe("lbs");
  });

  it("falls back to default 'lbs' when stored JSON is corrupted or contains an invalid unit", async () => {
    await AsyncStorage.setItem(USER_PREFERENCES_KEY, "{not-valid-json");
    expect(await getUserPreferences()).toEqual({ weightUnit: "lbs" });

    await AsyncStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify({ weightUnit: "stone" })
    );
    expect(await getUserPreferences()).toEqual({ weightUnit: "lbs" });

    await AsyncStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify({}));
    expect(await getUserPreferences()).toEqual({ weightUnit: "lbs" });
  });

  it("handles AsyncStorage write failures gracefully without crashing", async () => {
    const setItemSpy = jest
      .spyOn(AsyncStorage, "setItem")
      .mockRejectedValueOnce(new Error("Disk full"));

    const result = await saveUserPreferences({ weightUnit: "kg" });
    expect(result).toEqual({ weightUnit: "kg" });
    expect(setItemSpy).toHaveBeenCalled();

    setItemSpy.mockRestore();
  });
});
