# Dynamic Scroll Shadows as a Shared Design-Library Primitive

Scrollable screens with fixed headers or docked bottom action footers need subtle depth separation only while content actually extends beneath the header or below the visible viewport, without blocking touch interactions on underlying cards or controls. Previously, individual screens (`SelectTimerScreen`, `CreateTimerScreen`, `CreateRoutineScreen`, `AwardsScreen`, and `ExerciseLibraryView`) re-implemented ad-hoc `LinearGradient` overlays, scroll-state booleans, and threshold calculations inline, which led to duplicated boilerplate and left newer screens without scroll shadows. We standardize dynamic scroll shadows as a single reusable design-library primitive consisting of:

- **Design Tokens**: `Colors.scrollShadowTop` (`["rgba(0, 0, 0, 0.15)", "rgba(0, 0, 0, 0.05)", "transparent"]`), `Colors.scrollShadowBottom` (`["transparent", "rgba(0, 0, 0, 0.05)", "rgba(0, 0, 0, 0.15)"]`), and `SCROLL_SHADOW_HEIGHT` (`12` px) in `src/constants/Colors.ts` and `src/constants/Spacing.ts`.
- **State Hook (`src/hooks/useScrollShadow.ts`)**: `useScrollShadow()` tracks scroll offset, content height, and viewport height across `ScrollView`, `FlatList`, `BottomSheetScrollView` (via `scrollProps` with `scrollEventThrottle: 16`), and `ReorderableList` (via `onScrollStateChange`). `showTopShadow` is `true` strictly when `contentOffset.y > 0` (ignoring iOS negative overscroll bounce) and returns to `false` at the top; `showBottomShadow` is `true` strictly when `viewportHeight > 0` and remaining scrollable content below the viewport exceeds the bottom threshold (1 px default), hiding once scrolled to the bottom or when content fits within the viewport.
- **Overlay Component (`src/components/ScrollShadow.tsx`)**: `<ScrollShadow edge="top" | "bottom" visible={...} offset={...} />` renders an absolute-positioned 12px `LinearGradient` with `pointerEvents="none"` and returns `null` when `visible` is `false`.

## Considered Options

- **Continue per-screen inline `LinearGradient` and `isScrolled` state**: Duplicates color stops, height, `pointerEvents="none"`, and bottom-overflow math in every screen, causing drift and omissions on new screens.
- **Static divider lines or permanent header/footer elevation shadows**: Always visible even when lists are unscrolled or fit completely in the viewport, adding unnecessary visual noise on short screens.
- **Custom wrapper component replacing `ScrollView` / `FlatList` / `ReorderableList`**: Forces screens to give up direct access to specialized list primitives (`ReorderableList`, `BottomSheetScrollView`, `FlatList`) or re-wrap every prop signature; separating the `useScrollShadow` hook from the `ScrollShadow` overlay preserves full composability across all scrollable primitives.

## Consequences

- All scrollable screens with fixed headers and/or docked footers must use `useScrollShadow` + `ScrollShadow` instead of inline `LinearGradient` shadow overlays.
- Top and bottom shadow color stops and height (`12px`) are owned in one place (`Colors.scrollShadowTop`, `Colors.scrollShadowBottom`, `SCROLL_SHADOW_HEIGHT`), so visual refinements propagate app-wide automatically.
- Touch targets beneath the 12px edge gradients remain fully interactive because `ScrollShadow` always sets `pointerEvents="none"` and unmounts (`null`) when not needed.
