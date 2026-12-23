# ADR 0068: Per-Exercise Deload and Standardized Alert & Modal Button Hierarchy

## Status
Accepted (amends ADR 0016)

## Context
ADR 0016 previously specified soft-tinted tonal fills for `CustomAlertModal` positive (`Colors.surface.tintActive`) and destructive (`Colors.destructiveSurface`) actions alongside a borderless transparent `cancel` ghost button, while sibling modals (`DeloadPromptModal`, `BodyWeightModal`, `CompletionScreen` badge modal, and `AchievementAlertContext` Instant Achievement Alert) used solid `Colors.primary` `PrimaryButton` CTAs paired with inconsistent secondary dismiss styles (borderless neutral grey in `CompletionScreen` vs. 1px bordered neutral grey in `AchievementAlertContext`).

Additionally, destructive alert actions looked identical regardless of role: a primary destructive confirmation (such as **Delete Routine** or **Delete Workout** paired with **Cancel**) had the same muted visual weight as a secondary destructive escape hatch (such as **Discard** paired alongside a positive primary **OK** or **Save** CTA).

Separately, the original deload trigger ran globally on the home screen (`SelectTimerScreen`) after 7+ days of inactivity across *any* Workout (including HIIT Timers) and applied blindly to every Weight Lifting Workout. A lifter who performed HIIT Timers all week—or trained upper body while neglecting lower body for 10 days—never received a targeted deload recommendation for the specific stale exercises they were about to lift. Meanwhile, the light-blue `Deload` header pill button during an active Weight Lifting Workout (`LiftingWorkoutScreen`) had no darker brand-blue border, reducing visual definition against the header surface.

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

### 4. Per-Exercise Deload Staleness Detection & Partial-Workout Deload
Replace the global home-screen 7-day inactivity deload check with a per-workout, per-exercise staleness evaluator (`evaluateWorkoutDeloadStaleness`) executed when starting an active Weight Lifting Workout in `LiftingWorkoutScreen`:
- **First-time lifter bypass & HIIT exclusion**: Users with zero prior Weight Lifting Session Logs are never prompted automatically; HIIT Timer completions are excluded from lifting deload staleness evaluation.
- **7-day weighted recency matching**: Every weighted exercise in the workout (at least one non-band set with `weightLbs > 0`, excluding exercises already covered by an active `deloadState.baselineWeightsLbs`) is compared against weighted exercises completed in Weight Lifting Session Logs within the past 7 days (`now - completedAt < 7 days`). An exercise counts as recently trained if any logged weighted exercise matches by exact `exerciseId` / instance `id`, normalized exercise name (supporting custom exercises without catalog metadata), or shares any `targetMuscles` or `bodyParts` (Body Part Focus) entry resolved from `EXERCISE_CATALOG`.
- **Multi-select prompt & partial persistence**: When one or more exercises are stale, `DeloadPromptModal` opens automatically in `staleness` mode listing the workout's weighted exercises with stale exercises pre-checked, individual checkboxes to toggle any exercise, and a quick **Select All** / **Stale Only** toggle alongside the existing 5% / 10% (recommended default) / 15% plate-rounded options. Applying a deload reduces weights and snapshots `baselineWeightsLbs` strictly for the selected exercise IDs so existing +5% comeback step-ups, Restore Original Weights, Keep Current Weights, and Comeback Deload Recovery badge progression work seamlessly for both partial and full-workout deloads.
- **Per-workout same-day snooze**: Dismissing the automatic prompt via the upper-right `×` button (or applying from the automatic prompt) persists the local calendar date (`YYYY-MM-DD`) in `@interval_deload_workout_snooze_dates` so that workout is not re-prompted until the next local calendar day.

### 5. Outlined Active-Session Deload Header Button
Add a `1.5px` `Colors.primary` (`#1A6CCC`) outline strictly to the active-session `Deload` pill button in `LiftingWorkoutScreen` (`Colors.surface.tintActive` fill, `Colors.primary` icon and bold text, `RADIUS.full`) while leaving unrelated light buttons elsewhere in the app unchanged.

## Consequences
- **Unified visual hierarchy**: Primary actions across alerts and modals share the exact solid brand-blue or solid destructive-red affordance, while neutral and subordinate destructive actions share crisp `1.5px` bordered secondary pills.
- **Zero caller churn for standard alerts**: Existing Delete confirmation alerts (`[Cancel, Delete]`) automatically upgrade to solid-red **Negative Primary**, and validation/unsaved-changes alerts (`[Discard, OK]` / `[Discard, Save]`) automatically render **Negative Secondary** alongside **Positive Primary**.
- **Contextual, targeted deloading**: Lifters are never interrupted on the home screen or penalized by unrelated HIIT Timer sessions, and can deload only the specific stale movements in the workout they are starting while preserving untouched exercises.
- **Crisp active-session Deload affordance**: The `1.5px` primary-blue outline makes the active-session `Deload` header button clearly defined without altering other light buttons.
- **Design system & compliance parity**: Every modal button and checklist control preserves `RADIUS.md`/`RADIUS.sm`, `TOUCH_TARGET.min`/`icon`, `Poppins-Bold` typography, `Ionicons` iconography, and `VERTICAL_CENTER_TEXT_STYLE`, enforced by `CustomAlertModal`, `CompletionScreen`, `AchievementAlertContext`, `DeloadPromptModal`, `BodyWeightModal`, `LiftingWorkoutScreen`, `VerticalAlignmentCompliance`, and `IconStandardizationCompliance` tests.
