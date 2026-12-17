# 16. Design System Tokens and Standards

We decided to establish a comprehensive, single-source-of-truth design system covering color tokens, typography scales, spacing aliases, surface semantics, shadow presets, corner radii hierarchy, and modal/bottom sheet transitions with 100% token enforcement (zero hardcoded values).

1. **Color Palette & Actions**:
   - **Primary Brand**: Solid `#1A6CCC` (`Colors.primary`) for all primary blue CTAs, active highlights, and header actions (no gradients on standard primary blue buttons).
   - **AI Features**: Left-to-Right linear gradient (`["#1A6CCC", "#1ACC6C"]`, `start: { x: 0, y: 0 }`, `end: { x: 1, y: 0 }`) reserved exclusively for Generate Timer buttons.
   - **Destructive**: `#E63946` border/text with `#FFF5F5` surface (`Colors.destructiveSurface`).
   - **Neutral Action**: `#4B5563` text/icon with `#D1D5DB` border and `#F3F4F6` surface (`Colors.neutralAction.surface`).
   - **Semantic Text Scale**: `primary: "#1F2937"`, `heading: "#374151"`, `secondary: "#6B7280"`, `muted: "#9CA3AF"`, `inactive: "#D1D5DB"`, `inverse: "#FFFFFF"`.
   - **Surfaces & Overlays**: `surface.screen: "#F9FAFB"`, `surface.card: "#FFFFFF"`, `surface.tintActive: "#EFF6FF"`, `surface.floatingNav: "rgba(255, 255, 255, 0.88)"`, `surface.overlay: "rgba(0, 0, 0, 0.4)"`, `surface.toast: "rgba(31, 41, 55, 0.85)"` (translucent dark toast pill with `Colors.textScale.inverse` text and `elevation: 0` over `SHADOWS.floating` to prevent opaque Android elevation artifacts).
   - **Borders**: `borderDefault: "#E5E7EB"`, `borderInput: "#D1D5DB"`.

2. **Spacing & 4-Tier Corner Radii Hierarchy**:
   - **Scale**: Multiples of 8 with micro steps (`xxs: 2`, `xs: 4`, `sm: 8`, `md: 16`, `lg: 24`, `xl: 32`, `2xl: 40`, `3xl: 48`, `4xl: 56`, `5xl: 64`).
   - **Layout Aliases**: `Spacing.screen: 16` (`Spacing.md`), `Spacing.cardGap: 8` (`Spacing.sm`), `Spacing.inputLabelGap: 4` (`Spacing.xs`).
   - **Corner Radii Rules**:
     - `RADIUS.sm` (**8px**): Non-button chips, badges, and metadata pills.
     - `RADIUS.md` (**16px**): Universal standard for all buttons (primary/secondary CTAs, 44x44 icon buttons, and alert dialog buttons), all text inputs and search fields, content cards, banners, dialogs, bottom sheets, floating navigation bar, stacked create/generate FABs, and grouped containers.
     - `RADIUS.full` (**9999px / Circular**): Status pills and circular header navigation icons.
   - **Touch Targets**: `touchTarget.icon: 44`, `touchTarget.min: 48`, `touchTarget.cta: 48`.

3. **Standardized Shadow Presets (`SHADOWS`)**:
   - `SHADOWS.card`: Ambient directional elevation for surface cards (`shadowOffset: { width: 2, height: 2 }`, `shadowOpacity: 0.05`, `shadowRadius: 4`, `elevation: 1`).
   - `SHADOWS.floating`: Medium directional elevation for floating panels & bottom cards (`shadowOffset: { width: 4, height: 4 }`, `shadowOpacity: 0.1`, `shadowRadius: 12`, `elevation: 6`).
   - `SHADOWS.fab`: Vibrant colored drop shadow for primary & AI floating action buttons (`shadowOffset: { width: 3, height: 3 }`, `shadowOpacity: 0.3`, `shadowRadius: 6`, `elevation: 6`).
   - `SHADOWS.modal`: Deep backdrop elevation for modals and bottom sheets (`shadowOffset: { width: 0, height: -4 }`, `shadowOpacity: 0.15`, `shadowRadius: 16`, `elevation: 10`).

4. **Component Primitives Standards**:
   - **Universal Bold Button Typography**: 100% of buttons with text (primary CTAs, secondary action cards, text/ghost links, dialog buttons, modal actions) must use bold lettering (`fontFamily: "Poppins-Bold"` / `fontWeight: "700"`).
   - **Icon + Text Button Padding**: Buttons containing both an icon and text must maintain enhanced internal breathing room with `gap: Spacing.sm` (8px) or `marginRight: Spacing.sm` between icon and label, `paddingHorizontal: Spacing.lg` (24px), and `paddingVertical: Spacing.md` (16px).
   - **Primary & Secondary CTA Buttons**: Standardized `FontSize.button.title` (**16px**), `fontFamily: "Poppins-Bold"`, `minHeight: TOUCH_TARGET.cta` (**48px**, matching `TOUCH_TARGET.min`), consistent full-width stretch when stacked, and `borderRadius: RADIUS.md` (**16px**). Primary blue buttons use solid `Colors.primary` (zero gradients; gradients are reserved exclusively for Generate Timer buttons). Paired secondary buttons match the exact `16px` bold typography, `48px` height, and full-width proportions with an `8px` (`Spacing.sm`) vertical gap.
   - **Alert Dialog Buttons**: Two-button confirmation and validation alerts (`CustomAlertModal`) use an equal 50/50 side-by-side row (`flexDirection: "row"`, `flex: 1`, `gap: Spacing.sm`), `borderRadius: RADIUS.md` (**16px**), `minHeight: TOUCH_TARGET.min` (**48px**), and bold vertically centered text (`Poppins-Bold`, `VERTICAL_CENTER_TEXT_STYLE`). Action hierarchy uses soft-tinted tonal pills and a transparent ghost cancel action: positive (`default`) buttons use `Colors.surface.tintActive` surface with `Colors.primary` text, negative (`destructive`) buttons use `Colors.destructiveSurface` surface with `Colors.destructive` text, and `cancel` buttons use `Colors.transparent` background with `Colors.neutralAction.text` text.
   - **Header Back Buttons**: Left-aligned, transparent background (`backgroundColor: "transparent"`), 44x44 touch target (`TOUCH_TARGET.icon`), `activeOpacity: 0.6` press feedback (no haptic trigger), with standard arrow icon (`name="arrow-back"`, 24px, `Colors.textScale.primary`). Applies an optical alignment offset (`marginLeft: -10`, calculated as `-(TOUCH_TARGET.icon - 24) / 2`) so the arrow glyph aligns flush to the 16px screen content grid while preserving vertical centering with adjacent header titles.
   - **Icon Buttons**: Fixed `TOUCH_TARGET.icon` (44px) or `TOUCH_TARGET.min` (48px) with `borderRadius: RADIUS.md` (**16px**) for all square action and control-panel buttons (or `RADIUS.full` for circular navigation/floating buttons). Header edge action buttons apply optical offset (`marginRight: -10`) to align outer glyph edges flush with the 16px content margin. Touch targets must never use spillover `hitSlop` that leaks into header whitespace. 4 standard variants: `primary`, `neutral`, `destructive`, `ghost`.
   - **Cards & Containers**: Clean borderless surface cards with `backgroundColor: Colors.surface.card`, `borderRadius: RADIUS.md`, `padding: Spacing.md`, `...SHADOWS.card` (no outer border). In scrollable lists, items own `marginHorizontal: Spacing.md` (16px) and item-level boundary margins (first/last element spacing) within an unclipped scroll container, ensuring drop shadows (`SHADOWS.card`) render without left/right boundary clipping and scroll cleanly under headers.
   - **Text Fields / Inputs**: `minHeight: TOUCH_TARGET.min` (48px), `backgroundColor: Colors.surface.screen`, flat 1px solid border (`borderWidth: 1`, `borderColor: Colors.borderInput`) with zero drop shadow or elevation, `borderRadius: RADIUS.md` (**16px**), and `color: Colors.textScale.primary`. Input Labels (`FontSize.xs: 12`, `lineHeight: FontSize.lineHeight.xs` (16), `Poppins-Bold`, `Colors.textScale.secondary`) sit `Spacing.inputLabelGap` (**4px**) above their controls.

5. **Dynamic Header Elevation & Scroll Shadows**:
   - **Unscrolled State (`offsetY <= 0`)**: In-screen navigation headers blend seamlessly into the screen background (`backgroundColor: Colors.surface.screen`) with zero borders and zero drop shadows.
   - **Scrolled State (`offsetY > 0`)**: As content scrolls underneath the fixed header, a dynamic 12px directional gradient shadow (`colors: ["rgba(0, 0, 0, 0.15)", "rgba(0, 0, 0, 0.05)", "transparent"]`) appears immediately below the header (`zIndex: 9`, `pointerEvents: "none"`), establishing natural visual depth across `SelectTimerScreen`, `AwardsScreen`, and `CreateTimerScreen`.
   - **Dynamic Type & Accessibility**: Containers containing text must use `minHeight` rather than rigid fixed `height` to allow natural flex expansion without clipping when users increase device text size.
   - **Scrollable Insets & Floating Actions**: Scrollable lists and views with fixed/docked bottom action bars (e.g., `CompletionScreen`, `CreateTimerScreen`) must float docked actions with `paddingHorizontal: Spacing.screen` (16px) and safe-area bottom insets, while providing a dynamic scroll bottom padding cushion equal to the action bar's measured height so all content remains fully viewable.

6. **Bottom Sheets & Modals Standard**:
   - **Backdrop**: Translucent darkened overlay (`Colors.surface.overlay`) with animated opacity fade-in.
   - **Sheet Transitions**: Slide-up transition (`animationType="slide"`).
   - **Top Corners**: Rounded top corners (`borderTopLeftRadius: RADIUS.md`, `borderTopRightRadius: RADIUS.md`, 16px).
   - **Single Implementation**: All sheets render through one shared sheet frame component that owns the backdrop, surface, corners, shadow, sizing, gestures, padding, and back handling. Each sheet owns its own header.
   - **No Drag Handle**: Sheets render no drag handle. Users never resize a sheet.
   - **Automatic Sizing**: Every sheet sizes to its content, capped at 90% of screen height; content beyond the cap scrolls. Size changes animate.
   - **Single-Overlay Rule**: Bottom sheets and alerts must never open on top of another bottom sheet or modal. The shared sheet frame enforces `stackBehavior="replace"` so sheets never stack; multi-step flows inside a sheet must use in-sheet view replacement with back navigation.
   - **Dismissal**: The sheet's own header button (checkmark / close), tapping the backdrop, or the Android back button (identical to a backdrop tap; in-sheet drill-down views consume back presses to step back one view before closing the sheet). Swipe/pan dismissal is disabled so scrolling can never close a sheet. The checkmark save button uses a strict 44x44 touch target with zero `hitSlop` spillover and `marginRight: -10` optical alignment so the glyph sits flush 16px from the right boundary.
   - **Sheet Spacing**: Content padding is `Spacing.md` (16px) on the sides and on top; bottom padding is `insets.bottom + Spacing.md` for padded sheets and `insets.bottom` for `noPadding` sheets. Sections are separated by `Spacing.lg` (24px), Input Labels sit `Spacing.inputLabelGap` (**4px**) above their controls, and chip/pill/swatch palettes have no extra inner padding so they align with input edges.
   - **Zero-Padding Sheet Header Spacing**: Sheets using `noPadding` for edge-to-edge scrolling must apply `Spacing.md` (16px) padding on the top, left, and right of their header and `Spacing.md` (16px) spacing below the header row to the first content element, with no bottom border unless explicitly required.

7. **Standardized Loading Indicator System**:
   - **Full Viewport Replacement**: Centered loading indicator (`ActivityIndicator size="large" color={Colors.primary}`).
   - **Minimum Display Duration**: 2000 ms floor to eliminate screen micro-flicker and provide stable visual feedback.

8. **Single Icon Library Policy (`Ionicons`)**:
   - **Standard Library**: `Ionicons` (from `@expo/vector-icons`) is the sole standard icon library across all screens and components so outline stroke weights and visual balance stay consistent everywhere. Paired action icons must match sizes (e.g., the allowlisted `MaterialCommunityIcons` `pencil-outline` edit icon and `Ionicons` `trash-outline` delete icon in Analytics both use `size={20}`).
   - **Explicit Allowlisted Exceptions**:
     - `ResistanceBandIcon` (`src/components/ResistanceBandIcon.tsx`): Custom SVG icon preserved for Fitness Band Tracking across creating, editing, and performing Weight Lifting Workouts.
     - `WorkoutsTabIcon` (`src/components/WorkoutsTabIcon.tsx`): Custom SVG icon preserved for the Workouts tab in the Floating Navigation Bar.
     - `MaterialIcons` `drag-indicator`: 6-dot drag grip icon permitted exclusively for drag-and-drop reorder handles in `CreateRoutineScreen`, `CreateTimerScreen`, `CreateLiftingWorkoutScreen`, and `SelectTimerScreen`.
     - `MaterialCommunityIcons` `pencil-outline`: User-authorized exception for edit-pencil affordances because the Material Community outline pencil glyph is crisper and more recognizable than the Ionicons pencil glyph. Permitted exclusively in three modules at their established sizes: `AnalyticsTabView` (`src/components/AnalyticsTabView.tsx`, size 20, paired with `Ionicons` `trash-outline` at size 20), `GenerateLiftingWorkoutScreen` (`src/screens/GenerateLiftingWorkoutScreen.tsx`, size 18), and `RoutineDetailScreen` (`src/screens/RoutineDetailScreen.tsx`, size 24).
   - **Automated Enforcement**: Enforced repository-wide by `src/__tests__/IconStandardizationCompliance.test.ts`, which fails CI if any non-allowlisted icon library, any non-grip `MaterialIcons` glyph, or any non-`pencil-outline` / non-allowlisted `MaterialCommunityIcons` usage is imported or rendered in source files.

9. **Mandatory Vertical Text Centering Standard**:
   - **Shared Alignment Token & Primitives**: All buttons, chips, pills, segmented controls, menu items, and single-line or compact text inputs MUST vertically center their text on both iOS and Android using `VERTICAL_CENTER_TEXT_STYLE` (`{ includeFontPadding: false, textAlignVertical: "center" }`) from `src/constants/FontSize.ts`. This standard is baked directly into shared primitives (`PrimaryButton`, `SelectableChip`, `Input`, `IntervalInput`, `KeyboardViewportTextInput`, `EditorKebabMenu`, and `editorHeaderStyles.headerTextInput`).
   - **Multiline 1-to-2 Line Editor Header Inputs**: Compact multiline header inputs (`editorHeaderStyles.headerTextInput` in Routine, Timer, and Weight Lifting Workout editors) must NOT set a rigid `minHeight` directly on the `TextInput` itself—instead, the `TextInput` sizes naturally (up to `EDITOR_NAME_INPUT_MAX_HEIGHT`) inside its vertically-centered minimum-height container (`nameFieldContainer` with `justifyContent: "center"`), preventing iOS `UITextView` top-pinning while applying `VERTICAL_CENTER_TEXT_STYLE` for Android.
   - **Content-Hugging Kebab Menus**: Editor kebab menus (`EditorKebabMenu`) must hug their content with symmetric horizontal padding (`Spacing.md`) rather than enforcing a hardcoded minimum width, and vertically center menu item labels with their icons.
   - **Tall Multiline Notes Opt-Out**: Only explicitly allowlisted tall multiline notes fields (e.g., `notesInput` in `ExerciseDetailsBottomSheet`) may opt out with `textAlignVertical: "top"` (while retaining `includeFontPadding: false`).
   - **Automated Enforcement**: Enforced repository-wide by `src/__tests__/VerticalAlignmentCompliance.test.tsx`, which statically scans all `TextInput`/`BottomSheetTextInput` usages and interactive button/chip/pill/segment/menu label styles across `src/` and runtime-verifies shared primitives so vertical alignment regressions fail CI automatically.
