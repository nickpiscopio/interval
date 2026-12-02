import {
  EXERCISE_CATALOG,
  BODY_PART_CATALOG,
  EQUIPMENT_CATALOG,
  getLocalizedExercise,
  getLocalizedExerciseCatalog,
  getLocalizedCategoryName,
  getLocalizedBodyPartName,
  getLocalizedEquipmentName,
  getExerciseEquipment,
  getExerciseType,
} from "../exerciseCatalog";
import { EquipmentType } from "../../model/Exercise";

describe("exerciseCatalog", () => {
  it("contains all categories including corrective / physical therapy", () => {
    const categories = new Set(EXERCISE_CATALOG.map((ex) => ex.category));
    expect(categories.has("corrective")).toBe(true);
    expect(categories.has("cardio")).toBe(true);
    expect(categories.has("upper")).toBe(true);
    expect(categories.has("lower")).toBe(true);
    expect(categories.has("abs")).toBe(true);
  });

  it("contains valid friendly body part definitions in BODY_PART_CATALOG", () => {
    expect(BODY_PART_CATALOG.length).toBeGreaterThanOrEqual(10);
    const ids = BODY_PART_CATALOG.map((b) => b.id);
    expect(ids).toContain("ankle_feet");
    expect(ids).toContain("knees");
    expect(ids).toContain("pelvic_floor");
    expect(ids).toContain("lower_back");
    expect(ids).toContain("upper_back_shoulders");
    expect(ids).toContain("neck");
    expect(ids).toContain("wrists_hands");
    expect(ids).toContain("elbows_forearms");
    expect(ids).toContain("hips_glutes");
    for (const bp of BODY_PART_CATALOG) {
      expect(bp.id).toBeTruthy();
      expect(bp.name).toBeTruthy();
      expect("iconName" in bp).toBe(false);
    }
  });

  it("localizes body part names and category names", () => {
    expect(getLocalizedBodyPartName("ankle_feet")).toBe("Ankle & Feet");
    expect(getLocalizedBodyPartName("lower_back")).toBe("Lower Back");
    expect(getLocalizedCategoryName("corrective")).toBe("Physical Therapy");
    expect(getLocalizedCategoryName("cardio")).toBe("Cardio");
  });

  it("returns localized exercise with description and instructions", () => {
    const firstEx = EXERCISE_CATALOG[0];
    const localized = getLocalizedExercise(firstEx);
    expect(localized.name).toBeTruthy();
    expect(localized.description).toBeTruthy();
    expect(localized.instructions.length).toBeGreaterThan(0);
  });

  it("returns full localized catalog", () => {
    const catalog = getLocalizedExerciseCatalog();
    expect(catalog.length).toBe(EXERCISE_CATALOG.length);
  });

  it("defines all 10 supported equipment types in EQUIPMENT_CATALOG with localized names", () => {
    const expectedEquipment: EquipmentType[] = [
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
    ];
    const catalogIds = EQUIPMENT_CATALOG.map((item) => item.id);
    expect(catalogIds).toHaveLength(expectedEquipment.length);
    for (const eq of expectedEquipment) {
      expect(catalogIds).toContain(eq);
      expect(getLocalizedEquipmentName(eq)).toBeTruthy();
      expect(getLocalizedEquipmentName(eq)).not.toBe(eq);
    }
    expect(getLocalizedEquipmentName("dumbbells")).toBe("Dumbbells");
    expect(getLocalizedEquipmentName("cable_machine")).toBe("Cable Machine");
    expect(getLocalizedEquipmentName("pull_up_bar")).toBe("Pull-Up Bar");
  });

  it("includes curated equipment-based strength exercises covering all equipment types and major muscle groups with unique IDs", () => {
    const ids = EXERCISE_CATALOG.map((ex) => ex.id);
    expect(new Set(ids).size).toBe(ids.length);

    const strengthExercises = EXERCISE_CATALOG.filter(
      (ex) => ex.exerciseType === "strength"
    );
    expect(strengthExercises.length).toBeGreaterThanOrEqual(25);

    const coveredEquipment = new Set<EquipmentType>();
    const coveredBodyParts = new Set<string>();
    for (const ex of strengthExercises) {
      expect(ex.equipment && ex.equipment.length > 0).toBe(true);
      expect(ex.instructions.length).toBeGreaterThanOrEqual(3);
      expect(ex.description).toBeTruthy();
      ex.equipment?.forEach((eq) => coveredEquipment.add(eq));
      ex.bodyParts?.forEach((bp) => coveredBodyParts.add(bp));
    }

    for (const eq of EQUIPMENT_CATALOG.map((item) => item.id)) {
      expect(coveredEquipment.has(eq)).toBe(true);
    }

    expect(coveredBodyParts.has("chest")).toBe(true);
    expect(coveredBodyParts.has("upper_back_shoulders")).toBe(true);
    expect(coveredBodyParts.has("arms")).toBe(true);
    expect(coveredBodyParts.has("hips_glutes")).toBe(true);
    expect(coveredBodyParts.has("knees")).toBe(true);
    expect(coveredBodyParts.has("lower_back")).toBe(true);
    expect(coveredBodyParts.has("abs_core")).toBe(true);
    expect(coveredBodyParts.has("ankle_feet")).toBe(true);
  });

  it("preserves backward compatibility for existing bodyweight and corrective exercises", () => {
    const correctiveEx = EXERCISE_CATALOG.find((ex) => ex.id === "tibialis_raises");
    const bodyweightEx = EXERCISE_CATALOG.find((ex) => ex.id === "push_ups");
    const strengthEx = EXERCISE_CATALOG.find((ex) => ex.id === "barbell_bench_press");

    expect(correctiveEx).toBeDefined();
    expect(bodyweightEx).toBeDefined();
    expect(strengthEx).toBeDefined();

    expect(getExerciseEquipment(correctiveEx!)).toEqual(["bodyweight"]);
    expect(getExerciseType(correctiveEx!)).toBe("corrective");

    expect(getExerciseEquipment(bodyweightEx!)).toEqual(["bodyweight"]);
    expect(getExerciseType(bodyweightEx!)).toBe("bodyweight");

    expect(getExerciseEquipment(strengthEx!)).toEqual(["barbell", "bench"]);
    expect(getExerciseType(strengthEx!)).toBe("strength");
  });
});
