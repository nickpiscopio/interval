import React from "react";
import { Text } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import { AnalyticsBarChart } from "../AnalyticsBarChart";
import { ChartDataPoint } from "../../utils/analyticsAggregation";

const samplePoints: ChartDataPoint[] = [
  {
    id: "p1",
    dateKey: "2026-05-01",
    timestamp: new Date(2026, 4, 1, 12).getTime(),
    label: "5/1",
    value: 1500,
  },
  {
    id: "p2",
    dateKey: "2026-05-10",
    timestamp: new Date(2026, 4, 10, 12).getTime(),
    label: "5/10",
    value: 2100,
  },
  {
    id: "p3",
    dateKey: "2026-05-20",
    timestamp: new Date(2026, 4, 20, 12).getTime(),
    label: "5/20",
    value: 2450,
  },
];

function extractSvgTextContent(node: any): string {
  if (!node) return "";
  if (typeof node.props?.content === "string") return node.props.content;
  if (typeof node.props?.children === "string") return node.props.children;
  if (Array.isArray(node.children)) {
    return node.children.map(extractSvgTextContent).join("");
  }
  return "";
}

function extractBarBoundsFromPath(d: string): {
  left: number;
  right: number;
  width: number;
} {
  const mMatch = /^M\s+([\d.]+)\s+([\d.]+)/.exec(d);
  const lastLMatches = Array.from(d.matchAll(/L\s+([\d.]+)\s+([\d.]+)/g));
  const left = mMatch ? Number(mMatch[1]) : NaN;
  const right =
    lastLMatches.length > 0
      ? Number(lastLMatches[lastLMatches.length - 1][1])
      : NaN;
  return { left, right, width: right - left };
}

describe("AnalyticsBarChart", () => {
  it("renders per-day bars with rounded top corners, Y-axis ticks, and X-axis labels", () => {
    const { getByTestId } = render(
      <AnalyticsBarChart
        testID="volume-bar-chart"
        data={samplePoints}
        unitLabel="lbs"
      />
    );

    const container = getByTestId("volume-bar-chart");
    fireEvent(container, "layout", {
      nativeEvent: { layout: { width: 320, height: 180 } },
    });

    expect(getByTestId("volume-bar-chart-svg")).toBeTruthy();

    const bar0 = getByTestId("volume-bar-chart-bar-0");
    const bar1 = getByTestId("volume-bar-chart-bar-1");
    const bar2 = getByTestId("volume-bar-chart-bar-2");
    expect(bar0).toBeTruthy();
    expect(bar1).toBeTruthy();
    expect(bar2).toBeTruthy();

    // Rounded top corners rendered via quadratic curve commands without NaN
    expect(String(bar0.props.d)).toMatch(/Q\s+[\d.]+\s+[\d.]+/);
    expect(String(bar0.props.d)).not.toContain("NaN");

    // X-axis date labels and Y-axis ticks (top formatted in k, bottom at 0)
    expect(extractSvgTextContent(getByTestId("volume-bar-chart-xlabel-0"))).toBe("5/1");
    expect(extractSvgTextContent(getByTestId("volume-bar-chart-xlabel-1"))).toBe("5/10");
    expect(extractSvgTextContent(getByTestId("volume-bar-chart-xlabel-2"))).toBe("5/20");
    expect(extractSvgTextContent(getByTestId("volume-bar-chart-ytick-0"))).toContain("k");
    expect(extractSvgTextContent(getByTestId("volume-bar-chart-ytick-3"))).toBe("0");
  });

  it("scales bar widths dynamically across sparse and dense series without overlap or NaN", () => {
    const single = [samplePoints[0]];
    const { getByTestId, rerender } = render(
      <AnalyticsBarChart testID="scale-chart" data={single} unitLabel="kg" />
    );

    fireEvent(getByTestId("scale-chart"), "layout", {
      nativeEvent: { layout: { width: 320, height: 180 } },
    });

    const singleBar = getByTestId("scale-chart-bar-0");
    const singleBounds = extractBarBoundsFromPath(String(singleBar.props.d));
    expect(singleBounds.width).toBeGreaterThan(15);
    expect(String(singleBar.props.d)).not.toContain("NaN");

    // Dense 50-day dataset (e.g. 6M / 1Y / ALL)
    const dense: ChartDataPoint[] = Array.from({ length: 50 }, (_, idx) => ({
      id: `d-${idx}`,
      dateKey: `2026-01-${String((idx % 28) + 1).padStart(2, "0")}`,
      timestamp: new Date(2026, 0, idx + 1, 12).getTime(),
      label: `1/${idx + 1}`,
      value: 10000 + idx * 150,
    }));

    rerender(
      <AnalyticsBarChart testID="scale-chart" data={dense} unitLabel="lbs" />
    );

    const firstDense = extractBarBoundsFromPath(
      String(getByTestId("scale-chart-bar-0").props.d)
    );
    const secondDense = extractBarBoundsFromPath(
      String(getByTestId("scale-chart-bar-1").props.d)
    );
    expect(firstDense.width).toBeGreaterThan(0);
    expect(firstDense.width).toBeLessThan(singleBounds.width);
    // Bars do not overlap
    expect(firstDense.right).toBeLessThanOrEqual(secondDense.left + 0.2);
    // Large values (>10k) format cleanly on Y-axis
    expect(extractSvgTextContent(getByTestId("scale-chart-ytick-0"))).toMatch(/\dk$/);
  });

  it("handles zero-value and non-finite data gracefully", () => {
    const zeroSeries: ChartDataPoint[] = [
      { ...samplePoints[0], value: 0 },
      { ...samplePoints[1], value: Number.NaN },
    ];
    const { getByTestId, queryByTestId } = render(
      <AnalyticsBarChart testID="zero-chart" data={zeroSeries} unitLabel="lbs" />
    );
    expect(getByTestId("zero-chart-svg")).toBeTruthy();
    expect(queryByTestId("zero-chart-bar-0")).toBeNull();
    expect(getByTestId("zero-chart-bar-hit-0")).toBeTruthy();
  });

  it("supports tap-to-inspect tooltip: shows on tap, switches on another bar, and dismisses on re-tap", () => {
    const { getByTestId, queryByTestId, rerender } = render(
      <AnalyticsBarChart
        testID="inspect-chart"
        data={samplePoints}
        unitLabel="lbs"
        formatDate={(dateKey) => {
          const [y, m, d] = dateKey.split("-");
          return `${m}-${d}-${y}`;
        }}
      />
    );

    expect(queryByTestId("inspect-chart-selected-badge")).toBeNull();

    // Tap bar 1 -> shows formatted date and volume
    fireEvent.press(getByTestId("inspect-chart-bar-1"));
    const badge1 = getByTestId("inspect-chart-selected-badge");
    const badge1Text = badge1.props.children.join("");
    expect(badge1Text).toContain("05-10-2026");
    expect(badge1Text).toContain("2,100");
    expect(badge1Text).toContain("lbs");

    // Tap bar 2 hit target -> switches selection to bar 2
    fireEvent.press(getByTestId("inspect-chart-bar-hit-2"));
    const badge2 = getByTestId("inspect-chart-selected-badge");
    const badge2Text = badge2.props.children.join("");
    expect(badge2Text).toContain("05-20-2026");
    expect(badge2Text).toContain("2,450");

    // Tap bar 2 again -> dismisses tooltip
    fireEvent.press(getByTestId("inspect-chart-bar-2"));
    expect(queryByTestId("inspect-chart-selected-badge")).toBeNull();

    // Re-select bar 0, then update data -> resets stale selection
    fireEvent.press(getByTestId("inspect-chart-bar-0"));
    expect(getByTestId("inspect-chart-selected-badge")).toBeTruthy();
    rerender(
      <AnalyticsBarChart
        testID="inspect-chart"
        data={[samplePoints[2]]}
        unitLabel="kg"
      />
    );
    expect(queryByTestId("inspect-chart-selected-badge")).toBeNull();
  });

  it("supports custom renderTooltip for extensibility", () => {
    const { getByTestId } = render(
      <AnalyticsBarChart
        testID="custom-tooltip-chart"
        data={samplePoints}
        unitLabel="lbs"
        renderTooltip={(pt) => (
          <Text testID="custom-tooltip-text">{`Custom:${pt.dateKey}:${pt.value}`}</Text>
        )}
      />
    );

    fireEvent.press(getByTestId("custom-tooltip-chart-bar-0"));
    expect(getByTestId("custom-tooltip-text").props.children).toBe(
      "Custom:2026-05-01:1500"
    );
  });

  it("returns null when data is empty", () => {
    const { queryByTestId } = render(
      <AnalyticsBarChart testID="empty-bar-chart" data={[]} unitLabel="lbs" />
    );
    expect(queryByTestId("empty-bar-chart")).toBeNull();
  });

  it("renders combo bar + smooth trend line overlay with unified Y-axis scaling and data dots", () => {
    const maxWeightPoints: ChartDataPoint[] = [
      {
        id: "e1",
        dateKey: "2026-05-01",
        timestamp: new Date(2026, 4, 1, 12).getTime(),
        label: "5/1",
        value: 180,
      },
      {
        id: "e2",
        dateKey: "2026-05-10",
        timestamp: new Date(2026, 4, 10, 12).getTime(),
        label: "5/10",
        value: 200,
      },
      {
        id: "e3",
        dateKey: "2026-05-20",
        timestamp: new Date(2026, 4, 20, 12).getTime(),
        label: "5/20",
        value: 210,
      },
    ];
    // Est. 1RM values exceed bar values, so unified Y-axis must scale above 260
    const lineSeries = [210, 235, 260];

    const { getByTestId } = render(
      <AnalyticsBarChart
        testID="combo-chart"
        data={maxWeightPoints}
        lineSeries={lineSeries}
        unitLabel="lbs"
      />
    );

    fireEvent(getByTestId("combo-chart"), "layout", {
      nativeEvent: { layout: { width: 320, height: 180 } },
    });

    // Both bars and trend line + dots render
    expect(getByTestId("combo-chart-bar-0")).toBeTruthy();
    expect(getByTestId("combo-chart-bar-1")).toBeTruthy();
    expect(getByTestId("combo-chart-bar-2")).toBeTruthy();

    const linePath = getByTestId("combo-chart-line");
    expect(String(linePath.props.d)).toMatch(/^M\s+[\d.]+\s+[\d.]+.*C\s+/);
    expect(String(linePath.props.d)).not.toContain("NaN");

    const dot0 = getByTestId("combo-chart-point-0");
    const dot2 = getByTestId("combo-chart-point-2");
    expect(Number(dot2.props.cy)).toBeLessThan(Number(dot0.props.cy));

    // Top Y-axis tick scales to fit the lineSeries max (260 * 1.12 = 291.2)
    const topTickText = extractSvgTextContent(getByTestId("combo-chart-ytick-0"));
    expect(Number(topTickText)).toBeGreaterThanOrEqual(260);
  });

  it("handles null gaps and single-point overlay line series gracefully", () => {
    const { getByTestId, queryByTestId, rerender } = render(
      <AnalyticsBarChart
        testID="gap-combo-chart"
        data={samplePoints}
        lineSeries={[1800, null, 2700]}
        unitLabel="lbs"
      />
    );

    expect(getByTestId("gap-combo-chart-point-0")).toBeTruthy();
    expect(queryByTestId("gap-combo-chart-point-1")).toBeNull();
    expect(getByTestId("gap-combo-chart-point-2")).toBeTruthy();
    // Isolated points separated by null produce no broken line path
    expect(queryByTestId("gap-combo-chart-line")).toBeNull();

    // Single data point with single line value renders bar + dot without line path
    rerender(
      <AnalyticsBarChart
        testID="gap-combo-chart"
        data={[samplePoints[0]]}
        lineSeries={[1800]}
        unitLabel="lbs"
      />
    );
    expect(getByTestId("gap-combo-chart-bar-0")).toBeTruthy();
    expect(getByTestId("gap-combo-chart-point-0")).toBeTruthy();
    expect(queryByTestId("gap-combo-chart-line")).toBeNull();
  });

  it("exposes accessible labels on the chart SVG and each tappable bar hit target", () => {
    const { getByTestId, rerender } = render(
      <AnalyticsBarChart
        testID="a11y-chart"
        data={samplePoints}
        unitLabel="lbs"
        formatDate={(dateKey) => {
          const [y, m, d] = dateKey.split("-");
          return `${m}/${d}/${y}`;
        }}
      />
    );

    const svg = getByTestId("a11y-chart-svg");
    expect(svg.props.accessibilityRole).toBe("image");
    expect(svg.props.accessibilityLabel).toBe(
      "Bar chart showing 3 data points in lbs"
    );

    const hit0 = getByTestId("a11y-chart-bar-hit-0");
    expect(hit0.props.accessible).toBe(true);
    expect(hit0.props.accessibilityRole).toBe("button");
    expect(hit0.props.accessibilityLabel).toBe("05/01/2026: 1,500 lbs");

    const hit2 = getByTestId("a11y-chart-bar-hit-2");
    expect(hit2.props.accessible).toBe(true);
    expect(hit2.props.accessibilityRole).toBe("button");
    expect(hit2.props.accessibilityLabel).toBe("05/20/2026: 2,450 lbs");

    rerender(
      <AnalyticsBarChart
        testID="a11y-chart"
        data={samplePoints}
        unitLabel="lbs"
        accessibilityLabel="Total volume bar chart"
      />
    );
    expect(getByTestId("a11y-chart-svg").props.accessibilityLabel).toBe(
      "Total volume bar chart"
    );
  });
});
