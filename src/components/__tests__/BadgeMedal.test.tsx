import React from "react";
import { render } from "@testing-library/react-native";
import { LinearGradient, Path, Stop } from "react-native-svg";
import BadgeMedal, { hasCustomEmblem } from "../BadgeMedal";
import { BADGE_CATALOG } from "../../constants/badges";
import { Badge, BadgeTier } from "../../model/Badge";

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("BadgeMedal", () => {
  it("renders all 57 badges in unlocked state with custom vector emblems, shapes, and no raw emojis", () => {
    expect(BADGE_CATALOG).toHaveLength(57);

    for (const badge of BADGE_CATALOG) {
      expect(hasCustomEmblem(badge.emblem)).toBe(true);

      const { getByTestId, queryByTestId, queryByText } = render(
        <BadgeMedal badge={badge} size={64} locked={false} />
      );

      const root = getByTestId(`badge-medal-${badge.id}`);
      expect(root.props.accessibilityLabel).toBe(badge.name);
      expect(getByTestId(`badge-medal-shape-${badge.medalShape}`)).toBeTruthy();
      expect(getByTestId(`badge-medal-emblem-${badge.emblem}`)).toBeTruthy();
      expect(queryByTestId(`badge-medal-lock-${badge.id}`)).toBeNull();

      // Raw OS emoji must not be rendered inside the SVG medal
      expect(queryByText(badge.emoji)).toBeNull();

      if (badge.tierLabel) {
        expect(getByTestId(`badge-medal-tier-${badge.id}`)).toBeTruthy();
      } else {
        expect(queryByTestId(`badge-medal-tier-${badge.id}`)).toBeNull();
      }
    }
  });

  it("renders locked state in the badge's authentic silhouette with a recessed vector padlock and hides tier pill", () => {
    const sampleBadges = [
      BADGE_CATALOG.find((b) => b.id === "first_step_hero")!, // shield + tierLabel
      BADGE_CATALOG.find((b) => b.id === "ten_minute_tornado")!, // hexagon
      BADGE_CATALOG.find((b) => b.id === "variety_50")!, // diamond + mythic
      BADGE_CATALOG.find((b) => b.id === "night_owl")!, // starburst
      BADGE_CATALOG.find((b) => b.id === "galactic_ambassador")!, // pentagon
      BADGE_CATALOG.find((b) => b.id === "anatomical_master")!, // octagon
      BADGE_CATALOG.find((b) => b.id === "rehab_rookie")!, // crest
    ];

    for (const badge of sampleBadges) {
      const { getByTestId, queryByTestId } = render(
        <BadgeMedal badge={badge} size={96} locked={true} />
      );

      const root = getByTestId(`badge-medal-${badge.id}`);
      expect(root.props.accessibilityLabel).toBe(`${badge.name} (Locked)`);
      expect(getByTestId(`badge-medal-shape-${badge.medalShape}`)).toBeTruthy();
      expect(getByTestId(`badge-medal-lock-${badge.id}`)).toBeTruthy();
      expect(queryByTestId(`badge-medal-emblem-${badge.emblem}`)).toBeNull();
      expect(queryByTestId(`badge-medal-tier-${badge.id}`)).toBeNull();
    }
  });

  it("supports custom sizes, custom testID, default props, and unknown emblem fallback", () => {
    const fallbackBadge: Badge = {
      ...BADGE_CATALOG[0],
      id: "custom_fallback_badge",
      emblem: "unknown_emblem_key",
      tierLabel: undefined,
    };

    const { getByTestId } = render(
      <BadgeMedal badge={fallbackBadge} testID="custom-medal-id" />
    );

    const root = getByTestId("custom-medal-id");
    expect(root.props.style).toEqual(
      expect.objectContaining({ width: 64, height: 64 })
    );
    expect(getByTestId("badge-medal-emblem-unknown_emblem_key")).toBeTruthy();
  });

  it("renders unlocked medals with a lightened inner plate and vibrant badge-colored glow instead of near-black charcoal", () => {
    const badge = BADGE_CATALOG.find((b) => b.id === "first_step_hero")!;
    const { UNSAFE_getAllByType } = render(
      <BadgeMedal badge={badge} size={96} locked={false} />
    );

    const gradients = UNSAFE_getAllByType(LinearGradient);
    const plateGrad = gradients.find((g) => String(g.props.id).startsWith("plate_"));
    const glowGrad = gradients.find((g) => String(g.props.id).startsWith("glow_"));

    expect(plateGrad).toBeTruthy();
    expect(glowGrad).toBeTruthy();

    const plateStops = plateGrad!.findAllByType(Stop);
    expect(plateStops).toHaveLength(2);
    for (const stop of plateStops) {
      expect(hexLuminance(stop.props.stopColor)).toBeGreaterThanOrEqual(0.85);
    }

    const glowStops = glowGrad!.findAllByType(Stop);
    expect(glowStops).toHaveLength(2);
    expect(glowStops[0].props.stopOpacity).toBeGreaterThanOrEqual(0.75);
    expect(glowStops[1].props.stopOpacity).toBeGreaterThanOrEqual(0.75);
  });

  it("renders locked medals with a soft light-gray palette harmonizing with the #F9FAFB screen surface", () => {
    const badge = BADGE_CATALOG.find((b) => b.id === "first_step_hero")!;
    const { UNSAFE_getAllByType } = render(
      <BadgeMedal badge={badge} size={96} locked={true} />
    );

    const gradients = UNSAFE_getAllByType(LinearGradient);
    const rimGrad = gradients.find((g) => String(g.props.id).startsWith("rim_"));
    const plateGrad = gradients.find((g) => String(g.props.id).startsWith("plate_"));

    const rimStops = rimGrad!.findAllByType(Stop);
    const plateStops = plateGrad!.findAllByType(Stop);

    for (const stop of [...rimStops, ...plateStops]) {
      expect(hexLuminance(stop.props.stopColor)).toBeGreaterThanOrEqual(0.75);
    }

    const paths = UNSAFE_getAllByType(Path);
    const outerPath = paths.find(
      (p) => p.props.testID === `badge-medal-shape-${badge.medalShape}`
    );
    expect(outerPath).toBeTruthy();
    expect(hexLuminance(outerPath!.props.stroke)).toBeGreaterThanOrEqual(0.7);
  });

  it("renders brightened metallic tier rims and crisp non-black contours across bronze, silver, gold, and mythic tiers", () => {
    const tiers: BadgeTier[] = ["bronze", "silver", "gold", "mythic"];

    for (const tier of tiers) {
      const badge = BADGE_CATALOG.find((b) => b.medalTier === tier)!;
      const { UNSAFE_getAllByType } = render(
        <BadgeMedal badge={badge} size={96} locked={false} />
      );

      const gradients = UNSAFE_getAllByType(LinearGradient);
      const rimGrad = gradients.find((g) => String(g.props.id).startsWith("rim_"));
      const rimStops = rimGrad!.findAllByType(Stop);

      // Rim start and end must both be bright metallic tones (no muddy dark end-stops)
      expect(hexLuminance(rimStops[0].props.stopColor)).toBeGreaterThanOrEqual(0.7);
      expect(hexLuminance(rimStops[1].props.stopColor)).toBeGreaterThanOrEqual(0.5);

      const paths = UNSAFE_getAllByType(Path);
      const outerPath = paths.find(
        (p) => p.props.testID === `badge-medal-shape-${badge.medalShape}`
      );
      expect(outerPath).toBeTruthy();
      expect(outerPath!.props.stroke).not.toBe("#0F172A");

      // Inner rim bevel path must use a crisp bright tone rather than muddy dark brown/slate/purple
      const innerPlatePath = paths.find(
        (p) => p.props.fill === `url(#plate_${badge.id}_u)`
      );
      expect(innerPlatePath).toBeTruthy();
      expect(hexLuminance(innerPlatePath!.props.stroke)).toBeGreaterThanOrEqual(0.6);
    }
  });
});
