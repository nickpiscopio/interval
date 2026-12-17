# ADR 0067: Unified Semantic Pill System

## Status
Accepted (amends ADR 0016)

## Context
ADR 0016 originally placed non-button chips, badges, and metadata pills under `RADIUS.sm` (8px), while `SelectableChip` (used for Interval Sound pills and Generate Workout pills) evolved onto a clean full-pill (`RADIUS.full`) style with a `1.5px` border, tinted active surface, and `Poppins-Bold` typography. Meanwhile, Exercise discovery surfaces diverged into four incompatible local styles:

1. **Solid blue round Category filters** paired with **bordered white Category badges** on Exercise Cards and Exercise Details.
2. **Rectangular `RADIUS.sm` dark-grey chips** for Body Part Focus and Equipment filters in the Exercise Library.
3. **Miniature `RADIUS.xs` grey tags** for Body Part Focus on Exercise Cards alongside `RADIUS.full` grey Difficulty badges.
4. **Blue Target Muscles chips** on Exercise Details, making read-only anatomical labels look like selected interactive pills or Category tags.

Users lacked a unified visual language connecting interactive filters to their counterpart metadata tags on Exercise Cards and Exercise Details, and contributors lacked a single documented standard preventing future rectangular or off-color chips.

## Decision
Amend ADR 0016's corner radii and component primitive standards to establish the **Semantic Pill System** on `RADIUS.full`:

1. **Full-Pill Corner Radius Standard (`RADIUS.full`)**:
   - Move interactive chips (`SelectableChip`) and read-only metadata pills (`MetadataPill`) from `RADIUS.sm` to `RADIUS.full` (9999px) across the entire app.
   - Retain `RADIUS.sm` for text inputs and control panel icon buttons where applicable.

2. **Bordered Interactive vs. Borderless Read-Only Distinction**:
   - **Interactive Pills (`SelectableChip`)**: Always render a `1.5px` border so tappable filter and selection controls are immediately distinguishable from read-only metadata.
     - **Unselected state (unified across all variants)**: `Colors.surface.card` (`#FFFFFF`) background, `Colors.borderInput` (`#D1D5DB`) border, and `Colors.textScale.primary` (`#1F2937`) bold text.
     - **Selected state**: Variant-specific tinted surface, colored border, and colored `Poppins-Bold` text.
     - **Sizing**: Preserve existing `size="md"` (`COMPACT_CONTROL.chip`: `minHeight: 36`, `FontSize.sm` / `LINE_HEIGHT.sm`, `hitSlop` yielding `>= 44px` effective touch target) for Interval Sound and Generate Workout pills, and add `size="sm"` (`COMPACT_CONTROL.chipSm`: `minHeight: 30`, `paddingVertical: 4`, `paddingHorizontal: 12`, `FontSize.xs` / `LINE_HEIGHT.xs`, `hitSlop: { top: 7, bottom: 7, left: 4, right: 4 }` yielding `44px` effective touch target) for compact stacked filter rows in the Exercise Library.
   - **Read-Only Metadata Pills (`MetadataPill`)**: New shared primitive rendered **borderless** (`borderWidth: 0`) with `RADIUS.full`, compact token padding (`Spacing.xs` vertical, `Spacing.sm` horizontal), `FontSize.xs` / `LINE_HEIGHT.xs` `Poppins-Bold` typography, and `VERTICAL_CENTER_TEXT_STYLE`.

3. **Shared Semantic Color Vocabulary (Existing Brand Palette Only)**:
   - **`primary` (Blue — Categories & default interactive selections)**: `Colors.surface.tintActive` (`#EFF6FF`) surface + `Colors.primary` (`#1A6CCC`) text and selected border.
   - **`accent` (Green — Body Part Focus)**: `Colors.accentTint` (`#ECFDF5`) surface + `Colors.accentDark` (`#10B981`) text and selected border.
   - **`neutral` (Grey — Equipment, Difficulty, Target Muscles)**: `Colors.neutralAction.surface` (`#F3F4F6`) surface + `Colors.neutralAction.text` (`#4B5563`) text and selected border (using `Colors.neutralAction.text` for the selected border keeps it visually distinct from the lighter `Colors.borderInput` unselected border).

4. **Compliance Enforcement**:
   - Runtime-verify `MetadataPill` (all semantic variants) and `SelectableChip` (`size="sm"` and semantic variants) in `src/__tests__/VerticalAlignmentCompliance.test.tsx`.

## Consequences
- **Cohesive visual language**: Categories (blue), Body Part Focus (green), and Equipment / Difficulty / Target Muscles (grey) share one recognizable pill shape and color identity across filters, Exercise Cards, and Exercise Details.
- **Clear affordance separation**: Crisp `1.5px` borders signal tappable controls (`SelectableChip`), while borderless pills (`MetadataPill`) signal read-only metadata—eliminating the misleading blue Target Muscles chips.
- **Zero new palette tokens (contrast trade-off)**: Staying strictly within the existing brand palette uses `Colors.accentDark` (`#10B981`) on `Colors.accentTint` (`#ECFDF5`) for green pills. This is the highest-contrast green pairing in `Colors.ts` and uses `Poppins-Bold` weight for readability, though its raw luminance contrast (~2.4:1) is lower than `primary` (~4.7:1) and `neutral` (~6.9:1). Because both `SelectableChip` and `MetadataPill` bind centrally to `Colors.accentDark`, a deeper emerald token can be adopted in a single future token update if stricter WCAG AA small-text contrast is later desired.
