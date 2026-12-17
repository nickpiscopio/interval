import React from "react";
import { StyleSheet } from "react-native";

const ReactNative = require("react-native");
import * as Reanimated from "react-native-reanimated";
import { render, fireEvent, within } from "@testing-library/react-native";
import * as WorkoutColorModule from "../WorkoutColorDropdown";
import {
  WorkoutColorPalette,
  CollapsedWorkoutColorDot,
  getWorkoutColorAccentStyle,
} from "../WorkoutColorDropdown";
import { INTERVAL_COLOR_PALETTE, INTERVAL_COLORS } from "../../model/Interval";
import Colors from "../../constants/Colors";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

describe("WorkoutColorDropdown cleanup", () => {
  it("removes obsolete collapsible WorkoutColorTrigger and WorkoutColorTray exports", () => {
    expect("WorkoutColorTrigger" in WorkoutColorModule).toBe(false);
    expect("WorkoutColorTray" in WorkoutColorModule).toBe(false);
  });

  it("computes the 6px left-border accent style via getWorkoutColorAccentStyle", () => {
    expect(getWorkoutColorAccentStyle(undefined)).toBeUndefined();
    expect(getWorkoutColorAccentStyle("")).toBeUndefined();
    expect(getWorkoutColorAccentStyle(INTERVAL_COLORS.green)).toEqual({
      borderLeftWidth: 6,
      borderLeftColor: INTERVAL_COLORS.green,
    });
  });

  it("keeps selected and deselected swatches at identical resting scale (1.0) in row and grid layouts while preserving press feedback and checkmark", () => {
    const withSpringSpy = jest.spyOn(Reanimated, "withSpring");
    try {
      const onSelect = jest.fn();
      const { getByTestId, rerender } = render(
        <WorkoutColorPalette
          color={INTERVAL_COLORS.blue}
          onSelect={onSelect}
          layout="row"
        />
      );

      const assertUniformRestingScale = () => {
        const selectedSwatch = getByTestId(
          `workout-color-option-${INTERVAL_COLORS.blue}`
        );
        const unselectedSwatch = getByTestId(
          `workout-color-option-${INTERVAL_COLORS.red}`
        );
        const noneSwatch = getByTestId("workout-color-option-none");

        const selectedStyle = StyleSheet.flatten(selectedSwatch.props.style);
        const unselectedStyle = StyleSheet.flatten(unselectedSwatch.props.style);
        const noneStyle = StyleSheet.flatten(noneSwatch.props.style);

        expect(selectedStyle.transform?.[0]).toEqual({ scale: 1 });
        expect(unselectedStyle.transform?.[0]).toEqual({ scale: 1 });
        expect(noneStyle.transform?.[0]).toEqual({ scale: 1 });
        expect(within(selectedSwatch).getByTestId("icon-checkmark")).toBeTruthy();
        expect(within(unselectedSwatch).queryByTestId("icon-checkmark")).toBeNull();
      };

      // Row layout: uniform resting scale = 1.0
      assertUniformRestingScale();

      // Grid layout: uniform resting scale = 1.0
      rerender(
        <WorkoutColorPalette
          color={INTERVAL_COLORS.blue}
          onSelect={onSelect}
          layout="grid"
        />
      );
      assertUniformRestingScale();

      // Switch back to row and verify press-down / press-out spring feedback
      rerender(
        <WorkoutColorPalette
          color={INTERVAL_COLORS.blue}
          onSelect={onSelect}
          layout="row"
        />
      );

      const unselectedSwatch = getByTestId(
        `workout-color-option-${INTERVAL_COLORS.red}`
      );
      const noneSwatch = getByTestId("workout-color-option-none");

      // Press feedback on palette swatch
      withSpringSpy.mockClear();
      fireEvent(unselectedSwatch, "pressIn");
      expect(withSpringSpy).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({
          damping: expect.any(Number),
          stiffness: expect.any(Number),
        })
      );
      expect(withSpringSpy.mock.calls[0][0]).toBeLessThan(1);

      fireEvent(unselectedSwatch, "pressOut");
      expect(withSpringSpy.mock.calls[1][0]).toBe(1);

      fireEvent.press(unselectedSwatch);
      expect(onSelect).toHaveBeenCalledWith(INTERVAL_COLORS.red);

      // Press feedback and clear callback on None swatch
      withSpringSpy.mockClear();
      fireEvent(noneSwatch, "pressIn");
      expect(withSpringSpy.mock.calls[0][0]).toBeLessThan(1);
      fireEvent(noneSwatch, "pressOut");
      expect(withSpringSpy.mock.calls[1][0]).toBe(1);

      fireEvent.press(noneSwatch);
      expect(onSelect).toHaveBeenCalledWith(undefined);

      // Selected None swatch also keeps resting scale = 1.0 in both row and grid layouts
      rerender(
        <WorkoutColorPalette
          color={undefined}
          onSelect={onSelect}
          layout="row"
        />
      );
      expect(
        StyleSheet.flatten(getByTestId("workout-color-option-none").props.style)
          .transform?.[0]
      ).toEqual({ scale: 1 });

      rerender(
        <WorkoutColorPalette
          color={undefined}
          onSelect={onSelect}
          layout="grid"
        />
      );
      expect(
        StyleSheet.flatten(getByTestId("workout-color-option-none").props.style)
          .transform?.[0]
      ).toEqual({ scale: 1 });
    } finally {
      withSpringSpy.mockRestore();
    }
  });
});

describe("WorkoutColorPalette", () => {
  it("renders a borderless 1x8 row of 28px swatches starting with None followed by all 7 palette colors and accessible hitSlop", () => {
    const onSelect = jest.fn();
    const { getByTestId } = render(
      <WorkoutColorPalette
        color={undefined}
        onSelect={onSelect}
        layout="row"
      />
    );

    const palette = getByTestId("workout-color-palette");
    const paletteStyle = StyleSheet.flatten(palette.props.style);
    expect(paletteStyle.flexDirection).toBe("row");
    expect(paletteStyle.justifyContent).toBe("space-between");
    expect(paletteStyle.borderWidth).toBeUndefined();
    expect(paletteStyle.borderColor).toBeUndefined();
    expect(paletteStyle.backgroundColor).toBeUndefined();

    // Verify order: None first, followed by all 7 palette colors
    const childTestIds = React.Children.toArray(palette.props.children).map(
      (child: any) => child?.props?.testID
    );
    expect(childTestIds).toEqual([
      "workout-color-option-none",
      ...INTERVAL_COLOR_PALETTE.map((hex) => `workout-color-option-${hex}`),
    ]);

    const noneOption = getByTestId("workout-color-option-none");
    const noneStyle = StyleSheet.flatten(noneOption.props.style);
    expect(noneStyle.width).toBe(28);
    expect(noneStyle.height).toBe(28);
    expect(noneStyle.borderRadius).toBe(RADIUS.full);
    expect(noneStyle.borderColor).toBe(Colors.primary);
    expect(noneOption.props.accessibilityRole).toBe("button");
    expect(noneOption.props.accessibilityState).toEqual({ selected: true });
    expect(
      noneStyle.width + noneOption.props.hitSlop.left + noneOption.props.hitSlop.right
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(
      noneStyle.height + noneOption.props.hitSlop.top + noneOption.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    for (const hex of INTERVAL_COLOR_PALETTE) {
      const swatch = getByTestId(`workout-color-option-${hex}`);
      const swatchStyle = StyleSheet.flatten(swatch.props.style);
      expect(swatchStyle.width).toBe(28);
      expect(swatchStyle.height).toBe(28);
      expect(swatchStyle.borderRadius).toBe(RADIUS.full);
      expect(swatchStyle.backgroundColor).toBe(hex);
      expect(swatch.props.accessibilityRole).toBe("button");
      expect(swatch.props.accessibilityState).toEqual({ selected: false });
      expect(within(swatch).queryByTestId("icon-checkmark")).toBeNull();
      expect(
        swatchStyle.width + swatch.props.hitSlop.left + swatch.props.hitSlop.right
      ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
      expect(
        swatchStyle.height + swatch.props.hitSlop.top + swatch.props.hitSlop.bottom
      ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    }

    // Pressing a palette swatch calls onSelect with that color
    fireEvent.press(getByTestId(`workout-color-option-${INTERVAL_COLORS.red}`));
    expect(onSelect).toHaveBeenCalledWith(INTERVAL_COLORS.red);
  });

  it("renders a borderless 2x4 grid of 22px swatches with accessible hitSlop, checkmark on selected color, and None clearing", () => {
    const onSelect = jest.fn();
    const { getByTestId } = render(
      <WorkoutColorPalette
        color={INTERVAL_COLORS.blue}
        onSelect={onSelect}
        layout="grid"
      />
    );

    const palette = getByTestId("workout-color-palette");
    const paletteStyle = StyleSheet.flatten(palette.props.style);
    expect(paletteStyle.borderWidth).toBeUndefined();
    expect(paletteStyle.borderColor).toBeUndefined();
    expect(paletteStyle.backgroundColor).toBeUndefined();
    expect(paletteStyle.minHeight).toBe(TOUCH_TARGET.min);
    expect(paletteStyle.justifyContent).toBe("space-between");

    const row0 = getByTestId("workout-color-palette-row-0");
    const row1 = getByTestId("workout-color-palette-row-1");
    expect(StyleSheet.flatten(row0.props.style).flexDirection).toBe("row");
    expect(StyleSheet.flatten(row1.props.style).flexDirection).toBe("row");

    const row0Ids = React.Children.toArray(row0.props.children).map(
      (child: any) => child?.props?.testID
    );
    const row1Ids = React.Children.toArray(row1.props.children).map(
      (child: any) => child?.props?.testID
    );
    expect(row0Ids).toEqual([
      "workout-color-option-none",
      ...INTERVAL_COLOR_PALETTE.slice(0, 3).map(
        (hex) => `workout-color-option-${hex}`
      ),
    ]);
    expect(row1Ids).toEqual(
      INTERVAL_COLOR_PALETTE.slice(3).map(
        (hex) => `workout-color-option-${hex}`
      )
    );

    // Every swatch in 2x4 grid is 22px visually with >= 44x44 effective touch target via hitSlop
    const noneOption = getByTestId("workout-color-option-none");
    const noneStyle = StyleSheet.flatten(noneOption.props.style);
    expect(noneStyle.width).toBe(22);
    expect(noneStyle.height).toBe(22);
    expect(noneOption.props.accessibilityState).toEqual({ selected: false });
    expect(
      noneStyle.width + noneOption.props.hitSlop.left + noneOption.props.hitSlop.right
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
    expect(
      noneStyle.height + noneOption.props.hitSlop.top + noneOption.props.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    for (const hex of INTERVAL_COLOR_PALETTE) {
      const swatch = getByTestId(`workout-color-option-${hex}`);
      const swatchStyle = StyleSheet.flatten(swatch.props.style);
      expect(swatchStyle.width).toBe(22);
      expect(swatchStyle.height).toBe(22);
      expect(swatchStyle.borderRadius).toBe(RADIUS.full);
      expect(
        swatchStyle.width + swatch.props.hitSlop.left + swatch.props.hitSlop.right
      ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
      expect(
        swatchStyle.height + swatch.props.hitSlop.top + swatch.props.hitSlop.bottom
      ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

      if (hex === INTERVAL_COLORS.blue) {
        expect(swatch.props.accessibilityState).toEqual({ selected: true });
        expect(within(swatch).getByTestId("icon-checkmark")).toBeTruthy();
      } else {
        expect(swatch.props.accessibilityState).toEqual({ selected: false });
        expect(within(swatch).queryByTestId("icon-checkmark")).toBeNull();
      }
    }

    fireEvent.press(noneOption);
    expect(onSelect).toHaveBeenCalledWith(undefined);
  });

  it("renders a borderless 1x8 compactRow of 24px swatches with 14px checkmark, 20px None slash, and >= 44px touch targets on standard viewports (>= 360px)", () => {
    const dimSpy = jest.spyOn(ReactNative, "useWindowDimensions");
    try {
      for (const viewportWidth of [360, 390]) {
        dimSpy.mockReturnValue({
          width: viewportWidth,
          height: 844,
          scale: 2,
          fontScale: 1,
        });
        const onSelect = jest.fn();
        const { getByTestId, unmount } = render(
          <WorkoutColorPalette
            color={INTERVAL_COLORS.green}
            onSelect={onSelect}
            layout="compactRow"
          />
        );

        const palette = getByTestId("workout-color-palette");
        const paletteStyle = StyleSheet.flatten(palette.props.style);
        expect(paletteStyle.flexDirection).toBe("row");
        expect(paletteStyle.justifyContent).toBe("space-between");
        expect(paletteStyle.borderWidth).toBeUndefined();
        expect(paletteStyle.borderColor).toBeUndefined();
        expect(paletteStyle.backgroundColor).toBeUndefined();

        const childTestIds = React.Children.toArray(palette.props.children).map(
          (child: any) => child?.props?.testID
        );
        expect(childTestIds).toEqual([
          "workout-color-option-none",
          ...INTERVAL_COLOR_PALETTE.map((hex) => `workout-color-option-${hex}`),
        ]);

        const noneOption = getByTestId("workout-color-option-none");
        const noneStyle = StyleSheet.flatten(noneOption.props.style);
        expect(noneStyle.width).toBe(24);
        expect(noneStyle.height).toBe(24);
        expect(noneStyle.borderRadius).toBe(RADIUS.full);
        expect(noneOption.props.accessibilityState).toEqual({
          selected: false,
        });
        const noneSlash = noneOption.children[0] as any;
        expect(StyleSheet.flatten(noneSlash.props.style).width).toBe(20);
        expect(noneOption.props.hitSlop).toEqual({
          top: 10,
          bottom: 10,
          left: 10,
          right: 10,
        });
        expect(
          noneStyle.width +
            noneOption.props.hitSlop.left +
            noneOption.props.hitSlop.right
        ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
        expect(
          noneStyle.height +
            noneOption.props.hitSlop.top +
            noneOption.props.hitSlop.bottom
        ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

        // 8 compact 24px swatches (192px) fit cleanly within a compact header row
        // (360 - 58 indent - 16 right padding - 44 play slot - 1 divider - 16 gaps = 225px)
        const totalSwatchWidth =
          (1 + INTERVAL_COLOR_PALETTE.length) * noneStyle.width;
        expect(totalSwatchWidth).toBe(192);
        expect(totalSwatchWidth).toBeLessThan(225);

        for (const hex of INTERVAL_COLOR_PALETTE) {
          const swatch = getByTestId(`workout-color-option-${hex}`);
          const swatchStyle = StyleSheet.flatten(swatch.props.style);
          expect(swatchStyle.width).toBe(24);
          expect(swatchStyle.height).toBe(24);
          expect(swatchStyle.borderRadius).toBe(RADIUS.full);
          expect(swatchStyle.backgroundColor).toBe(hex);
          expect(
            swatchStyle.width +
              swatch.props.hitSlop.left +
              swatch.props.hitSlop.right
          ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);
          expect(
            swatchStyle.height +
              swatch.props.hitSlop.top +
              swatch.props.hitSlop.bottom
          ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

          if (hex === INTERVAL_COLORS.green) {
            expect(swatch.props.accessibilityState).toEqual({ selected: true });
            const checkmark = within(swatch).getByTestId("icon-checkmark");
            expect(checkmark).toBeTruthy();
            expect(checkmark.props.size).toBe(14);
          } else {
            expect(swatch.props.accessibilityState).toEqual({
              selected: false,
            });
            expect(within(swatch).queryByTestId("icon-checkmark")).toBeNull();
          }
        }

        fireEvent.press(noneOption);
        expect(onSelect).toHaveBeenCalledWith(undefined);
        unmount();
      }
    } finally {
      dimSpy.mockRestore();
    }
  });

  it("adapts compactRow on narrow viewports (320px) to 22px swatches with 13px checkmark, 19px None slash, 11px hitSlop (44px target), and <= 185px total width", () => {
    const dimSpy = jest
      .spyOn(ReactNative, "useWindowDimensions")
      .mockReturnValue({
        width: 320,
        height: 568,
        scale: 2,
        fontScale: 1,
      });
    try {
      const onSelect = jest.fn();
      const { getByTestId } = render(
        <WorkoutColorPalette
          color={INTERVAL_COLORS.green}
          onSelect={onSelect}
          layout="compactRow"
        />
      );

      const palette = getByTestId("workout-color-palette");
      const paletteStyle = StyleSheet.flatten(palette.props.style);
      expect(paletteStyle.flexDirection).toBe("row");
      expect(paletteStyle.justifyContent).toBe("space-between");

      const noneOption = getByTestId("workout-color-option-none");
      const noneStyle = StyleSheet.flatten(noneOption.props.style);
      expect(noneStyle.width).toBe(22);
      expect(noneStyle.height).toBe(22);
      const noneSlash = noneOption.children[0] as any;
      expect(StyleSheet.flatten(noneSlash.props.style).width).toBe(19);
      expect(noneOption.props.hitSlop).toEqual({
        top: 11,
        bottom: 11,
        left: 11,
        right: 11,
      });
      expect(
        noneStyle.width +
          noneOption.props.hitSlop.left +
          noneOption.props.hitSlop.right
      ).toBe(TOUCH_TARGET.icon);
      expect(
        noneStyle.height +
          noneOption.props.hitSlop.top +
          noneOption.props.hitSlop.bottom
      ).toBe(TOUCH_TARGET.icon);

      // 8 narrow-compact 22px swatches (176px) fit within 185px available on 320px phones
      const totalSwatchWidth =
        (1 + INTERVAL_COLOR_PALETTE.length) * noneStyle.width;
      expect(totalSwatchWidth).toBe(176);
      expect(totalSwatchWidth).toBeLessThanOrEqual(185);

      for (const hex of INTERVAL_COLOR_PALETTE) {
        const swatch = getByTestId(`workout-color-option-${hex}`);
        const swatchStyle = StyleSheet.flatten(swatch.props.style);
        expect(swatchStyle.width).toBe(22);
        expect(swatchStyle.height).toBe(22);
        expect(swatch.props.hitSlop).toEqual({
          top: 11,
          bottom: 11,
          left: 11,
          right: 11,
        });
        expect(
          swatchStyle.width +
            swatch.props.hitSlop.left +
            swatch.props.hitSlop.right
        ).toBe(TOUCH_TARGET.icon);

        if (hex === INTERVAL_COLORS.green) {
          const checkmark = within(swatch).getByTestId("icon-checkmark");
          expect(checkmark).toBeTruthy();
          expect(checkmark.props.size).toBe(13);
        } else {
          expect(within(swatch).queryByTestId("icon-checkmark")).toBeNull();
        }
      }

      fireEvent.press(noneOption);
      expect(onSelect).toHaveBeenCalledWith(undefined);
    } finally {
      dimSpy.mockRestore();
    }
  });

  it("normalizes off-palette colors to None and keeps CollapsedWorkoutColorDot intact", () => {
    const onSelect = jest.fn();
    const { getByTestId, rerender } = render(
      <WorkoutColorPalette color="#123456" onSelect={onSelect} />
    );

    const noneOption = getByTestId("workout-color-option-none");
    expect(noneOption.props.accessibilityState).toEqual({ selected: true });
    expect(StyleSheet.flatten(noneOption.props.style).borderColor).toBe(
      Colors.primary
    );

    // Lowercase valid hex normalizes and shows checkmark
    rerender(
      <WorkoutColorPalette
        color={INTERVAL_COLORS.green.toLowerCase()}
        onSelect={onSelect}
      />
    );
    const greenSwatch = getByTestId(
      `workout-color-option-${INTERVAL_COLORS.green}`
    );
    expect(greenSwatch.props.accessibilityState).toEqual({ selected: true });
    expect(within(greenSwatch).getByTestId("icon-checkmark")).toBeTruthy();

    // CollapsedWorkoutColorDot renders for valid palette colors and returns null for undefined/off-palette
    const {
      getByTestId: getDotByTestId,
      queryByTestId: queryDotByTestId,
      rerender: rerenderDot,
    } = render(
      <CollapsedWorkoutColorDot
        color={INTERVAL_COLORS.purple}
        testID="collapsed-dot"
      />
    );
    expect(
      StyleSheet.flatten(getDotByTestId("collapsed-dot").props.style)
        .backgroundColor
    ).toBe(INTERVAL_COLORS.purple);

    rerenderDot(
      <CollapsedWorkoutColorDot color="#123456" testID="collapsed-dot" />
    );
    expect(queryDotByTestId("collapsed-dot")).toBeNull();
  });
});
