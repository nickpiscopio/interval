import React from "react";
import Svg, { Circle, G, Line, Path, Rect } from "react-native-svg";
import Colors from "../constants/Colors";

export interface WorkoutsTabIconProps {
  active: boolean;
  color?: string;
  size?: number;
  testID?: string;
}

/**
 * Custom lightweight barbell + timer SVG icon for the Workouts root tab.
 * Renders a filled glyph when active and an outline glyph when inactive.
 */
export const WorkoutsTabIcon: React.FC<WorkoutsTabIconProps> = ({
  active,
  color = active ? Colors.primary : Colors.textScale.secondary,
  size = 24,
  testID = "icon-workouts-tab",
}) => {
  return (
    <Svg
      testID={testID}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      {active ? (
        <G testID="workouts-tab-icon-filled">
          {/* Stopwatch crown & top button */}
          <Rect x="10" y="1.5" width="4" height="1.8" rx="0.9" fill={color} />
          {/* Filled stopwatch dial */}
          <Circle cx="12" cy="9.5" r="5.5" fill={color} />
          {/* Dial hand cutout */}
          <Path
            d="M12 6.8V9.7L14.1 10.9"
            stroke={Colors.white}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Barbell bar & filled weight plates */}
          <Rect x="2" y="16.5" width="2.5" height="5" rx="0.9" fill={color} />
          <Rect x="5.2" y="15.2" width="2.4" height="7.6" rx="0.9" fill={color} />
          <Rect x="7.6" y="18" width="8.8" height="2" rx="1" fill={color} />
          <Rect x="16.4" y="15.2" width="2.4" height="7.6" rx="0.9" fill={color} />
          <Rect x="19.5" y="16.5" width="2.5" height="5" rx="0.9" fill={color} />
        </G>
      ) : (
        <G testID="workouts-tab-icon-outline">
          {/* Stopwatch crown */}
          <Line
            x1="10"
            y1="2.2"
            x2="14"
            y2="2.2"
            stroke={color}
            strokeWidth={1.7}
            strokeLinecap="round"
          />
          {/* Outline stopwatch dial */}
          <Circle
            cx="12"
            cy="9.5"
            r="5"
            stroke={color}
            strokeWidth={1.7}
            fill="none"
          />
          {/* Dial hands */}
          <Path
            d="M12 7V9.7L13.9 10.8"
            stroke={color}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Outline barbell plates & bar */}
          <Rect
            x="2.2"
            y="16.8"
            width="2.2"
            height="4.4"
            rx="0.7"
            stroke={color}
            strokeWidth={1.6}
            fill="none"
          />
          <Rect
            x="5.3"
            y="15.6"
            width="2.2"
            height="6.8"
            rx="0.7"
            stroke={color}
            strokeWidth={1.6}
            fill="none"
          />
          <Line
            x1="7.5"
            y1="19"
            x2="16.5"
            y2="19"
            stroke={color}
            strokeWidth={1.7}
            strokeLinecap="round"
          />
          <Rect
            x="16.5"
            y="15.6"
            width="2.2"
            height="6.8"
            rx="0.7"
            stroke={color}
            strokeWidth={1.6}
            fill="none"
          />
          <Rect
            x="19.6"
            y="16.8"
            width="2.2"
            height="4.4"
            rx="0.7"
            stroke={color}
            strokeWidth={1.6}
            fill="none"
          />
        </G>
      )}
    </Svg>
  );
};

export default WorkoutsTabIcon;
