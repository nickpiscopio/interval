import React from "react";
import { fireEvent, render as rtlRender, waitFor } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
const ReactNative = require("react-native");
import AsyncStorage from "@react-native-async-storage/async-storage";

import CompletionScreen from "../CompletionScreen";
import { AlertProvider } from "../../context/AlertContext";
import { Timer } from "../../model/Timer";
import { DEFAULT_USER_STATS, saveUserStats } from "../../services/badgeService";
import { setWeightUnitPreference } from "../../services/preferencesService";
import { BADGE_CATALOG } from "../../constants/badges";
import { getLocale, setLocale } from "../../i18n";
import Colors from "../../constants/Colors";
import FontSize from "../../constants/FontSize";
import Spacing, { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

function render(ui: React.ReactElement, options?: Parameters<typeof rtlRender>[1]) {
  return rtlRender(<AlertProvider>{ui}</AlertProvider>, options);
}

interface ScreenSpec {
  label: string;
  width: number;
  height: number;
}

const SCREEN_WIDTHS: ScreenSpec[] = [
  { label: "narrow (320px)", width: 320, height: 568 },
  { label: "standard (390px)", width: 390, height: 844 },
  { label: "tablet (768px)", width: 768, height: 1024 },
];

const FONT_SCALES = [1.0, 1.5, 2.0] as const;

const MOCK_TIMER: Timer = {
  id: "timer-responsive-1",
  name: "Full Body High Intensity Interval Blast",
  rounds: 4,
  intervals: [
    { id: "int-1", name: "Burpees", duration: 40, color: "#10B981" },
    { id: "int-2", name: "Rest", duration: 20, color: "#6B7280" },
  ],
};

const MOCK_LIFTING_WORKOUT = {
  id: "lift-responsive-1",
  name: "Upper Body Strength & Hypertrophy",
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
  exercises: [
    {
      id: "ex-1",
      name: "Barbell Bench Press",
      sets: [
        { id: "s1", reps: 8, weightLbs: 185, resistanceType: "weight" as const },
        { id: "s2", reps: 8, weightLbs: 195, resistanceType: "weight" as const },
      ],
    },
    {
      id: "ex-2",
      name: "Weighted Pull-Ups",
      sets: [
        { id: "s3", reps: 10, weightLbs: 45, resistanceType: "weight" as const },
      ],
    },
  ],
};

const MOCK_LIFTING_SESSION = {
  id: "lsess-responsive-1",
  workoutId: "lift-responsive-1",
  workoutName: "Upper Body Strength & Hypertrophy",
  startedAt: new Date(2026, 11, 3, 9, 0, 0).getTime(),
  completedAt: new Date(2026, 11, 3, 9, 54, 0).getTime(),
  durationSeconds: 54 * 60,
  totalVolumeLbs: 14850,
  exercises: [
    {
      id: "ex-1",
      name: "Barbell Bench Press",
      sets: [
        {
          id: "s1",
          reps: 8,
          weightLbs: 185,
          resistanceType: "weight" as const,
          completed: true,
        },
        {
          id: "s2",
          reps: 8,
          weightLbs: 195,
          resistanceType: "weight" as const,
          completed: true,
        },
      ],
    },
    {
      id: "ex-2",
      name: "Weighted Pull-Ups",
      sets: [
        {
          id: "s3",
          reps: 10,
          weightLbs: 45,
          resistanceType: "weight" as const,
          completed: true,
        },
      ],
    },
  ],
};

const MOCK_STATS_WITH_STREAK = {
  ...DEFAULT_USER_STATS,
  totalWorkouts: 12,
  totalLiftingWorkouts: 5,
  currentStreak: 14,
  longestStreak: 14,
  unlockedBadgeIds: BADGE_CATALOG.map((b) => b.id),
};

interface TileBox {
  testID: string;
  x: number;
  y: number;
  width: number;
  height: number;
  row: number;
}

function extractTextContent(node: any): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (!node || typeof node !== "object") {
    return "";
  }
  const children = node.children ?? node.props?.children;
  if (Array.isArray(children)) {
    return children.map(extractTextContent).join("");
  }
  return extractTextContent(children);
}

/**
 * Estimates row-based stat grid geometry inside `availableWidth` from the
 * actual rendered row views, stat tiles, and 1px vertical dividers at `fontScale`.
 */
function simulateStatsGridLayout(
  gridNode: any,
  availableWidth: number,
  fontScale: number
): { boxes: TileBox[]; rowCount: number } {
  const gridStyle = StyleSheet.flatten(gridNode.props.style) || {};
  const rowGap =
    typeof gridStyle.rowGap === "number"
      ? gridStyle.rowGap
      : typeof gridStyle.gap === "number"
        ? gridStyle.gap
        : 0;

  const rowNodes = gridNode.findAll(
    (node: any) =>
      typeof node.type === "string" &&
      typeof node.props?.testID === "string" &&
      node.props.testID.startsWith("completion-stats-row-")
  );

  const boxes: TileBox[] = [];
  let cursorY = 0;

  rowNodes.forEach((rowNode: any, rowIndex: number) => {
    const children = (rowNode.children || []).filter(
      (child: any) => child && typeof child === "object" && typeof child.props?.testID === "string"
    );

    const tileNodes = children.filter((child: any) =>
      child.props.testID.startsWith("completion-stat-tile-")
    );
    const dividerNodes = children.filter((child: any) =>
      child.props.testID.startsWith("completion-stat-divider-")
    );

    const totalDividerWidth = dividerNodes.reduce((sum: number, div: any) => {
      const divStyle = StyleSheet.flatten(div.props.style) || {};
      const w = typeof divStyle.width === "number" ? divStyle.width : 0;
      const mh =
        typeof divStyle.marginHorizontal === "number" ? divStyle.marginHorizontal * 2 : 0;
      return sum + w + mh;
    }, 0);

    const remainingWidth = Math.max(0, availableWidth - totalDividerWidth);
    const tileWidth = tileNodes.length > 0 ? remainingWidth / tileNodes.length : 0;

    let rowHeight = 0;
    const measuredTiles = tileNodes.map((tile: any) => {
      const tileStyle = StyleSheet.flatten(tile.props.style) || {};
      const padH =
        (typeof tileStyle.paddingHorizontal === "number"
          ? tileStyle.paddingHorizontal
          : typeof tileStyle.padding === "number"
            ? tileStyle.padding
            : 0) * 2;
      const padV =
        (typeof tileStyle.paddingVertical === "number"
          ? tileStyle.paddingVertical
          : typeof tileStyle.padding === "number"
            ? tileStyle.padding
            : 0) * 2;

      const textNodes = tile.findAllByType(Text);
      let totalHeight = padV;

      for (const textNode of textNodes) {
        const textStyle = StyleSheet.flatten(textNode.props.style) || {};
        const fontSize = (textStyle.fontSize ?? FontSize.sm) * fontScale;
        const lineHeight =
          (textStyle.lineHeight ?? Math.ceil(fontSize * 1.25)) * fontScale;
        const marginBottom =
          typeof textStyle.marginBottom === "number" ? textStyle.marginBottom : 0;
        const content = extractTextContent(textNode).trim();
        const estimatedTextWidth = Math.ceil(content.length * fontSize * 0.58);
        const contentBoxWidth = Math.max(1, tileWidth - padH);
        const lines = Math.max(1, Math.ceil(estimatedTextWidth / contentBoxWidth));
        totalHeight += lines * lineHeight + marginBottom;
      }

      rowHeight = Math.max(rowHeight, totalHeight);
      return {
        testID: String(tile.props.testID),
        width: tileWidth,
        height: totalHeight,
      };
    });

    let cursorX = 0;
    let tileCursor = 0;
    for (const child of children) {
      if (child.props.testID.startsWith("completion-stat-tile-")) {
        const item = measuredTiles[tileCursor++];
        boxes.push({
          testID: item.testID,
          x: cursorX,
          y: cursorY,
          width: item.width,
          height: item.height,
          row: rowIndex,
        });
        cursorX += item.width;
      } else if (child.props.testID.startsWith("completion-stat-divider-")) {
        const divStyle = StyleSheet.flatten(child.props.style) || {};
        const w = typeof divStyle.width === "number" ? divStyle.width : 0;
        const mh =
          typeof divStyle.marginHorizontal === "number" ? divStyle.marginHorizontal * 2 : 0;
        cursorX += w + mh;
      }
    }

    cursorY += rowHeight + rowGap;
  });

  return { boxes, rowCount: rowNodes.length };
}

function boxesOverlap(a: TileBox, b: TileBox): boolean {
  const horizontalOverlap = a.x < b.x + b.width && a.x + a.width > b.x;
  const verticalOverlap = a.y < b.y + b.height && a.y + a.height > b.y;
  return horizontalOverlap && verticalOverlap;
}

describe("CompletionScreen responsive & font-scale matrix", () => {
  const prevLocale = getLocale();

  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    setLocale("en");
  });

  afterAll(() => {
    setLocale(prevLocale);
  });

  describe.each(["hiit", "lifting"] as const)("%s mode", (mode) => {
    describe.each(SCREEN_WIDTHS)("$label", ({ width, height }) => {
      it.each(FONT_SCALES)(
        "renders banner streak pill, session-only stats with row-aware dividers, no fixed-height clipping, and zero overflow/overlap at fontScale %s",
        async (fontScale) => {
          const dimSpy = jest
            .spyOn(ReactNative, "useWindowDimensions")
            .mockReturnValue({ width, height, scale: 2, fontScale });

          try {
            if (mode === "hiit") {
              await saveUserStats(MOCK_STATS_WITH_STREAK);
            }

            const routeParams =
              mode === "lifting"
                ? {
                    mode: "lifting" as const,
                    liftingSession: MOCK_LIFTING_SESSION,
                    liftingWorkout: MOCK_LIFTING_WORKOUT,
                    unlockedBadges: [BADGE_CATALOG[0]],
                    userStats: MOCK_STATS_WITH_STREAK,
                  }
                : {
                    timer: MOCK_TIMER,
                    performedSeconds: 240,
                    completedIntervals: 8,
                    qualifiesForCredit: false,
                  };

            const { getByTestId, queryByTestId, UNSAFE_getAllByType } = render(
              <CompletionScreen
                navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
                route={{ params: routeParams } as any}
              />
            );

            await waitFor(() => {
              expect(getByTestId("completion-stats-card")).toBeTruthy();
              expect(getByTestId("completion-stats-grid")).toBeTruthy();
              expect(getByTestId("completion-streak-pill")).toBeTruthy();
            });

            // Streak pill lives in the celebration banner, never inside the stats card
            expect(queryByTestId("completion-stat-tile-streak")).toBeNull();
            const streakPillStyle = StyleSheet.flatten(
              getByTestId("completion-streak-pill").props.style
            );
            expect(streakPillStyle.height).toBeUndefined();
            expect(streakPillStyle.borderRadius).toBe(RADIUS.full);
            expect(streakPillStyle.backgroundColor).toBe(Colors.celebration.surface);
            expect(streakPillStyle.borderColor).toBe(Colors.celebration.border);

            const streakPillTextStyle = StyleSheet.flatten(
              getByTestId("completion-streak-pill-text").props.style
            );
            expect(streakPillTextStyle.height).toBeUndefined();
            expect(streakPillTextStyle.includeFontPadding).toBe(false);
            expect(streakPillTextStyle.textAlignVertical).toBe("center");

            // 1. White summary card style invariants
            const statsCard = getByTestId("completion-stats-card");
            const statsCardStyle = StyleSheet.flatten(statsCard.props.style);
            expect(statsCardStyle.height).toBeUndefined();
            expect(statsCardStyle.backgroundColor).toBe(Colors.surface.card);
            expect(statsCardStyle.borderRadius).toBe(RADIUS.md);
            expect(statsCardStyle.marginHorizontal).toBe(Spacing.md);
            expect(statsCardStyle.padding).toBe(Spacing.md);

            // 2. Row-based stat grid invariants (session-only tiles + row-aware 1px inner dividers)
            const statsGrid = getByTestId("completion-stats-grid");
            const statsGridStyle = StyleSheet.flatten(statsGrid.props.style);
            expect(statsGridStyle.height).toBeUndefined();
            expect(statsGridStyle.rowGap).toBeGreaterThanOrEqual(Spacing.sm);

            const expectedTileCount = mode === "lifting" ? 3 : 2;
            const tileNodes = statsGrid.findAll(
              (node: any) =>
                typeof node.type === "string" &&
                typeof node.props?.testID === "string" &&
                node.props.testID.startsWith("completion-stat-tile-")
            );
            expect(tileNodes.length).toBe(expectedTileCount);

            const rowNodes = statsGrid.findAll(
              (node: any) =>
                typeof node.type === "string" &&
                typeof node.props?.testID === "string" &&
                node.props.testID.startsWith("completion-stats-row-")
            );
            expect(rowNodes.length).toBeGreaterThanOrEqual(1);

            for (const rowNode of rowNodes) {
              const rowStyle = StyleSheet.flatten(rowNode.props.style);
              expect(rowStyle.flexDirection).toBe("row");
              expect(rowStyle.alignItems).toBe("center");
              expect(rowStyle.justifyContent).toBe("center");
              expect(rowStyle.height).toBeUndefined();

              const rowChildren = (rowNode.children || []).filter(
                (c: any) => c && typeof c === "object" && typeof c.props?.testID === "string"
              );
              const rowTiles = rowChildren.filter((c: any) =>
                c.props.testID.startsWith("completion-stat-tile-")
              );
              const rowDividers = rowChildren.filter((c: any) =>
                c.props.testID.startsWith("completion-stat-divider-")
              );

              // Strictly N-1 inner dividers per row (0 on solo wrapped rows, never on outer edges)
              expect(rowDividers.length).toBe(Math.max(0, rowTiles.length - 1));
              expect(rowChildren[0].props.testID.startsWith("completion-stat-tile-")).toBe(true);
              expect(
                rowChildren[rowChildren.length - 1].props.testID.startsWith(
                  "completion-stat-tile-"
                )
              ).toBe(true);
              rowChildren.forEach((child: any, idx: number) => {
                if (idx % 2 === 0) {
                  expect(child.props.testID.startsWith("completion-stat-tile-")).toBe(true);
                } else {
                  expect(child.props.testID.startsWith("completion-stat-divider-")).toBe(true);
                  const divStyle = StyleSheet.flatten(child.props.style);
                  expect(divStyle.width).toBe(1);
                  expect(divStyle.backgroundColor).toBe(Colors.borderDefault);
                  expect(divStyle.alignSelf).toBe("center");
                  expect(divStyle.marginHorizontal).toBe(Spacing.sm);
                }
              });
            }

            for (const tile of tileNodes) {
              const tileStyle = StyleSheet.flatten(tile.props.style);
              expect(tileStyle.alignItems).toBe("center");
              expect(tileStyle.minWidth).toBe(0);
              expect(tileStyle.flexShrink).toBe(1);
              expect(tileStyle.maxWidth).toBe("100%");
              expect(tileStyle.height).toBeUndefined();
              expect(tileStyle.paddingHorizontal).toBe(Spacing.sm);

              const tileTexts = tile.findAllByType(Text);
              expect(tileTexts.length).toBe(2);
              for (const tNode of tileTexts) {
                const tStyle = StyleSheet.flatten(tNode.props.style);
                expect(tStyle.textAlign).toBe("center");
                expect(tStyle.height).toBeUndefined();
                expect(tNode.props.numberOfLines).toBeUndefined();
              }
            }

            // 3. Session info row & hero/workout titles wrap and center-align without fixed height
            const heroTitleStyle = StyleSheet.flatten(
              getByTestId("completion-hero-title").props.style
            );
            expect(heroTitleStyle.textAlign).toBe("center");
            expect(heroTitleStyle.height).toBeUndefined();

            const heroSubtitleStyle = StyleSheet.flatten(
              getByTestId("completion-hero-subtitle").props.style
            );
            expect(heroSubtitleStyle.textAlign).toBe("center");
            expect(heroSubtitleStyle.height).toBeUndefined();

            const workoutTitleStyle = StyleSheet.flatten(
              getByTestId("completion-workout-title").props.style
            );
            expect(workoutTitleStyle.textAlign).toBe("center");
            expect(workoutTitleStyle.height).toBeUndefined();

            if (mode === "lifting") {
              const summaryRow = getByTestId("lifting-completion-time-summary");
              const summaryRowStyle = StyleSheet.flatten(summaryRow.props.style);
              expect(summaryRowStyle.flexDirection).toBe("row");
              expect(summaryRowStyle.alignItems).toBe("center");
              expect(summaryRowStyle.flexWrap).toBe("wrap");
              expect(summaryRowStyle.flexShrink).toBe(1);
              expect(summaryRowStyle.height).toBeUndefined();
              expect(summaryRow.props.accessible).toBe(true);
              expect(String(summaryRow.props.accessibilityLabel)).toContain("→");

              const arrowIcon = getByTestId("lifting-completion-time-arrow");
              expect(arrowIcon.props.children).toBe("arrow-forward");
              expect(arrowIcon.props.size).toBe(14);
              expect(arrowIcon.props.color).toBe(Colors.neutralAction.text);

              for (const testId of [
                "lifting-completion-time-start",
                "lifting-completion-time-end",
                "lifting-completion-time-duration",
              ]) {
                const partNode = getByTestId(testId);
                const partStyle = StyleSheet.flatten(partNode.props.style);
                expect(partStyle.textAlign).toBe("center");
                expect(partStyle.flexShrink).toBe(1);
                expect(partStyle.height).toBeUndefined();
                expect(partStyle.includeFontPadding).toBe(false);
                expect(partStyle.textAlignVertical).toBe("center");
                expect(String(partNode.props.children)).not.toContain("→");
              }
            } else {
              const infoTextNode = getByTestId("hiit-completion-intervals-summary");
              const infoTextStyle = StyleSheet.flatten(infoTextNode.props.style);
              expect(infoTextStyle.textAlign).toBe("center");
              expect(infoTextStyle.flexShrink).toBe(1);
              expect(infoTextStyle.height).toBeUndefined();
              expect(infoTextStyle.includeFontPadding).toBe(false);
              expect(infoTextStyle.textAlignVertical).toBe("center");
            }

            // 4. Action buttons use minHeight rather than rigid fixed height, and main content scrolls with dynamic bottom cushion
            const shareActionStyle = StyleSheet.flatten(
              getByTestId("btn-share-workout").props.style
            );
            expect(shareActionStyle.height).toBeUndefined();
            expect(shareActionStyle.minHeight).toBe(TOUCH_TARGET.icon);

            const contentScroll = getByTestId("unlocked-badges-scroll");
            const contentScrollStyle = StyleSheet.flatten(contentScroll.props.style);
            expect(contentScrollStyle.flex).toBe(1);
            const contentContainerStyle = StyleSheet.flatten(
              contentScroll.props.contentContainerStyle
            );
            expect(contentContainerStyle.flexGrow).toBe(1);
            // Celebration banner and stats card live inside the single scrollable container
            expect(
              contentScroll.findAll(
                (n: any) => n.props?.testID === "completion-celebration-banner"
              ).length
            ).toBeGreaterThan(0);
            expect(
              contentScroll.findAll(
                (n: any) => n.props?.testID === "completion-stats-card"
              ).length
            ).toBeGreaterThan(0);
            // Dynamic bottom cushion updates when the docked action bar reports its height
            const simulatedActionsBarHeight = 124;
            fireEvent(getByTestId("completion-actions-container"), "layout", {
              nativeEvent: { layout: { height: simulatedActionsBarHeight } },
            });
            const updatedContentContainerStyle = StyleSheet.flatten(
              getByTestId("unlocked-badges-scroll").props.contentContainerStyle
            );
            expect(updatedContentContainerStyle.paddingBottom).toBeGreaterThanOrEqual(
              simulatedActionsBarHeight + Spacing.md
            );

            // 5. Global zero-truncation and zero-fixed-height check across every <Text> node
            const allTextNodes = UNSAFE_getAllByType(Text);
            expect(allTextNodes.length).toBeGreaterThan(0);
            for (const textNode of allTextNodes) {
              expect(textNode.props.numberOfLines).toBeUndefined();
              expect(textNode.props.ellipsizeMode).toBeUndefined();
              const textStyle = StyleSheet.flatten(textNode.props.style) || {};
              expect(textStyle.height).toBeUndefined();
            }

            // 6. Card-width geometry check: zero horizontal overflow and zero overlap
            const marginH =
              typeof statsCardStyle.marginHorizontal === "number"
                ? statsCardStyle.marginHorizontal
                : 0;
            const paddingH =
              typeof statsCardStyle.paddingHorizontal === "number"
                ? statsCardStyle.paddingHorizontal
                : typeof statsCardStyle.padding === "number"
                  ? statsCardStyle.padding
                  : 0;
            const availableCardWidth = width - marginH * 2 - paddingH * 2;
            expect(availableCardWidth).toBeGreaterThan(0);

            const { boxes, rowCount } = simulateStatsGridLayout(
              statsGrid,
              availableCardWidth,
              fontScale
            );
            expect(boxes.length).toBe(expectedTileCount);

            for (const box of boxes) {
              expect(box.x).toBeGreaterThanOrEqual(-0.01);
              expect(box.x + box.width).toBeLessThanOrEqual(availableCardWidth + 0.01);
            }

            for (let i = 0; i < boxes.length; i++) {
              for (let j = i + 1; j < boxes.length; j++) {
                expect(boxesOverlap(boxes[i], boxes[j])).toBe(false);
              }
            }

            // On narrow 320px at 2.0x font scale, stats must wrap onto multiple rows
            if (width === 320 && fontScale === 2.0) {
              expect(rowCount).toBeGreaterThan(1);
            }
          } finally {
            dimSpy.mockRestore();
          }
        }
      );
    });
  });

  it("wraps longer localized stat labels and achievement copy cleanly on 320px at 2.0x fontScale (es & fr)", async () => {
    const dimSpy = jest
      .spyOn(ReactNative, "useWindowDimensions")
      .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2.0 });

    try {
      for (const locale of ["es", "fr"] as const) {
        setLocale(locale);
        const { getByTestId, unmount } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession: MOCK_LIFTING_SESSION,
                liftingWorkout: MOCK_LIFTING_WORKOUT,
                unlockedBadges: [BADGE_CATALOG[0]],
                userStats: MOCK_STATS_WITH_STREAK,
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(getByTestId("completion-stats-grid")).toBeTruthy();
          expect(getByTestId("completion-modal-content")).toBeTruthy();
        });

        const statsCard = getByTestId("completion-stats-card");
        const statsCardStyle = StyleSheet.flatten(statsCard.props.style);
        const availableCardWidth =
          320 - (statsCardStyle.marginHorizontal as number) * 2 - (statsCardStyle.padding as number) * 2;

        const { boxes, rowCount } = simulateStatsGridLayout(
          getByTestId("completion-stats-grid"),
          availableCardWidth,
          2.0
        );
        expect(rowCount).toBeGreaterThan(1);
        for (const box of boxes) {
          expect(box.x).toBeGreaterThanOrEqual(-0.01);
          expect(box.x + box.width).toBeLessThanOrEqual(availableCardWidth + 0.01);
        }

        // Modal header pill text and OK button text center-align and wrap without fixed height
        const modalContinueBtnStyle = StyleSheet.flatten(
          getByTestId("completion-modal-continue-btn").props.style
        );
        expect(modalContinueBtnStyle.height).toBeUndefined();
        expect(modalContinueBtnStyle.minHeight).toBe(TOUCH_TARGET.min);

        unmount();
      }
    } finally {
      dimSpy.mockRestore();
      setLocale("en");
    }
  });

  describe("equal column sizing and row-aware vertical dividers", () => {
    it.each(SCREEN_WIDTHS)(
      "places Weight Lifting session stats in a balanced 3-column Row 0 with 2 inner dividers on $label",
      async ({ width, height }) => {
        const dimSpy = jest
          .spyOn(ReactNative, "useWindowDimensions")
          .mockReturnValue({ width, height, scale: 2, fontScale: 1.0 });

        try {
          const { getByTestId, queryByTestId } = render(
            <CompletionScreen
              navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
              route={{
                params: {
                  mode: "lifting",
                  liftingSession: MOCK_LIFTING_SESSION,
                  liftingWorkout: MOCK_LIFTING_WORKOUT,
                  userStats: MOCK_STATS_WITH_STREAK,
                },
              } as any}
            />
          );

          await waitFor(() => {
            expect(getByTestId("completion-streak-pill")).toBeTruthy();
          });
          expect(queryByTestId("completion-stat-tile-streak")).toBeNull();

          const statsCardStyle = StyleSheet.flatten(
            getByTestId("completion-stats-card").props.style
          );
          const availableCardWidth =
            width -
            (statsCardStyle.marginHorizontal as number) * 2 -
            (statsCardStyle.padding as number) * 2;

          const { boxes, rowCount } = simulateStatsGridLayout(
            getByTestId("completion-stats-grid"),
            availableCardWidth,
            1.0
          );

          expect(rowCount).toBe(1);
          expect(boxes.map((b) => b.testID)).toEqual([
            "completion-stat-tile-sets",
            "completion-stat-tile-exercises",
            "completion-stat-tile-volume",
          ]);

          const [setsBox, exercisesBox, volumeBox] = boxes;
          expect(setsBox.width).toBeCloseTo(exercisesBox.width, 1);
          expect(volumeBox.width).toBeCloseTo(exercisesBox.width, 1);
          expect(exercisesBox.x + exercisesBox.width / 2).toBeCloseTo(
            availableCardWidth / 2,
            1
          );
          expect(getByTestId("completion-stat-divider-0-0")).toBeTruthy();
          expect(getByTestId("completion-stat-divider-0-1")).toBeTruthy();
        } finally {
          dimSpy.mockRestore();
        }
      }
    );

    it.each(SCREEN_WIDTHS)(
      "places HIIT session stats in a balanced 2-column Row 0 with 1 inner divider on $label",
      async ({ width, height }) => {
        const dimSpy = jest
          .spyOn(ReactNative, "useWindowDimensions")
          .mockReturnValue({ width, height, scale: 2, fontScale: 1.0 });

        try {
          await saveUserStats(MOCK_STATS_WITH_STREAK);

          const { getByTestId, queryByTestId } = render(
            <CompletionScreen
              navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
              route={{
                params: {
                  timer: MOCK_TIMER,
                  performedSeconds: 240,
                  completedIntervals: 8,
                  qualifiesForCredit: false,
                },
              } as any}
            />
          );

          await waitFor(() => {
            expect(getByTestId("completion-streak-pill")).toBeTruthy();
          });
          expect(queryByTestId("completion-stat-tile-streak")).toBeNull();

          const statsCardStyle = StyleSheet.flatten(
            getByTestId("completion-stats-card").props.style
          );
          const availableCardWidth =
            width -
            (statsCardStyle.marginHorizontal as number) * 2 -
            (statsCardStyle.padding as number) * 2;

          const { boxes, rowCount } = simulateStatsGridLayout(
            getByTestId("completion-stats-grid"),
            availableCardWidth,
            1.0
          );

          expect(rowCount).toBe(1);
          expect(boxes.map((b) => b.testID)).toEqual([
            "completion-stat-tile-time",
            "completion-stat-tile-rounds",
          ]);

          const [timeBox, roundsBox] = boxes;
          expect(timeBox.width).toBeCloseTo(roundsBox.width, 1);
          expect(getByTestId("completion-stat-divider-0-0")).toBeTruthy();
          expect(queryByTestId("completion-stat-divider-0-1")).toBeNull();
        } finally {
          dimSpy.mockRestore();
        }
      }
    );

    it("preserves equal 3-column alignment with 2 dividers at mild accessibility fontScale 1.25 on 390px standard viewport", async () => {
      const dimSpy = jest
        .spyOn(ReactNative, "useWindowDimensions")
        .mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1.25 });

      try {
        const { getByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession: MOCK_LIFTING_SESSION,
                liftingWorkout: MOCK_LIFTING_WORKOUT,
                userStats: MOCK_STATS_WITH_STREAK,
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(getByTestId("completion-streak-pill")).toBeTruthy();
        });

        const statsCardStyle = StyleSheet.flatten(
          getByTestId("completion-stats-card").props.style
        );
        const availableCardWidth =
          390 -
          (statsCardStyle.marginHorizontal as number) * 2 -
          (statsCardStyle.padding as number) * 2;

        const { boxes, rowCount } = simulateStatsGridLayout(
          getByTestId("completion-stats-grid"),
          availableCardWidth,
          1.25
        );

        expect(rowCount).toBe(1);
        const [setsBox, exercisesBox, volumeBox] = boxes;
        expect(setsBox.width).toBeCloseTo(exercisesBox.width, 1);
        expect(volumeBox.width).toBeCloseTo(exercisesBox.width, 1);
        expect(getByTestId("completion-stat-divider-0-0")).toBeTruthy();
        expect(getByTestId("completion-stat-divider-0-1")).toBeTruthy();
      } finally {
        dimSpy.mockRestore();
      }
    });

    it("wraps Weight Lifting stats into 2+1 rows at fontScale 1.25 on 320px narrow viewport to account for wider divider spacing", async () => {
      const dimSpy = jest
        .spyOn(ReactNative, "useWindowDimensions")
        .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 1.25 });

      try {
        const { getByTestId, queryByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession: MOCK_LIFTING_SESSION,
                liftingWorkout: MOCK_LIFTING_WORKOUT,
                userStats: MOCK_STATS_WITH_STREAK,
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(getByTestId("completion-stats-row-1")).toBeTruthy();
        });

        const row0 = getByTestId("completion-stats-row-0");
        const row1 = getByTestId("completion-stats-row-1");
        expect(row0.children.map((c: any) => c.props?.testID)).toEqual([
          "completion-stat-tile-sets",
          "completion-stat-divider-0-0",
          "completion-stat-tile-exercises",
        ]);
        expect(row1.children.map((c: any) => c.props?.testID)).toEqual([
          "completion-stat-tile-volume",
        ]);
        expect(queryByTestId("completion-stat-divider-1-0")).toBeNull();
      } finally {
        dimSpy.mockRestore();
      }
    });

    it("wraps Weight Lifting stats into 2+1 rows with 1 divider on Row 0 and 0 dividers on solo Row 1 at fontScale 1.5 on 320px", async () => {
      const dimSpy = jest
        .spyOn(ReactNative, "useWindowDimensions")
        .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 1.5 });

      try {
        const { getByTestId, queryByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession: MOCK_LIFTING_SESSION,
                liftingWorkout: MOCK_LIFTING_WORKOUT,
                userStats: MOCK_STATS_WITH_STREAK,
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(getByTestId("completion-stats-row-1")).toBeTruthy();
        });

        const row0 = getByTestId("completion-stats-row-0");
        const row1 = getByTestId("completion-stats-row-1");
        expect(row0.children.map((c: any) => c.props?.testID)).toEqual([
          "completion-stat-tile-sets",
          "completion-stat-divider-0-0",
          "completion-stat-tile-exercises",
        ]);
        expect(row1.children.map((c: any) => c.props?.testID)).toEqual([
          "completion-stat-tile-volume",
        ]);
        expect(queryByTestId("completion-stat-divider-1-0")).toBeNull();
      } finally {
        dimSpy.mockRestore();
      }
    });

    it("stacks stats into solo rows with zero dividers at fontScale 2.0 on 320px", async () => {
      const dimSpy = jest
        .spyOn(ReactNative, "useWindowDimensions")
        .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2.0 });

      try {
        const { getByTestId } = render(
          <CompletionScreen
            navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
            route={{
              params: {
                mode: "lifting",
                liftingSession: MOCK_LIFTING_SESSION,
                liftingWorkout: MOCK_LIFTING_WORKOUT,
                userStats: MOCK_STATS_WITH_STREAK,
              },
            } as any}
          />
        );

        await waitFor(() => {
          expect(getByTestId("completion-stats-row-2")).toBeTruthy();
        });

        const statsGrid = getByTestId("completion-stats-grid");
        const dividers = statsGrid.findAll(
          (node: any) =>
            typeof node.type === "string" &&
            typeof node.props?.testID === "string" &&
            node.props.testID.startsWith("completion-stat-divider-")
        );
        expect(dividers.length).toBe(0);
      } finally {
        dimSpy.mockRestore();
      }
    });

    it.each([
      {
        caseName: "imperial (lbs)",
        unit: "lbs" as const,
        totalVolumeLbs: 14850,
        expectedLabel: "Total Volume (lbs)",
        expectedValue: "14,850",
      },
      {
        caseName: "metric (kg)",
        unit: "kg" as const,
        totalVolumeLbs: 14850,
        expectedLabel: "Total Volume (kg)",
        expectedValue: "6,736",
      },
      {
        caseName: "zero-volume",
        unit: "lbs" as const,
        totalVolumeLbs: 0,
        expectedLabel: "Total Volume (lbs)",
        expectedValue: "0",
      },
    ])(
      "renders compact unit-qualified Total Volume tile for $caseName with balanced 3-column layout and zero overflow on narrow 320px viewport",
      async ({ unit, totalVolumeLbs, expectedLabel, expectedValue }) => {
        await setWeightUnitPreference(unit);
        const dimSpy = jest
          .spyOn(ReactNative, "useWindowDimensions")
          .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 1.0 });

        try {
          const { getByTestId } = render(
            <CompletionScreen
              navigation={{ navigate: jest.fn(), popToTop: jest.fn(), replace: jest.fn() } as any}
              route={{
                params: {
                  mode: "lifting",
                  liftingSession: {
                    ...MOCK_LIFTING_SESSION,
                    totalVolumeLbs,
                  },
                  liftingWorkout: MOCK_LIFTING_WORKOUT,
                  userStats: MOCK_STATS_WITH_STREAK,
                },
              } as any}
            />
          );

          await waitFor(() => {
            const volumeTile = getByTestId("completion-stat-tile-volume");
            const [label, value] = volumeTile
              .findAllByType(Text)
              .map((n: any) => String(n.props.children));
            expect(label).toBe(expectedLabel);
            expect(value).toBe(expectedValue);
            expect(value).not.toContain(unit);
          });

          const statsCardStyle = StyleSheet.flatten(
            getByTestId("completion-stats-card").props.style
          );
          const availableCardWidth =
            320 -
            (statsCardStyle.marginHorizontal as number) * 2 -
            (statsCardStyle.padding as number) * 2;

          const { boxes, rowCount } = simulateStatsGridLayout(
            getByTestId("completion-stats-grid"),
            availableCardWidth,
            1.0
          );

          expect(rowCount).toBe(1);
          for (const box of boxes) {
            expect(box.x).toBeGreaterThanOrEqual(-0.01);
            expect(box.x + box.width).toBeLessThanOrEqual(availableCardWidth + 0.01);
          }
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              expect(boxesOverlap(boxes[i], boxes[j])).toBe(false);
            }
          }
        } finally {
          dimSpy.mockRestore();
        }
      }
    );
  });
});
