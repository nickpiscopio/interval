import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import Colors from "../constants/Colors";
import FontSize from "../constants/FontSize";
import Spacing, { RADIUS } from "../constants/Spacing";
import { ChartDataPoint } from "../utils/analyticsAggregation";

export interface AnalyticsLineChartProps {
  data: ChartDataPoint[];
  unitLabel: string;
  lineColor?: string;
  height?: number;
  testID?: string;
  formatValue?: (value: number) => string;
  formatDate?: (dateKey: string) => string;
}

const DEFAULT_WIDTH = 300;
const DEFAULT_HEIGHT = 180;
const PAD_TOP = 16;
const PAD_RIGHT = 14;
const PAD_BOTTOM = 28;
const PAD_LEFT = 46;
const Y_TICK_COUNT = 4;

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

export function AnalyticsLineChart({
  data,
  unitLabel,
  lineColor = Colors.primary,
  height = DEFAULT_HEIGHT,
  testID = "analytics-line-chart",
  formatValue = defaultFormatValue,
  formatDate = (dateKey) => dateKey,
}: AnalyticsLineChartProps) {
  const [containerWidth, setContainerWidth] = useState<number>(DEFAULT_WIDTH);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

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

    const values = data.map((d) => d.value);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);

    let yMin: number;
    let yMax: number;
    if (rawMin === rawMax) {
      const pad = rawMax === 0 ? 10 : Math.max(1, Math.abs(rawMax) * 0.15);
      yMin = Math.max(0, rawMin - pad);
      yMax = rawMax + pad;
    } else {
      const span = rawMax - rawMin;
      yMin = Math.max(0, rawMin - span * 0.12);
      yMax = rawMax + span * 0.12;
    }

    const yRange = Math.max(0.0001, yMax - yMin);

    const points = data.map((point, index) => {
      const x =
        data.length === 1
          ? PAD_LEFT + plotWidth / 2
          : PAD_LEFT + (index / (data.length - 1)) * plotWidth;
      const ratio = (point.value - yMin) / yRange;
      const y = PAD_TOP + plotHeight - ratio * plotHeight;
      return { x, y, point, index };
    });

    const linePath = points
      .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ");

    const baselineY = PAD_TOP + plotHeight;
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
        : "";

    const yTicks = Array.from({ length: Y_TICK_COUNT }, (_, idx) => {
      const frac = idx / (Y_TICK_COUNT - 1);
      const value = yMax - frac * (yMax - yMin);
      const y = PAD_TOP + frac * plotHeight;
      return { value, y, label: formatAxisTick(value) };
    });

    const xLabelIndices = selectXLabelIndices(points.length);

    return {
      points,
      linePath,
      areaPath,
      yTicks,
      xLabelIndices,
      baselineY,
      plotWidth,
    };
  }, [data, containerWidth, height]);

  if (!geometry) {
    return null;
  }

  const activePoint =
    selectedIndex !== null && selectedIndex < data.length
      ? data[selectedIndex]
      : null;

  const gradientId = `${testID}-area-grad`;

  return (
    <View testID={testID} style={styles.container} onLayout={handleLayout}>
      {activePoint && (
        <View style={styles.selectedBadgeRow}>
          <View style={styles.selectedBadge}>
            <Text
              testID={`${testID}-selected-badge`}
              style={styles.selectedBadgeText}
            >
              {formatDate(activePoint.dateKey)} · {formatValue(activePoint.value)} {unitLabel}
            </Text>
          </View>
        </View>
      )}

      <Svg
        testID={`${testID}-svg`}
        width={containerWidth}
        height={height}
        accessibilityRole="image"
      >
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={lineColor} stopOpacity="0.22" />
            <Stop offset="100%" stopColor={lineColor} stopOpacity="0.01" />
          </LinearGradient>
        </Defs>

        {geometry.yTicks.map((tick, idx) => (
          <React.Fragment key={`ytick-${idx}`}>
            <Line
              x1={PAD_LEFT}
              y1={tick.y}
              x2={containerWidth - PAD_RIGHT}
              y2={tick.y}
              stroke={Colors.borderDefault}
              strokeWidth={1}
              strokeDasharray="3,3"
            />
            <SvgText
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

        {geometry.areaPath.length > 0 && (
          <Path d={geometry.areaPath} fill={`url(#${gradientId})`} />
        )}

        {geometry.points.length > 1 ? (
          <Path
            testID={`${testID}-line`}
            d={geometry.linePath}
            fill="none"
            stroke={lineColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <Line
            testID={`${testID}-line`}
            x1={PAD_LEFT}
            y1={geometry.points[0].y}
            x2={containerWidth - PAD_RIGHT}
            y2={geometry.points[0].y}
            stroke={lineColor}
            strokeWidth={1.5}
            strokeDasharray="4,4"
            opacity={0.5}
          />
        )}

        {geometry.points.map((pt) => {
          const isSelected = selectedIndex === pt.index;
          return (
            <Circle
              key={pt.point.id}
              testID={`${testID}-point-${pt.index}`}
              cx={pt.x}
              cy={pt.y}
              r={isSelected ? 6 : 4.5}
              fill={isSelected ? lineColor : Colors.white}
              stroke={lineColor}
              strokeWidth={2.5}
              onPress={() =>
                setSelectedIndex((prev) => (prev === pt.index ? null : pt.index))
              }
            />
          );
        })}

        {geometry.xLabelIndices.map((pointIndex) => {
          const pt = geometry.points[pointIndex];
          const isFirst = pointIndex === 0 && geometry.points.length > 1;
          const isLast =
            pointIndex === geometry.points.length - 1 &&
            geometry.points.length > 1;
          const anchor = isFirst ? "start" : isLast ? "end" : "middle";
          return (
            <SvgText
              key={`xlabel-${pt.point.id}`}
              x={pt.x}
              y={height - 6}
              fontSize={FontSize.xs - 1}
              fill={Colors.textScale.secondary}
              textAnchor={anchor}
              fontFamily={FontSize.fontFamily.regular}
            >
              {pt.point.label}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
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
  },
});
