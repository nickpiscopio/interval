import React, { useEffect, useMemo, useState } from "react";
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Line,
  Path,
  Text as SvgText,
} from "react-native-svg";
import Colors from "../constants/Colors";
import FontSize, { VERTICAL_CENTER_TEXT_STYLE } from "../constants/FontSize";
import Spacing, { RADIUS } from "../constants/Spacing";
import { ChartDataPoint } from "../utils/analyticsAggregation";

export interface AnalyticsBarChartProps {
  data: ChartDataPoint[];
  unitLabel: string;
  barColor?: string;
  selectedBarColor?: string;
  lineSeries?: Array<number | null>;
  lineColor?: string;
  height?: number;
  testID?: string;
  accessibilityLabel?: string;
  formatValue?: (value: number) => string;
  formatDate?: (dateKey: string) => string;
  renderTooltip?: (point: ChartDataPoint, index: number) => React.ReactNode;
}

const DEFAULT_WIDTH = 300;
const DEFAULT_HEIGHT = 180;
const PAD_TOP = 16;
const PAD_RIGHT = 14;
const PAD_BOTTOM = 28;
const PAD_LEFT = 46;
const Y_TICK_COUNT = 4;
const MAX_BAR_WIDTH = 28;
const MIN_BAR_WIDTH = 1.5;
const MAX_BAR_RADIUS = 6;

function defaultFormatValue(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) >= 1000) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatAxisTick(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Math.abs(value) >= 10000) {
    return `${(value / 1000).toFixed(0)}k`;
  }
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function selectXLabelIndices(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  if (count <= 4) {
    return Array.from({ length: count }, (_, i) => i);
  }
  const mid1 = Math.round((count - 1) / 3);
  const mid2 = Math.round(((count - 1) * 2) / 3);
  return Array.from(new Set([0, mid1, mid2, count - 1]));
}

function buildRoundedTopBarPath(
  x: number,
  top: number,
  width: number,
  height: number,
  maxRadius: number
): string {
  if (width <= 0 || height <= 0) {
    return "";
  }
  const r = Math.min(maxRadius, width / 2, height);
  const right = x + width;
  const bottom = top + height;
  return [
    `M ${x.toFixed(1)} ${bottom.toFixed(1)}`,
    `L ${x.toFixed(1)} ${(top + r).toFixed(1)}`,
    `Q ${x.toFixed(1)} ${top.toFixed(1)} ${(x + r).toFixed(1)} ${top.toFixed(1)}`,
    `L ${(right - r).toFixed(1)} ${top.toFixed(1)}`,
    `Q ${right.toFixed(1)} ${top.toFixed(1)} ${right.toFixed(1)} ${(top + r).toFixed(1)}`,
    `L ${right.toFixed(1)} ${bottom.toFixed(1)}`,
    "Z",
  ].join(" ");
}

function buildSmoothLinePath(
  points: Array<{ x: number; y: number } | null>
): string {
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];

  for (const pt of points) {
    if (pt === null) {
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    } else {
      current.push(pt);
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }

  return segments
    .map((segment) => {
      const commands = [`M ${segment[0].x.toFixed(1)} ${segment[0].y.toFixed(1)}`];
      for (let i = 1; i < segment.length; i++) {
        const prev = segment[i - 1];
        const curr = segment[i];
        const midX = (prev.x + curr.x) / 2;
        commands.push(
          `C ${midX.toFixed(1)} ${prev.y.toFixed(1)}, ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`
        );
      }
      return commands.join(" ");
    })
    .join(" ");
}

export function AnalyticsBarChart({
  data,
  unitLabel,
  barColor = Colors.primary,
  selectedBarColor = Colors.primaryDark,
  lineSeries,
  lineColor = Colors.accentDark,
  height = DEFAULT_HEIGHT,
  testID = "analytics-bar-chart",
  accessibilityLabel,
  formatValue = defaultFormatValue,
  formatDate = (dateKey) => dateKey,
  renderTooltip,
}: AnalyticsBarChartProps) {
  const [containerWidth, setContainerWidth] = useState<number>(DEFAULT_WIDTH);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIndex(null);
  }, [data]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.floor(event.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== containerWidth) {
      setContainerWidth(nextWidth);
    }
  };

  const geometry = useMemo(() => {
    if (data.length === 0) {
      return null;
    }

    const plotWidth = Math.max(40, containerWidth - PAD_LEFT - PAD_RIGHT);
    const plotHeight = Math.max(40, height - PAD_TOP - PAD_BOTTOM);
    const baselineY = PAD_TOP + plotHeight;

    const barMax = Math.max(
      ...data.map((d) => (Number.isFinite(d.value) ? d.value : 0))
    );
    const lineMax =
      lineSeries && lineSeries.length > 0
        ? Math.max(
            0,
            ...lineSeries.map((v) => (v !== null && Number.isFinite(v) ? v : 0))
          )
        : 0;
    const rawMax = Math.max(barMax, lineMax);
    const yMin = 0;
    const yMax = rawMax > 0 ? rawMax * 1.12 : 10;
    const yRange = Math.max(0.0001, yMax - yMin);

    const slotWidth = plotWidth / data.length;
    const gap =
      slotWidth <= 4
        ? Math.max(0.5, slotWidth * 0.2)
        : Math.min(10, Math.max(2, slotWidth * 0.3));
    const barWidth = Math.max(
      MIN_BAR_WIDTH,
      Math.min(MAX_BAR_WIDTH, slotWidth - gap)
    );

    const bars = data.map((point, index) => {
      const safeValue = Number.isFinite(point.value) ? Math.max(0, point.value) : 0;
      const ratio = (safeValue - yMin) / yRange;
      const barHeight = Math.max(safeValue > 0 ? 2 : 0, ratio * plotHeight);
      const slotLeft = PAD_LEFT + index * slotWidth;
      const centerX = slotLeft + slotWidth / 2;
      const x = centerX - barWidth / 2;
      const top = baselineY - barHeight;
      const path = buildRoundedTopBarPath(
        x,
        top,
        barWidth,
        barHeight,
        MAX_BAR_RADIUS
      );
      return {
        point,
        index,
        x,
        top,
        centerX,
        barWidth,
        barHeight,
        slotLeft,
        slotWidth,
        path,
      };
    });

    const lineSlots: Array<{ index: number; x: number; y: number; value: number } | null> =
      lineSeries
        ? bars.map((bar, index) => {
            const rawVal = lineSeries[index];
            if (rawVal === null || rawVal === undefined || !Number.isFinite(rawVal)) {
              return null;
            }
            const safeVal = Math.max(0, rawVal);
            const ratio = (safeVal - yMin) / yRange;
            const y = baselineY - ratio * plotHeight;
            return { index, x: bar.centerX, y, value: safeVal };
          })
        : [];
    const linePath = buildSmoothLinePath(lineSlots);
    const linePoints = lineSlots.filter(
      (pt): pt is { index: number; x: number; y: number; value: number } =>
        pt !== null
    );

    const yTicks = Array.from({ length: Y_TICK_COUNT }, (_, idx) => {
      const frac = idx / (Y_TICK_COUNT - 1);
      const value = yMax - frac * (yMax - yMin);
      const y = PAD_TOP + frac * plotHeight;
      return { value, y, label: formatAxisTick(value) };
    });

    const xLabelIndices = selectXLabelIndices(bars.length);

    return {
      bars,
      linePath,
      linePoints,
      yTicks,
      xLabelIndices,
      baselineY,
      plotWidth,
      plotHeight,
      barWidth,
    };
  }, [data, lineSeries, containerWidth, height]);

  if (!geometry) {
    return null;
  }

  const activePoint =
    selectedIndex !== null && selectedIndex < data.length
      ? data[selectedIndex]
      : null;

  const handleToggleBar = (index: number) => {
    setSelectedIndex((prev) => (prev === index ? null : index));
  };

  const resolvedAccessibilityLabel =
    accessibilityLabel ??
    `Bar chart showing ${data.length} data ${data.length === 1 ? "point" : "points"} in ${unitLabel}`;

  return (
    <View testID={testID} style={styles.container} onLayout={handleLayout}>
      {activePoint !== null && selectedIndex !== null && (
        <View style={styles.selectedBadgeRow}>
          {renderTooltip ? (
            renderTooltip(activePoint, selectedIndex)
          ) : (
            <View style={styles.selectedBadge}>
              <Text
                testID={`${testID}-selected-badge`}
                style={styles.selectedBadgeText}
              >
                {formatDate(activePoint.dateKey)} · {formatValue(activePoint.value)}{" "}
                {unitLabel}
              </Text>
            </View>
          )}
        </View>
      )}

      <View style={styles.chartWrap}>
        <Svg
          testID={`${testID}-svg`}
          width={containerWidth}
          height={height}
          accessibilityRole="image"
          accessibilityLabel={resolvedAccessibilityLabel}
        >
        {geometry.yTicks.map((tick, idx) => (
          <React.Fragment key={`ytick-${idx}`}>
            <Line
              x1={PAD_LEFT}
              y1={tick.y}
              x2={containerWidth - PAD_RIGHT}
              y2={tick.y}
              stroke={Colors.borderDefault}
              strokeWidth={1}
              strokeDasharray={idx === geometry.yTicks.length - 1 ? undefined : "3,3"}
            />
            <SvgText
              testID={`${testID}-ytick-${idx}`}
              x={PAD_LEFT - 8}
              y={tick.y + 4}
              fontSize={FontSize.xs - 1}
              fill={Colors.textScale.secondary}
              textAnchor="end"
              fontFamily={FontSize.fontFamily.regular}
            >
              {tick.label}
            </SvgText>
          </React.Fragment>
        ))}

        {geometry.bars.map((bar) => {
          const isSelected = selectedIndex === bar.index;
          const hasSelection = selectedIndex !== null;
          return (
            <React.Fragment key={bar.point.id}>
              {bar.path.length > 0 && (
                <Path
                  testID={`${testID}-bar-${bar.index}`}
                  d={bar.path}
                  fill={isSelected ? selectedBarColor : barColor}
                  opacity={hasSelection && !isSelected ? 0.5 : 1}
                  onPress={() => handleToggleBar(bar.index)}
                />
              )}
            </React.Fragment>
          );
        })}

        {geometry.linePath.length > 0 && (
          <Path
            testID={`${testID}-line`}
            d={geometry.linePath}
            fill="none"
            stroke={lineColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {geometry.linePoints.map((pt) => {
          const isSelected = selectedIndex === pt.index;
          return (
            <Circle
              key={`line-pt-${pt.index}`}
              testID={`${testID}-point-${pt.index}`}
              cx={pt.x}
              cy={pt.y}
              r={isSelected ? 5 : 3.5}
              fill={isSelected ? lineColor : Colors.white}
              stroke={lineColor}
              strokeWidth={2}
              onPress={() => handleToggleBar(pt.index)}
            />
          );
        })}

        {geometry.xLabelIndices.map((barIndex) => {
          const bar = geometry.bars[barIndex];
          const isFirst = barIndex === 0 && geometry.bars.length > 1;
          const isLast =
            barIndex === geometry.bars.length - 1 && geometry.bars.length > 1;
          const anchor = isFirst ? "start" : isLast ? "end" : "middle";
          const labelX = isFirst
            ? Math.max(PAD_LEFT, bar.x)
            : isLast
              ? Math.min(containerWidth - PAD_RIGHT, bar.x + bar.barWidth)
              : bar.centerX;
          return (
            <SvgText
              key={`xlabel-${bar.point.id}`}
              testID={`${testID}-xlabel-${barIndex}`}
              x={labelX}
              y={height - 6}
              fontSize={FontSize.xs - 1}
              fill={Colors.textScale.secondary}
              textAnchor={anchor}
              fontFamily={FontSize.fontFamily.regular}
            >
              {bar.point.label}
            </SvgText>
          );
        })}
        </Svg>

        {geometry.bars.map((bar) => (
          <Pressable
            key={`hit-${bar.point.id}`}
            testID={`${testID}-bar-hit-${bar.index}`}
            accessible
            accessibilityRole="button"
            accessibilityLabel={`${formatDate(bar.point.dateKey)}: ${formatValue(bar.point.value)} ${unitLabel}`}
            style={[
              styles.barHitTarget,
              {
                left: bar.slotLeft,
                top: PAD_TOP,
                width: bar.slotWidth,
                height: geometry.plotHeight,
              },
            ]}
            onPress={() => handleToggleBar(bar.index)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  chartWrap: {
    position: "relative",
  },
  barHitTarget: {
    position: "absolute",
  },
  selectedBadgeRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: Spacing.xs,
  },
  selectedBadge: {
    backgroundColor: Colors.surface.tintActive,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: RADIUS.sm,
  },
  selectedBadgeText: {
    fontFamily: FontSize.fontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    ...VERTICAL_CENTER_TEXT_STYLE,
  },
});
