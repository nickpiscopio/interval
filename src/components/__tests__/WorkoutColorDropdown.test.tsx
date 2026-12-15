import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import * as Reanimated from "react-native-reanimated";
import { act, render, fireEvent, within } from "@testing-library/react-native";
import {
  WorkoutColorPalette,
  WorkoutColorTrigger,
  WorkoutColorTray,
  CollapsedWorkoutColorDot,
  getWorkoutColorAccentStyle,
} from "../WorkoutColorDropdown";
import { INTERVAL_COLOR_PALETTE, INTERVAL_COLORS } from "../../model/Interval";
import Colors from "../../constants/Colors";
import { RADIUS, TOUCH_TARGET } from "../../constants/Spacing";

function ComposedWorkoutColorPicker({
  color,
  onChangeColor,
}: {
  color?: string;
  onChangeColor: (color: string | undefined) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View>
      <WorkoutColorTrigger
        color={color}
        isOpen={isOpen}
        onToggle={() => setIsOpen((prev) => !prev)}
      />
      <WorkoutColorTray
        color={color}
        isOpen={isOpen}
        onSelect={(nextColor) => {
          onChangeColor(nextColor);
          setIsOpen(false);
        }}
      />
    </View>
  );
}

describe("WorkoutColorTrigger & WorkoutColorTray", () => {
  it("renders a bare 28px slashed None circle with no pill chrome or chevron and a 44x44 effective touch target via hitSlop", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ComposedWorkoutColorPicker color={undefined} onChangeColor={onChangeColor} />
    );

    const trigger = getByTestId("workout-color-trigger");
    const triggerStyle = StyleSheet.flatten(trigger.props.style);
    expect(triggerStyle.width).toBe(36);
    expect(triggerStyle.height).toBe(36);
    expect(triggerStyle.alignItems).toBe("center");
    expect(triggerStyle.justifyContent).toBe("center");
    expect(triggerStyle.borderWidth).toBeUndefined();
    expect(triggerStyle.borderColor).toBeUndefined();
    expect(triggerStyle.backgroundColor).toBeUndefined();
    expect(triggerStyle.minWidth).toBeUndefined();

    const hitSlop = trigger.props.hitSlop;
    expect(triggerStyle.width + hitSlop.left + hitSlop.right).toBeGreaterThanOrEqual(
      TOUCH_TARGET.icon
    );
    expect(triggerStyle.height + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(
      TOUCH_TARGET.icon
    );

    expect(trigger.props.accessibilityRole).toBe("button");
    expect(trigger.props.accessibilityState).toEqual({ expanded: false });
    expect(trigger.props.accessibilityLabel).toBe("Workout color: None");

    const ring = getByTestId("workout-color-trigger-ring");
    const ringStyle = StyleSheet.flatten(ring.props.style);
    expect(ringStyle.width).toBe(36);
    expect(ringStyle.height).toBe(36);
    expect(ringStyle.borderRadius).toBe(RADIUS.full);
    expect(ringStyle.borderWidth).toBe(2);
    expect(ringStyle.padding).toBe(2);
    expect(ringStyle.borderColor).toBe(Colors.transparent);

    const noneCircle = getByTestId("workout-color-trigger-none");
    const noneCircleStyle = StyleSheet.flatten(noneCircle.props.style);
    expect(noneCircleStyle.width).toBe(28);
    expect(noneCircleStyle.height).toBe(28);
    expect(noneCircleStyle.borderRadius).toBe(RADIUS.full);
    expect(queryByTestId("workout-color-trigger-swatch")).toBeNull();
    expect(within(trigger).queryByTestId("icon-chevron-down")).toBeNull();
    expect(within(trigger).queryByTestId("icon-chevron-up")).toBeNull();
    expect(queryByTestId("workout-color-tray")).toBeNull();
  });

  it("renders a 28px filled color circle when a valid palette color is selected and normalizes off-palette values to None", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId, rerender } = render(
      <ComposedWorkoutColorPicker
        color={INTERVAL_COLORS.blue}
        onChangeColor={onChangeColor}
      />
    );

    const swatch = getByTestId("workout-color-trigger-swatch");
    const swatchStyle = StyleSheet.flatten(swatch.props.style);
    expect(swatchStyle.width).toBe(28);
    expect(swatchStyle.height).toBe(28);
    expect(swatchStyle.backgroundColor).toBe(INTERVAL_COLORS.blue);
    expect(swatchStyle.borderRadius).toBe(RADIUS.full);
    expect(queryByTestId("workout-color-trigger-none")).toBeNull();
    expect(getByTestId("workout-color-trigger").props.accessibilityLabel).toBe(
      `Workout color ${INTERVAL_COLORS.blue}`
    );

    // Off-palette value normalizes to None
    rerender(
      <ComposedWorkoutColorPicker color="#123456" onChangeColor={onChangeColor} />
    );
    expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
    expect(queryByTestId("workout-color-trigger-swatch")).toBeNull();
  });

  it("toggles the inline swatch tray and non-shifting 2px primary outer ring without chevron icons", () => {
    const onChangeColor = jest.fn();
    const { getByTestId, queryByTestId } = render(
      <ComposedWorkoutColorPicker
        color={INTERVAL_COLORS.blue}
        onChangeColor={onChangeColor}
      />
    );

    const trigger = getByTestId("workout-color-trigger");
    const closedRingStyle = StyleSheet.flatten(
      getByTestId("workout-color-trigger-ring").props.style
    );
    expect(closedRingStyle.borderColor).toBe(Colors.transparent);

    fireEvent.press(trigger);

    expect(trigger.props.accessibilityState).toEqual({ expanded: true });
    expect(within(trigger).queryByTestId("icon-chevron-up")).toBeNull();
    expect(within(trigger).queryByTestId("icon-chevron-down")).toBeNull();

    const openRingStyle = StyleSheet.flatten(
      getByTestId("workout-color-trigger-ring").props.style
    );
    expect(openRingStyle.borderColor).toBe(Colors.primary);
    expect(openRingStyle.width).toBe(closedRingStyle.width);
    expect(openRingStyle.height).toBe(closedRingStyle.height);
    expect(openRingStyle.borderWidth).toBe(2);
    expect(openRingStyle.padding).toBe(2);

    const tray = getByTestId("workout-color-tray");
    const noneOption = within(tray).getByTestId("workout-color-option-none");
    expect(noneOption.props.accessibilityRole).toBe("button");
    expect(noneOption.props.accessibilityState).toEqual({ selected: false });
    expect(StyleSheet.flatten(noneOption.props.style).borderRadius).toBe(RADIUS.full);

    for (const hex of INTERVAL_COLOR_PALETTE) {
      const option = within(tray).getByTestId(`workout-color-option-${hex}`);
      expect(option.props.accessibilityRole).toBe("button");
      expect(option.props.accessibilityState).toEqual({
        selected: hex === INTERVAL_COLORS.blue,
      });
      expect(StyleSheet.flatten(option.props.style).borderRadius).toBe(RADIUS.full);
    }

    // Pressing trigger again collapses the tray and hides the ring
    fireEvent.press(trigger);
    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(
      StyleSheet.flatten(getByTestId("workout-color-trigger-ring").props.style)
        .borderColor
    ).toBe(Colors.transparent);
    expect(within(trigger).queryByTestId("icon-chevron-down")).toBeNull();
  });

  it("selects a palette color or None and collapses the tray immediately", () => {
    function ControlledHarness() {
      const [color, setColor] = useState<string | undefined>(undefined);
      return (
        <ComposedWorkoutColorPicker color={color} onChangeColor={setColor} />
      );
    }

    const { getByTestId, queryByTestId } = render(<ControlledHarness />);

    // Open tray and pick red
    fireEvent.press(getByTestId("workout-color-trigger"));
    fireEvent.press(getByTestId(`workout-color-option-${INTERVAL_COLORS.red}`));

    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(
      StyleSheet.flatten(getByTestId("workout-color-trigger-swatch").props.style)
        .backgroundColor
    ).toBe(INTERVAL_COLORS.red);

    // Re-open tray and pick None
    fireEvent.press(getByTestId("workout-color-trigger"));
    fireEvent.press(getByTestId("workout-color-option-none"));

    expect(queryByTestId("workout-color-tray")).toBeNull();
    expect(getByTestId("workout-color-trigger-none")).toBeTruthy();
  });

  it("computes the 6px left-border accent style via getWorkoutColorAccentStyle", () => {
    expect(getWorkoutColorAccentStyle(undefined)).toBeUndefined();
    expect(getWorkoutColorAccentStyle("")).toBeUndefined();
    expect(getWorkoutColorAccentStyle(INTERVAL_COLORS.green)).toEqual({
      borderLeftWidth: 6,
      borderLeftColor: INTERVAL_COLORS.green,
    });
  });

  it("plays a spring scale press animation and animated ring-highlight transition on the trigger", () => {
    const withSpringSpy = jest.spyOn(Reanimated, "withSpring");
    try {
      const onToggle = jest.fn();
      const { getByTestId, rerender } = render(
        <WorkoutColorTrigger
          color={INTERVAL_COLORS.blue}
          isOpen={false}
          onToggle={onToggle}
        />
      );

      const trigger = getByTestId("workout-color-trigger");
      const ring = getByTestId("workout-color-trigger-ring");
      const initialStyle = StyleSheet.flatten(ring.props.style);
      expect(initialStyle.borderColor).toBe(Colors.transparent);
      expect(initialStyle.transform).toEqual([{ scale: 1 }]);

      // Press down compresses the trigger with a spring
      fireEvent(trigger, "pressIn");
      expect(withSpringSpy).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({ damping: expect.any(Number), stiffness: expect.any(Number) })
      );
      const pressedTarget = withSpringSpy.mock.calls[0][0];
      expect(pressedTarget).toBeLessThan(1);

      // Release springs back to 1
      fireEvent(trigger, "pressOut");
      const releasedTarget = withSpringSpy.mock.calls[1][0];
      expect(releasedTarget).toBe(1);

      // External open prop change animates the ring highlight smoothly via spring
      withSpringSpy.mockClear();
      rerender(
        <WorkoutColorTrigger
          color={INTERVAL_COLORS.blue}
          isOpen={true}
          onToggle={onToggle}
        />
      );
      expect(withSpringSpy).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ damping: expect.any(Number), stiffness: expect.any(Number) })
      );

      // External close prop change animates ring highlight back to 0
      withSpringSpy.mockClear();
      rerender(
        <WorkoutColorTrigger
          color={INTERVAL_COLORS.blue}
          isOpen={false}
          onToggle={onToggle}
        />
      );
      expect(withSpringSpy).toHaveBeenCalledWith(
        0,
        expect.objectContaining({ damping: expect.any(Number), stiffness: expect.any(Number) })
      );
    } finally {
      withSpringSpy.mockRestore();
    }
  });

  it("animates the swatch tray open and closed via height, opacity, and translateY before unmounting", () => {
    const pendingCallbacks: Array<(finished?: boolean) => void> = [];
    const withTimingSpy = jest
      .spyOn(Reanimated, "withTiming")
      .mockImplementation(((
        toValue: number,
        _config?: unknown,
        callback?: (finished?: boolean) => void
      ) => {
        if (typeof callback === "function") {
          pendingCallbacks.push(callback);
        }
        return toValue;
      }) as typeof Reanimated.withTiming);

    try {
      const onSelect = jest.fn();
      const { getByTestId, queryByTestId, rerender } = render(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={false}
          onSelect={onSelect}
        />
      );

      expect(queryByTestId("workout-color-tray")).toBeNull();
      expect(withTimingSpy).not.toHaveBeenCalled();

      // Open tray: animates to 1 with height, opacity, and translateY
      rerender(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={true}
          onSelect={onSelect}
        />
      );

      expect(withTimingSpy).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ duration: expect.any(Number) })
      );
      const openTray = getByTestId("workout-color-tray");
      const openTrayStyle = StyleSheet.flatten(openTray.props.style);
      expect(openTrayStyle.overflow).toBe("hidden");
      expect(openTrayStyle.opacity).toBe(1);
      expect(openTrayStyle.maxHeight).toBeGreaterThan(0);
      expect(openTrayStyle.transform).toEqual([{ translateY: 0 }]);
      expect(openTray.props.pointerEvents).toBe("auto");

      // Begin closing: stays mounted while close animation is in flight, non-interactive
      withTimingSpy.mockClear();
      rerender(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={false}
          onSelect={onSelect}
        />
      );

      expect(withTimingSpy).toHaveBeenCalledWith(
        0,
        expect.objectContaining({ duration: expect.any(Number) }),
        expect.any(Function)
      );
      const closingTray = getByTestId("workout-color-tray");
      expect(closingTray.props.pointerEvents).toBe("none");

      // Completing close animation unmounts the tray
      expect(pendingCallbacks).toHaveLength(1);
      act(() => {
        pendingCallbacks.shift()?.(true);
      });
      expect(queryByTestId("workout-color-tray")).toBeNull();

      // Re-opening mid-close ignores stale close completion callbacks
      rerender(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={true}
          onSelect={onSelect}
        />
      );
      rerender(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={false}
          onSelect={onSelect}
        />
      );
      const staleCloseCallback = pendingCallbacks.shift();
      rerender(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={true}
          onSelect={onSelect}
        />
      );
      act(() => {
        staleCloseCallback?.(true);
      });
      expect(getByTestId("workout-color-tray")).toBeTruthy();
    } finally {
      withTimingSpy.mockRestore();
    }
  });

  it("provides spring press and selection visual feedback on palette swatches and the None swatch", () => {
    const withSpringSpy = jest.spyOn(Reanimated, "withSpring");
    try {
      const onSelect = jest.fn();
      const { getByTestId } = render(
        <WorkoutColorTray
          color={INTERVAL_COLORS.blue}
          isOpen={true}
          onSelect={onSelect}
        />
      );

      const selectedSwatch = getByTestId(
        `workout-color-option-${INTERVAL_COLORS.blue}`
      );
      const unselectedSwatch = getByTestId(
        `workout-color-option-${INTERVAL_COLORS.red}`
      );
      const noneSwatch = getByTestId("workout-color-option-none");

      const selectedStyle = StyleSheet.flatten(selectedSwatch.props.style);
      const unselectedStyle = StyleSheet.flatten(unselectedSwatch.props.style);
      expect(selectedStyle.transform?.[0]).toEqual({
        scale: expect.any(Number),
      });
      expect(
        (selectedStyle.transform?.[0] as { scale: number }).scale
      ).toBeGreaterThan(
        (unselectedStyle.transform?.[0] as { scale: number }).scale
      );

      // Press feedback on palette swatch
      withSpringSpy.mockClear();
      fireEvent(unselectedSwatch, "pressIn");
      expect(withSpringSpy).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({ damping: expect.any(Number), stiffness: expect.any(Number) })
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
