# Design System Rule

Whenever creating, modifying, or refactoring UI components, layouts, or screens in this repository, you MUST strictly adhere to the design system.

**Consistency is key for design principles and must be followed throughout the entire application.**

The design system rules must **NEVER** be broken unless explicitly authorized by the user. If the user does authorize an exception, a formal Architecture Decision Record (ADR) MUST be created documenting why the rule was broken, the reasoning, and the exact scope of the exception.

There should **NEVER** be an instance where colors, sizes, or spacing are hardcoded. These must all come from the design system tokens. Buttons, cards, shadows, text buttons, text fields, icon buttons, and corner radii must remain 100% consistent across all screens.

---

## 0. Mandatory Reuse-First Consistency Check
Before introducing or modifying **any** UI element, layout, button, chip, header, segmented control, empty state, card, or bottom sheet:
1. **Inspect Existing Primitives & Patterns First**: Search `src/components/` and `src/constants/` (as well as neighboring screens) to identify existing shared primitives (`PrimaryButton`, `SelectableChip`, `MetadataPill`, `EmptyState`, `ScreenHeader`, `BottomSheetFrame`, etc.) and established design-system patterns.
2. **Reuse Instead of Duplicating**: Always reuse and compose existing shared primitives and token patterns rather than creating one-off custom styles or parallel components. If an existing primitive needs a small, generally useful variant, extend the shared primitive cleanly instead of duplicating it.
3. **Strict Consistency Unless Explicitly Overridden**: Stay 100% consistent with existing typography, corner radii, surfaces, spacing, shadows, icon alignment, and interaction patterns across the entire app unless the user explicitly specifies otherwise. Any user-authorized exception MUST be documented in an ADR explaining the reasoning and exact scope.

---

## 1. Zero Hardcoding Policy
- **Colors**: Always import from `src/constants/Colors.ts`. Never use hardcoded hex codes, RGB(A) literals, or generic color strings.
- **Spacing**: Always import from `src/constants/Spacing.ts` (`Spacing.xxs: 2`, `xs: 4`, `sm: 8`, `md: 16`, `lg: 24`, `xl: 32`, `screen: 16`, `cardGap: 8`).
- **Typography & Font Sizes**: Always import from `src/constants/FontSize.ts`.
- **Corner Radii**: Always import from `RADIUS` in `src/constants/Spacing.ts`.
- **Shadows**: Always import from `SHADOWS` in `src/constants/Spacing.ts`.
- **Touch Targets**: Always import from `TOUCH_TARGET` in `src/constants/Spacing.ts`.

---

## 2. 4-Tier Semantic Corner Radii Scale
- **`RADIUS.sm` (8px)**: Interactive controls (text inputs, control panel icon buttons).
- **`RADIUS.md` (16px)**: Surface cards, CTA buttons, alert dialogs, modal cards.
- **`RADIUS.lg` (24px)**: Bottom sheets and drawer modals (top corners: `borderTopLeftRadius: RADIUS.lg`, `borderTopRightRadius: RADIUS.lg`).
- **`RADIUS.full` (9999px / Circular)**: Floating navigation bar, primary FABs, interactive chips (`SelectableChip`), read-only metadata pills (`MetadataPill`), status pills, circular back/close buttons, badges.

---

## 3. Component Primitive Standards

### A. Universal Bold Button Typography
- **100% of buttons with text** (primary CTAs, secondary action cards, text/ghost links, dialog actions, modal buttons) MUST use bold lettering (`fontFamily: "Poppins-Bold"` and `fontWeight: "700"`).

### B. Icon + Text Button Padding
- Buttons containing both an icon and text must maintain enhanced breathing room:
  - **Icon-to-Text Spacing**: 8px (`gap: Spacing.sm` or `marginRight: Spacing.sm`).
  - **Button Padding**: `paddingHorizontal: Spacing.lg` (24px) and `paddingVertical: Spacing.md` (16px).
  - **Icon Weight**: Use solid/filled glyphs (`Ionicons` filled variants) to match bold typography.

### C. Primary CTA Buttons
- Minimum height: `minHeight: TOUCH_TARGET.cta` (56px) or `TOUCH_TARGET.min` (48px).
- Radius: `borderRadius: RADIUS.md` (16px).
- Typography: `fontFamily: "Poppins-Bold"`, white text (`Colors.white`).

### D. Header Back Buttons
- Standard left-aligned back button with transparent background (`backgroundColor: "transparent"`).
- Minimum touch target: 44x44 (`TOUCH_TARGET.icon`).
- Press feedback: `activeOpacity={0.6}` (do NOT trigger haptic feedback on back navigation).
- Standard arrow icon: `Ionicons name="arrow-back"`, 24px, `Colors.textScale.primary`.

### E. Surface Cards & Containers
- Clean borderless surface cards: `backgroundColor: Colors.surface.card`, `borderRadius: RADIUS.md`, `padding: Spacing.md`, `...SHADOWS.card`.
- **Zero borders**: Never add outer card borders (`borderWidth: 0`).
- **Interval & Workout Color Card Accent Exception**: Interval list items in `CreateTimerScreen` and Workout Color cards (Workouts tab, Routine Detail, Routine Editor, and Add Workout picker) when a Workout Color is set use `borderLeftWidth: 6` with `borderLeftColor` set to the item/workout color for high-contrast identity, keeping top, bottom, and right borders at 0.

### F. Text Inputs / Fields
- Minimum height: `minHeight: TOUCH_TARGET.min` (48px).
- Background: `Colors.surface.screen`, border: 1px `Colors.borderInput`, radius: `RADIUS.sm`.
- Text color: `Colors.textScale.primary`.
- Vertical centering: Always spread `...VERTICAL_CENTER_TEXT_STYLE` (`includeFontPadding: false`, `textAlignVertical: "center"`) from `src/constants/FontSize.ts` on all single-line and compact text inputs (only tall multiline notes fields may explicitly opt out with `textAlignVertical: "top"`).

### G. Unified Semantic Pill System (`SelectableChip` & `MetadataPill`)
- **Shared Geometry & Typography**: All interactive filter/selection chips and read-only metadata pills use full-pill corners (`RADIUS.full`), `Poppins-Bold` typography, and `...VERTICAL_CENTER_TEXT_STYLE`. Never introduce rectangular (`RADIUS.sm`/`RADIUS.xs`) or ad-hoc custom pills.
- **Bordered Interactive vs. Borderless Read-Only**:
  - **Interactive Pills (`SelectableChip`)**: Always render a crisp `1.5px` border so tappable controls are immediately distinguishable from metadata. Unselected pills share a unified white card fill (`Colors.surface.card`), neutral input border (`Colors.borderInput`), and primary dark text (`Colors.textScale.primary`) across all variants. Selected pills use the variant's tinted surface, colored border, and colored bold text. Supports `size="md"` (default, `COMPACT_CONTROL.chip`, `FontSize.sm`) for Interval Sound and Generate Workout pills and `size="sm"` (`COMPACT_CONTROL.chipSm`, `FontSize.xs`) for stacked filter rows—both preserving a `>= 44px` effective touch target via `hitSlop`.
  - **Read-Only Metadata Pills (`MetadataPill`)**: Always render borderless (`borderWidth: 0`) with compact token padding (`Spacing.xs` vertical, `Spacing.sm` horizontal) and `FontSize.xs` bold text so informational tags are visually distinct from interactive controls.
- **Semantic Color Mapping** (shared across `SelectableChip` selected states and `MetadataPill`, see ADR 0067):
  - **`primary` (Blue — Categories & default interactive selections)**: `Colors.surface.tintActive` surface with `Colors.primary` text (and selected border).
  - **`accent` (Green — Body Part Focus)**: `Colors.accentTint` surface with `Colors.accentDark` text (and selected border).
  - **`neutral` (Grey — Equipment, Difficulty, Target Muscles)**: `Colors.neutralAction.surface` surface with `Colors.neutralAction.text` text (and selected border).

---

## 4. Dynamic Header Elevation & Scroll Shadows
- **Unscrolled (`offsetY <= 0`)**: Fixed headers blend seamlessly into the screen background (`backgroundColor: Colors.surface.screen`) with zero borders and zero drop shadows.
- **Scrolled (`offsetY > 0`)**: A dynamic 12px directional drop shadow (`LinearGradient colors={["rgba(0, 0, 0, 0.15)", "rgba(0, 0, 0, 0.05)", "transparent"]}`) appears immediately below the header (`zIndex: 9`, `pointerEvents: "none"`), showing elements flowing naturally behind the header.

---

## 5. Dynamic Type, Accessibility & Scrolling
- **Dynamic Type**: Elements containing text must use `minHeight` instead of rigid fixed `height` so text can scale naturally when users increase device text size without clipping.
- **Floating / Docked Action Bars**: Docked actions must float above the scroll view with standard window padding (`paddingHorizontal: Spacing.screen` / 16px) and safe-area insets (`paddingBottom: Math.max(insets.bottom, Spacing.md)`).
- **Dynamic Scroll Cushion**: Any scrollable view with a fixed or floating bottom bar must measure the dock height dynamically and pad the scroll content so all elements remain fully viewable.

---

## 6. Standardized Shadow Presets (`SHADOWS`)
- **`SHADOWS.card`**: Surface cards (`shadowOffset: { width: 2, height: 2 }`, `shadowOpacity: 0.05`, `shadowRadius: 4`, `elevation: 1`).
- **`SHADOWS.floating`**: Floating panels and pressed state elevations (`shadowOffset: { width: 4, height: 4 }`, `shadowOpacity: 0.1`, `shadowRadius: 12`, `elevation: 6`).
- **`SHADOWS.fab`**: Floating action buttons (`shadowColor: "#000000"`, `shadowOffset: { width: 0, height: 4 }`, `shadowOpacity: 0.15`, `shadowRadius: 8`, `elevation: 6`).
- **`SHADOWS.modal`**: Modal sheets and dialogs (`shadowOffset: { width: 0, height: -4 }`, `shadowOpacity: 0.15`, `shadowRadius: 16`, `elevation: 10`).

---

## 7. Single Icon Library Standard (`Ionicons`)
- **Standard Icon Library**: Always use `Ionicons` from `@expo/vector-icons` for all app icons so outline stroke weights remain consistent across the app. Match icon sizes when pairing action icons (e.g., the allowlisted `MaterialCommunityIcons` `pencil-outline` edit icon and `Ionicons` `trash-outline` delete icon in Analytics both use `size={20}`).
- **Allowlisted Exceptions Only** (enforced by `src/__tests__/IconStandardizationCompliance.test.ts`, see ADR 0016 Section 8):
  - `ResistanceBandIcon` (`src/components/ResistanceBandIcon.tsx`) for Fitness Band Tracking across creating, editing, and performing Weight Lifting Workouts.
  - `WorkoutsTabIcon` (`src/components/WorkoutsTabIcon.tsx`) for the Workouts tab in the Floating Navigation Bar.
  - `MaterialIcons` `drag-indicator` strictly for 6-dot drag-and-drop reorder grips (`CreateRoutineScreen`, `CreateTimerScreen`, `CreateLiftingWorkoutScreen`, `SelectTimerScreen`).
  - `MaterialCommunityIcons` `pencil-outline` (user-authorized exception for crisper, more recognizable edit actions) strictly in `AnalyticsTabView` (size 20), `GenerateLiftingWorkoutScreen` (size 18), and `RoutineDetailScreen` (size 24).

---

## 8. Mandatory Vertical Text Centering Standard
- **Buttons, Chips, Pills, Menus & Inputs**: Every interactive button, chip, pill, segmented control, menu item, and single-line/compact text input MUST vertically center its text on both iOS and Android by spreading `...VERTICAL_CENTER_TEXT_STYLE` (`{ includeFontPadding: false, textAlignVertical: "center" }`) from `src/constants/FontSize.ts` or reusing shared primitives (`PrimaryButton`, `SelectableChip`, `MetadataPill`, `Input`, `KeyboardViewportTextInput`, `EditorKebabMenu`).
- **Multiline 1–2 Line Header Inputs**: Never set `minHeight` directly on a `multiline` `TextInput` intended to stay vertically centered (such as `editorHeaderStyles.headerTextInput`); let it size naturally inside a vertically-centered `minHeight` container (`justifyContent: "center"`) so iOS `UITextView` does not pin text to the top, while applying `VERTICAL_CENTER_TEXT_STYLE` for Android.
- **Allowlisted Notes Opt-Out Only**: Tall multiline notes inputs (e.g., `ExerciseDetailsBottomSheet` `notesInput`) may explicitly set `textAlignVertical: "top"` while keeping `includeFontPadding: false`.
- **Automated Enforcement**: Enforced by `src/__tests__/VerticalAlignmentCompliance.test.tsx` (see ADR 0016).

---

## 9. Website & In-App Card UI Parity (ADR 0071)
- **Lockstep Updates Required**: Whenever the visual styling, layout, badges, icons, Workout Color left accent bar, or displayed fields of the in-app **Timer**, **Weight Lifting Workout**, or **Routine** cards change (`src/screens/SelectTimerScreen.tsx`, `src/components/RoutinesTabView.tsx`, `src/components/WorkoutColorDropdown.tsx`), you MUST update the matching website cards on **both** the **Share Pages** (`web/assets/share-page.js`, `web/assets/styles.css`) and the **Landing Page** (`web/index.html`, `web/assets/landing.css`, `web/assets/i18n.js`) in the same change.
- **Preservation & Localization**: Keep the Landing Page's playful SVG illustrations intact above the 3 showcase cards, maintain EN/ES/FR localization parity with zero em-dashes, and keep `src/__tests__/webCompanion.test.ts` passing. See [ADR 0071](../../docs/adr/0071-website-and-in-app-card-ui-parity.md).
