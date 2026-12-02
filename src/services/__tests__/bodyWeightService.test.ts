import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BODY_WEIGHT_LOGS_STORAGE_KEY,
  addBodyWeightLog,
  deleteBodyWeightLog,
  formatLocalDateKey,
  getBodyWeightLogs,
  isValidDateKey,
  parseDateKeyToTimestamp,
  updateBodyWeightLog,
} from "../bodyWeightService";

describe("bodyWeightService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it("formats and validates YYYY-MM-DD local date keys", () => {
    const date = new Date(2026, 2, 5, 14, 30, 0); // March 5, 2026
    expect(formatLocalDateKey(date)).toBe("2026-03-05");
    expect(isValidDateKey("2026-03-05")).toBe(true);
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("03-05-2026")).toBe(false);
    expect(isValidDateKey("invalid")).toBe(false);

    const ts = parseDateKeyToTimestamp("2026-03-05");
    const roundTrip = new Date(ts);
    expect(roundTrip.getFullYear()).toBe(2026);
    expect(roundTrip.getMonth()).toBe(2);
    expect(roundTrip.getDate()).toBe(5);
  });

  it("returns an empty array when no body weight logs exist or storage is corrupted", async () => {
    expect(await getBodyWeightLogs()).toEqual([]);

    await AsyncStorage.setItem(BODY_WEIGHT_LOGS_STORAGE_KEY, "{not-valid-json");
    expect(await getBodyWeightLogs()).toEqual([]);

    await AsyncStorage.setItem(
      BODY_WEIGHT_LOGS_STORAGE_KEY,
      JSON.stringify({ not: "an-array" })
    );
    expect(await getBodyWeightLogs()).toEqual([]);
  });

  it("creates, sorts chronologically, updates, and deletes body weight logs in canonical lbs", async () => {
    const newer = await addBodyWeightLog({
      date: "2026-03-10",
      weightLbs: 180.5,
    });
    const older = await addBodyWeightLog({
      date: "2026-03-01",
      weightLbs: 182.25,
    });

    const loaded = await getBodyWeightLogs();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].id).toBe(older.id);
    expect(loaded[0].weightLbs).toBe(182.25);
    expect(loaded[1].id).toBe(newer.id);
    expect(loaded[1].weightLbs).toBe(180.5);

    const updated = await updateBodyWeightLog(older.id, {
      date: "2026-03-15",
      weightLbs: 179.0,
    });
    expect(updated).toBeDefined();
    expect(updated?.date).toBe("2026-03-15");
    expect(updated?.weightLbs).toBe(179);

    const afterUpdate = await getBodyWeightLogs();
    expect(afterUpdate.map((entry) => entry.date)).toEqual([
      "2026-03-10",
      "2026-03-15",
    ]);

    const afterDelete = await deleteBodyWeightLog(newer.id);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe(older.id);

    const persisted = await getBodyWeightLogs();
    expect(persisted).toHaveLength(1);
    expect(persisted[0].id).toBe(older.id);
  });

  it("rejects non-positive weights or invalid date keys on create and returns undefined for unknown id on update", async () => {
    await expect(
      addBodyWeightLog({ date: "2026-03-01", weightLbs: 0 })
    ).rejects.toThrow();
    await expect(
      addBodyWeightLog({ date: "2026-03-01", weightLbs: -10 })
    ).rejects.toThrow();
    await expect(
      addBodyWeightLog({ date: "2026-99-99", weightLbs: 175 })
    ).rejects.toThrow();

    const missing = await updateBodyWeightLog("nonexistent", { weightLbs: 170 });
    expect(missing).toBeUndefined();
  });
});
