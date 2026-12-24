import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BODY_FAT_LOGS_STORAGE_KEY,
  addBodyFatLog,
  calculateNavyBodyFat,
  cmToFeetAndInches,
  cmToInches,
  deleteBodyFatLog,
  feetAndInchesToCm,
  formatBodyFatPercent,
  formatHeightDisplay,
  formatMeasurementValue,
  getBodyFatLogs,
  inchesToCm,
  updateBodyFatLog,
} from "../bodyFatService";

describe("bodyFatService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  describe("calculateNavyBodyFat", () => {
    it("calculates U.S. Navy body fat percentage accurately for male inputs", () => {
      const result = calculateNavyBodyFat({
        sex: "male",
        heightCm: 178,
        neckCm: 38,
        waistCm: 85,
      });

      expect(result).toEqual({ ok: true, bodyFatPercent: 16.4 });
    });

    it("calculates U.S. Navy body fat percentage accurately for female inputs", () => {
      const result = calculateNavyBodyFat({
        sex: "female",
        heightCm: 165,
        neckCm: 33,
        waistCm: 72,
        hipCm: 96,
      });

      expect(result).toEqual({ ok: true, bodyFatPercent: 25.9 });
    });

    it("rejects non-positive height, neck, waist, and missing/non-positive hip for female", () => {
      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 0,
          neckCm: 38,
          waistCm: 85,
        })
      ).toEqual({ ok: false, error: "invalid_height" });

      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 178,
          neckCm: -1,
          waistCm: 85,
        })
      ).toEqual({ ok: false, error: "invalid_neck" });

      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 178,
          neckCm: 38,
          waistCm: 0,
        })
      ).toEqual({ ok: false, error: "invalid_waist" });

      expect(
        calculateNavyBodyFat({
          sex: "female",
          heightCm: 165,
          neckCm: 33,
          waistCm: 72,
        })
      ).toEqual({ ok: false, error: "invalid_hip" });

      expect(
        calculateNavyBodyFat({
          sex: "female",
          heightCm: 165,
          neckCm: 33,
          waistCm: 72,
          hipCm: 0,
        })
      ).toEqual({ ok: false, error: "invalid_hip" });
    });

    it("enforces geometric constraints (waist > neck for male, waist + hip > neck for female)", () => {
      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 178,
          neckCm: 40,
          waistCm: 40,
        })
      ).toEqual({ ok: false, error: "waist_must_exceed_neck" });

      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 178,
          neckCm: 42,
          waistCm: 40,
        })
      ).toEqual({ ok: false, error: "waist_must_exceed_neck" });

      expect(
        calculateNavyBodyFat({
          sex: "female",
          heightCm: 165,
          neckCm: 90,
          waistCm: 40,
          hipCm: 50,
        })
      ).toEqual({ ok: false, error: "waist_hip_must_exceed_neck" });
    });

    it("rejects unrealistic inputs that yield non-positive or extreme body fat percentages", () => {
      // Very small waist-neck difference yields negative BF%
      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 200,
          neckCm: 38,
          waistCm: 42,
        })
      ).toEqual({ ok: false, error: "out_of_range" });

      // Extreme waist yields > 75% BF%
      expect(
        calculateNavyBodyFat({
          sex: "male",
          heightCm: 150,
          neckCm: 25,
          waistCm: 300,
        })
      ).toEqual({ ok: false, error: "out_of_range" });
    });
  });

  describe("unit conversion and formatting helpers", () => {
    it("converts inches and feet+inches cleanly to/from canonical cm", () => {
      expect(inchesToCm(34)).toBeCloseTo(86.36, 2);
      expect(cmToInches(86.36)).toBeCloseTo(34, 2);
      expect(feetAndInchesToCm(5, 10)).toBeCloseTo(177.8, 2);
      expect(cmToFeetAndInches(177.8)).toEqual({ feet: 5, inches: 10 });
      // Edge case: 182.88 cm = 72 in = 6'0"
      expect(cmToFeetAndInches(182.88)).toEqual({ feet: 6, inches: 0 });
    });

    it("formats measurements, height, and body fat percentage according to weight unit", () => {
      expect(formatMeasurementValue(86.36, "lbs", 1)).toBe("34");
      expect(formatMeasurementValue(86.36, "kg", 1)).toBe("86.4");
      expect(formatHeightDisplay(177.8, "lbs")).toBe("5'10\"");
      expect(formatHeightDisplay(178, "kg")).toBe("178 cm");
      expect(formatBodyFatPercent(16.4)).toBe("16.4%");
      expect(formatBodyFatPercent(16)).toBe("16.0%");
    });
  });

  describe("CRUD persistence", () => {
    it("adds, sorts chronologically, updates, and deletes body fat logs", async () => {
      const later = await addBodyFatLog({
        date: "2026-04-15",
        sex: "male",
        heightCm: 178,
        neckCm: 38,
        waistCm: 84,
      });
      const earlier = await addBodyFatLog({
        date: "2026-04-01",
        sex: "male",
        heightCm: 178,
        neckCm: 38,
        waistCm: 86,
      });

      const logs = await getBodyFatLogs();
      expect(logs).toHaveLength(2);
      expect(logs[0].id).toBe(earlier.id);
      expect(logs[1].id).toBe(later.id);
      expect(logs[0].bodyFatPercent).toBeGreaterThan(logs[1].bodyFatPercent);

      const updated = await updateBodyFatLog(earlier.id, {
        date: "2026-04-20",
        waistCm: 82,
      });
      expect(updated?.date).toBe("2026-04-20");
      expect(updated?.waistCm).toBe(82);

      const afterUpdate = await getBodyFatLogs();
      expect(afterUpdate[0].id).toBe(later.id);
      expect(afterUpdate[1].id).toBe(earlier.id);

      const remaining = await deleteBodyFatLog(later.id);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe(earlier.id);
    });

    it("throws when adding or updating with invalid date or invalid measurements", async () => {
      await expect(
        addBodyFatLog({
          date: "not-a-date",
          sex: "male",
          heightCm: 178,
          neckCm: 38,
          waistCm: 85,
        })
      ).rejects.toThrow();

      await expect(
        addBodyFatLog({
          date: "2026-04-01",
          sex: "male",
          heightCm: 178,
          neckCm: 45,
          waistCm: 40,
        })
      ).rejects.toThrow();
    });

    it("gracefully handles empty or malformed storage", async () => {
      expect(await getBodyFatLogs()).toEqual([]);

      await AsyncStorage.setItem(BODY_FAT_LOGS_STORAGE_KEY, "{bad-json");
      expect(await getBodyFatLogs()).toEqual([]);

      await AsyncStorage.setItem(
        BODY_FAT_LOGS_STORAGE_KEY,
        JSON.stringify([
          { id: "bad-1", date: "2026-04-01" },
          {
            id: "good-1",
            date: "2026-04-02",
            timestamp: 1775131200000,
            sex: "female",
            heightCm: 165,
            neckCm: 33,
            waistCm: 72,
            hipCm: 96,
            bodyFatPercent: 25.9,
          },
        ])
      );
      const loaded = await getBodyFatLogs();
      expect(loaded).toHaveLength(1);
      expect(loaded[0].id).toBe("good-1");
    });
  });
});
