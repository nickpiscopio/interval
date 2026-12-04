import { BADGE_CATALOG, getLocalizedBadge, getLocalizedBadges } from "../badges";
import Colors from "../Colors";

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("badges Constants", () => {
  it("contains all unique badge definitions and required categories", () => {
    expect(BADGE_CATALOG.length).toBeGreaterThanOrEqual(20);
    const ids = new Set(BADGE_CATALOG.map((b) => b.id));
    expect(ids.size).toBe(BADGE_CATALOG.length);

    const categories = new Set(BADGE_CATALOG.map((b) => b.category));
    expect(categories.has("discovery")).toBe(true);
    expect(categories.has("corrective")).toBe(true);
    expect(categories.has("streak")).toBe(true);
    expect(categories.has("sharing")).toBe(true);
    expect(categories.has("variety")).toBe(true);
    expect(categories.has("lifting")).toBe(true);
    expect(categories.has("comeback")).toBe(true);
    expect(categories.has("routine")).toBe(true);
  });

  it("contains all 9 Routine badges (Routine Architect, Full Circle, Same-Routine Mastery 5/10/25/50, Routine Consistency 2/4/8)", () => {
    const expectedRoutine = [
      { id: "routine_architect", tier: "bronze", shape: "octagon" },
      { id: "routine_full_circle", tier: "bronze", shape: "octagon" },
      { id: "routine_mastery_5", tier: "bronze", shape: "octagon", tierLabel: "5" },
      { id: "routine_mastery_10", tier: "silver", shape: "octagon", tierLabel: "10" },
      { id: "routine_mastery_25", tier: "gold", shape: "octagon", tierLabel: "25" },
      { id: "routine_mastery_50", tier: "mythic", shape: "octagon", tierLabel: "50" },
      { id: "routine_consistency_2", tier: "bronze", shape: "octagon", tierLabel: "2W" },
      { id: "routine_consistency_4", tier: "silver", shape: "octagon", tierLabel: "4W" },
      { id: "routine_consistency_8", tier: "gold", shape: "octagon", tierLabel: "8W" },
    ];

    const routineBadges = BADGE_CATALOG.filter((b) => b.category === "routine");
    expect(routineBadges).toHaveLength(9);

    for (const expected of expectedRoutine) {
      const badge = BADGE_CATALOG.find((b) => b.id === expected.id);
      expect(badge).toBeDefined();
      expect(badge?.category).toBe("routine");
      expect(badge?.medalTier).toBe(expected.tier);
      expect(badge?.medalShape).toBe(expected.shape);
      expect(badge?.emblem).toBeTruthy();
      expect(badge?.tagline).toBeTruthy();
      expect(badge?.description).toBeTruthy();
      if (expected.tierLabel) {
        expect(badge?.tierLabel).toBe(expected.tierLabel);
      }
    }
  });

  it("contains Lifting Sessions Completed (1, 10, 50, 100) and Comeback Deload Recovery (1, 3, 5, 10) Bronze/Silver/Gold/Mythic ladders", () => {
    const expectedLifting = [
      { id: "lifting_1", tier: "bronze", shape: "hexagon" },
      { id: "lifting_10", tier: "silver", shape: "hexagon" },
      { id: "lifting_50", tier: "gold", shape: "hexagon" },
      { id: "lifting_100", tier: "mythic", shape: "hexagon" },
    ];
    const expectedComeback = [
      { id: "comeback_1", tier: "bronze", shape: "crest" },
      { id: "comeback_3", tier: "silver", shape: "crest" },
      { id: "comeback_5", tier: "gold", shape: "crest" },
      { id: "comeback_10", tier: "mythic", shape: "crest" },
    ];

    const liftingBadges = BADGE_CATALOG.filter((b) => b.category === "lifting");
    expect(liftingBadges).toHaveLength(4);
    for (const expected of expectedLifting) {
      const badge = BADGE_CATALOG.find((b) => b.id === expected.id);
      expect(badge).toBeDefined();
      expect(badge?.category).toBe("lifting");
      expect(badge?.medalTier).toBe(expected.tier);
      expect(badge?.medalShape).toBe(expected.shape);
      expect(badge?.tierLabel).toBeTruthy();
      expect(badge?.emblem).toBeTruthy();
    }

    const comebackBadges = BADGE_CATALOG.filter((b) => b.category === "comeback");
    expect(comebackBadges).toHaveLength(4);
    for (const expected of expectedComeback) {
      const badge = BADGE_CATALOG.find((b) => b.id === expected.id);
      expect(badge).toBeDefined();
      expect(badge?.category).toBe("comeback");
      expect(badge?.medalTier).toBe(expected.tier);
      expect(badge?.medalShape).toBe(expected.shape);
      expect(badge?.tierLabel).toBeTruthy();
      expect(badge?.emblem).toBeTruthy();
    }
  });

  it("contains timer variety badges with distinct metadata and 'different timers' descriptions", () => {
    const expectedVarietyBadges = [
      { id: "variety_5", name: "Routine Sampler", emoji: "🎲", count: "5" },
      { id: "variety_10", name: "Workout Chameleon", emoji: "🦎", count: "10" },
      { id: "variety_25", name: "Timer Connoisseur", emoji: "🎭", count: "25" },
      { id: "variety_50", name: "Master of Variety", emoji: "💎", count: "50" },
    ];

    const varietyBadges = BADGE_CATALOG.filter((b) => b.category === "variety");
    expect(varietyBadges).toHaveLength(expectedVarietyBadges.length);

    const iconNames = new Set(varietyBadges.map((b) => b.iconName));
    expect(iconNames.size).toBe(expectedVarietyBadges.length);

    for (const expected of expectedVarietyBadges) {
      const badge = BADGE_CATALOG.find((b) => b.id === expected.id);
      expect(badge).toBeDefined();
      expect(badge?.category).toBe("variety");
      expect(badge?.name).toBe(expected.name);
      expect(badge?.emoji).toBe(expected.emoji);
      expect(badge?.tagline).toBeTruthy();
      expect(badge?.description).toContain(`${expected.count} different timers`);
      expect(badge?.gradientColors).toHaveLength(2);
    }
  });

  it("contains discovery and corrective badges", () => {
    const ids = BADGE_CATALOG.map((b) => b.id);
    expect(ids).toContain("curious_explorer");
    expect(ids).toContain("anatomical_master");
    expect(ids).toContain("movement_scholar");
    expect(ids).toContain("rehab_rookie");
    expect(ids).toContain("bulletproof_joints");
    expect(ids).toContain("posture_perfectionist");
    expect(ids).toContain("iron_alignment");
    expect(ids).toContain("two_a_day_streak_2");
    expect(ids).toContain("two_a_day_streak_3");
    expect(ids).toContain("three_a_day_streak_2");
    expect(ids).toContain("three_a_day_streak_3");

    const twoStreak2 = BADGE_CATALOG.find((b) => b.id === "two_a_day_streak_2");
    const twoStreak3 = BADGE_CATALOG.find((b) => b.id === "two_a_day_streak_3");
    expect(twoStreak2?.description).toContain("2 workouts spaced at least 1 hour apart");
    expect(twoStreak2?.description).not.toContain("2+");
    expect(twoStreak3?.description).toContain("2 workouts spaced at least 1 hour apart");
    expect(twoStreak3?.description).not.toContain("2+");
  });

  it("retrieves localized badge with description and tagline", () => {
    const rawBadge = BADGE_CATALOG[0];
    const localized = getLocalizedBadge(rawBadge);
    expect(localized.id).toBe(rawBadge.id);
    expect(localized.name).toBeTruthy();
    expect(localized.description).toBeTruthy();
    expect(localized.tagline).toBeTruthy();

    const allLocalized = getLocalizedBadges();
    expect(allLocalized.length).toBe(BADGE_CATALOG.length);
  });

  it("maps all 66 badges to valid category silhouettes, metallic tiers, and unique custom emblems", () => {
    expect(BADGE_CATALOG).toHaveLength(66);

    const expectedShapeByCategory: Record<string, string> = {
      streak: "shield",
      volume: "hexagon",
      variety: "diamond",
      feat: "starburst",
      timing: "starburst",
      sharing: "pentagon",
      discovery: "octagon",
      corrective: "crest",
      lifting: "hexagon",
      comeback: "crest",
      routine: "octagon",
    };

    const validTiers = new Set(["bronze", "silver", "gold", "mythic"]);
    const seenShapes = new Set<string>();
    const seenTiers = new Set<string>();
    const seenEmblems = new Set<string>();

    for (const badge of BADGE_CATALOG) {
      expect(badge.medalShape).toBe(expectedShapeByCategory[badge.category]);
      expect(validTiers.has(badge.medalTier)).toBe(true);
      expect(badge.emblem).toBeTruthy();

      seenShapes.add(badge.medalShape);
      seenTiers.add(badge.medalTier);
      seenEmblems.add(badge.emblem);
    }

    // All 7 shapes and all 4 tiers are represented across the catalog
    expect(seenShapes.size).toBe(7);
    expect(seenTiers.size).toBe(4);
    expect(seenEmblems.size).toBe(66);
  });

  it("uses lightened, on-brand gradient palettes anchored to Interval primary blue and accent green with no overly dark end-stops", () => {
    let usesPrimaryBlue = false;
    let usesAccentGreen = false;

    for (const badge of BADGE_CATALOG) {
      const [start, end] = badge.gradientColors;
      expect(start).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(end).toMatch(/^#[0-9A-Fa-f]{6}$/);

      // Eliminate overly dark/muddy end-stops across all 49 badges
      expect(hexLuminance(start)).toBeGreaterThanOrEqual(0.38);
      expect(hexLuminance(end)).toBeGreaterThanOrEqual(0.38);

      if (start === Colors.primary || end === Colors.primary) {
        usesPrimaryBlue = true;
      }
      if (start === Colors.accent || end === Colors.accent) {
        usesAccentGreen = true;
      }
    }

    expect(usesPrimaryBlue).toBe(true);
    expect(usesAccentGreen).toBe(true);
  });
});
