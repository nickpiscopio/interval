import React from "react";
import { render } from "@testing-library/react-native";
import BadgeMedal, { hasCustomEmblem } from "../BadgeMedal";
import { BADGE_CATALOG } from "../../constants/badges";
import { Badge } from "../../model/Badge";

describe("BadgeMedal", () => {
  it("renders all 49 badges in unlocked state with custom vector emblems, shapes, and no raw emojis", () => {
    expect(BADGE_CATALOG).toHaveLength(49);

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
});
