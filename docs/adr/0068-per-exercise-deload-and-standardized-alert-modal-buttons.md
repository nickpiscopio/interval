# ADR 0068: Per-Exercise Deload and Standardized Alert & Modal Button Hierarchy

## Status
Accepted (amends ADR 0016)

## Context
ADR 0016 previously specified soft-tinted tonal fills for `CustomAlertModal` positive (`Colors.surface.tintActive`) and destructive (`Colors.destructiveSurface`) actions alongside a borderless transparent `cancel` ghost button, while sibling modals (`DeloadPromptModal`, `BodyWeightModal`, `CompletionScreen` badge modal, and `AchievementAlertContext` Instant Achievement Alert) used solid `Colors.primary` `PrimaryButton` CTAs paired with inconsistent secondary dismiss styles (borderless neutral grey in `CompletionScreen` vs. 1px bordered neutral grey in `AchievementAlertContext`).

Additionally, destructive alert actions looked identical regardless of role: a primary destructive confirmation (such as **Delete Routine** or **Delete Workout** paired with **Cancel**) had the same muted visual weight as a secondary destructive escape hatch (such as **Discard** paired alongside a positive primary **OK** or **Save** CTA).

## Decision

### 1. Standardized Four-Tier Alert & Modal Button Hierarchy
Amend ADR 0016 Section 4 ("Alert Dialog Buttons") to establish a single four-tier button hierarchy across `CustomAlertModal` and sibling modals (`DeloadPromptModal`, `BodyWeightModal`, `CompletionScreen` badge modal, and `AchievementAlertContext` Instant Achievement Alert), built exclusively from existing design system tokens (`Colors`, `Spacing`, `RADIUS.md`, `TOUCH_TARGET.min`/`cta`, `FontSize.button.title`, `FontSize.lineHeight.sm`, `Poppins-Bold` / `fontWeight: "700"`, and `VERTICAL_CENTER_TEXT_STYLE`) with a shared `MODAL_BUTTON_BORDER_WIDTH = 1.5`:

1. **Positive Primary**: Solid `Colors.primary` (`#1A6CCC`) fill, zero border, `Colors.white` bold text (matching `PrimaryButton`). Used for positive primary actions (`style: "default"` / omitted) and modal primary CTAs.
2. **Secondary (Neutral)**: `Colors.neutralAction.surface` (`#F3F4F6`) fill, `1.5px` `Colors.neutralAction.border` (`#D1D5DB`) outline, `Colors.neutralAction.text` (`#4B5563`) bold text. Used for `style: "cancel"`, `emphasis: "secondary"` neutral actions, and secondary dismiss/continue buttons in `CompletionScreen` and `AchievementAlertContext`.
3. **Negative Primary**: Solid `Colors.destructive` (`#E63946`) fill, zero border, `Colors.white` bold text. Used when a destructive action (`style: "destructive"`) is the primary confirmation action (sole button or paired only with cancel/neutral buttons, such as Delete confirmations).
4. **Negative Secondary**: `Colors.destructiveSurface` (`#FFF5F5`) fill, `1.5px` `Colors.destructive` (`#E63946`) outline, `Colors.destructive` (`#E63946`) bold text. Used when a destructive action (`style: "destructive"`) is paired alongside a positive primary CTA (such as **Discard** alongside **OK** or **Save**).

### 2. Automatic Pairing Resolution & Explicit Override
`CustomAlertModal` automatically resolves `style: "destructive"` buttons to **Negative Secondary** when any positive primary button (`style: "default"` or omitted, without `emphasis: "secondary"`) is present in the same alert, and to **Negative Primary** otherwise. Callers may override this inference via the optional `emphasis?: "primary" | "secondary"` property on `AlertButton`.

### 3. Preserved Modal Dismissal Rules
Upper-right `×` close-button dismissal rules on `DeloadPromptModal`, `BodyWeightModal`, and `AchievementAlertContext` remain unchanged.

## Consequences
- **Unified visual hierarchy**: Primary actions across alerts and modals share the exact solid brand-blue or solid destructive-red affordance, while neutral and subordinate destructive actions share crisp `1.5px` bordered secondary pills.
- **Zero caller churn for standard alerts**: Existing Delete confirmation alerts (`[Cancel, Delete]`) automatically upgrade to solid-red **Negative Primary**, and validation/unsaved-changes alerts (`[Discard, OK]` / `[Discard, Save]`) automatically render **Negative Secondary** alongside **Positive Primary**.
- **Design system & compliance parity**: Every modal button preserves `RADIUS.md` (16px), `TOUCH_TARGET.min` (48px), `Poppins-Bold` typography, and `VERTICAL_CENTER_TEXT_STYLE`, enforced by `CustomAlertModal`, `CompletionScreen`, `AchievementAlertContext`, `DeloadPromptModal`, `BodyWeightModal`, and `VerticalAlignmentCompliance` tests.
