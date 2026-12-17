import Colors from "../Colors";
import Spacing, { COMPACT_CONTROL, SHADOWS, TOUCH_TARGET } from "../Spacing";
import FontSize from "../FontSize";
import Layout from "../Layout";

describe("Style Constants", () => {
  it("exports valid theme colors and resolves transparent token cleanly", () => {
    expect(Colors.light.text).toBeTruthy();
    expect(Colors.dark.text).toBeTruthy();
    expect(Colors.primary).toBeTruthy();
    expect(Colors.transparent).toBe("transparent");
    expect(Colors.background.button.image.transparent).toBe("transparent");
  });

  it("exports valid spacing tokens", () => {
    expect(Spacing.xs).toBeGreaterThan(0);
    expect(Spacing.sm).toBeGreaterThan(0);
    expect(Spacing.md).toBeGreaterThan(0);
    expect(Spacing.lg).toBeGreaterThan(0);
    expect(Spacing.xl).toBeGreaterThan(0);
  });

  it("exports optical input label spacing tokens and 16px input border radius", () => {
    expect(Spacing.inputLabelGap).toBe(4);
    expect(Spacing.input.labelMargin).toBe(4);
    expect(Spacing.input.border.radius).toBe(16);
  });

  it("enforces standardized 48px CTA button height, 16px button radius, and stabilized reorder spring", () => {
    expect(Spacing.touchTarget.cta).toBe(48);
    expect(Spacing.touchTarget.icon).toBe(44);
    expect(Spacing.button.minHeight).toBe(48);
    expect(Spacing.button.borderRadius).toBe(16);
    expect(Spacing.reorderSpring.mass).toBeGreaterThanOrEqual(0.5);
    expect(Spacing.reorderSpring.overshootClamping).toBe(true);
  });

  it("defines compact sizing tokens for non-full-width chips/pills and primary buttons with >= 44px effective touch targets", () => {
    expect(COMPACT_CONTROL.chip.minHeight).toBe(36);
    expect(COMPACT_CONTROL.chip.paddingVertical).toBe(6);
    expect(COMPACT_CONTROL.chip.paddingHorizontal).toBe(14);
    expect(
      COMPACT_CONTROL.chip.minHeight +
        COMPACT_CONTROL.chip.hitSlop.top +
        COMPACT_CONTROL.chip.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    expect(COMPACT_CONTROL.chipSm.minHeight).toBe(30);
    expect(COMPACT_CONTROL.chipSm.paddingVertical).toBe(4);
    expect(COMPACT_CONTROL.chipSm.paddingHorizontal).toBe(12);
    expect(
      COMPACT_CONTROL.chipSm.minHeight +
        COMPACT_CONTROL.chipSm.hitSlop.top +
        COMPACT_CONTROL.chipSm.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    expect(COMPACT_CONTROL.button.minHeight).toBe(40);
    expect(COMPACT_CONTROL.button.paddingVertical).toBe(8);
    expect(COMPACT_CONTROL.button.paddingHorizontal).toBe(16);
    expect(
      COMPACT_CONTROL.button.minHeight +
        COMPACT_CONTROL.button.hitSlop.top +
        COMPACT_CONTROL.button.hitSlop.bottom
    ).toBeGreaterThanOrEqual(TOUCH_TARGET.icon);

    expect(Spacing.compact).toBe(COMPACT_CONTROL);
  });

  it("defines SHADOWS.fab with a neutral black drop shadow and no green tint", () => {
    expect(SHADOWS.fab).toEqual({
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.15,
      shadowRadius: 8,
      elevation: 6,
    });
    expect(Spacing.shadows.fab).toBe(SHADOWS.fab);
  });

  it("exports valid font sizes and line heights including 14px primary button title", () => {
    expect(FontSize.xs).toBeGreaterThan(0);
    expect(FontSize.sm).toBe(14);
    expect(FontSize.md).toBeGreaterThan(0);
    expect(FontSize.lg).toBeGreaterThan(0);
    expect(FontSize.lineHeight.md).toBeGreaterThan(FontSize.md);
    expect(FontSize.button.title).toBe(FontSize.sm);
  });

  it("exports valid layout dimensions", () => {
    expect(Layout.window.width).toBeGreaterThan(0);
    expect(Layout.window.height).toBeGreaterThan(0);
    expect(Layout.isSmallDevice).toBeDefined();
  });
});
