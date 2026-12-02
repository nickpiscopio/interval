import {
  KG_PER_LB,
  PLATE_INCREMENT_KG,
  PLATE_INCREMENT_LBS,
  applyPercentageAndRoundDownLbs,
  formatWeight,
  formatWeightValue,
  fromCanonicalLbs,
  getPlateIncrement,
  kgToLbs,
  lbsToKg,
  roundDownToPlateIncrement,
  toCanonicalLbs,
} from "../weightUnits";

describe("weightUnits", () => {
  describe("lbs <-> kg conversion", () => {
    it("converts lbs to kg and back deterministically using exact international pound definition", () => {
      expect(KG_PER_LB).toBe(0.45359237);
      expect(lbsToKg(0)).toBe(0);
      expect(kgToLbs(0)).toBe(0);
      expect(lbsToKg(100)).toBeCloseTo(45.359237, 6);
      expect(kgToLbs(45.359237)).toBeCloseTo(100, 6);
      expect(kgToLbs(lbsToKg(135))).toBeCloseTo(135, 10);
      expect(lbsToKg(kgToLbs(60))).toBeCloseTo(60, 10);
    });

    it("maps canonical lbs to and from active display unit", () => {
      expect(fromCanonicalLbs(135, "lbs")).toBe(135);
      expect(fromCanonicalLbs(100, "kg")).toBeCloseTo(45.359237, 6);

      expect(toCanonicalLbs(135, "lbs")).toBe(135);
      expect(toCanonicalLbs(60, "kg")).toBeCloseTo(132.277357, 5);
    });
  });

  describe("plate-increment floor rounding", () => {
    it("returns the correct plate increment per unit", () => {
      expect(PLATE_INCREMENT_LBS).toBe(5);
      expect(PLATE_INCREMENT_KG).toBe(2.5);
      expect(getPlateIncrement("lbs")).toBe(5);
      expect(getPlateIncrement("kg")).toBe(2.5);
    });

    it("rounds down to the nearest 5 lbs and clamps at >= 0", () => {
      expect(roundDownToPlateIncrement(135, "lbs")).toBe(135);
      expect(roundDownToPlateIncrement(121.5, "lbs")).toBe(120);
      expect(roundDownToPlateIncrement(124.99, "lbs")).toBe(120);
      expect(roundDownToPlateIncrement(4.9, "lbs")).toBe(0);
      expect(roundDownToPlateIncrement(0, "lbs")).toBe(0);
      expect(roundDownToPlateIncrement(-15, "lbs")).toBe(0);
      expect(roundDownToPlateIncrement(Number.NaN, "lbs")).toBe(0);
    });

    it("rounds down to the nearest 2.5 kg and clamps at >= 0 without IEEE 754 under-flooring", () => {
      expect(roundDownToPlateIncrement(62.5, "kg")).toBe(62.5);
      expect(roundDownToPlateIncrement(64.9, "kg")).toBe(62.5);
      expect(roundDownToPlateIncrement(62.4, "kg")).toBe(60);
      expect(roundDownToPlateIncrement(2.5, "kg")).toBe(2.5);
      expect(roundDownToPlateIncrement(2.49, "kg")).toBe(0);
      expect(roundDownToPlateIncrement(-5, "kg")).toBe(0);
      // Floating-point drift near exact multiple of 2.5 (e.g., 44.99999999999999)
      expect(roundDownToPlateIncrement(44.99999999999999, "kg")).toBe(45);
    });

    it("applies percentage multiplier in active display unit, floors to plate increment, and returns canonical lbs", () => {
      // 135 lbs with 10% deload (0.9x) -> 121.5 lbs -> floor to 120 lbs
      expect(applyPercentageAndRoundDownLbs(135, 0.9, "lbs")).toBe(120);
      // 100 lbs with 15% deload (0.85x) -> 85 lbs -> exact 85 lbs
      expect(applyPercentageAndRoundDownLbs(100, 0.85, "lbs")).toBe(85);
      // 60 kg (stored as canonical lbs) with 15% deload -> 51 kg -> floor to 50 kg -> canonical lbs
      const sixtyKgInLbs = kgToLbs(60);
      const deloadedLbs = applyPercentageAndRoundDownLbs(sixtyKgInLbs, 0.85, "kg");
      expect(lbsToKg(deloadedLbs)).toBeCloseTo(50, 6);
      // 50 kg with 10% deload -> exact 45 kg -> must not under-floor to 42.5 kg
      const fiftyKgInLbs = kgToLbs(50);
      const deloaded50Lbs = applyPercentageAndRoundDownLbs(fiftyKgInLbs, 0.9, "kg");
      expect(lbsToKg(deloaded50Lbs)).toBeCloseTo(45, 6);
      // Negative or zero inputs clamp to 0
      expect(applyPercentageAndRoundDownLbs(0, 0.9, "lbs")).toBe(0);
      expect(applyPercentageAndRoundDownLbs(-20, 0.9, "lbs")).toBe(0);
      expect(applyPercentageAndRoundDownLbs(100, 0, "kg")).toBe(0);
    });
  });

  describe("display formatting", () => {
    it("formats weight values cleanly without trailing .0", () => {
      expect(formatWeightValue(135, "lbs")).toBe("135");
      expect(formatWeightValue(135.5, "lbs")).toBe("135.5");
      expect(formatWeightValue(0, "lbs")).toBe("0");
      expect(formatWeightValue(-0, "lbs")).toBe("0");
      expect(formatWeightValue(kgToLbs(62.5), "kg")).toBe("62.5");
      expect(formatWeightValue(kgToLbs(60), "kg")).toBe("60");
      expect(formatWeightValue(100, "kg", 2)).toBe("45.36");
    });

    it("formats weight with unit suffix", () => {
      expect(formatWeight(135, "lbs")).toBe("135 lbs");
      expect(formatWeight(kgToLbs(62.5), "kg")).toBe("62.5 kg");
    });
  });
});
