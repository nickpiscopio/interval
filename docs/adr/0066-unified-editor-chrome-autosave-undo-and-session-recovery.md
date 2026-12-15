# ADR 0066: Unified Three-Editor Collapsible Chrome, Kebab Delete, Silent Auto-Save with Undo, Killed-Session Recovery, and Unpresented Achievements

## Status
Accepted (amends ADR 0064 and ADR 0065)

## Context
After ADR 0064 (`CreateRoutineScreen`) and ADR 0065 (`CreateLiftingWorkoutScreen`) introduced the edge-to-edge collapsible top header card, bottom-right `+` FAB, and save-on-back flow, several UX inconsistencies and data-loss gaps remained across the app:

1. **Three-editor fragmentation**: `CreateTimerScreen` still used a static `ScreenHeader`, a fixed `Intervals` header bar with top `ScrollShadow`, an inline `Add Interval` link, a bottom-docked `"Timer Details"` card with an explicit Save button (and Overwrite / Save as New confirmation), and the Workout Color picker placed to the left of the Timer name.
2. **Exposed Delete & single-line name truncation**: All three editors placed a destructive Delete button directly in the top bar where it could be tapped accidentally, truncated long names to a single line in both expanded and contracted states, and `CreateRoutineScreen`'s `Workouts in order` section header diverged from `RoutineDetailScreen`'s `Circular schedule` typography and spacing.
3. **Exit friction vs. app-kill data loss**: Confirming a Save/Discard modal on every back navigation added friction to routine edits, while force-killing the app mid-edit lost unsaved changes across all three editors. Removing the confirmation dialog required a fast, low-friction way to step back from accidental edits.
4. **Lost credit on killed workouts & unseen badges**: If the OS or user force-killed the app after more than 10 minutes into a HIIT Timer or Weight Lifting Workout, daily workout credit, streaks, Routine progression, and logged lifting sets were lost. Moreover, any achievement unlocked silently outside a live Completion screen had no mechanism to be celebrated on the user's next Completion screen.

## Decision
Standardize all three core template editors on a single shared chrome and persistence model, and add cold-launch workout recovery paired with an unpresented-achievements queue:

1. **Unified Collapsible Header Chrome & Shared Metrics (`useCollapsibleEditorHeader`, `EditorKebabMenu`, `EditorFabRow`)** *(amends ADR 0064 and ADR 0065)*:
   - Extract shared header layout metrics (`expandedTopPadding`, `collapsedTopPadding`, `expandedBottomPadding`, `collapsedBottomPadding`, `fabBottomOffset`, `listBottomPadding`), scroll hysteresis (`HEADER_COLLAPSE_SCROLL_DELTA = 8`), Reanimated collapse timing (`200ms`), and 2-line name support (`multiline` expanded `TextInput` capped at 2 lines with newline stripping on submit; `numberOfLines={2}` contracted `Text`) into `useCollapsibleEditorHeader` so `CreateTimerScreen`, `CreateRoutineScreen`, and `CreateLiftingWorkoutScreen` share identical sizing, elevation (`SHADOWS.card`), and bottom corner radius (`RADIUS.md`).
   - Replace the exposed top-right Delete button across all three editors with `EditorKebabMenu` (`ellipsis-vertical`, Edit mode only, hidden in Create and Import modes), opening an anchored menu containing the destructive **Delete** option that triggers each editor's existing confirmation alert.
   - Align `CreateRoutineScreen`'s `Workouts in order` title and `Hold and drag...` hint styling directly with `RoutineDetailScreen`'s `Circular schedule` section header.

2. **Timer & Weight Lifting Workout Editor Collapsible Header Geometry (`CreateTimerScreen`, `CreateLiftingWorkoutScreen`, `CreateRoutineScreen`)**:
   - Move the Timer details card to the top collapsible header card, removing `ScreenHeader`, the `"Timer Details"` title, the fixed `Intervals` bar, and the top `ScrollShadow` (preserving the contextual Reorder Mode header when Reorder Mode is active).
   - **Timer Editor (`CreateTimerScreen`)**: In the expanded state, Row 1 displays `[Back] [Name] [Kebab (Edit mode only)]` and Row 2 displays `[Workout Color] [Rounds] [Total Time] [Play]`, with the animated `WorkoutColorTray` expanding below Row 2 and auto-closing on scroll collapse. In the compressed state, Row 2 collapses into a subhead directly beneath the Timer name showing a 10×10 Workout Color circle (when a color is set), shortened Rounds, and Total Time, with the compact Play button positioned immediately to the left of the kebab menu (`[Back] [Name + subhead] [Play] [Kebab]`).
   - **Weight Lifting Workout Editor (`CreateLiftingWorkoutScreen`)**: Mirrors the Timer editor's two-row Workout Color placement—expanded Row 1 displays `[Back] [Name] [Kebab (Edit mode only)]` and Row 2 displays `[Workout Color]`, with the animated `WorkoutColorTray` expanding below Row 2 and auto-closing on scroll collapse. In the compressed state, Row 2 collapses into a subhead directly beneath the workout name showing a 10×10 Workout Color circle when a Workout Color is set (`[Back] [Name + subhead] [Kebab]`).
   - **Routine Editor (`CreateRoutineScreen`)**: Omits Workout Color and retains its single-row `[Back] [Name] [Kebab (Edit mode only)]` header geometry.
   - Move `Add Interval` to the shared bottom-right `56×56` `+` FAB (`EditorFabRow`, hidden during Reorder Mode) and place the `Intervals` heading in `ReorderableList`'s `ListHeaderComponent` so the heading and cards scroll cleanly behind the elevated top header card.

3. **Step-by-Step Undo & Silent Auto-Save with Toast (`useEditorUndoHistory`, `useEditorAutoSaveOnBackground`, `useUnsavedChangesGuard`, `ToastProvider`)** *(amends ADR 0064 and ADR 0065)*:
   - Remove the explicit Save button and Overwrite / Save as New dialog from `CreateTimerScreen`, aligning all three editors on direct overwrite.
   - Update `useUnsavedChangesGuard` so pressing Back with valid unsaved changes silently saves the draft, displays a root-level non-blocking `"{name} saved."` toast (`ToastProvider` in `App.tsx`, `numberOfLines={2}`), and navigates back immediately without a Save/Discard modal. Unmodified drafts navigate back silently without a toast; invalid modified drafts retain their validation alerts.
   - Subscribe to `AppState` transitions to `"background"` / `"inactive"` via `useEditorAutoSaveOnBackground` in all three editors to persist valid unsaved drafts immediately while tracking the assigned entity ID and timestamps so subsequent backgrounding, Undo, or back navigation overwrites the same record without creating duplicates.
   - Add `useEditorUndoHistory` (discrete draft snapshots with typing coalescing) exposed via a smaller `44×44` floating Undo button (`arrow-undo-outline`) positioned `12px` to the left of the `+` FAB in `EditorFabRow`, visible only when the undo stack is non-empty (and hidden in Timer Reorder Mode).

4. **Killed Active Workout Recovery (>10 Minutes) (`workoutCheckpointService`)**:
   - Persist an **Active Workout Checkpoint** (`@interval_active_workout_checkpoint`) while `TimerScreen` or `LiftingWorkoutScreen` is mounted—updating on start, live edits, and `AppState` `"background"` / `"inactive"`, and clearing immediately on normal completion or intentional exit.
   - On cold launch in `App.tsx`, read and atomically clear any remaining checkpoint, then evaluate elapsed time against `KILLED_SESSION_RECOVERY_THRESHOLD_MS` (`10` minutes / `600` seconds):
     - `<= 10` minutes: discard silently so brief accidental starts do not inflate history.
     - `> 10` minutes (Timer): advance the Routine slot when applicable and call `recordWorkoutCompletion` with `suppressImmediateAlert: true`.
     - `> 10` minutes (Weight Lifting): mirror `finalizeSession` via `completeLiftingSession`, `recordLiftingWorkoutCompletion` (when at least one set has `reps > 0`), and `resolveDeloadAfterSession` + `recordDeloadRecovery` when applicable, all with `suppressImmediateAlert: true`.
   - Enqueue any badges unlocked during recovery into the unpresented-achievements queue rather than launching a Completion screen on cold start.

5. **Unpresented Achievements on Completion Screen (`badgeService`, `CompletionScreen`)**:
   - Persist an unpresented-achievements queue (`@interval_unpresented_badges`, storing `{ badgeId, unlockedAt }[]`).
   - On `CompletionScreen` (both HIIT Timer and Weight Lifting modes), drain the queue, merge it with current-session unlocks (deduplicating by `badgeId` with current-session unlocks taking precedence), render previously unpresented badges as tappable line items showing their localized achieved date (e.g., `Achieved Dec 14, 2026`), and clear them from storage so each badge is celebrated once.

## Consequences
- **Cohesive three-editor experience**: Timer, Routine, and Weight Lifting Workout editors share identical header geometry, 2-line name legibility, kebab-hidden destructive Delete, floating `+` / Undo controls, and zero-dialog silent auto-save.
- **Safer editing with low friction**: Accidental edits can be stepped back via Undo before leaving, while intentional edits survive both back navigation and unexpected app kills without duplicate records.
- **No lost late-workout credit or missed celebrations**: Users who kill the app after >10 minutes keep their workout credit, streaks, Routine progression, and lifting logs, and still see any earned medals celebrated on their next Completion screen.
- **Trade-off on Redo & cold-launch UX**: No Redo button is added alongside Undo to keep the FAB row minimal, and killed-session recovery runs silently in the background on cold launch rather than interrupting startup with a Completion screen.
