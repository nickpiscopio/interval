import React from "react";
import Svg, { Path } from "react-native-svg";
import Colors from "../constants/Colors";

export interface ResistanceBandIconProps {
  color?: string;
  size?: number;
  testID?: string;
}

/**
 * Custom minimalist SVG resistance-band loop icon matching the stroke weight
 * of Ionicons `barbell-outline` for the per-set resistance mode toggle.
 */
export const ResistanceBandIcon: React.FC<ResistanceBandIconProps> = ({
  color = Colors.primary,
  size = 18,
  testID = "resistance-band-icon",
}) => {
  return (
    <Svg
      testID={testID}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      {/* Outer stretched resistance band loop */}
      <Path
        d="M5.5 14.5C3.5 12.5 3.5 9.2 5.5 7.2L10.2 2.5C12.2 0.5 15.5 0.5 17.5 2.5L18.5 3.5C20.5 5.5 20.5 8.8 18.5 10.8L13.8 15.5C11.8 17.5 8.5 17.5 6.5 15.5L5.5 14.5Z"
        transform="translate(0, 3)"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner band ribbon opening */}
      <Path
        d="M8.5 12.5C7.6 11.6 7.6 10.1 8.5 9.2L12.2 5.5C13.1 4.6 14.6 4.6 15.5 5.5C16.4 6.4 16.4 7.9 15.5 8.8L11.8 12.5C10.9 13.4 9.4 13.4 8.5 12.5Z"
        transform="translate(0, 3)"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

export default ResistanceBandIcon;
