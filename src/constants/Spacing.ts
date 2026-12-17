export const SPACING = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  "2xl": 40,
  "3xl": 48,
  "4xl": 56,
  "5xl": 64,
} as const;

export const RADIUS = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  full: 9999,
} as const;

export const TOUCH_TARGET = {
  icon: 44,
  min: 48,
  cta: 48,
} as const;

export const COMPACT_CONTROL = {
  chip: {
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: 14,
    hitSlop: { top: 4, bottom: 4, left: 4, right: 4 },
  },
  chipSm: {
    minHeight: 30,
    paddingVertical: 4,
    paddingHorizontal: 12,
    hitSlop: { top: 7, bottom: 7, left: 4, right: 4 },
  },
  button: {
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 16,
    hitSlop: { top: 4, bottom: 4, left: 4, right: 4 },
  },
} as const;

export const SHADOWS = {
  card: {
    shadowColor: "#000000",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1
  },
  floating: {
    shadowColor: "#000000",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
  },
  fab: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  modal: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 10,
  },
} as const;

export const SCROLL_SHADOW_HEIGHT = 12;

export const REORDER_SPRING_CONFIG = {
  damping: 28,
  mass: 0.6,
  stiffness: 220,
  overshootClamping: true,
  restSpeedThreshold: 0.5,
  restDisplacementThreshold: 0.5,
} as const;

export default {
  ...SPACING,
  radius: RADIUS,
  touchTarget: TOUCH_TARGET,
  compact: COMPACT_CONTROL,
  shadows: SHADOWS,
  reorderSpring: REORDER_SPRING_CONFIG,

  // Layout Semantic Aliases
  screen: SPACING.md, // 16px screen padding / margins
  cardGap: SPACING.sm, // 8px gap between cards and list items
  inputLabelGap: SPACING.xs, // 4px optical gap between input labels and controls

  // Backward compatibility mappings
  window: {
    padding: SPACING.lg, // 24
    small: SPACING.sm,   // 8
  },
  button: {
    vertical: SPACING.sm,     // 8
    horizontal: SPACING.lg,   // 24
    borderRadius: RADIUS.md,  // 16
    minHeight: TOUCH_TARGET.min,
  },
  input: {
    margin: SPACING.md,       // 16
    padding: SPACING.sm,      // 8
    labelMargin: SPACING.xs,  // 4
    border: {
      width: 2,
      radius: RADIUS.md,      // 16
    },
    minHeight: TOUCH_TARGET.min,
  },
};
