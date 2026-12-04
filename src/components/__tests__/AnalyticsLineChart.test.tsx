import React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { AnalyticsLineChart } from "../AnalyticsLineChart";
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

describe("AnalyticsLineChart", () => {
  it("renders responsive SVG line chart with points and supports point inspection", () => {
    const { getByTestId, queryByTestId } = render(
      <AnalyticsLineChart
        testID="volume-chart"
        data={samplePoints}
        unitLabel="lbs"
      />
    );

    const container = getByTestId("volume-chart");
    fireEvent(container, "layout", {
      nativeEvent: { layout: { width: 320, height: 180 } },
    });

    expect(getByTestId("volume-chart-svg")).toBeTruthy();
    expect(getByTestId("volume-chart-line")).toBeTruthy();
    expect(getByTestId("volume-chart-point-0")).toBeTruthy();
    expect(getByTestId("volume-chart-point-2")).toBeTruthy();

    expect(queryByTestId("volume-chart-selected-badge")).toBeNull();
    fireEvent.press(getByTestId("volume-chart-point-1"));
    const badge = getByTestId("volume-chart-selected-badge");
    expect(badge.props.children).toBeTruthy();
  });

  it("handles a single data point and flat series without NaN coordinates", () => {
    const single = [samplePoints[0]];
    const { getByTestId, rerender } = render(
      <AnalyticsLineChart testID="single-chart" data={single} unitLabel="kg" />
    );
    expect(getByTestId("single-chart-point-0")).toBeTruthy();

    const flat: ChartDataPoint[] = [
      { ...samplePoints[0], value: 180 },
      { ...samplePoints[1], value: 180 },
    ];
    rerender(
      <AnalyticsLineChart testID="single-chart" data={flat} unitLabel="lbs" />
    );
    const linePath = getByTestId("single-chart-line");
    expect(String(linePath.props.d)).not.toContain("NaN");
  });

  it("returns null when data is empty", () => {
    const { queryByTestId } = render(
      <AnalyticsLineChart testID="empty-chart" data={[]} unitLabel="lbs" />
    );
    expect(queryByTestId("empty-chart")).toBeNull();
  });

  it("formats selected-point badge date using custom formatDate callback", () => {
    const { getByTestId } = render(
      <AnalyticsLineChart
        testID="bw-chart"
        data={samplePoints}
        unitLabel="lbs"
        formatDate={(dateKey) => {
          const [y, m, d] = dateKey.split("-");
          return `${m}-${d}-${y}`;
        }}
      />
    );

    fireEvent.press(getByTestId("bw-chart-point-1"));
    const badge = getByTestId("bw-chart-selected-badge");
    expect(badge.props.children.join("")).toContain("05-10-2026");
  });
});
