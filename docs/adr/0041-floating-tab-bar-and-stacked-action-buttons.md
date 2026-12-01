# ADR 0041: Translucent Floating Tab Bar and Stacked Floating Action Buttons

## Status
Accepted (Amends ADR 0015, ADR 0016 bottom dock patterns)

## Context
Previously, `SelectTimerScreen` used an anchored, full-width solid bottom dock tab bar combined with a separate full-width button panel above it for "Create Custom" and "Generate with AI". This stacked layout crowded the bottom viewport, consumed valuable screen real estate, and obscured workout list items.

## Decision
1. **Centered Half-Width Floating Navigation Bar with Sliding Indicator**:
   - Replaced the solid anchored bottom dock with a compact, icon-only floating navigation pill centered horizontally at the bottom (`left: 0`, `right: 0`, `alignItems: "center"`, `pointerEvents: "box-none"`, `bottom: Math.max(insets.bottom, 12)`), sized to ~50% of screen width (`width: "50%"`, `minWidth: 160`, `maxWidth: 240`).
   - **Clean Outer Shadow & Surface Separation**: Uses an opaque outer shadow shell (`borderRadius: RADIUS.md`, `backgroundColor: Colors.surface.card`, `SHADOWS.floating`) wrapping a clipped inner surface (`borderRadius: RADIUS.md`, `borderWidth: 1`, `borderColor: Colors.borderDefault`, `backgroundColor: Colors.surface.floatingNav`, `padding: 4`, `overflow: "hidden"`). Separating the outer elevation/shadow container from transparent tab pressables (`backgroundColor: "transparent"`) eliminates any contrasting white or shadowed box artifact beneath the deselected tab on iOS and Android.
   - **Icon-Only Tabs**:
     - Workouts tab: `timer` / `timer-outline`.
     - Exercise Library tab: `barbell` / `barbell-outline`.
   - **Animated Active Indicator Pill**: Instead of static per-tab background toggles, an absolute-positioned Reanimated `Animated.View` indicator pill (`#EFF6FF`, `borderRadius: 12`, concentric with the `4px` outer padding) sits behind the transparent tab pressables and glides horizontally between Workouts and Exercise Library using spring physics (`withSpring`) based on the measured inner track slot width (`trackWidth / 2`). Active tab icons use filled brand glyphs (`Colors.primary`), while inactive tabs use outline icons (`#6B7280`).

2. **Stacked Floating Action Buttons (FABs)**:
   - Positioned floating action buttons on the bottom right above the floating tab bar, exclusive to the Workouts tab.
   - **Generate with AI (Bottom-Right Hero FAB)**:
     - `56x56` rounded-square button (`borderRadius: RADIUS.md`, 16px) constructed with an outer elevation shadow container and an inner full-bleed touchable (`overflow: "hidden"`) containing the AI linear gradient (`["#1A6CCC", "#1ACC6C"]`), white `sparkles` icon (24px), and emerald drop shadow (`#059669`).
   - **Create Custom (Stacked Above)**:
     - `44x44` rounded-square button (`borderRadius: RADIUS.md`, 16px) styled with solid brand blue (`#1A6CCC`), white `add` (`+`) icon (24px), and elevated shadow.

3. **Content Scroll Insets**:
   - Adjusted content padding on `DraggableFlatList` and `ExerciseLibraryView` so all list items and cards scroll freely into full view above the floating tab bar and FABs.

## Consequences
- Creates a modern, lightweight, and spacious viewport that does not feel crowded.
- Establishes a strong visual hierarchy where AI generation and manual timer creation are easily accessible via dedicated FABs without competing for horizontal space.
- Retains effortless one-tap switching between Workouts and the Exercise Library.
